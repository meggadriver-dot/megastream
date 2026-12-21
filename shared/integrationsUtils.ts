import type {
  FtpConnectionConfig,
  FtpProtocol,
  IntegrationConnectionsConfig,
  McpAuthMode,
  McpOAuthConfig,
  McpOAuthScope,
  McpServerConfig,
} from './types.ts';

export const AVAILABLE_MCP_ROOTS = ['src', 'shared', 'server', 'public'] as const;

export const SUPPORTED_MCP_OAUTH_SCOPES: readonly McpOAuthScope[] = [
  'mcp:read',
  'mcp:write',
  'mcp:delete',
] as const;

export const DEFAULT_OAUTH_REDIRECT_HOSTS: readonly string[] = [
  'chatgpt.com',
  'openai.com',
  'claude.ai',
  'claude.com',
  'anthropic.com',
  'gemini.google.com',
  'aistudio.google.com',
  'cursor.sh',
  'cursor.com',
  'vscode.dev',
  'insiders.vscode.dev',
  'github.dev',
  'windsurf.com',
  'codeium.com',
  'raycast.com',
  'perplexity.ai',
  'poe.com',
  'manus.im',
  'replit.com',
  'smithery.ai',
  'glama.ai',
  'zapier.com',
  'make.com',
  'n8n.cloud',
  'pipedream.com',
  'mcp.run',
  'localhost',
  '127.0.0.1',
] as const;

export const ALLOWED_ROOT_CONFIG_FILES = [
  'index.html',
  'package.json',
  'README.md',
  'tsconfig.json',
  'vite.config.ts',
  'eslint.config.mjs',
  '.env.example',
] as const;

export const MCP_READONLY_ROOT_FILES = ['.env.example'] as const;

export const BLOCKED_DIR_SEGMENTS = new Set([
  'node_modules',
  '.git',
  '.playwright-cli',
  '.aistudio',
  'dist',
]);

