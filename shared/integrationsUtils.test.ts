import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMcpClientSnippets,
  isBlockedOutboundHost,
  isSensitiveWorkspacePath,
  isValidOAuthRedirectUri,
  isWorkspacePathAllowed,
  maskTokenPreview,
  normalizeOAuthScopes,
  sanitizeAllowedRedirectHosts,
  sanitizeFtpConfig,
  sanitizeFtpHost,
  sanitizeMcpConfig,
  sanitizeOAuthConfig,
  sanitizeRelativeWorkspacePath,
  sanitizeRemotePath,
} from './integrationsUtils';

test('sanitizeRelativeWorkspacePath blocks traversal, absolute paths, and null bytes', () => {
  assert.equal(sanitizeRelativeWorkspacePath('src/App.tsx'), 'src/App.tsx');
  assert.equal(sanitizeRelativeWorkspacePath('src\\pages\\HomePage.tsx'), 'src/pages/HomePage.tsx');
  assert.equal(sanitizeRelativeWorkspacePath('../etc/passwd'), null);
  assert.equal(sanitizeRelativeWorkspacePath('src/../../secret.txt'), null);
  assert.equal(sanitizeRelativeWorkspacePath('/etc/passwd'), null);
  assert.equal(sanitizeRelativeWorkspacePath('C:\\Windows\\System32'), null);
  assert.equal(sanitizeRelativeWorkspacePath('src/file\0.ts'), null);
  assert.equal(sanitizeRelativeWorkspacePath(''), null);
});

test('isSensitiveWorkspacePath protects env, keys, stores, and internal dirs', () => {
  assert.equal(isSensitiveWorkspacePath('.env'), true);
  assert.equal(isSensitiveWorkspacePath('.env.local'), true);
  assert.equal(isSensitiveWorkspacePath('.env.example'), false);
  assert.equal(isSensitiveWorkspacePath('node_modules/react/index.js'), true);
  assert.equal(isSensitiveWorkspacePath('.git/config'), true);
  assert.equal(isSensitiveWorkspacePath('certs/server.key'), true);
  assert.equal(isSensitiveWorkspacePath('config/service-account-prod.json'), true);
  assert.equal(isSensitiveWorkspacePath('firestore.rules'), true);
  assert.equal(isSensitiveWorkspacePath('src/App.tsx'), false);
});

test('isWorkspacePathAllowed enforces allowed roots and write/delete restrictions', () => {
  const roots = ['src', 'shared'];
  assert.equal(isWorkspacePathAllowed('src/App.tsx', roots, 'read').allowed, true);
  assert.equal(isWorkspacePathAllowed('src/App.tsx', roots, 'write').allowed, true);
  assert.equal(isWorkspacePathAllowed('server/app.ts', roots, 'read').allowed, false);
  assert.equal(isWorkspacePathAllowed('.env.example', roots, 'read').allowed, true);
  assert.equal(isWorkspacePathAllowed('.env.example', roots, 'write').allowed, false);
  assert.equal(isWorkspacePathAllowed('package.json', roots, 'delete').allowed, false);
  assert.equal(isWorkspacePathAllowed('dist/index.html', roots, 'read').allowed, false);
  assert.equal(isWorkspacePathAllowed('dist/index.html', roots, 'ftp_push').allowed, true);
});

test('isBlockedOutboundHost blocks loopback, metadata, and private RFC1918 addresses', () => {
  assert.equal(isBlockedOutboundHost('localhost'), true);
  assert.equal(isBlockedOutboundHost('127.0.0.1'), true);
  assert.equal(isBlockedOutboundHost('169.254.169.254'), true);
  assert.equal(isBlockedOutboundHost('10.0.0.5'), true);
  assert.equal(isBlockedOutboundHost('172.16.0.10'), true);
  assert.equal(isBlockedOutboundHost('192.168.1.25'), true);
  assert.equal(isBlockedOutboundHost('::1'), true);
  assert.equal(isBlockedOutboundHost('::ffff:127.0.0.1'), true);
  assert.equal(isBlockedOutboundHost('ftp.example.com'), false);
  assert.equal(isBlockedOutboundHost('203.0.113.42'), false);
});

test('sanitizeFtpHost and sanitizeRemotePath normalize input safely', () => {
  assert.equal(sanitizeFtpHost('ftp://FTP.Example.COM:21/public_html'), 'ftp.example.com');
  assert.equal(sanitizeFtpHost('ftps://files.mysite.dev/'), 'files.mysite.dev');
  assert.equal(sanitizeFtpHost('bad host name'), '');
  assert.equal(sanitizeRemotePath('public_html\\app'), '/public_html/app');
  assert.equal(sanitizeRemotePath('/../../etc', '/public_html'), '/public_html');
});

