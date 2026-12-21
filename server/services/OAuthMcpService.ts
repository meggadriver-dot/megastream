import crypto from 'node:crypto';
import {
  SUPPORTED_MCP_OAUTH_SCOPES,
  isValidOAuthRedirectUri,
  maskTokenPreview,
  normalizeOAuthScopes,
} from '../../shared/integrationsUtils.ts';
import type {
  McpOAuthScope,
  OAuthClientPublic,
  OAuthDiscoveryUrls,
  OAuthTokenSessionPublic,
} from '../../shared/types.ts';
import {
  repositoryStore,
  type StoredOAuthClient,
  type StoredOAuthTokenSession,
} from '../repositories/interfaces.ts';

interface PendingAuthCode {
  codeHash: string;
  clientId: string;
  clientName: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256' | '';
  scopes: McpOAuthScope[];
  authorizedByUid: string;
  authorizedByEmail: string;
  expiresAt: number;
}

export interface AuthorizeValidationResult {
  ok: true;
  client: OAuthClientPublic;
  redirectUri: string;
  state: string;
  resource: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256' | '';
  requestedScopes: McpOAuthScope[];
}

export interface AuthorizeValidationError {
  ok: false;
  error: string;
  errorDescription: string;
  redirectUri?: string;
  state?: string;
}

export interface OAuthTokenVerification {
  sessionId: string;
  clientId: string;
  clientName: string;
  scopes: McpOAuthScope[];
  authorizedByEmail: string;
}