export const DEFAULT_OAUTH_CONFIG: McpOAuthConfig = {
  enabled: true,
  allowDynamicRegistration: true,
  requirePkce: true,
  accessTokenTtlMinutes: 60,
  allowedRedirectHosts: [...DEFAULT_OAUTH_REDIRECT_HOSTS],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

export const DEFAULT_MCP_CONFIG: McpServerConfig = {
  enabled: false,
  authMode: 'both',
  oauth: { ...DEFAULT_OAUTH_CONFIG, allowedRedirectHosts: [...DEFAULT_OAUTH_REDIRECT_HOSTS] },
  allowFileRead: true,
  allowFileWrite: false,
  allowFileDelete: false,
  allowDirectoryList: true,
  allowedRoots: ['src', 'shared', 'server', 'public'],
  maxFileSizeKb: 512,
  updatedAt: '2026-01-01T00:00:00.000Z',
};

export const DEFAULT_FTP_CONFIG: FtpConnectionConfig = {
  enabled: false,
  protocol: 'ftps',
  host: '',
  port: 21,
  username: '',
  remotePath: '/public_html',
  passive: true,
  rejectUnauthorized: true,
  updatedAt: '2026-01-01T00:00:00.000Z',
};

export const DEFAULT_CONNECTIONS_CONFIG: IntegrationConnectionsConfig = {
  mcp: { ...DEFAULT_MCP_CONFIG },
  ftp: { ...DEFAULT_FTP_CONFIG },
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function clampIntLocal(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function sanitizeAllowedRoots(input: unknown, fallback: readonly string[]): string[] {
  if (!Array.isArray(input)) return [...fallback];
  const valid = new Set<string>(AVAILABLE_MCP_ROOTS);
  const cleaned: string[] = [];
  for (const raw of input) {
    if (typeof raw !== 'string') continue;
    const item = raw.trim().toLowerCase();
    if (valid.has(item) && !cleaned.includes(item)) {
      cleaned.push(item);
    }
  }
  return cleaned.length > 0 ? cleaned.slice(0, 10) : [...fallback];
}

export function sanitizeFtpHost(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let host = raw.trim().toLowerCase();
  if (!host) return '';
  // Strip accidentally pasted ftp:// or ftps:// prefix and trailing path
  host = host.replace(/^(?:ftps?|https?|sftp):\/\//i, '');
  host = host.split('/')[0] ?? '';
  host = host.split(':')[0] ?? '';
  // Allow valid domain / IPv4 chars only
  if (!/^[a-z0-9.-]{1,253}$/.test(host)) return '';
  if (host.startsWith('.') || host.endsWith('.') || host.includes('..')) return '';
  return host;
}

export function sanitizeRemotePath(raw: unknown, fallback = '/'): string {
  if (typeof raw !== 'string') return fallback;
  const normalized = raw.replace(/\\/g, '/').replace(/\0/g, '').trim();
  if (!normalized) return fallback;
  const segments = normalized.split('/').filter(Boolean);
  for (const seg of segments) {
    if (seg === '.' || seg === '..') {
      return fallback;
    }
  }
  const joined = `/${segments.join('/')}`.slice(0, 300);
  return joined || '/';
}

export function sanitizeRelativeWorkspacePath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  if (raw.includes('\0')) return null;
  const trimmed = raw.replace(/\\/g, '/').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') || /^[a-zA-Z]:/.test(trimmed)) return null;

  const rawParts = trimmed.split('/');
  const parts: string[] = [];
  for (const part of rawParts) {
    if (!part || part === '.') continue;
    if (part === '..') return null;
    if (part.includes('\r') || part.includes('\n')) return null;
    parts.push(part);
  }
  if (parts.length === 0) return null;
  return parts.join('/').slice(0, 300);
}

export function isSensitiveWorkspacePath(relPath: string): boolean {
  const clean = relPath.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
  const segments = clean.split('/').filter(Boolean);
  if (segments.length === 0) return true;

  for (const seg of segments) {
    if (BLOCKED_DIR_SEGMENTS.has(seg)) return true;
  }

  const base = segments[segments.length - 1] ?? '';
  if (base === '.env' || (base.startsWith('.env.') && base !== '.env.example')) {
    return true;
  }
  if (
    base === '.megastream-store.json' ||
    base === 'firebase-applet-config.json' ||
    base === 'firestore.rules' ||
    base === 'draft_firestore.rules'
  ) {
    return true;
  }
  if (/\.(?:pem|key|p12|pfx|crt|cer|der)$/i.test(base)) {
    return true;
  }
  if (/service[-_]?account.*\.json$/i.test(base) || /secret/i.test(base)) {
    return true;
  }
  return false;
}

export function isWorkspacePathAllowed(
  rawPath: unknown,
  allowedRoots: readonly string[],
  mode: 'read' | 'write' | 'delete' | 'ftp_push' = 'read'
): { allowed: boolean; normalizedPath: string | null; reason?: string } {
  const normalized = sanitizeRelativeWorkspacePath(rawPath);
  if (!normalized) {
    return {
      allowed: false,
      normalizedPath: null,
      reason: 'Caminho relativo inválido ou fora do diretório do projeto.',
    };
  }

  const segments = normalized.split('/');
  const top = segments[0]?.toLowerCase() ?? '';

  // Allow pushing built dist/ files specifically for FTP deploy
  if (mode === 'ftp_push' && top === 'dist') {
    const base = segments[segments.length - 1]?.toLowerCase() ?? '';
    if (base.startsWith('.env') || /\.(?:pem|key|p12|pfx)$/i.test(base)) {
      return {
        allowed: false,
        normalizedPath: null,
        reason: 'Arquivo sensível bloqueado por segurança.',
      };
    }
    return { allowed: true, normalizedPath: normalized };
  }

  if (isSensitiveWorkspacePath(normalized)) {
    return {
      allowed: false,
      normalizedPath: null,
      reason: 'Arquivo ou pasta protegida por segurança (.env, credenciais, node_modules, etc.).',
    };
  }

  const allowedRootSet = new Set(allowedRoots.map((r) => r.toLowerCase()));
  if (segments.length === 1) {
    const fileLower = segments[0].toLowerCase();
    const isAllowedRootFile = ALLOWED_ROOT_CONFIG_FILES.some(
      (f) => f.toLowerCase() === fileLower
    );
    if (!isAllowedRootFile) {
      return {
        allowed: false,
        normalizedPath: null,
        reason: 'Este arquivo na raiz não está na lista permitida para acesso externo.',
      };
    }
    if (
      (mode === 'write' || mode === 'delete') &&
      MCP_READONLY_ROOT_FILES.some((f) => f.toLowerCase() === fileLower)
    ) {
      return {
        allowed: false,
        normalizedPath: null,
        reason: 'Este arquivo de referência é somente leitura.',
      };
    }
    if (mode === 'delete') {
      return {
        allowed: false,
        normalizedPath: null,
        reason: 'Arquivos principais da raiz não podem ser excluídos via MCP.',
      };
    }
    return { allowed: true, normalizedPath: normalized };
  }

  if (!allowedRootSet.has(top)) {
    return {
      allowed: false,
      normalizedPath: null,
      reason: `A pasta "${segments[0]}" não está habilitada nas raízes permitidas.`,
    };
  }

  return { allowed: true, normalizedPath: normalized };
}

export function isBlockedOutboundHost(hostOrIp: string): boolean {
  const clean = hostOrIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!clean) return true;

  if (
    clean === 'localhost' ||
    clean === 'localhost.localdomain' ||
    clean.endsWith('.local') ||
    clean.endsWith('.internal') ||
    clean === 'metadata.google.internal' ||
    clean === '::1' ||
    clean === '0:0:0:0:0:0:0:1' ||
    clean === '::' ||
    clean === '0.0.0.0'
  ) {
    return true;
  }

  // IPv4 private / loopback / link-local / CGNAT / multicast checks
  const ipv4Match = clean.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
  }

  // IPv6 mapped IPv4 (::ffff:127.0.0.1) or ULA / link-local
  if (clean.startsWith('::ffff:')) {
    const mapped = clean.slice('::ffff:'.length);
    return isBlockedOutboundHost(mapped);
  }
  if (clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('fe80:')) {
    return true;
  }

  return false;
}

export function sanitizeAllowedRedirectHosts(
  input: unknown,
  fallback: readonly string[] = DEFAULT_OAUTH_REDIRECT_HOSTS
): string[] {
  if (!Array.isArray(input)) return [...fallback];
  const cleaned: string[] = [];
  for (const raw of input) {
    if (typeof raw !== 'string') continue;
    let host = raw.trim().toLowerCase();
    host = host.replace(/^https?:\/\//i, '').split('/')[0] ?? '';
    host = host.replace(/:\d+$/, '').trim();
    if (!host) continue;
    if (host.startsWith('*.')) host = host.slice(2);
    if (!/^[a-z0-9.-]{1,253}$/.test(host)) continue;
    if (host.startsWith('.') || host.endsWith('.') || host.includes('..')) continue;
    if (!cleaned.includes(host)) cleaned.push(host);
    if (cleaned.length >= 30) break;
  }
  return cleaned.length > 0 ? cleaned : [...fallback];
}

export function isHostInRedirectAllowlist(hostname: string, allowlist: readonly string[]): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host) return false;
  for (const rawAllowed of allowlist) {
    const allowed = rawAllowed.trim().toLowerCase();
    if (!allowed) continue;
    if (host === allowed) return true;
    // Allow subdomains for non-loopback domains (e.g., api.claude.ai matches claude.ai)
    if (allowed !== 'localhost' && allowed !== '127.0.0.1' && host.endsWith(`.${allowed}`)) {
      return true;
    }
  }
  return false;
}