test('sanitizeMcpConfig and sanitizeFtpConfig clamp limits and defaults', () => {
  const mcp = sanitizeMcpConfig({
    enabled: true,
    authMode: 'oauth',
    allowedRoots: ['src', 'invalid', 'server'],
    maxFileSizeKb: 99999,
    oauth: {
      enabled: true,
      allowDynamicRegistration: true,
      requirePkce: true,
      accessTokenTtlMinutes: 99999,
      allowedRedirectHosts: ['chatgpt.com', 'https://CLAUDE.AI/callback'],
      updatedAt: '',
    },
  });
  assert.equal(mcp.enabled, true);
  assert.equal(mcp.authMode, 'oauth');
  assert.deepEqual(mcp.allowedRoots, ['src', 'server']);
  assert.equal(mcp.maxFileSizeKb, 2048);
  assert.equal(mcp.oauth.accessTokenTtlMinutes, 1440);
  assert.deepEqual(mcp.oauth.allowedRedirectHosts, ['chatgpt.com', 'claude.ai']);

  const ftp = sanitizeFtpConfig({
    enabled: true,
    protocol: 'ftps',
    host: 'ftp.example.com',
    port: 0,
    remotePath: 'app/web',
  });
  assert.equal(ftp.port, 1);
  assert.equal(ftp.remotePath, '/app/web');
  assert.equal(ftp.protocol, 'ftps');
});

test('isValidOAuthRedirectUri allows trusted HTTPS AI clients and loopback only', () => {
  assert.equal(isValidOAuthRedirectUri('https://chatgpt.com/connector_platform_oauth_redirect').valid, true);
  assert.equal(isValidOAuthRedirectUri('https://claude.ai/api/mcp/auth_callback').valid, true);
  assert.equal(isValidOAuthRedirectUri('http://127.0.0.1:6274/oauth/callback').valid, true);
  assert.equal(isValidOAuthRedirectUri('http://localhost:3334/cb').valid, true);
  assert.equal(isValidOAuthRedirectUri('http://chatgpt.com/callback').valid, false);
  assert.equal(isValidOAuthRedirectUri('https://evil.example.com/steal').valid, false);
  assert.equal(isValidOAuthRedirectUri('javascript:alert(1)').valid, false);
  assert.equal(isValidOAuthRedirectUri('https://claude.ai/cb#frag').valid, false);
  assert.equal(isValidOAuthRedirectUri('https://*.claude.ai/cb').valid, false);
  assert.equal(isValidOAuthRedirectUri('https://custom.myai.app/cb', ['myai.app']).valid, true);
});

test('normalizeOAuthScopes enforces least privilege with server permissions', () => {
  assert.deepEqual(
    normalizeOAuthScopes('mcp:read mcp:write mcp:delete', {
      allowFileRead: true,
      allowFileWrite: false,
      allowFileDelete: false,
      allowDirectoryList: true,
    }),
    ['mcp:read']
  );
  assert.deepEqual(
    normalizeOAuthScopes('mcp:read mcp:write', {
      allowFileRead: true,
      allowFileWrite: true,
      allowFileDelete: false,
      allowDirectoryList: true,
    }),
    ['mcp:read', 'mcp:write']
  );
  assert.deepEqual(
    normalizeOAuthScopes('', {
      allowFileRead: true,
      allowFileWrite: true,
      allowFileDelete: false,
      allowDirectoryList: true,
    }),
    ['mcp:read', 'mcp:write']
  );
  assert.deepEqual(sanitizeAllowedRedirectHosts(['https://foo.bar/x', '*.baz.dev']), [
    'foo.bar',
    'baz.dev',
  ]);
  assert.equal(sanitizeOAuthConfig({ accessTokenTtlMinutes: 1 }).accessTokenTtlMinutes, 5);
});

test('buildMcpClientSnippets and maskTokenPreview format cleanly', () => {
  const snippets = buildMcpClientSnippets('https://app.example.com/api/mcp', 'ms_mcp_secret_token');
  assert.match(snippets.cursorConfig, /https:\/\/app\.example\.com\/api\/mcp/);
  assert.match(snippets.claudeConfig, /mcp-remote/);
  assert.match(snippets.vscodeConfig, /"type": "http"/);
  assert.match(snippets.windsurfConfig, /serverUrl/);
  assert.match(snippets.cursorDeepLink, /^cursor:\/\/anysphere\.cursor-deeplink\/mcp\/install\?/);
  assert.match(snippets.vscodeDeepLink, /^vscode:mcp\/install\?/);
  assert.equal(snippets.cursorDeepLink.includes('ms_mcp_secret_token'), false);
  assert.equal(snippets.vscodeDeepLink.includes('ms_mcp_secret_token'), false);
  assert.match(snippets.curlCheck, /tools\/list/);
  assert.equal(maskTokenPreview('ms_mcp_1234567890abcd'), 'ms_mcp••••abcd');
  assert.equal(maskTokenPreview('short'), '••••••••');
  assert.equal(maskTokenPreview(''), '');
});

test('universal AI redirect host presets allow major AI platforms and stay within cap', () => {
  assert.equal(isValidOAuthRedirectUri('https://chat.openai.com/aip/plugin/oauth/callback').valid, true);
  assert.equal(isValidOAuthRedirectUri('https://windsurf.com/oauth/callback').valid, true);
  assert.equal(isValidOAuthRedirectUri('https://gemini.google.com/oauth/cb').valid, true);
  assert.equal(isValidOAuthRedirectUri('https://www.perplexity.ai/mcp/callback').valid, true);
  assert.equal(isValidOAuthRedirectUri('https://app.zapier.com/oauth/callback').valid, true);
  assert.equal(isValidOAuthRedirectUri('https://evil-attacker.com/cb').valid, false);
});
