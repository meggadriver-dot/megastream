const ALLOWED_VERCEL_ROOT_ROUTES: Readonly<Record<string, string>> = {
  'well-known/oauth-protected-resource': '/.well-known/oauth-protected-resource',
  'well-known/oauth-protected-resource/api/mcp': '/.well-known/oauth-protected-resource/api/mcp',
  'well-known/oauth-authorization-server': '/.well-known/oauth-authorization-server',
  'well-known/oauth-authorization-server/api/mcp': '/.well-known/oauth-authorization-server/api/mcp',
  'well-known/openid-configuration': '/.well-known/openid-configuration',
  'well-known/openid-configuration/api/mcp': '/.well-known/openid-configuration/api/mcp',
  'oauth/register': '/oauth/register',
  'oauth/token': '/oauth/token',
  'oauth/revoke': '/oauth/revoke',
};

/**
 * Normalizes incoming Vercel serverless URLs when requests are rewritten to
 * `/api/index?__path=$1` or allowlisted OAuth/discovery routes via `__root=...`,
 * preserving all other query parameters.
 */
export function normalizeVercelApiUrl(rawUrl: string): string {
  const input = rawUrl && rawUrl.trim().length > 0 ? rawUrl : '/api';
  const url = new URL(input, 'http://localhost');
  const rootOverride = url.searchParams.get('__root');
  const pathOverride = url.searchParams.get('__path');

  if (rootOverride !== null) {
    url.searchParams.delete('__root');
    const cleanRoot = rootOverride.replace(/^\/+/, '').replace(/\/+$/, '').toLowerCase();
    const mapped = ALLOWED_VERCEL_ROOT_ROUTES[cleanRoot];
    url.pathname = mapped ?? '/api';
  } else if (pathOverride !== null) {
    url.searchParams.delete('__path');
    const cleanSubpath = pathOverride.replace(/^\/+/, '');
    url.pathname = cleanSubpath ? `/api/${cleanSubpath}` : '/api';
  } else if (url.pathname === '/api/index') {
    url.pathname = '/api';
  }

  const qs = url.searchParams.toString();
  return qs ? `${url.pathname}?${qs}` : url.pathname;
}
