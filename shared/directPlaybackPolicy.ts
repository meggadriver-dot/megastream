import type { StreamKind } from './types.ts';

export const PROBE_CLIENT_ORIGIN = 'https://megastream-client.invalid';

export function isDirectHttpStreamUrl(url?: string | null): boolean {
  return /^https?:\/\//i.test((url || '').trim());
}

export function parseCorsAllowsArbitraryOrigin(
  headerValue: string | null | undefined,
  probedOrigin: string = PROBE_CLIENT_ORIGIN
): boolean {
  const raw = (headerValue || '').trim();
  if (!raw) return false;
  if (raw === '*') return true;

  const target = probedOrigin.trim().toLowerCase();
  const entries = raw
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  return entries.includes('*') || entries.includes(target);
}

export function evaluateDirectClientEligibility(params: {
  url: string;
  streamKind: StreamKind;
  sendReferer: boolean;
  corsAllowed: boolean;
}): boolean {
  const cleanUrl = (params.url || '').trim();
  if (!/^https:\/\//i.test(cleanUrl)) {
    return false;
  }
  if (params.streamKind === 'iframe' || params.sendReferer) {
    return false;
  }
  if (params.streamKind === 'video') {
    return true;
  }
  return Boolean(params.corsAllowed);
}