export function isValidOAuthRedirectUri(
  rawUri: unknown,
  allowedHosts: readonly string[] = DEFAULT_OAUTH_REDIRECT_HOSTS
): { valid: boolean; normalized?: string; hostname?: string; reason?: string } {
  if (typeof rawUri !== 'string') {
    return { valid: false, reason: 'URI de redirecionamento ausente.' };
  }
  const trimmed = rawUri.trim();
  if (!trimmed || trimmed.length > 600 || trimmed.includes('#') || trimmed.includes('*')) {
    return { valid: false, reason: 'URI de redirecionamento inválida (fragmentos ou curingas não são permitidos).' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Formato de URI de redirecionamento inválido.' };
  }

  const host = parsed.hostname.toLowerCase();
  const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLoopback)) {
    return { valid: false, reason: 'A URI de redirecionamento deve usar HTTPS (ou HTTP apenas em localhost/127.0.0.1).' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'Credenciais embutidas na URI não são permitidas.' };
  }

  const hostCheck = host === '[::1]' ? '127.0.0.1' : host;
  if (!isHostInRedirectAllowlist(hostCheck, allowedHosts)) {
    return {
      valid: false,
      reason: `Domínio de redirecionamento "${host}" não está na lista permitida (allowedRedirectHosts).`,
    };
  }

  return { valid: true, normalized: parsed.toString(), hostname: host };
}

