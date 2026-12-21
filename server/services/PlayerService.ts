import {
  detectStreamKind,
  extractPlayerBranding,
  normalizeTmdbId,
  resolveHydratedSourceMode,
  resolveSandboxPolicy,
} from '../../shared/playerUrl.ts';
import { toIsoTimestamp } from '../../shared/siteConfigUtils.ts';
import { isStreamBetterHost } from '../../shared/streamBetterUtils.ts';
import { mergeAndDisambiguateSubtitles } from '../../shared/subtitleUtils.ts';
import type { EmbedPlayResponse, MediaType, PlayerConfig } from '../../shared/types.ts';
import { playerConfigStore } from '../config/playerConfig.ts';
import { repositoryStore } from '../repositories/interfaces.ts';
import { FirestoreRestService } from './FirestoreRestService.ts';
import { FreeApiProService } from './FreeApiProService.ts';
import { MegaEmbedService } from './MegaEmbedService.ts';
import { SiteConfigService } from './SiteConfigService.ts';
import { StreamResolverService } from './StreamResolverService.ts';
import { TMDBService } from './TMDBService.ts';

class PlayerServiceImpl {
  private lastHydratedAt = 0;
  private readonly hydrationTtlMs = 2_500;
  private hydrationPromise: Promise<void> | null = null;

  async ensureHydrated(force = false): Promise<void> {
    if (!force && Date.now() - this.lastHydratedAt < this.hydrationTtlMs) {
      return;
    }
    if (!force && this.hydrationPromise) {
      return this.hydrationPromise;
    }

    const run = (async () => {
      const remote = await FirestoreRestService.getDocument<{
        sourceMode?: string;
        defaultDomain?: string;
        fallbackDomain?: string;
        autoFallback?: boolean;
        defaultPlayer?: string;
        defaultColorHex?: string;
        myembedBaseUrl?: string;
        antiAdSandbox?: boolean;
        preferImdbForMovies?: boolean;
        watchaflixBaseUrl?: string;
        watchaflixLang?: string;
        customEmbedMovieTemplate?: string;
        customEmbedTvTemplate?: string;
        customSources?: PlayerConfig['customSources'];
        embedTimeoutSeconds?: number;
        defaultAspectMode?: string;
        autoEnableSubtitles?: boolean;
        defaultSubtitleSize?: string;
        defaultSubtitleColor?: string;
        defaultSubtitleBg?: string;
        allowTvCast?: boolean;
        allowPipMode?: boolean;
        allowTheaterMode?: boolean;
        watermarkEnabled?: boolean;
        watermarkText?: string;
        watermarkLogoUrl?: string;
        watermarkPosition?: string;
        watermarkOpacity?: number;
        watermarkSize?: string;
        autoNextEpisode?: boolean;
        autoNextCountdownSeconds?: number;
        updatedAt?: unknown;
      }>('playerSettings/global');

      if (remote) {
        const local = playerConfigStore.getConfig();
        const localTs = Date.parse(local.updatedAt || '') || 0;
        const remoteIso = toIsoTimestamp(remote.updatedAt, '');
        const remoteTs = remoteIso ? Date.parse(remoteIso) : 0;
        const isLocalDefault = local.updatedAt === '2026-01-01T00:00:00.000Z';
        const changedRemote = remoteIso && remoteIso !== local.updatedAt;

        if (isLocalDefault || localTs === 0 || (changedRemote && remoteTs >= localTs)) {
          const resolvedMode = resolveHydratedSourceMode({
            remoteSourceMode: remote.sourceMode,
            remoteAntiAdSandbox: remote.antiAdSandbox,
            remoteHasPrincipalFields: typeof remote.defaultAspectMode === 'string',
            fallback: local.sourceMode,
          });
          playerConfigStore.updateConfig(
            {
              sourceMode: resolvedMode,
              defaultDomain: remote.defaultDomain as PlayerConfig['defaultDomain'],
              fallbackDomain: remote.fallbackDomain as PlayerConfig['fallbackDomain'],
              autoFallback: remote.autoFallback,
              defaultPlayer: remote.defaultPlayer as PlayerConfig['defaultPlayer'],
              defaultColorHex: remote.defaultColorHex,
              myembedBaseUrl: remote.myembedBaseUrl,
              antiAdSandbox: remote.antiAdSandbox,
              preferImdbForMovies: remote.preferImdbForMovies,
              watchaflixBaseUrl: remote.watchaflixBaseUrl,
              watchaflixLang: remote.watchaflixLang as PlayerConfig['watchaflixLang'],
              customEmbedMovieTemplate: remote.customEmbedMovieTemplate,
              customEmbedTvTemplate: remote.customEmbedTvTemplate,
              customSources: remote.customSources,
              embedTimeoutSeconds: remote.embedTimeoutSeconds,
              defaultAspectMode: remote.defaultAspectMode as PlayerConfig['defaultAspectMode'],
              autoEnableSubtitles: remote.autoEnableSubtitles,
              defaultSubtitleSize: remote.defaultSubtitleSize as PlayerConfig['defaultSubtitleSize'],
              defaultSubtitleColor: remote.defaultSubtitleColor as PlayerConfig['defaultSubtitleColor'],
              defaultSubtitleBg: remote.defaultSubtitleBg as PlayerConfig['defaultSubtitleBg'],
              allowTvCast: remote.allowTvCast,
              allowPipMode: remote.allowPipMode,
              allowTheaterMode: remote.allowTheaterMode,
              watermarkEnabled: remote.watermarkEnabled,
              watermarkText: remote.watermarkText,
              watermarkLogoUrl: remote.watermarkLogoUrl,
              watermarkPosition: remote.watermarkPosition as PlayerConfig['watermarkPosition'],
              watermarkOpacity: remote.watermarkOpacity,
              watermarkSize: remote.watermarkSize as PlayerConfig['watermarkSize'],
              autoNextEpisode: remote.autoNextEpisode,
              autoNextCountdownSeconds: remote.autoNextCountdownSeconds,
              updatedAt: remoteIso || undefined,
            },
            true
          );
          StreamResolverService.clearCache();
        }
      }

      this.lastHydratedAt = Date.now();
    })().finally(() => {
      if (this.hydrationPromise === run) {
        this.hydrationPromise = null;
      }
    });

    this.hydrationPromise = run;
    return run;
  }

