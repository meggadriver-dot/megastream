import type { PlayerAudioOption, StreamKind } from './types.ts';

export interface FailoverCandidateResult {
  kind: 'backup' | 'audio';
  targetOptionId: string;
  streamUrl: string;
  streamKind: StreamKind;
  languageLabel: string;
  switchedLanguage: boolean;
}

export function pickNextPlayableCandidate(params: {
  activeOptionId: string;
  activeStreamUrl: string;
  audioOptions: readonly PlayerAudioOption[];
  failedAudioIds: ReadonlySet<string>;
  failedStreamUrls: ReadonlySet<string>;
}): FailoverCandidateResult | null {
  const {
    activeOptionId,
    activeStreamUrl,
    audioOptions,
    failedAudioIds,
    failedStreamUrls,
  } = params;

  const isFailedUrl = (url?: string | null): boolean =>
    !url || url === activeStreamUrl || failedStreamUrls.has(url);

  const activeOption = audioOptions.find((opt) => opt.id === activeOptionId);
  if (activeOption) {
    const sameLangBackups = Array.isArray(activeOption.backupStreams)
      ? activeOption.backupStreams
      : [];
    const nextBackup = sameLangBackups.find((b) => !isFailedUrl(b.streamUrl));
    if (nextBackup) {
      return {
        kind: 'backup',
        targetOptionId: activeOption.id,
        streamUrl: nextBackup.streamUrl,
        streamKind: nextBackup.streamKind,
        languageLabel: activeOption.languageLabel || activeOption.label,
        switchedLanguage: false,
      };
    }
  }

  for (const opt of audioOptions) {
    if (opt.id === activeOptionId || failedAudioIds.has(opt.id)) continue;

    if (!isFailedUrl(opt.streamUrl)) {
      return {
        kind: 'audio',
        targetOptionId: opt.id,
        streamUrl: opt.streamUrl,
        streamKind: opt.streamKind,
        languageLabel: opt.languageLabel || opt.label,
        switchedLanguage: true,
      };
    }

    const optBackup = (opt.backupStreams || []).find((b) => !isFailedUrl(b.streamUrl));
    if (optBackup) {
      return {
        kind: 'audio',
        targetOptionId: opt.id,
        streamUrl: optBackup.streamUrl,
        streamKind: optBackup.streamKind,
        languageLabel: opt.languageLabel || opt.label,
        switchedLanguage: true,
      };
    }
  }

  return null;
}

export function hasNextPlayableCandidate(params: {
  activeOptionId: string;
  activeStreamUrl: string;
  audioOptions: readonly PlayerAudioOption[];
  failedAudioIds: ReadonlySet<string>;
  failedStreamUrls: ReadonlySet<string>;
}): boolean {
  return pickNextPlayableCandidate(params) !== null;
}

export function shouldAutoRetryMutedOnPlayError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = 'name' in err && typeof err.name === 'string' ? err.name : '';
  const message =
    'message' in err && typeof err.message === 'string' ? err.message.toLowerCase() : '';

  if (name === 'NotAllowedError') return true;
  if (
    message.includes("user didn't interact") ||
    message.includes('autoplay') ||
    message.includes('not allowed')
  ) {
    return true;
  }
  return false;
}

const PERMANENT_HTTP_ERROR_CODES = new Set([401, 403, 404, 410, 451]);
const FAST_FAILOVER_NETWORK_DETAILS = new Set([
  'manifestLoadError',
  'manifestLoadTimeOut',
  'levelLoadError',
  'levelLoadTimeOut',
  'fragLoadError',
  'fragLoadTimeOut',
  'audioTrackLoadError',
  'audioTrackLoadTimeOut',
]);

export function shouldFailFastOnHlsError(params: {
  fatal?: boolean;
  errorType?: string;
  errorDetails?: string;
  httpStatus?: number;
  activeStreamUrl?: string;
}): boolean {
  if (!params.fatal) return false;
  if (typeof params.httpStatus === 'number' && PERMANENT_HTTP_ERROR_CODES.has(params.httpStatus)) {
    return true;
  }

  const isExternalDirect = /^https?:\/\//i.test((params.activeStreamUrl || '').trim());
  if (!isExternalDirect) {
    return false;
  }

  const isCorsOrDropStatus = !params.httpStatus || params.httpStatus === 0;
  if (
    isCorsOrDropStatus &&
    params.errorType === 'networkError' &&
    (!params.errorDetails || FAST_FAILOVER_NETWORK_DETAILS.has(params.errorDetails))
  ) {
    return true;
  }

  return false;
}

export function canAttemptStreamRefresh(params: {
  refreshAttempts: number;
  lastRefreshAt: number;
  now: number;
  maxAttempts?: number;
  cooldownMs?: number;
}): boolean {
  const maxAttempts = params.maxAttempts ?? 3;
  const cooldownMs = params.cooldownMs ?? 3500;
  if (params.refreshAttempts >= maxAttempts) return false;
  if (params.lastRefreshAt > 0 && params.now - params.lastRefreshAt < cooldownMs) {
    return false;
  }
  return true;
}