export function normalizeOAuthScopes(
  rawScope: unknown,
  mcpCfg?: Pick<McpServerConfig, 'allowFileRead' | 'allowFileWrite' | 'allowFileDelete' | 'allowDirectoryList'>
): McpOAuthScope[] {
  const parts: string[] = [];
  if (Array.isArray(rawScope)) {
    for (const item of rawScope) {
      if (typeof item === 'string') parts.push(item.trim().toLowerCase());
    }
  } else if (typeof rawScope === 'string') {
    for (const item of rawScope.split(/[\s,]+/)) {
      if (item.trim()) parts.push(item.trim().toLowerCase());
    }
  }

  const requested = new Set<McpOAuthScope>();
  for (const p of parts) {
    if (p === 'mcp:read' || p === 'read') requested.add('mcp:read');
    if (p === 'mcp:write' || p === 'write') requested.add('mcp:write');
    if (p === 'mcp:delete' || p === 'delete') requested.add('mcp:delete');
    if (p === 'mcp:*' || p === 'all') {
      requested.add('mcp:read');
      requested.add('mcp:write');
      requested.add('mcp:delete');
    }
  }

  // If client did not request explicit scopes, grant least-privilege active scopes based on server toggles
  if (requested.size === 0) {
    requested.add('mcp:read');
    if (mcpCfg?.allowFileWrite) requested.add('mcp:write');
    if (mcpCfg?.allowFileDelete) requested.add('mcp:delete');
  }

  // Intersect with server-level enabled capabilities
  const allowed: McpOAuthScope[] = [];
  if (requested.has('mcp:read')) {
    allowed.push('mcp:read');
  }
  if (requested.has('mcp:write') && (!mcpCfg || mcpCfg.allowFileWrite)) {
    allowed.push('mcp:write');
  }
  if (requested.has('mcp:delete') && (!mcpCfg || mcpCfg.allowFileDelete)) {
    allowed.push('mcp:delete');
  }
  return allowed.length > 0 ? allowed : ['mcp:read'];
}

export function sanitizeOAuthConfig(
  input: Partial<McpOAuthConfig> | undefined,
  current: McpOAuthConfig = DEFAULT_OAUTH_CONFIG
): McpOAuthConfig {
  const src = input ?? {};
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : current.enabled,
    allowDynamicRegistration:
      typeof src.allowDynamicRegistration === 'boolean'
        ? src.allowDynamicRegistration
        : current.allowDynamicRegistration,
    requirePkce: typeof src.requirePkce === 'boolean' ? src.requirePkce : current.requirePkce,
    accessTokenTtlMinutes:
      src.accessTokenTtlMinutes !== undefined
        ? clampIntLocal(src.accessTokenTtlMinutes, 5, 1440, current.accessTokenTtlMinutes)
        : current.accessTokenTtlMinutes,
    allowedRedirectHosts:
      src.allowedRedirectHosts !== undefined
        ? sanitizeAllowedRedirectHosts(src.allowedRedirectHosts, current.allowedRedirectHosts)
        : [...current.allowedRedirectHosts],
    updatedAt: new Date().toISOString(),
  };
}

export function sanitizeMcpConfig(
  input: Partial<McpServerConfig> | undefined,
  current: McpServerConfig = DEFAULT_MCP_CONFIG
): McpServerConfig {
  const src = input ?? {};
  const authMode: McpAuthMode =
    src.authMode === 'oauth' || src.authMode === 'bearer' || src.authMode === 'both'
      ? src.authMode
      : current.authMode ?? 'both';
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : current.enabled,
    authMode,
    oauth: sanitizeOAuthConfig(src.oauth, current.oauth ?? DEFAULT_OAUTH_CONFIG),
    allowFileRead:
      typeof src.allowFileRead === 'boolean' ? src.allowFileRead : current.allowFileRead,
    allowFileWrite:
      typeof src.allowFileWrite === 'boolean' ? src.allowFileWrite : current.allowFileWrite,
    allowFileDelete:
      typeof src.allowFileDelete === 'boolean' ? src.allowFileDelete : current.allowFileDelete,
    allowDirectoryList:
      typeof src.allowDirectoryList === 'boolean'
        ? src.allowDirectoryList
        : current.allowDirectoryList,
    allowedRoots:
      src.allowedRoots !== undefined
        ? sanitizeAllowedRoots(src.allowedRoots, current.allowedRoots)
        : [...current.allowedRoots],
    maxFileSizeKb:
      src.maxFileSizeKb !== undefined
        ? clampIntLocal(src.maxFileSizeKb, 16, 2048, current.maxFileSizeKb)
        : current.maxFileSizeKb,
    updatedAt: new Date().toISOString(),
  };
}