  getConfig(): PlayerConfig {
    return playerConfigStore.getConfig();
  }

  async getConfigAsync(force = false): Promise<PlayerConfig> {
    await this.ensureHydrated(force);
    return playerConfigStore.getConfig();
  }

  updateConfig(partial: Partial<PlayerConfig>): PlayerConfig {
    const updated = playerConfigStore.updateConfig(partial);
    this.lastHydratedAt = Date.now();
    StreamResolverService.clearCache();
    repositoryStore.addLog({
      level: 'info',
      service: 'PlayerService',
      message: `Configuração do player atualizada: modo=${updated.sourceMode}, proporção=${updated.defaultAspectMode}, autoLegenda=${updated.autoEnableSubtitles}, autoPróximo=${updated.autoNextEpisode}, cor=#${updated.defaultColorHex}.`,
    });
    return updated;
  }

  async resolveStreamAsync(params: {
    tmdbId: string | number;
    mediaType: MediaType;
    domain?: string | null;
    player?: string | null;
    colorHex?: string | null;
    seasonNumber?: number;
    episodeNumber?: number;
    bypassCache?: boolean;
  }): Promise<EmbedPlayResponse> {
    await Promise.all([this.ensureHydrated(), SiteConfigService.ensureHydrated()]);
    const cfg = playerConfigStore.getConfig();
    const numericId = normalizeTmdbId(params.tmdbId);

    const titleYearPromise = numericId
      ? TMDBService.getEnglishTitleAndYear(numericId, params.mediaType).catch(() => null)
      : Promise.resolve(null);

    const imdbPromise = numericId
      ? TMDBService.getExternalImdbId(numericId, params.mediaType)
          .then(async (tmdbImdb) => {
            if (tmdbImdb) return tmdbImdb;
            const info = await titleYearPromise;
            if (!info?.title && !info?.originalTitle && !info?.ptTitle) return null;
            const match = await FreeApiProService.lookupBestMatch({
              title: info?.title,
              ptTitle: info?.ptTitle,
              originalTitle: info?.originalTitle,
              releaseYear: info?.releaseYear,
              mediaType: params.mediaType,
            }).catch(() => null);
            return match?.imdbId ?? null;
          })
          .catch(() => null)
      : Promise.resolve(null);

    const customMatch =
      numericId && numericId > 0
        ? SiteConfigService.getCustomMatch(numericId, params.mediaType)
        : null;

    const playableStreamPromise = numericId
      ? StreamResolverService.resolvePlayableStreams({
          tmdbId: numericId,
          imdbIdPromise: imdbPromise,
          titleYearPromise,
          mediaType: params.mediaType,
          seasonNumber: params.seasonNumber,
          episodeNumber: params.episodeNumber,
          preferredLang: cfg.watchaflixLang,
          playerConfig: cfg,
          customStreamUrl: customMatch?.customStreamUrl,
          bypassCache: params.bypassCache,
        })
      : Promise.resolve({
          audioOptions: [],
          extraSubtitles: [],
          posterUrl: null,
          cloudflareOnly: false,
        });

    const [imdbId, playableStreams, titleYear] = await Promise.all([
      imdbPromise,
      playableStreamPromise,
      titleYearPromise,
    ]);

    const openSubtitles = await StreamResolverService.resolveSubtitles({
      tmdbId: numericId ?? undefined,
      imdbId,
      mediaType: params.mediaType,
      seasonNumber: params.seasonNumber,
      episodeNumber: params.episodeNumber,
      title: titleYear?.title,
      ptTitle: titleYear?.ptTitle,
      originalTitle: titleYear?.originalTitle,
      releaseYear: titleYear?.releaseYear,
    }).catch(() => []);

    const subtitles = mergeAndDisambiguateSubtitles(
      [...(playableStreams.extraSubtitles || []), ...openSubtitles],
      30
    );

    const basePayload = this.resolveStream({ ...params, imdbId });

    const audioOptions = [...playableStreams.audioOptions];
    if (audioOptions.length === 0 && numericId && numericId > 0) {
      const embedPayload = MegaEmbedService.getEmbedPayload({ ...params, imdbId, tmdbId: numericId });
      const vidsrcToFallback =
        params.mediaType === 'tv'
          ? `https://vidsrc.to/embed/tv/${numericId}/${params.seasonNumber ?? 1}/${params.episodeNumber ?? 1}`
          : `https://vidsrc.to/embed/movie/${numericId}`;
      const cinesrcFallback =
        params.mediaType === 'tv'
          ? `https://cinesrc.st/embed/tv/${numericId}/${params.seasonNumber ?? 1}/${params.episodeNumber ?? 1}`
          : `https://cinesrc.st/embed/movie/${numericId}`;

      if (embedPayload.embedUrl) {
        audioOptions.push({
          id: `embed_fb_${numericId}`,
          label: 'Português / Original (Servidor Principal)',
          lang: 'pt-br',
          streamUrl: embedPayload.embedUrl,
          streamKind: embedPayload.streamKind ?? 'iframe',
          languageLabel: 'Português / Original (Servidor Principal)',
          backupStreams: [
            { streamUrl: vidsrcToFallback, streamKind: 'iframe' },
            { streamUrl: cinesrcFallback, streamKind: 'iframe' },
          ],
          isCustomSource: false,
        });
      } else {
        audioOptions.push({
          id: `embed_vidsrc_${numericId}`,
          label: 'Servidor Principal (Embed HD)',
          lang: 'pt-br',
          streamUrl: vidsrcToFallback,
          streamKind: 'iframe',
          languageLabel: 'Servidor Principal (Embed HD)',
          backupStreams: [{ streamUrl: cinesrcFallback, streamKind: 'iframe' }],
          isCustomSource: false,
        });
      }
    }

    if (audioOptions.length > 0) {
      const primary = audioOptions[0];
      let isSbIframe = false;
      if (primary.streamKind === 'iframe' && primary.streamUrl) {
        try {
          isSbIframe = isStreamBetterHost(new URL(primary.streamUrl).hostname);
        } catch {
          isSbIframe = false;
        }
      }
      return {
        ...basePayload,
        embedUrl: primary.streamUrl,
        streamKind: primary.streamKind,
        sandboxPolicy: isSbIframe
          ? 'none'
          : resolveSandboxPolicy({
              streamKind: primary.streamKind,
              antiAdSandbox: cfg.antiAdSandbox,
            }),
        referrerPolicy: isSbIframe ? 'strict-origin' : basePayload.referrerPolicy,
        audioOptions,
        subtitles,
        posterUrl: playableStreams.posterUrl,
        streamUnavailableReason: null,
      };
    }

    return {
      ...basePayload,
      embedUrl: '',
      streamKind: 'video',
      sandboxPolicy: 'none',
      audioOptions: [],
      subtitles,
      posterUrl: playableStreams.posterUrl,
      streamUnavailableReason: playableStreams.cloudflareOnly
        ? 'Este título exige verificação externa (Cloudflare) nas fontes públicas e está bloqueado para reprodução sem anúncios. Você pode vincular um link direto (.m3u8/.mp4) no Painel Adm > Catálogo.'
        : 'Este título ainda não possui uma fonte de vídeo limpa disponível nas APIs públicas. Você pode vincular um link direto (.m3u8/.mp4) no Painel Adm > Catálogo.',
    };
  }

