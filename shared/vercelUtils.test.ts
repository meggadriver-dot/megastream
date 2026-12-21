import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeVercelApiUrl } from './vercelUtils.ts';

test('normalizeVercelApiUrl rewrites allowlisted OAuth discovery and protocol routes', () => {
  assert.equal(
    normalizeVercelApiUrl('/api/index?__root=well-known/oauth-protected-resource'),
    '/.well-known/oauth-protected-resource'
  );
  assert.equal(
    normalizeVercelApiUrl('/api/index?__root=well-known/oauth-protected-resource/api/mcp'),
    '/.well-known/oauth-protected-resource/api/mcp'
  );
  assert.equal(
    normalizeVercelApiUrl('/api/index?__root=well-known/oauth-authorization-server'),
    '/.well-known/oauth-authorization-server'
  );
  assert.equal(
    normalizeVercelApiUrl('/api/index?__root=well-known/openid-configuration/api/mcp'),
    '/.well-known/openid-configuration/api/mcp'
  );
  assert.equal(
    normalizeVercelApiUrl('/api/index?__root=oauth/register&foo=bar'),
    '/oauth/register?foo=bar'
  );
  assert.equal(
    normalizeVercelApiUrl('/api/index?__root=oauth/token'),
    '/oauth/token'
  );
  assert.equal(
    normalizeVercelApiUrl('/api/index?__root=oauth/revoke'),
    '/oauth/revoke'
  );
});

test('normalizeVercelApiUrl blocks unknown __root overrides and preserves __path', () => {
  assert.equal(
    normalizeVercelApiUrl('/api/index?__root=../../etc/passwd'),
    '/api'
  );
  assert.equal(
    normalizeVercelApiUrl('/api/index?__root=oauth/authorize'),
    '/api'
  );
  assert.equal(
    normalizeVercelApiUrl('/api/index?__path=mcp&foo=1'),
    '/api/mcp?foo=1'
  );
  assert.equal(normalizeVercelApiUrl('/api/index'), '/api');
});