export function sanitizeFtpConfig(
  input: Partial<FtpConnectionConfig> | undefined,
  current: FtpConnectionConfig = DEFAULT_FTP_CONFIG
): FtpConnectionConfig {
  const src = input ?? {};
  const protocol: FtpProtocol =
    src.protocol === 'ftp' || src.protocol === 'ftps' ? src.protocol : current.protocol;
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : current.enabled,
    protocol,
    host: src.host !== undefined ? sanitizeFtpHost(src.host) : current.host,
    port: src.port !== undefined ? clampIntLocal(src.port, 1, 65535, current.port) : current.port,
    username:
      typeof src.username === 'string'
        ? src.username.replace(/[\r\n\0]+/g, '').trim().slice(0, 120)
        : current.username,
    remotePath:
      src.remotePath !== undefined
        ? sanitizeRemotePath(src.remotePath, current.remotePath)
        : current.remotePath,
    passive: typeof src.passive === 'boolean' ? src.passive : current.passive,
    rejectUnauthorized:
      typeof src.rejectUnauthorized === 'boolean'
        ? src.rejectUnauthorized
        : current.rejectUnauthorized,
    updatedAt: new Date().toISOString(),
  };
}

export function sanitizeConnectionsConfig(
  input: Partial<IntegrationConnectionsConfig> | undefined,
  current: IntegrationConnectionsConfig = DEFAULT_CONNECTIONS_CONFIG
): IntegrationConnectionsConfig {
  const src = input ?? {};
  const now = new Date().toISOString();
  return {
    mcp: sanitizeMcpConfig(src.mcp, current.mcp),
    ftp: sanitizeFtpConfig(src.ftp, current.ftp),
    updatedAt: now,
  };
}

function encodeUtf8Base64(value: string): string {
  try {
    if (typeof btoa === 'function' && typeof TextEncoder === 'function') {
      const bytes = new TextEncoder().encode(value);
      let binary = '';
      for (const b of bytes) binary += String.fromCharCode(b);
      return btoa(binary);
    }
  } catch {
    // Fallback below
  }
  return Buffer.from(value, 'utf-8').toString('base64');
}

export function buildMcpClientSnippets(endpointUrl: string, tokenPlaceholder = 'SEU_TOKEN_MCP') {
  const cleanUrl = endpointUrl.trim() || 'http://localhost:3000/api/mcp';
  const cursorConfig = JSON.stringify(
    {
      mcpServers: {
        megastream: {
          url: cleanUrl,
          headers: {
            Authorization: `Bearer ${tokenPlaceholder}`,
          },
        },
      },
    },
    null,
    2
  );

  const claudeConfig = JSON.stringify(
    {
      mcpServers: {
        megastream: {
          command: 'npx',
          args: [
            '-y',
            'mcp-remote',
            cleanUrl,
            '--header',
            `Authorization: Bearer ${tokenPlaceholder}`,
          ],
        },
      },
    },
    null,
    2
  );

  const vscodeConfig = JSON.stringify(
    {
      servers: {
        megastream: {
          type: 'http',
          url: cleanUrl,
        },
      },
    },
    null,
    2
  );

  const windsurfConfig = JSON.stringify(
    {
      mcpServers: {
        megastream: {
          serverUrl: cleanUrl,
          headers: {
            Authorization: `Bearer ${tokenPlaceholder}`,
          },
        },
      },
    },
    null,
    2
  );

  // Safe OAuth-first deep links (never embed static Bearer tokens in deep-link URLs)
  const cursorOAuthJson = JSON.stringify({ url: cleanUrl });
  const cursorDeepLink = `cursor://anysphere.cursor-deeplink/mcp/install?name=megastream&config=${encodeURIComponent(
    encodeUtf8Base64(cursorOAuthJson)
  )}`;
  const vscodeOAuthJson = JSON.stringify({
    name: 'megastream',
    type: 'http',
    url: cleanUrl,
  });
  const vscodeDeepLink = `vscode:mcp/install?${encodeURIComponent(vscodeOAuthJson)}`;

  const curlCheck = `curl -X POST "${cleanUrl}" \\\n  -H "Content-Type: application/json" \\\n  -H "Authorization: Bearer ${tokenPlaceholder}" \\\n  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`;

  return {
    cursorConfig,
    claudeConfig,
    vscodeConfig,
    windsurfConfig,
    cursorDeepLink,
    vscodeDeepLink,
    curlCheck,
  };
}

export function maskTokenPreview(value: string | null | undefined): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 6)}••••${trimmed.slice(-4)}`;
}