  resolveStream(params: {
    tmdbId: string | number;
    imdbId?: string | null;
    mediaType: MediaType;
    domain?: string | null;
    player?: string | null;
    colorHex?: string | null;
    seasonNumber?: number;
    episodeNumber?: number;
  }): EmbedPlayResponse {
    const numericId = Number(params.tmdbId);
    const customMatch =
      Number.isInteger(numericId) && numericId > 0
        ? SiteConfigService.getCustomMatch(numericId, params.mediaType)
        : null;

    if (customMatch?.customStreamUrl) {
      const cfg = playerConfigStore.getConfig();
      const streamKind = detectStreamKind(customMatch.customStreamUrl);
      const sandboxPolicy = resolveSandboxPolicy({
        streamKind,
        antiAdSandbox: cfg.antiAdSandbox,
      });
      repositoryStore.incrementPlaybackCounter();
      return {
        tmdbId: numericId,
        mediaType: params.mediaType,
        embedUrl: customMatch.customStreamUrl,
        domain: cfg.defaultDomain,
        player: cfg.defaultPlayer,
        colorHex: cfg.defaultColorHex,
        streamKind,
        sandboxPolicy,
        referrerPolicy: 'strict-origin',
        seasonNumber: params.mediaType === 'tv' ? params.seasonNumber ?? 1 : undefined,
        episodeNumber: params.mediaType === 'tv' ? params.episodeNumber ?? 1 : undefined,
        branding: extractPlayerBranding(cfg),
      };
    }

    const result = MegaEmbedService.getEmbedPayload(params);
    repositoryStore.incrementPlaybackCounter();
    return result;
  }
}

export const PlayerService = new PlayerServiceImpl();

