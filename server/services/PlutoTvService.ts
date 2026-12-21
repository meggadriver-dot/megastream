import crypto from 'node:crypto';
import {
  cleanDirectChannelDisplayName,
  mapIptvGroupToChannelCategory,
  normalizeChannelMatchKey,
  buildChannelMatchKeys,
  type DirectChannelGroup,
} from '../../shared/directChannelUtils.ts';
import { normalizeMediaSearchText } from '../../shared/openMediaMatchers.ts';
import type { MediaType } from '../../shared/types.ts';

const DESKTOP_CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const BRAZIL_GEO_IP = '177.71.0.1';

export interface PlutoSession {
  sessionToken: string;
  vodServer: string;
  searchServer: string;
  channelsServer: string;
  stitcherServer: string;
  clientId: string;
  sid: string;
  expiresAt: number;
}

interface PlutoSearchItem {
  id?: string;
  slug?: string;
  name?: string;
  type?: 'movie' | 'series' | string;
  language?: string;
  releaseDate?: string;
}

interface PlutoEpisode {
  _id?: string;
  number?: number;
  season?: number;
  name?: string;
}

interface PlutoSeason {
  number?: number;
  episodes?: PlutoEpisode[];
}

class PlutoTvServiceImpl {
  private sessionCache: PlutoSession | null = null;
  private liveGroupsCache: { expiresAt: number; groups: DirectChannelGroup[] } | null = null;