const AUTH_CODE_TTL_MS = 120_000;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_PENDING_CODES = 100;
const MAX_OAUTH_CLIENTS = 50;

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function sha256Base64Url(value: string): string {
  return crypto.createHash('sha256').update(value).digest('base64url');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    const bufA = Buffer.from(a, 'hex');
    const bufB = Buffer.from(b, 'hex');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

function timingSafeUtf8Equal(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sanitizeClientName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Cliente IA Externo';
  const cleaned = raw.replace(/[\r\n\0<>]+/g, '').trim().slice(0, 80);
  return cleaned || 'Cliente IA Externo';
}

function toPublicClient(c: StoredOAuthClient): OAuthClientPublic {
  return {
    clientId: c.clientId,
    clientName: c.clientName,
    redirectUris: [...c.redirectUris],
    grantTypes: [...c.grantTypes],
    tokenEndpointAuthMethod: c.tokenEndpointAuthMethod,
    hasClientSecret: Boolean(c.clientSecretHash),
    clientSecretMask: c.clientSecretMask,
    source: c.source,
    createdAt: c.createdAt,
    lastUsedAt: c.lastUsedAt,
  };
}

function toPublicSession(s: StoredOAuthTokenSession): OAuthTokenSessionPublic {
  return {
    id: s.id,
    clientId: s.clientId,
    clientName: s.clientName,
    scopes: [...s.scopes],
    authorizedByEmail: s.authorizedByEmail,
    accessTokenMask: s.accessTokenMask,
    accessExpiresAt: s.accessExpiresAt,
    refreshExpiresAt: s.refreshExpiresAt,
    createdAt: s.createdAt,
    lastUsedAt: s.lastUsedAt,
  };
}

function deriveStableKey(source: string): string {
  return crypto
    .createHmac('sha256', source)
    .update('megastream:oauth-signing:v1')
    .digest('hex');
}

function getSigningSecret(): string | null {
  const explicit = process.env.OAUTH_SIGNING_SECRET?.trim() ?? '';
  if (explicit.length >= 24) {
    return explicit;
  }

  // Fallback for multi-container serverless deployments (e.g., Vercel) where /tmp and memory
  // are not shared: derive a domain-separated HMAC key from an existing server-only secret.
  // Never uses hardcoded values, VITE_* variables, or public client config.
  const serverSecrets = [
    process.env.TMDB_ACCESS_TOKEN,
    process.env.GEMINI_API_KEY,
    process.env.STREAMBETTER_SECRET_KEY,
    process.env.MCP_ACCESS_TOKEN,
  ];
  for (const candidate of serverSecrets) {
    const trimmed = candidate?.trim() ?? '';
    if (trimmed.length >= 24) {
      return deriveStableKey(trimmed);
    }
  }
  return null;
}

function signCompactToken(prefix: string, payload: Record<string, unknown>, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(`${prefix}.${encoded}`).digest('base64url');
  return `${prefix}${encoded}.${sig}`;
}

function verifyCompactToken<T extends Record<string, unknown>>(
  prefix: string,
  token: string,
  secret: string
): T | null {
  if (!token.startsWith(prefix)) return null;
  const rest = token.slice(prefix.length);
  const dotIdx = rest.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = rest.slice(0, dotIdx);
  const providedSig = rest.slice(dotIdx + 1);
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${prefix}.${encoded}`)
    .digest('base64url');
  if (!timingSafeUtf8Equal(providedSig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8'));
    return parsed && typeof parsed === 'object' ? (parsed as T) : null;
  } catch {
    return null;
  }
}

class OAuthMcpServiceImpl {
  private readonly pendingCodes = new Map<string, PendingAuthCode>();
  private readonly usedCodeHashes = new Map<string, number>();
  private readonly revokedTokenIds = new Set<string>();

  private pruneExpiredCodes() {
    const now = Date.now();
    for (const [key, entry] of this.pendingCodes.entries()) {
      if (entry.expiresAt <= now) {
        this.pendingCodes.delete(key);
      }
    }
  }

  buildIssuer(reqHost?: string, proto?: string): string {
    const envUrl = process.env.APP_URL?.trim();
    if (envUrl && /^https?:\/\//i.test(envUrl) && envUrl !== 'MY_APP_URL') {
      return envUrl.replace(/\/+$/, '');
    }
    if (reqHost) {
      const safeProto = proto === 'https' || proto === 'http' ? proto : 'https';
      return `${safeProto}://${reqHost}`.replace(/\/+$/, '');
    }
    return 'http://localhost:3000';
  }

  buildDiscoveryUrls(reqHost?: string, proto?: string): OAuthDiscoveryUrls {
    const issuer = this.buildIssuer(reqHost, proto);
    return {
      issuer,
      protectedResourceMetadataUrl: `${issuer}/.well-known/oauth-protected-resource`,
      authorizationServerMetadataUrl: `${issuer}/.well-known/oauth-authorization-server`,
      authorizationEndpoint: `${issuer}/oauth/authorize`,
      tokenEndpoint: `${issuer}/oauth/token`,
      registrationEndpoint: `${issuer}/oauth/register`,
      revocationEndpoint: `${issuer}/oauth/revoke`,
    };
  }

  getProtectedResourceMetadata(reqHost?: string, proto?: string) {
    const urls = this.buildDiscoveryUrls(reqHost, proto);
    return {
      resource: `${urls.issuer}/api/mcp`,
      authorization_servers: [urls.issuer],
      scopes_supported: [...SUPPORTED_MCP_OAUTH_SCOPES],
      bearer_methods_supported: ['header'],
      resource_documentation: `${urls.issuer}/admin`,
    };
  }

  getAuthorizationServerMetadata(reqHost?: string, proto?: string) {
    const urls = this.buildDiscoveryUrls(reqHost, proto);
    const mcpCfg = repositoryStore.getConnectionsConfig().mcp;
    return {
      issuer: urls.issuer,
      authorization_endpoint: urls.authorizationEndpoint,
      token_endpoint: urls.tokenEndpoint,
      registration_endpoint: mcpCfg.oauth.allowDynamicRegistration
        ? urls.registrationEndpoint
        : undefined,
      revocation_endpoint: urls.revocationEndpoint,
      response_types_supported: ['code'],
      response_modes_supported: ['query'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      token_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'],
      code_challenge_methods_supported: ['S256'],
      scopes_supported: [...SUPPORTED_MCP_OAUTH_SCOPES],
      service_documentation: `${urls.issuer}/admin`,
    };
  }

  listPublicClients(): OAuthClientPublic[] {
    return repositoryStore.getOAuthClients().map(toPublicClient);
  }

  listPublicTokenSessions(): OAuthTokenSessionPublic[] {
    return repositoryStore.getOAuthTokens().map(toPublicSession);
  }

  registerDynamicClient(body: Record<string, unknown>): {
    status: number;
    payload: Record<string, unknown>;
  } {
    const mcpCfg = repositoryStore.getConnectionsConfig().mcp;
    if (!mcpCfg.enabled || !mcpCfg.oauth.enabled) {
      return {
        status: 403,
        payload: {
          error: 'registration_disabled',
          error_description: 'Servidor MCP ou OAuth desativado no painel administrativo.',
        },
      };
    }
    if (!mcpCfg.oauth.allowDynamicRegistration) {
      return {
        status: 403,
        payload: {
          error: 'registration_disabled',
          error_description:
            'Registro dinâmico (DCR) desativado. Cadastre o cliente manualmente no painel admin.',
        },
      };
    }

    const existing = repositoryStore.getOAuthClients();
    if (existing.length >= MAX_OAUTH_CLIENTS) {
      return {
        status: 429,
        payload: {
          error: 'too_many_clients',
          error_description: 'Limite máximo de clientes OAuth registrados atingido. Remova clientes antigos no painel.',
        },
      };
    }

    const rawRedirects = Array.isArray(body.redirect_uris) ? body.redirect_uris : [];
    if (rawRedirects.length === 0 || rawRedirects.length > 10) {
      return {
        status: 400,
        payload: {
          error: 'invalid_redirect_uri',
          error_description: 'Informe entre 1 e 10 redirect_uris válidas.',
        },
      };
    }

    const normalizedUris: string[] = [];
    for (const raw of rawRedirects) {
      const check = isValidOAuthRedirectUri(raw, mcpCfg.oauth.allowedRedirectHosts);
      if (!check.valid || !check.normalized) {
        return {
          status: 400,
          payload: {
            error: 'invalid_redirect_uri',
            error_description: check.reason || 'redirect_uri inválida.',
          },
        };
      }
      if (!normalizedUris.includes(check.normalized)) {
        normalizedUris.push(check.normalized);
      }
    }

    const authMethodRaw =
      typeof body.token_endpoint_auth_method === 'string'
        ? body.token_endpoint_auth_method.trim()
        : 'none';
    const tokenEndpointAuthMethod: StoredOAuthClient['tokenEndpointAuthMethod'] =
      authMethodRaw === 'client_secret_post' || authMethodRaw === 'client_secret_basic'
        ? authMethodRaw
        : 'none';

    const signingSecret = getSigningSecret();
    const clientName = sanitizeClientName(body.client_name);
    const clientId =
      tokenEndpointAuthMethod === 'none' && signingSecret
        ? signCompactToken(
            'ms_cid2_',
            {
              n: clientName,
              u: normalizedUris,
              m: tokenEndpointAuthMethod,
              t: Math.floor(Date.now() / 1000),
            },
            signingSecret
          )
        : `ms_cid_${crypto.randomBytes(12).toString('base64url')}`;
    let clientSecret: string | undefined;
    let clientSecretHash: string | undefined;
    let clientSecretMask: string | undefined;
    if (tokenEndpointAuthMethod !== 'none') {
      clientSecret = `ms_cs_${crypto.randomBytes(24).toString('base64url')}`;
      clientSecretHash = sha256Hex(clientSecret);
      clientSecretMask = maskTokenPreview(clientSecret);
    }

    const nowIso = new Date().toISOString();
    const record: StoredOAuthClient = {
      clientId,
      clientName,
      redirectUris: normalizedUris,
      grantTypes: ['authorization_code', 'refresh_token'],
      tokenEndpointAuthMethod,
      clientSecretHash,
      clientSecretMask,
      source: 'dcr',
      createdAt: nowIso,
    };

    repositoryStore.upsertOAuthClient(record);
    repositoryStore.addMcpActivity({
      tool: 'oauth:register',
      targetPath: record.clientName,
      status: 'ok',
      message: `Cliente OAuth registrado dinamicamente (${normalizedUris[0]}).`,
    });

    const response: Record<string, unknown> = {
      client_id: record.clientId,
      client_name: record.clientName,
      redirect_uris: record.redirectUris,
      grant_types: record.grantTypes,
      response_types: ['code'],
      token_endpoint_auth_method: record.tokenEndpointAuthMethod,
      client_id_issued_at: Math.floor(Date.now() / 1000),
    };
    if (typeof body.scope === 'string' && body.scope.trim()) {
      response.scope = normalizeOAuthScopes(body.scope, mcpCfg).join(' ');
    }
    if (clientSecret) {
      response.client_secret = clientSecret;
      response.client_secret_expires_at = 0;
    }

    return { status: 201, payload: response };
  }

  createManualClient(params: {
    clientName: string;
    redirectUris: string[];
    isConfidential?: boolean;
  }): {
    ok: true;
    client: OAuthClientPublic;
    clientSecret?: string;
  } | {
    ok: false;
    error: string;
  } {
    const mcpCfg = repositoryStore.getConnectionsConfig().mcp;
    const existing = repositoryStore.getOAuthClients();
    if (existing.length >= MAX_OAUTH_CLIENTS) {
      return { ok: false, error: 'Limite máximo de clientes OAuth atingido.' };
    }

    const normalizedUris: string[] = [];
    for (const raw of params.redirectUris) {
      const check = isValidOAuthRedirectUri(raw, mcpCfg.oauth.allowedRedirectHosts);
      if (!check.valid || !check.normalized) {
        return { ok: false, error: check.reason || 'URI de redirecionamento inválida.' };
      }
      if (!normalizedUris.includes(check.normalized)) {
        normalizedUris.push(check.normalized);
      }
    }
    if (normalizedUris.length === 0) {
      return { ok: false, error: 'Informe ao menos uma URI de redirecionamento HTTPS válida.' };
    }

    const isConfidential = params.isConfidential !== false;
    const clientId = `ms_cid_${crypto.randomBytes(12).toString('base64url')}`;
    let clientSecret: string | undefined;
    let clientSecretHash: string | undefined;
    let clientSecretMask: string | undefined;

    if (isConfidential) {
      clientSecret = `ms_cs_${crypto.randomBytes(24).toString('base64url')}`;
      clientSecretHash = sha256Hex(clientSecret);
      clientSecretMask = maskTokenPreview(clientSecret);
    }

    const record: StoredOAuthClient = {
      clientId,
      clientName: sanitizeClientName(params.clientName),
      redirectUris: normalizedUris,
      grantTypes: ['authorization_code', 'refresh_token'],
      tokenEndpointAuthMethod: isConfidential ? 'client_secret_post' : 'none',
      clientSecretHash,
      clientSecretMask,
      source: 'manual',
      createdAt: new Date().toISOString(),
    };

    repositoryStore.upsertOAuthClient(record);
    repositoryStore.addLog({
      level: 'info',
      service: 'OAuthMcpService',
      message: `Cliente OAuth manual criado: ${record.clientName} (${record.clientId}).`,
    });
    repositoryStore.addMcpActivity({
      tool: 'oauth:create_client',
      targetPath: record.clientName,
      status: 'ok',
      message: 'Cliente OAuth manual criado no painel.',
    });

    return { ok: true, client: toPublicClient(record), clientSecret };
  }

  deleteClient(clientId: string): { deleted: boolean; revokedTokens: number } {
    const revokedTokens = repositoryStore.deleteOAuthTokensByClient(clientId);
    const deleted = repositoryStore.deleteOAuthClient(clientId);
    if (deleted) {
      repositoryStore.addLog({
        level: 'warn',
        service: 'OAuthMcpService',
        message: `Cliente OAuth removido (${clientId}) e ${revokedTokens} sessão(ões) revogada(s).`,
      });
      repositoryStore.addMcpActivity({
        tool: 'oauth:delete_client',
        targetPath: clientId,
        status: 'ok',
        message: `Cliente removido (${revokedTokens} tokens revogados).`,
      });
    }
    return { deleted, revokedTokens };
  }

  revokeTokenSessionById(tokenId: string): boolean {
    this.revokedTokenIds.add(tokenId);
    const deleted = repositoryStore.deleteOAuthToken(tokenId);
    if (deleted) {
      repositoryStore.addMcpActivity({
        tool: 'oauth:revoke_session',
        targetPath: tokenId,
        status: 'ok',
        message: 'Sessão OAuth revogada pelo administrador.',
      });
    }
    return deleted;
  }

  private getStoredClient(clientId: string): StoredOAuthClient | null {
    const trimmed = clientId.trim();
    if (!trimmed) return null;
    const local = repositoryStore.getOAuthClients().find((c) => c.clientId === trimmed);
    if (local) return local;

    const secret = getSigningSecret();
    if (secret && trimmed.startsWith('ms_cid2_')) {
      const payload = verifyCompactToken<{
        n?: unknown;
        u?: unknown;
        m?: unknown;
        t?: unknown;
      }>('ms_cid2_', trimmed, secret);
      if (!payload || !Array.isArray(payload.u) || payload.u.length === 0 || payload.m !== 'none') {
        return null;
      }
      const mcpCfg = repositoryStore.getConnectionsConfig().mcp;
      const validUris: string[] = [];
      for (const raw of payload.u) {
        const check = isValidOAuthRedirectUri(raw, mcpCfg.oauth.allowedRedirectHosts);
        if (!check.valid || !check.normalized) return null;
        if (!validUris.includes(check.normalized)) validUris.push(check.normalized);
      }
      if (validUris.length === 0) return null;
      return {
        clientId: trimmed,
        clientName: sanitizeClientName(payload.n),
        redirectUris: validUris,
        grantTypes: ['authorization_code', 'refresh_token'],
        tokenEndpointAuthMethod: 'none',
        source: 'dcr',
        createdAt:
          typeof payload.t === 'number'
            ? new Date(payload.t * 1000).toISOString()
            : new Date().toISOString(),
      };
    }

    return null;
  }

  private extractClientCredentials(
    body: Record<string, unknown>,
    authHeader?: string
  ): { clientId: string; clientSecret: string } {
    let clientId = typeof body.client_id === 'string' ? body.client_id.trim() : '';
    let clientSecret = typeof body.client_secret === 'string' ? body.client_secret : '';

    if (typeof authHeader === 'string' && authHeader.startsWith('Basic ')) {
      try {
        const decoded = Buffer.from(authHeader.slice(6).trim(), 'base64').toString('utf-8');
        const sep = decoded.indexOf(':');
        if (sep > 0) {
          clientId = decodeURIComponent(decoded.slice(0, sep));
          clientSecret = decodeURIComponent(decoded.slice(sep + 1));
        }
      } catch {
        // Ignore malformed Basic header
      }
    }

    return { clientId, clientSecret };
  }

  private verifyClientAuth(
    client: StoredOAuthClient,
    clientSecret: string
  ): boolean {
    if (!client.clientSecretHash || client.tokenEndpointAuthMethod === 'none') {
      return true;
    }
    if (!clientSecret) return false;
    return timingSafeHexEqual(sha256Hex(clientSecret), client.clientSecretHash);
  }

  validateAuthorizeRequest(params: Record<string, unknown>): AuthorizeValidationResult | AuthorizeValidationError {
    const mcpCfg = repositoryStore.getConnectionsConfig().mcp;
    if (!mcpCfg.enabled || !mcpCfg.oauth.enabled || mcpCfg.authMode === 'bearer') {
      return {
        ok: false,
        error: 'temporarily_unavailable',
        errorDescription: 'A autenticação OAuth para o servidor MCP está desativada no painel administrativo.',
      };
    }

    const clientId = typeof params.client_id === 'string' ? params.client_id.trim() : '';
    const client = this.getStoredClient(clientId);
    if (!client) {
      const hasSigningKey = Boolean(getSigningSecret());
      return {
        ok: false,
        error: 'invalid_client',
        errorDescription:
          clientId.startsWith('ms_cid_') && !hasSigningKey
            ? 'Cliente OAuth não encontrado nesta instância serverless. Configure OAUTH_SIGNING_SECRET (32+ caracteres) na Vercel e reconecte o aplicativo.'
            : clientId.startsWith('ms_cid_')
              ? 'Este cliente OAuth foi registrado antes da ativação da assinatura stateless. Remova e adicione novamente o conector no ChatGPT/Claude para registrar o cliente.'
              : 'Cliente OAuth não encontrado. Remova e adicione novamente o conector no ChatGPT/Claude ou cadastre o cliente no painel.',
      };
    }

    const rawRedirect = typeof params.redirect_uri === 'string' ? params.redirect_uri.trim() : '';
    let redirectUri = rawRedirect;
    if (!redirectUri && client.redirectUris.length === 1) {
      redirectUri = client.redirectUris[0];
    }

    // Exact match against registered redirect_uris (prevents Open Redirect)
    if (!redirectUri || !client.redirectUris.includes(redirectUri)) {
      return {
        ok: false,
        error: 'invalid_redirect_uri',
        errorDescription: 'A URI de redirecionamento informada não corresponde exatamente às URIs registradas para este cliente.',
      };
    }

    const state = typeof params.state === 'string' ? params.state.slice(0, 300) : '';
    const responseType = typeof params.response_type === 'string' ? params.response_type.trim() : '';
    if (responseType !== 'code') {
      return {
        ok: false,
        error: 'unsupported_response_type',
        errorDescription: 'Apenas response_type=code é suportado.',
        redirectUri,
        state,
      };
    }

    const codeChallenge =
      typeof params.code_challenge === 'string' ? params.code_challenge.trim() : '';
    const codeChallengeMethodRaw =
      typeof params.code_challenge_method === 'string'
        ? params.code_challenge_method.trim()
        : '';

    if (mcpCfg.oauth.requirePkce) {
      if (!codeChallenge || codeChallengeMethodRaw !== 'S256') {
        return {
          ok: false,
          error: 'invalid_request',
          errorDescription: 'PKCE com método S256 (code_challenge e code_challenge_method=S256) é obrigatório.',
          redirectUri,
          state,
        };
      }
      if (!/^[A-Za-z0-9_-]{43,128}$/.test(codeChallenge)) {
        return {
          ok: false,
          error: 'invalid_request',
          errorDescription: 'Formato de code_challenge inválido.',
          redirectUri,
          state,
        };
      }
    }

    const resource = typeof params.resource === 'string' ? params.resource.trim().slice(0, 300) : '';
    const requestedScopes = normalizeOAuthScopes(params.scope, mcpCfg);

    return {
      ok: true,
      client: toPublicClient(client),
      redirectUri,
      state,
      resource,
      codeChallenge,
      codeChallengeMethod: codeChallengeMethodRaw === 'S256' ? 'S256' : '',
      requestedScopes,
    };
  }

  completeAuthorizeDecision(input: {
    params: Record<string, unknown>;
    approved: boolean;
    adminUid: string;
    adminEmail: string;
    grantedScopes?: unknown;
  }): { ok: true; redirectUrl: string } | { ok: false; error: string } {
    const validation = this.validateAuthorizeRequest(input.params);
    if (!validation.ok) {
      return { ok: false, error: validation.errorDescription };
    }

    const target = new URL(validation.redirectUri);
    if (validation.state) {
      target.searchParams.set('state', validation.state);
    }

    if (!input.approved) {
      target.searchParams.set('error', 'access_denied');
      target.searchParams.set('error_description', 'Autorização negada pelo administrador.');
      repositoryStore.addMcpActivity({
        tool: 'oauth:deny',
        targetPath: validation.client.clientName,
        status: 'denied',
        message: `Autorização negada por ${input.adminEmail}.`,
      });
      return { ok: true, redirectUrl: target.toString() };
    }

    const mcpCfg = repositoryStore.getConnectionsConfig().mcp;
    const finalScopes = normalizeOAuthScopes(
      input.grantedScopes ?? validation.requestedScopes,
      mcpCfg
    );

    this.pruneExpiredCodes();
    if (this.pendingCodes.size >= MAX_PENDING_CODES) {
      const oldestKey = this.pendingCodes.keys().next().value;
      if (oldestKey) this.pendingCodes.delete(oldestKey);
    }

    const signingSecret = getSigningSecret();
    const expiresAtMs = Date.now() + AUTH_CODE_TTL_MS;
    const rawCode = signingSecret
      ? signCompactToken(
          'ms_ac2_',
          {
            c: validation.client.clientId,
            n: validation.client.clientName,
            u: validation.redirectUri,
            ch: validation.codeChallenge,
            cm: validation.codeChallengeMethod,
            s: finalScopes,
            au: input.adminUid,
            ae: input.adminEmail,
            exp: expiresAtMs,
          },
          signingSecret
        )
      : `ms_ac_${crypto.randomBytes(24).toString('base64url')}`;
    const codeHash = sha256Hex(rawCode);
    this.pendingCodes.set(codeHash, {
      codeHash,
      clientId: validation.client.clientId,
      clientName: validation.client.clientName,
      redirectUri: validation.redirectUri,
      codeChallenge: validation.codeChallenge,
      codeChallengeMethod: validation.codeChallengeMethod,
      scopes: finalScopes,
      authorizedByUid: input.adminUid,
      authorizedByEmail: input.adminEmail,
      expiresAt: expiresAtMs,
    });

    target.searchParams.set('code', rawCode);
    repositoryStore.addMcpActivity({
      tool: 'oauth:authorize',
      targetPath: validation.client.clientName,
      status: 'ok',
      message: `Acesso autorizado por ${input.adminEmail} (${finalScopes.join(', ')}).`,
    });

    return { ok: true, redirectUrl: target.toString() };
  }

  private issueSessionTokens(params: {
    client: StoredOAuthClient;
    scopes: McpOAuthScope[];
    authorizedByUid: string;
    authorizedByEmail: string;
  }) {
    const mcpCfg = repositoryStore.getConnectionsConfig().mcp;
    const accessTtlSec = Math.max(300, Math.min(86400, mcpCfg.oauth.accessTokenTtlMinutes * 60));
    const now = Date.now();
    const sessionId = `oas_${crypto.randomBytes(8).toString('hex')}`;
    const accessExpMs = now + accessTtlSec * 1000;
    const refreshExpMs = now + REFRESH_TOKEN_TTL_MS;
    const signingSecret = getSigningSecret();

    const accessToken = signingSecret
      ? signCompactToken(
          'ms_oa2_',
          {
            id: sessionId,
            c: params.client.clientId,
            n: params.client.clientName,
            s: params.scopes,
            au: params.authorizedByUid,
            ae: params.authorizedByEmail,
            exp: accessExpMs,
          },
          signingSecret
        )
      : `ms_oa_${crypto.randomBytes(28).toString('base64url')}`;
    const refreshToken = signingSecret
      ? signCompactToken(
          'ms_or2_',
          {
            id: sessionId,
            c: params.client.clientId,
            n: params.client.clientName,
            s: params.scopes,
            au: params.authorizedByUid,
            ae: params.authorizedByEmail,
            exp: refreshExpMs,
          },
          signingSecret
        )
      : `ms_or_${crypto.randomBytes(32).toString('base64url')}`;

    const session: StoredOAuthTokenSession = {
      id: sessionId,
      clientId: params.client.clientId,
      clientName: params.client.clientName,
      scopes: [...params.scopes],
      authorizedByUid: params.authorizedByUid,
      authorizedByEmail: params.authorizedByEmail,
      accessTokenHash: sha256Hex(accessToken),
      accessTokenMask: maskTokenPreview(accessToken),
      refreshTokenHash: sha256Hex(refreshToken),
      accessExpiresAt: new Date(accessExpMs).toISOString(),
      refreshExpiresAt: new Date(refreshExpMs).toISOString(),
      createdAt: new Date(now).toISOString(),
      lastUsedAt: new Date(now).toISOString(),
    };
    repositoryStore.upsertOAuthToken(session);
    repositoryStore.upsertOAuthClient({
      ...params.client,
      lastUsedAt: new Date(now).toISOString(),
    });

    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: accessTtlSec,
      refresh_token: refreshToken,
      scope: params.scopes.join(' '),
    };
  }

  exchangeToken(body: Record<string, unknown>, authHeader?: string): {
    status: number;
    payload: Record<string, unknown>;
  } {
    const mcpCfg = repositoryStore.getConnectionsConfig().mcp;
    if (!mcpCfg.enabled || !mcpCfg.oauth.enabled || mcpCfg.authMode === 'bearer') {
      return {
        status: 403,
        payload: {
          error: 'server_error',
          error_description: 'OAuth MCP desativado no painel administrativo.',
        },
      };
    }

    const grantType = typeof body.grant_type === 'string' ? body.grant_type.trim() : '';
    const { clientId, clientSecret } = this.extractClientCredentials(body, authHeader);

    if (grantType === 'authorization_code') {
      this.pruneExpiredCodes();
      const rawCode = typeof body.code === 'string' ? body.code.trim() : '';
      const codeHash = sha256Hex(rawCode);
      const now = Date.now();
      for (const [k, exp] of this.usedCodeHashes.entries()) {
        if (exp <= now) this.usedCodeHashes.delete(k);
      }
      if (this.usedCodeHashes.has(codeHash)) {
        return {
          status: 400,
          payload: { error: 'invalid_grant', error_description: 'Código de autorização já utilizado.' },
        };
      }

      let pending = rawCode ? this.pendingCodes.get(codeHash) : undefined;
      if (pending) {
        // Strictly single-use: delete immediately before any further checks
        this.pendingCodes.delete(codeHash);
      } else if (rawCode.startsWith('ms_ac2_')) {
        const secret = getSigningSecret();
        const verified = secret
          ? verifyCompactToken<{
              c?: string;
              n?: string;
              u?: string;
              ch?: string;
              cm?: 'S256' | '';
              s?: McpOAuthScope[];
              au?: string;
              ae?: string;
              exp?: number;
            }>('ms_ac2_', rawCode, secret)
          : null;
        if (
          verified &&
          typeof verified.c === 'string' &&
          typeof verified.u === 'string' &&
          typeof verified.exp === 'number' &&
          verified.exp > now
        ) {
          pending = {
            codeHash,
            clientId: verified.c,
            clientName: sanitizeClientName(verified.n),
            redirectUri: verified.u,
            codeChallenge: typeof verified.ch === 'string' ? verified.ch : '',
            codeChallengeMethod: verified.cm === 'S256' ? 'S256' : '',
            scopes: normalizeOAuthScopes(verified.s, mcpCfg),
            authorizedByUid: typeof verified.au === 'string' ? verified.au : 'admin',
            authorizedByEmail: typeof verified.ae === 'string' ? verified.ae : 'admin',
            expiresAt: verified.exp,
          };
        }
      }

      if (!pending || pending.expiresAt <= now) {
        return {
          status: 400,
          payload: { error: 'invalid_grant', error_description: 'Código de autorização inválido ou expirado.' },
        };
      }
      this.usedCodeHashes.set(codeHash, pending.expiresAt);

      const effectiveClientId = clientId || pending.clientId;
      if (effectiveClientId !== pending.clientId) {
        return {
          status: 400,
          payload: { error: 'invalid_grant', error_description: 'client_id não corresponde ao código.' },
        };
      }

      const client = this.getStoredClient(pending.clientId);
      if (!client || !this.verifyClientAuth(client, clientSecret)) {
        return {
          status: 401,
          payload: { error: 'invalid_client', error_description: 'Autenticação do cliente OAuth falhou.' },
        };
      }

      const redirectUri = typeof body.redirect_uri === 'string' ? body.redirect_uri.trim() : '';
      if (redirectUri && redirectUri !== pending.redirectUri) {
        return {
          status: 400,
          payload: { error: 'invalid_grant', error_description: 'redirect_uri divergente.' },
        };
      }

      if (pending.codeChallengeMethod === 'S256' || mcpCfg.oauth.requirePkce) {
        const verifier = typeof body.code_verifier === 'string' ? body.code_verifier.trim() : '';
        if (!verifier || !/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) {
          return {
            status: 400,
            payload: { error: 'invalid_grant', error_description: 'code_verifier PKCE ausente ou inválido.' },
          };
        }
        const computed = sha256Base64Url(verifier);
        if (!timingSafeUtf8Equal(computed, pending.codeChallenge)) {
          return {
            status: 400,
            payload: { error: 'invalid_grant', error_description: 'Falha na validação PKCE S256.' },
          };
        }
      }

      const tokenPayload = this.issueSessionTokens({
        client,
        scopes: pending.scopes,
        authorizedByUid: pending.authorizedByUid,
        authorizedByEmail: pending.authorizedByEmail,
      });

      repositoryStore.addMcpActivity({
        tool: 'oauth:token',
        targetPath: client.clientName,
        status: 'ok',
        message: `Tokens OAuth emitidos (${pending.scopes.join(', ')}).`,
      });
      return { status: 200, payload: tokenPayload };
    }

    if (grantType === 'refresh_token') {
      const rawRefresh = typeof body.refresh_token === 'string' ? body.refresh_token.trim() : '';
      if (!rawRefresh) {
        return {
          status: 400,
          payload: { error: 'invalid_request', error_description: 'refresh_token ausente.' },
        };
      }
      const refreshHash = sha256Hex(rawRefresh);
      let existing = repositoryStore
        .getOAuthTokens()
        .find((t) => timingSafeHexEqual(t.refreshTokenHash, refreshHash));

      if (!existing && rawRefresh.startsWith('ms_or2_')) {
        const secret = getSigningSecret();
        const verified = secret
          ? verifyCompactToken<{
              id?: string;
              c?: string;
              n?: string;
              s?: McpOAuthScope[];
              au?: string;
              ae?: string;
              exp?: number;
            }>('ms_or2_', rawRefresh, secret)
          : null;
        if (
          verified &&
          typeof verified.id === 'string' &&
          !this.revokedTokenIds.has(verified.id) &&
          typeof verified.c === 'string' &&
          typeof verified.exp === 'number' &&
          verified.exp > Date.now()
        ) {
          existing = {
            id: verified.id,
            clientId: verified.c,
            clientName: sanitizeClientName(verified.n),
            scopes: normalizeOAuthScopes(verified.s, mcpCfg),
            authorizedByUid: typeof verified.au === 'string' ? verified.au : 'admin',
            authorizedByEmail: typeof verified.ae === 'string' ? verified.ae : 'admin',
            accessTokenHash: '',
            accessTokenMask: '',
            refreshTokenHash: refreshHash,
            accessExpiresAt: new Date(verified.exp).toISOString(),
            refreshExpiresAt: new Date(verified.exp).toISOString(),
            createdAt: new Date().toISOString(),
          };
        }
      }

      if (!existing || this.revokedTokenIds.has(existing.id)) {
        return {
          status: 400,
          payload: { error: 'invalid_grant', error_description: 'refresh_token inválido ou revogado.' },
        };
      }

      const client = this.getStoredClient(existing.clientId);
      if (!client || (clientId && clientId !== client.clientId) || !this.verifyClientAuth(client, clientSecret)) {
        return {
          status: 401,
          payload: { error: 'invalid_client', error_description: 'Cliente inválido para renovação de token.' },
        };
      }

      // Rotate refresh token: revoke old session and issue a fresh pair
      this.revokedTokenIds.add(existing.id);
      repositoryStore.deleteOAuthToken(existing.id);
      const intersectedScopes = normalizeOAuthScopes(existing.scopes, mcpCfg);
      const tokenPayload = this.issueSessionTokens({
        client,
        scopes: intersectedScopes,
        authorizedByUid: existing.authorizedByUid,
        authorizedByEmail: existing.authorizedByEmail,
      });

      return { status: 200, payload: tokenPayload };
    }

    return {
      status: 400,
      payload: {
        error: 'unsupported_grant_type',
        error_description: 'Use authorization_code ou refresh_token.',
      },
    };
  }

  revokeToken(body: Record<string, unknown>, authHeader?: string): { status: number } {
    const rawToken = typeof body.token === 'string' ? body.token.trim() : '';
    if (!rawToken) return { status: 200 };

    const hash = sha256Hex(rawToken);
    const { clientId, clientSecret } = this.extractClientCredentials(body, authHeader);
    const tokens = repositoryStore.getOAuthTokens();
    for (const session of tokens) {
      const matches =
        timingSafeHexEqual(session.accessTokenHash, hash) ||
        timingSafeHexEqual(session.refreshTokenHash, hash);
      if (!matches) continue;

      const client = this.getStoredClient(session.clientId);
      if (client && !this.verifyClientAuth(client, clientSecret) && client.tokenEndpointAuthMethod !== 'none') {
        return { status: 401 };
      }
      if (clientId && clientId !== session.clientId) {
        continue;
      }
      repositoryStore.deleteOAuthToken(session.id);
      repositoryStore.addMcpActivity({
        tool: 'oauth:revoke',
        targetPath: session.clientName,
        status: 'ok',
        message: 'Token OAuth revogado pelo cliente.',
      });
    }
    return { status: 200 };
  }

  verifyOAuthAccessToken(rawToken: string): OAuthTokenVerification | null {
    const trimmed = rawToken.trim();
    if (!trimmed || (!trimmed.startsWith('ms_oa_') && !trimmed.startsWith('ms_oa2_'))) return null;

    const hash = sha256Hex(trimmed);
    const now = Date.now();
    const session = repositoryStore
      .getOAuthTokens()
      .find((t) => timingSafeHexEqual(t.accessTokenHash, hash));
    if (session) {
      if (this.revokedTokenIds.has(session.id)) return null;
      const accessExp = Date.parse(session.accessExpiresAt);
      if (!Number.isFinite(accessExp) || accessExp <= now) return null;

      // Throttle lastUsedAt updates to avoid noisy disk writes on every tool call
      const lastUsed = session.lastUsedAt ? Date.parse(session.lastUsedAt) : 0;
      if (now - lastUsed > 60_000) {
        repositoryStore.upsertOAuthToken({
          ...session,
          lastUsedAt: new Date(now).toISOString(),
        });
      }

      return {
        sessionId: session.id,
        clientId: session.clientId,
        clientName: session.clientName,
        scopes: [...session.scopes],
        authorizedByEmail: session.authorizedByEmail,
      };
    }

    if (trimmed.startsWith('ms_oa2_')) {
      const secret = getSigningSecret();
      if (!secret) return null;
      const verified = verifyCompactToken<{
        id?: string;
        c?: string;
        n?: string;
        s?: McpOAuthScope[];
        ae?: string;
        exp?: number;
      }>('ms_oa2_', trimmed, secret);
      if (
        !verified ||
        typeof verified.id !== 'string' ||
        this.revokedTokenIds.has(verified.id) ||
        typeof verified.c !== 'string' ||
        typeof verified.exp !== 'number' ||
        verified.exp <= now
      ) {
        return null;
      }
      const mcpCfg = repositoryStore.getConnectionsConfig().mcp;
      return {
        sessionId: verified.id,
        clientId: verified.c,
        clientName: sanitizeClientName(verified.n),
        scopes: normalizeOAuthScopes(verified.s, mcpCfg),
        authorizedByEmail: typeof verified.ae === 'string' ? verified.ae : 'admin',
      };
    }

    return null;
  }
}

export const OAuthMcpService = new OAuthMcpServiceImpl();