  async getSession(forceRefresh = false, signal?: AbortSignal): Promise<PlutoSession | null> {
    if (!forceRefresh && this.sessionCache && this.sessionCache.expiresAt > Date.now()) {
      return this.sessionCache;
    }

    const clientId = this.sessionCache?.clientId || crypto.randomUUID();
    const sid = crypto.randomUUID();
    const bootUrl =
      `https://boot.pluto.tv/v4/start?appName=web&appVersion=8.0.0&deviceVersion=124.0.0` +
      `&deviceModel=web&deviceMake=chrome&deviceType=web&clientID=${encodeURIComponent(clientId)}&clientModelNumber=1.0.0`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const onAbort = () => controller.abort();
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const res = await fetch(bootUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent': DESKTOP_CHROME_UA,
          'X-Forwarded-For': BRAZIL_GEO_IP,
          Accept: 'application/json',
        },
      });
      if (!res.ok) return null;
      const data = (await res.json().catch(() => null)) as {
        sessionToken?: string;
        servers?: {
          vod?: string;
          search?: string;
          channels?: string;
          stitcher?: string;
        };
      } | null;

      if (!data?.sessionToken || !data.servers?.stitcher || !data.servers?.vod) {
        return null;
      }

      const session: PlutoSession = {
        sessionToken: data.sessionToken,
        vodServer: data.servers.vod,
        searchServer: data.servers.search || '',
        channelsServer: data.servers.channels || '',
        stitcherServer: data.servers.stitcher,
        clientId,
        sid,
        expiresAt: Date.now() + 25 * 60_000,
      };
      this.sessionCache = session;
      return session;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  }

  buildVodMasterM3u8Url(session: PlutoSession, episodeId: string): string {
    return (
      `${session.stitcherServer}/v2/stitch/hls/episode/${encodeURIComponent(episodeId)}/master.m3u8` +
      `?advertisingId=&appName=web&appVersion=8.0.0&deviceDNT=0&deviceId=${encodeURIComponent(session.clientId)}` +
      `&deviceMake=Chrome&deviceModel=web&deviceType=web&deviceVersion=124.0.0&includeExtendedEvents=false` +
      `&sid=${encodeURIComponent(session.sid)}&jwt=${encodeURIComponent(session.sessionToken)}&masterJWTPassthrough=true`
    );
  }

  buildChannelMasterM3u8Url(session: PlutoSession, channelId: string): string {
    return (
      `${session.stitcherServer}/v2/stitch/hls/channel/${encodeURIComponent(channelId)}/master.m3u8` +
      `?advertisingId=&appName=web&appVersion=8.0.0&deviceDNT=0&deviceId=${encodeURIComponent(session.clientId)}` +
      `&deviceMake=Chrome&deviceModel=web&deviceType=web&deviceVersion=124.0.0&includeExtendedEvents=false` +
      `&sid=${encodeURIComponent(session.sid)}&jwt=${encodeURIComponent(session.sessionToken)}&masterJWTPassthrough=true`
    );
  }

  private matchesPlutoTitle(itemName: string | undefined, candidates: string[]): boolean {
    const normItem = normalizeMediaSearchText(itemName || '');
    if (!normItem || normItem.length < 2) return false;

    for (const raw of candidates) {
      const normTarget = normalizeMediaSearchText(raw);
      if (!normTarget || normTarget.length < 2) continue;
      if (normItem === normTarget) return true;
      if (normTarget.length >= 6 && (normItem.startsWith(`${normTarget} `) || normItem.includes(`: ${normTarget}`))) {
        return true;
      }
      // Match saga-split series like "Naruto: Exame Chuunin" for target "Naruto"
      if (raw && (itemName || '').toLowerCase().startsWith(`${raw.toLowerCase()}:`)) {
        return true;
      }
    }
    return false;
  }

  async resolveVodStreams(params: {
    ptTitle?: string | null;
    title?: string | null;
    originalTitle?: string | null;
    mediaType: MediaType;
    season?: number | null;
    episode?: number | null;
    signal?: AbortSignal;
  }): Promise<Array<{ m3u8Url: string; posterUrl: string | null; langCode: 'pt-br' }>> {
    const session = await this.getSession(false, params.signal);
    if (!session || !session.searchServer) return [];

    const queries = Array.from(
      new Set(
        [params.ptTitle, params.title, params.originalTitle]
          .map((t) => (t || '').trim())
          .filter((t) => t.length >= 2)
      )
    );
    if (queries.length === 0) return [];

    const targetType = params.mediaType === 'tv' ? 'series' : 'movie';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const onAbort = () => controller.abort();
    params.signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const searchRes = await fetch(
        `${session.searchServer}/v1/search?q=${encodeURIComponent(queries[0])}&limit=12`,
        {
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${session.sessionToken}`,
            'User-Agent': DESKTOP_CHROME_UA,
            Accept: 'application/json',
          },
        }
      );
      if (!searchRes.ok) return [];
      const searchJson = (await searchRes.json().catch(() => null)) as {
        data?: PlutoSearchItem[];
      } | null;

      const items = (searchJson?.data || []).filter(
        (it) =>
          it?.id &&
          it.type === targetType &&
          this.matchesPlutoTitle(it.name, queries)
      );
      if (items.length === 0) return [];

      const out: Array<{ m3u8Url: string; posterUrl: string | null; langCode: 'pt-br' }> = [];
      const picked = items[0];

      if (targetType === 'movie') {
        if (picked.slug) {
          const slugRes = await fetch(
            `${session.vodServer}/v4/vod/slugs/${encodeURIComponent(picked.slug)}`,
            {
              signal: controller.signal,
              headers: {
                Authorization: `Bearer ${session.sessionToken}`,
                'User-Agent': DESKTOP_CHROME_UA,
                Accept: 'application/json',
              },
            }
          ).catch(() => null);
          const slugJson = (await slugRes?.json().catch(() => null)) as {
            _id?: string;
            featuredImage?: { path?: string };
          } | null;
          const episodeId = slugJson?._id || picked.id!;
          out.push({
            m3u8Url: this.buildVodMasterM3u8Url(session, episodeId),
            posterUrl: slugJson?.featuredImage?.path || null,
            langCode: 'pt-br',
          });
          return out;
        }
        out.push({
          m3u8Url: this.buildVodMasterM3u8Url(session, picked.id!),
          posterUrl: null,
          langCode: 'pt-br',
        });
        return out;
      }

      const targetSeason = params.season ?? 1;
      const targetEpisode = params.episode ?? 1;

      for (const candidateSeries of items.slice(0, 3)) {
        const sRes = await fetch(
          `${session.vodServer}/v4/vod/series/${encodeURIComponent(candidateSeries.id!)}/seasons?offset=100&page=1`,
          {
            signal: controller.signal,
            headers: {
              Authorization: `Bearer ${session.sessionToken}`,
              'User-Agent': DESKTOP_CHROME_UA,
              Accept: 'application/json',
            },
          }
        ).catch(() => null);
        if (!sRes?.ok) continue;

        const sJson = (await sRes.json().catch(() => null)) as {
          featuredImage?: { path?: string };
          seasons?: PlutoSeason[];
        } | null;
        const seasons = sJson?.seasons || [];
        let foundEp: PlutoEpisode | undefined;
        for (const s of seasons) {
          if (typeof s.number === 'number' && s.number !== targetSeason && seasons.length > 1) {
            continue;
          }
          foundEp = (s.episodes || []).find((ep) => ep.number === targetEpisode);
          if (foundEp?._id) break;
        }
        if (!foundEp?._id) {
          const allEps = seasons.flatMap((s) => s.episodes || []);
          foundEp = allEps.find(
            (ep) =>
              ep.number === targetEpisode &&
              (typeof ep.season !== 'number' || ep.season === targetSeason)
          );
        }
        if (foundEp?._id) {
          out.push({
            m3u8Url: this.buildVodMasterM3u8Url(session, foundEp._id),
            posterUrl: sJson?.featuredImage?.path || null,
            langCode: 'pt-br',
          });
          break;
        }
      }

      return out;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
      params.signal?.removeEventListener('abort', onAbort);
    }
  }

  async getLiveBrazilChannelGroups(forceRefresh = false): Promise<DirectChannelGroup[]> {
    if (!forceRefresh && this.liveGroupsCache && this.liveGroupsCache.expiresAt > Date.now()) {
      return this.liveGroupsCache.groups;
    }

    const session = await this.getSession(forceRefresh);
    if (!session || !session.channelsServer) return [];

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);

    try {
      const res = await fetch(`${session.channelsServer}/v2/guide/channels?limit=250`, {
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${session.sessionToken}`,
          'User-Agent': DESKTOP_CHROME_UA,
          Accept: 'application/json',
        },
      });
      if (!res.ok) return [];
      const payload = (await res.json().catch(() => null)) as {
        data?: Array<{
          id?: string;
          name?: string;
          category?: string;
          colorLogoPNG?: { path?: string };
          solidLogoPNG?: { path?: string };
          logo?: { path?: string };
        }>;
      } | null;

      const groups: DirectChannelGroup[] = [];
      for (const ch of payload?.data || []) {
        if (!ch?.id || !ch?.name) continue;
        const displayName = cleanDirectChannelDisplayName(ch.name);
        const matchKey = normalizeChannelMatchKey(displayName);
        if (!matchKey || matchKey.length < 2) continue;

        const streamUrl = this.buildChannelMasterM3u8Url(session, ch.id);
        const logoUrl = ch.colorLogoPNG?.path || ch.solidLogoPNG?.path || ch.logo?.path;
        const groupTitle = ch.category || 'Pluto TV Brasil';

        groups.push({
          id: `direct_ch_${matchKey}`,
          matchKey,
          matchKeys: buildChannelMatchKeys(displayName),
          name: displayName,
          category: mapIptvGroupToChannelCategory(groupTitle, displayName),
          logoUrl: logoUrl && /^https?:\/\//i.test(logoUrl) ? logoUrl : undefined,
          groupTitle,
          candidates: [
            {
              url: streamUrl,
              qualityScore: 165,
              isHttps: true,
            },
          ],
        });
      }

      this.liveGroupsCache = {
        expiresAt: Date.now() + 15 * 60_000,
        groups,
      };
      return groups;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }
}

export const PlutoTvService = new PlutoTvServiceImpl();
