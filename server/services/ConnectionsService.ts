import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Writable } from 'node:stream';
import { Client as FtpClient, FileType as FtpFileType } from 'basic-ftp';
import {
  AVAILABLE_MCP_ROOTS,
  ALLOWED_ROOT_CONFIG_FILES,
  BLOCKED_DIR_SEGMENTS,
  DEFAULT_OAUTH_REDIRECT_HOSTS,
  isBlockedOutboundHost,
  isSensitiveWorkspacePath,
  isWorkspacePathAllowed,
  maskTokenPreview,
  sanitizeConnectionsConfig,
  sanitizeFtpConfig,
  sanitizeFtpHost,
  sanitizeRelativeWorkspacePath,
  sanitizeRemotePath,
} from '../../shared/integrationsUtils.ts';
import { toIsoTimestamp } from '../../shared/siteConfigUtils.ts';
import type {
  AdminConnectionsResponse,
  ConnectionSelfTestCheck,
  ConnectionSelfTestResult,
  FtpConnectionConfig,
  FtpOperationResult,
  FtpRemoteEntry,
  IntegrationConnectionSecretsStatus,
  IntegrationConnectionsConfig,
  McpOAuthScope,
  McpServerConfig,
} from '../../shared/types.ts';
import { repositoryStore, type StoredAdminSecrets } from '../repositories/interfaces.ts';
import { FirestoreRestService } from './FirestoreRestService.ts';
import { OAuthMcpService } from './OAuthMcpService.ts';

const WORKSPACE_ROOT = path.resolve(process.cwd());
const MCP_PROTOCOL_VERSION = '2025-03-26';

export interface UpdateConnectionsPayload {
  mcp?: Partial<McpServerConfig>;
  ftp?: Partial<FtpConnectionConfig>;
  ftpPassword?: string;
  clearFtpPassword?: boolean;
  mcpTokenHash?: string;
  mcpTokenMask?: string;
  clearMcpToken?: boolean;
}

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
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

class ConnectionsServiceImpl {
  private lastHydratedAt = 0;
  private readonly hydrationTtlMs = 2_500;

  async ensureHydrated(bearerToken?: string, force = false): Promise<void> {
    if (!force && Date.now() - this.lastHydratedAt < this.hydrationTtlMs) {
      return;
    }

    if (bearerToken) {
      const [remoteCfg, remoteSecrets] = await Promise.all([
        FirestoreRestService.getDocument<Partial<IntegrationConnectionsConfig>>(
          'integrationConnections/global',
          bearerToken
        ),
        FirestoreRestService.getDocument<StoredAdminSecrets>('adminSecrets/apiKeys', bearerToken),
      ]);

      if (remoteCfg) {
        const local = repositoryStore.getConnectionsConfig();
        const localTs = Date.parse(local.updatedAt || '') || 0;
        const remoteIso = toIsoTimestamp(remoteCfg.updatedAt, '');
        const remoteTs = remoteIso ? Date.parse(remoteIso) : 0;
        if (localTs === 0 || remoteTs >= localTs) {
          const merged = sanitizeConnectionsConfig(remoteCfg, local);
          if (remoteIso) merged.updatedAt = remoteIso;
          repositoryStore.saveConnectionsConfig(merged);
        }
      }

      if (remoteSecrets) {
        const localSecrets = repositoryStore.getAdminSecrets();
        const localTs = Date.parse(localSecrets.updatedAt || '') || 0;
        const remoteIso = toIsoTimestamp(remoteSecrets.updatedAt, '');
        const remoteTs = remoteIso ? Date.parse(remoteIso) : 0;
        if (localTs === 0 || remoteTs >= localTs) {
          const nextSecrets: StoredAdminSecrets = { ...localSecrets };
          let changed = false;
          if (typeof remoteSecrets.mcpTokenHash === 'string' && remoteSecrets.mcpTokenHash.trim()) {
            nextSecrets.mcpTokenHash = remoteSecrets.mcpTokenHash.trim();
            changed = true;
          }
          if (typeof remoteSecrets.mcpTokenMask === 'string' && remoteSecrets.mcpTokenMask.trim()) {
            nextSecrets.mcpTokenMask = remoteSecrets.mcpTokenMask.trim();
            changed = true;
          }
          if (typeof remoteSecrets.ftpPassword === 'string' && remoteSecrets.ftpPassword.trim()) {
            nextSecrets.ftpPassword = remoteSecrets.ftpPassword;
            changed = true;
          }
          if (changed) {
            if (remoteIso) nextSecrets.updatedAt = remoteIso;
            repositoryStore.saveAdminSecrets(nextSecrets);
          }
        }
      }
    }

    this.lastHydratedAt = Date.now();
  }

  getConfig(): IntegrationConnectionsConfig {
    return repositoryStore.getConnectionsConfig();
  }

  getSecretsStatus(): IntegrationConnectionSecretsStatus {
    const secrets = repositoryStore.getAdminSecrets();
    const envMcp = process.env.MCP_ACCESS_TOKEN?.trim() ?? '';
    const customHash = secrets.mcpTokenHash?.trim() ?? '';
    const customMask = secrets.mcpTokenMask?.trim() ?? '';

    const envFtpPass = process.env.FTP_PASSWORD ?? '';
    const customFtpPass = secrets.ftpPassword ?? '';

    return {
      hasMcpToken: Boolean(customHash || envMcp),
      mcpTokenSource: customHash ? 'custom' : envMcp ? 'env' : 'none',
      mcpTokenMask: customHash ? customMask || 'ms_mcp••••' : envMcp ? maskTokenPreview(envMcp) : '',
      hasFtpPassword: Boolean(customFtpPass || envFtpPass),
      ftpPasswordSource: customFtpPass ? 'custom' : envFtpPass ? 'env' : 'none',
      ftpPasswordMask: customFtpPass
        ? maskTokenPreview(customFtpPass)
        : envFtpPass
          ? maskTokenPreview(envFtpPass)
          : '',
    };
  }

  buildEndpointUrl(reqHost?: string, proto?: string): string {
    const envUrl = process.env.APP_URL?.trim();
    if (envUrl && /^https?:\/\//i.test(envUrl) && envUrl !== 'MY_APP_URL') {
      return `${envUrl.replace(/\/+$/, '')}/api/mcp`;
    }
    if (reqHost) {
      const safeProto = proto === 'https' || proto === 'http' ? proto : 'https';
      return `${safeProto}://${reqHost}/api/mcp`;
    }
    return 'http://localhost:3000/api/mcp';
  }

  getRecentActivity(limit = 35) {
    return repositoryStore.getMcpActivity(limit);
  }

  async getAdminPayloadAsync(
    reqHost?: string,
    proto?: string,
    bearerToken?: string,
    force = false
  ): Promise<AdminConnectionsResponse> {
    await this.ensureHydrated(bearerToken, force);
    return {
      config: this.getConfig(),
      secretsStatus: this.getSecretsStatus(),
      mcpEndpointUrl: this.buildEndpointUrl(reqHost, proto),
      oauthUrls: OAuthMcpService.buildDiscoveryUrls(reqHost, proto),
      oauthClients: OAuthMcpService.listPublicClients(),
      oauthSessions: OAuthMcpService.listPublicTokenSessions(),
      availableRoots: [...AVAILABLE_MCP_ROOTS],
      recentActivity: repositoryStore.getMcpActivity(35),
    };
  }

  updateConnections(payload: UpdateConnectionsPayload): {
    config: IntegrationConnectionsConfig;
    secretsStatus: IntegrationConnectionSecretsStatus;
  } {
    const current = this.getConfig();
    const next = sanitizeConnectionsConfig(
      {
        mcp: payload.mcp ? { ...current.mcp, ...payload.mcp } : current.mcp,
        ftp: payload.ftp ? { ...current.ftp, ...payload.ftp } : current.ftp,
      },
      current
    );
    repositoryStore.saveConnectionsConfig(next);

    const currentSecrets = repositoryStore.getAdminSecrets();
    const nextSecrets: StoredAdminSecrets = { ...currentSecrets };
    let secretsChanged = false;

    if (payload.clearFtpPassword) {
      delete nextSecrets.ftpPassword;
      secretsChanged = true;
    } else if (typeof payload.ftpPassword === 'string' && payload.ftpPassword.length > 0) {
      nextSecrets.ftpPassword = payload.ftpPassword.slice(0, 500);
      secretsChanged = true;
    }

    if (payload.clearMcpToken) {
      delete nextSecrets.mcpTokenHash;
      delete nextSecrets.mcpTokenMask;
      secretsChanged = true;
    } else {
      if (typeof payload.mcpTokenHash === 'string' && /^[a-f0-9]{64}$/i.test(payload.mcpTokenHash)) {
        nextSecrets.mcpTokenHash = payload.mcpTokenHash.toLowerCase();
        secretsChanged = true;
      }
      if (typeof payload.mcpTokenMask === 'string' && payload.mcpTokenMask.trim()) {
        nextSecrets.mcpTokenMask = payload.mcpTokenMask.trim().slice(0, 40);
        secretsChanged = true;
      }
    }

    if (secretsChanged) {
      nextSecrets.updatedAt = new Date().toISOString();
      repositoryStore.saveAdminSecrets(nextSecrets);
    }

    this.lastHydratedAt = Date.now();
    repositoryStore.addLog({
      level: 'info',
      service: 'ConnectionsService',
      message: `Conexões atualizadas: MCP=${next.mcp.enabled ? 'ativo' : 'pausado'}, FTP=${next.ftp.enabled ? 'ativo' : 'pausado'} (${next.ftp.protocol.toUpperCase()}).`,
    });

    return {
      config: next,
      secretsStatus: this.getSecretsStatus(),
    };
  }

  quickConnectSetup(params: {
    allowWrite?: boolean;
    reqHost?: string;
    proto?: string;
  }): AdminConnectionsResponse & {
    generatedToken?: string;
    generatedTokenHash?: string;
    generatedTokenMask?: string;
  } {
    const current = this.getConfig();
    const mergedHosts = Array.from(
      new Set([
        ...DEFAULT_OAUTH_REDIRECT_HOSTS,
        ...(current.mcp.oauth.allowedRedirectHosts || []),
      ])
    ).slice(0, 30);

    const next = sanitizeConnectionsConfig(
      {
        mcp: {
          ...current.mcp,
          enabled: true,
          authMode: 'both',
          allowDirectoryList: true,
          allowFileRead: true,
          allowFileWrite:
            typeof params.allowWrite === 'boolean'
              ? params.allowWrite
              : current.mcp.allowFileWrite,
          oauth: {
            ...current.mcp.oauth,
            enabled: true,
            allowDynamicRegistration: true,
            requirePkce: true,
            allowedRedirectHosts: mergedHosts,
          },
        },
        ftp: current.ftp,
      },
      current
    );
    repositoryStore.saveConnectionsConfig(next);
    this.lastHydratedAt = Date.now();

    let generatedToken: string | undefined;
    let generatedTokenHash: string | undefined;
    let generatedTokenMask: string | undefined;

    if (!this.getSecretsStatus().hasMcpToken) {
      const gen = this.generateMcpToken();
      generatedToken = gen.token;
      generatedTokenHash = gen.tokenHash;
      generatedTokenMask = gen.tokenMask;
    }

    repositoryStore.addLog({
      level: 'info',
      service: 'ConnectionsService',
      message: `Conexão universal ativada (OAuth 2.1 + DCR + PKCE + Bearer, ${next.mcp.oauth.allowedRedirectHosts.length} hosts confiáveis, escrita=${next.mcp.allowFileWrite ? 'sim' : 'não'}).`,
    });
    repositoryStore.addMcpActivity({
      tool: 'setup:quick_connect',
      status: 'ok',
      message: `Conexão automática ativada para ${next.mcp.oauth.allowedRedirectHosts.length} plataformas de IA.`,
    });

    return {
      config: next,
      secretsStatus: this.getSecretsStatus(),
      mcpEndpointUrl: this.buildEndpointUrl(params.reqHost, params.proto),
      oauthUrls: OAuthMcpService.buildDiscoveryUrls(params.reqHost, params.proto),
      oauthClients: OAuthMcpService.listPublicClients(),
      oauthSessions: OAuthMcpService.listPublicTokenSessions(),
      availableRoots: [...AVAILABLE_MCP_ROOTS],
      recentActivity: repositoryStore.getMcpActivity(35),
      ...(generatedToken
        ? { generatedToken, generatedTokenHash, generatedTokenMask }
        : {}),
    };
  }

  async runSelfTest(reqHost?: string, proto?: string): Promise<ConnectionSelfTestResult> {
    const started = Date.now();
    const cfg = this.getConfig().mcp;
    const secrets = this.getSecretsStatus();
    const urls = OAuthMcpService.buildDiscoveryUrls(reqHost, proto);
    const checks: ConnectionSelfTestCheck[] = [];

    checks.push({
      id: 'mcp-enabled',
      label: 'Servidor MCP ativo',
      ok: cfg.enabled,
      detail: cfg.enabled
        ? `Ativo em ${this.buildEndpointUrl(reqHost, proto)}`
        : 'Desativado — clique em "Ativar Conexão Universal".',
    });

    const prmValid =
      /^https?:\/\//i.test(urls.protectedResourceMetadataUrl) &&
      /^https?:\/\//i.test(urls.authorizationServerMetadataUrl) &&
      /^https?:\/\//i.test(urls.authorizationEndpoint) &&
      /^https?:\/\//i.test(urls.tokenEndpoint);
    checks.push({
      id: 'oauth-discovery',
      label: 'Descoberta OAuth 2.1 (RFC 9728 / 8414)',
      ok: cfg.oauth.enabled && prmValid,
      detail:
        cfg.oauth.enabled && prmValid
          ? `OAuth pronto (${cfg.oauth.requirePkce ? 'PKCE S256 ativo' : 'PKCE opcional'})`
          : 'OAuth 2.1 desativado ou URLs de descoberta inválidas.',
    });

    const hostCount = cfg.oauth.allowedRedirectHosts.length;
    checks.push({
      id: 'dcr-hosts',
      label: 'Registro Dinâmico (DCR) e hosts confiáveis',
      ok: cfg.oauth.enabled && cfg.oauth.allowDynamicRegistration && hostCount > 0,
      detail:
        cfg.oauth.enabled && cfg.oauth.allowDynamicRegistration && hostCount > 0
          ? `${hostCount} plataformas de IA liberadas com registro automático.`
          : 'Ative o Registro Dinâmico (DCR) e mantenha ao menos 1 host permitido.',
    });

    const oauthReady =
      (cfg.authMode === 'oauth' || cfg.authMode === 'both') && cfg.oauth.enabled;
    const bearerReady =
      (cfg.authMode === 'bearer' || cfg.authMode === 'both') && secrets.hasMcpToken;
    checks.push({
      id: 'auth-ready',
      label: 'Credenciais de autenticação prontas',
      ok: oauthReady || bearerReady,
      detail:
        oauthReady && bearerReady
          ? 'OAuth 2.1 e Bearer Token configurados e prontos.'
          : oauthReady
            ? 'OAuth 2.1 pronto (ChatGPT, Claude, Cursor, VS Code).'
            : bearerReady
              ? 'Bearer Token pronto para clientes IDE/cURL.'
              : 'Nenhum método de autenticação disponível.',
    });

    let toolsCount = 0;
    let probeOk = false;
    let probeDetail = 'Falha ao sondar ferramentas MCP.';
    try {
      const initRes = await this.handleMcpJsonRpc({
        jsonrpc: '2.0',
        id: 'self-test-init',
        method: 'initialize',
        params: {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: {},
          clientInfo: { name: 'megastream-self-test', version: '1.0.0' },
        },
      });
      const listRes = await this.handleMcpJsonRpc({
        jsonrpc: '2.0',
        id: 'self-test-tools',
        method: 'tools/list',
      });
      const initPayload = initRes.payload as { result?: { serverInfo?: { name?: string } } } | null;
      const listPayload = listRes.payload as { result?: { tools?: unknown[] } } | null;
      const tools = Array.isArray(listPayload?.result?.tools) ? listPayload.result.tools : [];
      toolsCount = tools.length;
      probeOk = Boolean(initPayload?.result?.serverInfo?.name) && toolsCount > 0;
      probeDetail = probeOk
        ? `${toolsCount} ferramentas disponíveis (escrita ${cfg.allowFileWrite ? 'liberada' : 'bloqueada'}).`
        : 'Handshake MCP não retornou ferramentas.';
    } catch (err) {
      probeDetail = err instanceof Error ? err.message : probeDetail;
    }
    checks.push({
      id: 'mcp-probe',
      label: 'Teste interno JSON-RPC (initialize + tools/list)',
      ok: probeOk,
      detail: probeDetail,
    });

    return {
      overallOk: checks.every((c) => c.ok),
      latencyMs: Date.now() - started,
      checkedAt: new Date().toISOString(),
      checks,
      toolsCount,
    };
  }

  generateMcpToken(): {
    token: string;
    tokenHash: string;
    tokenMask: string;
    secretsStatus: IntegrationConnectionSecretsStatus;
  } {
    const raw = `ms_mcp_${crypto.randomBytes(24).toString('base64url')}`;
    const tokenHash = hashToken(raw);
    const tokenMask = maskTokenPreview(raw);

    const secrets = repositoryStore.getAdminSecrets();
    repositoryStore.saveAdminSecrets({
      ...secrets,
      mcpTokenHash: tokenHash,
      mcpTokenMask: tokenMask,
      updatedAt: new Date().toISOString(),
    });

    repositoryStore.addLog({
      level: 'info',
      service: 'ConnectionsService',
      message: 'Novo token de acesso MCP gerado pelo administrador.',
    });
    repositoryStore.addMcpActivity({
      tool: 'auth:rotate_token',
      status: 'ok',
      message: 'Token MCP gerado/rotacionado.',
    });

    return {
      token: raw,
      tokenHash,
      tokenMask,
      secretsStatus: this.getSecretsStatus(),
    };
  }

  revokeMcpToken(): IntegrationConnectionSecretsStatus {
    const secrets = repositoryStore.getAdminSecrets();
    const next: StoredAdminSecrets = { ...secrets, updatedAt: new Date().toISOString() };
    delete next.mcpTokenHash;
    delete next.mcpTokenMask;
    repositoryStore.saveAdminSecrets(next);

    repositoryStore.addLog({
      level: 'warn',
      service: 'ConnectionsService',
      message: 'Token de acesso MCP revogado pelo administrador.',
    });
    repositoryStore.addMcpActivity({
      tool: 'auth:revoke_token',
      status: 'ok',
      message: 'Token MCP revogado.',
    });
    return this.getSecretsStatus();
  }

  verifyMcpRequest(
    authHeader?: string,
    customHeader?: string
  ):
    | { ok: true; method: 'oauth' | 'bearer'; scopes?: McpOAuthScope[]; clientName?: string }
    | { ok: false; reason: string } {
    const mcpCfg = this.getConfig().mcp;
    const rawHeader =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : typeof customHeader === 'string'
          ? customHeader.trim()
          : '';
    if (!rawHeader || rawHeader.length < 12) {
      return { ok: false, reason: 'Token de autenticação ausente.' };
    }

    const allowOAuth = (mcpCfg.authMode === 'oauth' || mcpCfg.authMode === 'both') && mcpCfg.oauth.enabled;
    const allowBearer = mcpCfg.authMode === 'bearer' || mcpCfg.authMode === 'both';

    if (allowOAuth && (rawHeader.startsWith('ms_oa_') || rawHeader.startsWith('ms_oa2_'))) {
      const oauth = OAuthMcpService.verifyOAuthAccessToken(rawHeader);
      if (oauth) {
        return {
          ok: true,
          method: 'oauth',
          scopes: oauth.scopes,
          clientName: oauth.clientName,
        };
      }
      return { ok: false, reason: 'Token OAuth inválido ou expirado.' };
    }

    if (allowBearer && this.verifyMcpAuthHeader(authHeader, customHeader)) {
      return { ok: true, method: 'bearer' };
    }

    return { ok: false, reason: 'Credencial MCP inválida para o modo de autenticação configurado.' };
  }

  verifyMcpAuthHeader(authHeader?: string, customHeader?: string): boolean {
    const rawHeader =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : typeof customHeader === 'string'
          ? customHeader.trim()
          : '';
    if (!rawHeader || rawHeader.length < 12) return false;

    const incomingHash = hashToken(rawHeader);
    const secrets = repositoryStore.getAdminSecrets();
    const customHash = secrets.mcpTokenHash?.trim().toLowerCase() ?? '';
    if (customHash && timingSafeHexEqual(incomingHash, customHash)) {
      return true;
    }

    const envToken = process.env.MCP_ACCESS_TOKEN?.trim() ?? '';
    if (envToken && timingSafeHexEqual(incomingHash, hashToken(envToken))) {
      return true;
    }

    return false;
  }

  private getActiveFtpPassword(overridePassword?: string): string {
    if (typeof overridePassword === 'string' && overridePassword.length > 0) {
      return overridePassword;
    }
    const secrets = repositoryStore.getAdminSecrets();
    if (secrets.ftpPassword && secrets.ftpPassword.length > 0) {
      return secrets.ftpPassword;
    }
    return process.env.FTP_PASSWORD ?? '';
  }

  private async resolveSafeAbsolutePath(
    rawPath: string,
    allowedRoots: readonly string[],
    mode: 'read' | 'write' | 'delete' | 'ftp_push',
    mustExist = true
  ): Promise<{ ok: true; absPath: string; relPath: string } | { ok: false; error: string }> {
    const check = isWorkspacePathAllowed(rawPath, allowedRoots, mode);
    if (!check.allowed || !check.normalizedPath) {
      return { ok: false, error: check.reason || 'Caminho não permitido.' };
    }

    const absPath = path.resolve(WORKSPACE_ROOT, check.normalizedPath);
    if (!absPath.startsWith(WORKSPACE_ROOT + path.sep)) {
      return { ok: false, error: 'Acesso fora do diretório do projeto bloqueado.' };
    }

    if (mustExist) {
      try {
        const real = await fs.realpath(absPath);
        if (!real.startsWith(WORKSPACE_ROOT + path.sep) && real !== WORKSPACE_ROOT) {
          return { ok: false, error: 'Link simbólico fora do projeto bloqueado.' };
        }
      } catch {
        return { ok: false, error: `Arquivo ou pasta não encontrado: ${check.normalizedPath}` };
      }
    } else {
      // Ensure nearest existing parent stays inside WORKSPACE_ROOT
      let cursor = path.dirname(absPath);
      while (cursor !== WORKSPACE_ROOT && cursor.startsWith(WORKSPACE_ROOT + path.sep)) {
        try {
          const realParent = await fs.realpath(cursor);
          if (!realParent.startsWith(WORKSPACE_ROOT + path.sep) && realParent !== WORKSPACE_ROOT) {
            return { ok: false, error: 'Diretório pai aponta para fora do projeto.' };
          }
          break;
        } catch {
          const nextCursor = path.dirname(cursor);
          if (nextCursor === cursor) break;
          cursor = nextCursor;
        }
      }
    }

    return { ok: true, absPath, relPath: check.normalizedPath };
  }

  private hasScope(scopes: McpOAuthScope[] | undefined, required: McpOAuthScope): boolean {
    if (!scopes) return true; // Static admin Bearer token inherits server-level toggles
    return scopes.includes(required);
  }

  private getMcpTools(mcpCfg: McpServerConfig, scopes?: McpOAuthScope[]): McpToolDefinition[] {
    const tools: McpToolDefinition[] = [
      {
        name: 'project_info',
        description: 'Retorna informações gerais do projeto e permissões ativas no servidor MCP.',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
    ];

    if (mcpCfg.allowDirectoryList && this.hasScope(scopes, 'mcp:read')) {
      tools.push({
        name: 'list_files',
        description: 'Lista arquivos e pastas permitidos do projeto.',
        inputSchema: {
          type: 'object',
          properties: {
            path: {
              type: 'string',
              description: 'Caminho relativo (vazio para listar a raiz permitida). Ex: src/pages',
            },
            recursive: {
              type: 'boolean',
              description: 'Se verdadeiro, lista até 3 níveis de profundidade (máx. 200 itens).',
            },
          },
        },
      });
    }

    if (mcpCfg.allowFileRead && this.hasScope(scopes, 'mcp:read')) {
      tools.push(
        {
          name: 'read_file',
          description: 'Lê o conteúdo UTF-8 de um arquivo permitido do projeto.',
          inputSchema: {
            type: 'object',
            properties: {
              path: { type: 'string', description: 'Caminho relativo do arquivo. Ex: src/App.tsx' },
            },
            required: ['path'],
          },
        },
        {
          name: 'search_code',
          description: 'Busca texto simples nos arquivos permitidos do projeto.',
          inputSchema: {
            type: 'object',
            properties: {
              query: { type: 'string', description: 'Texto a buscar (mín. 2 caracteres).' },
              path: { type: 'string', description: 'Pasta relativa opcional. Ex: src' },
              maxResults: { type: 'number', description: 'Máximo de ocorrências (1 a 50).' },
            },
            required: ['query'],
          },
        }
      );
    }

    if (mcpCfg.allowFileWrite && this.hasScope(scopes, 'mcp:write')) {
      tools.push(
        {
          name: 'write_file',
          description: 'Cria ou sobrescreve um arquivo UTF-8 dentro das pastas permitidas.',
          inputSchema: {
            type: 'object',
            properties: {
              path: { type: 'string', description: 'Caminho relativo do arquivo.' },
              content: { type: 'string', description: 'Conteúdo completo do arquivo.' },
            },
            required: ['path', 'content'],
          },
        },
        {
          name: 'patch_file',
          description: 'Substitui um trecho exato de texto dentro de um arquivo permitido.',
          inputSchema: {
            type: 'object',
            properties: {
              path: { type: 'string', description: 'Caminho relativo do arquivo.' },
              search: { type: 'string', description: 'Trecho exato a localizar.' },
              replace: { type: 'string', description: 'Novo trecho para substituir.' },
            },
            required: ['path', 'search', 'replace'],
          },
        }
      );
    }

    if (mcpCfg.allowFileDelete && this.hasScope(scopes, 'mcp:delete')) {
      tools.push({
        name: 'delete_file',
        description: 'Remove um arquivo (não pastas) dentro das raízes permitidas.',
        inputSchema: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Caminho relativo do arquivo.' },
          },
          required: ['path'],
        },
      });
    }

    return tools;
  }

  private async listWorkspaceTree(
    baseRelPath: string,
    allowedRoots: readonly string[],
    recursive: boolean,
    maxEntries = 200
  ): Promise<Array<{ path: string; type: 'file' | 'directory'; size?: number }>> {
    const results: Array<{ path: string; type: 'file' | 'directory'; size?: number }> = [];

    if (!baseRelPath) {
      for (const root of allowedRoots) {
        try {
          const stat = await fs.stat(path.resolve(WORKSPACE_ROOT, root));
          if (stat.isDirectory()) {
            results.push({ path: root, type: 'directory' });
            if (recursive && results.length < maxEntries) {
              await this.walkDirectory(root, allowedRoots, 1, 3, maxEntries, results);
            }
          }
        } catch {
          // Skip missing root
        }
      }
      for (const file of ALLOWED_ROOT_CONFIG_FILES) {
        if (results.length >= maxEntries) break;
        try {
          const stat = await fs.stat(path.resolve(WORKSPACE_ROOT, file));
          if (stat.isFile()) {
            results.push({ path: file, type: 'file', size: stat.size });
          }
        } catch {
          // Skip missing file
        }
      }
      return results;
    }

    const cleanBase = sanitizeRelativeWorkspacePath(baseRelPath);
    if (!cleanBase) throw new Error('Caminho inválido.');
    const top = cleanBase.split('/')[0]?.toLowerCase() ?? '';
    if (!allowedRoots.map((r) => r.toLowerCase()).includes(top) || isSensitiveWorkspacePath(cleanBase)) {
      throw new Error('Diretório não permitido.');
    }
    const resolved = path.resolve(WORKSPACE_ROOT, cleanBase);
    if (!resolved.startsWith(WORKSPACE_ROOT + path.sep)) {
      throw new Error('Diretório fora do projeto.');
    }
    await this.walkDirectory(cleanBase, allowedRoots, 0, recursive ? 3 : 0, maxEntries, results);
    return results;
  }

  private async walkDirectory(
    relDir: string,
    allowedRoots: readonly string[],
    depth: number,
    maxDepth: number,
    maxEntries: number,
    results: Array<{ path: string; type: 'file' | 'directory'; size?: number }>
  ): Promise<void> {
    if (results.length >= maxEntries) return;
    const absDir = path.resolve(WORKSPACE_ROOT, relDir);
    if (!absDir.startsWith(WORKSPACE_ROOT + path.sep)) return;

    const entries = await fs.readdir(absDir, { withFileTypes: true });
    for (const entry of entries) {
      if (results.length >= maxEntries) break;
      if (entry.isSymbolicLink()) continue;
      if (BLOCKED_DIR_SEGMENTS.has(entry.name.toLowerCase())) continue;
      const childRel = `${relDir}/${entry.name}`;
      if (isSensitiveWorkspacePath(childRel)) continue;

      if (entry.isDirectory()) {
        results.push({ path: childRel, type: 'directory' });
        if (depth < maxDepth) {
          await this.walkDirectory(childRel, allowedRoots, depth + 1, maxDepth, maxEntries, results);
        }
      } else if (entry.isFile()) {
        try {
          const stat = await fs.stat(path.resolve(WORKSPACE_ROOT, childRel));
          results.push({ path: childRel, type: 'file', size: stat.size });
        } catch {
          results.push({ path: childRel, type: 'file' });
        }
      }
    }
  }

  private async executeMcpTool(
    toolName: string,
    args: Record<string, unknown>,
    mcpCfg: McpServerConfig,
    scopes?: McpOAuthScope[]
  ): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }> {
    const maxBytes = mcpCfg.maxFileSizeKb * 1024;

    if (toolName === 'project_info') {
      repositoryStore.addMcpActivity({
        tool: 'project_info',
        status: 'ok',
        message: 'Metadados do projeto consultados.',
      });
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                name: 'MegaStream',
                protocolVersion: MCP_PROTOCOL_VERSION,
                allowedRoots: mcpCfg.allowedRoots,
                permissions: {
                  read: mcpCfg.allowFileRead && this.hasScope(scopes, 'mcp:read'),
                  list: mcpCfg.allowDirectoryList && this.hasScope(scopes, 'mcp:read'),
                  write: mcpCfg.allowFileWrite && this.hasScope(scopes, 'mcp:write'),
                  delete: mcpCfg.allowFileDelete && this.hasScope(scopes, 'mcp:delete'),
                },
                maxFileSizeKb: mcpCfg.maxFileSizeKb,
              },
              null,
              2
            ),
          },
        ],
      };
    }

    if (toolName === 'list_files') {
      if (!mcpCfg.allowDirectoryList || !this.hasScope(scopes, 'mcp:read')) {
        repositoryStore.addMcpActivity({
          tool: 'list_files',
          status: 'denied',
          message: 'Listagem desabilitada nas configurações ou escopo OAuth insuficiente.',
        });
        return { isError: true, content: [{ type: 'text', text: 'Listagem de arquivos desabilitada.' }] };
      }
      const relPath = typeof args.path === 'string' ? args.path.trim() : '';
      const recursive = Boolean(args.recursive);
      const list = await this.listWorkspaceTree(relPath, mcpCfg.allowedRoots, recursive);
      repositoryStore.addMcpActivity({
        tool: 'list_files',
        targetPath: relPath || '/',
        status: 'ok',
        message: `${list.length} itens listados.`,
      });
      return { content: [{ type: 'text', text: JSON.stringify(list, null, 2) }] };
    }

    if (toolName === 'read_file') {
      if (!mcpCfg.allowFileRead || !this.hasScope(scopes, 'mcp:read')) {
        repositoryStore.addMcpActivity({
          tool: 'read_file',
          targetPath: String(args.path || ''),
          status: 'denied',
          message: 'Leitura desabilitada nas configurações ou escopo OAuth insuficiente.',
        });
        return { isError: true, content: [{ type: 'text', text: 'Leitura de arquivos desabilitada.' }] };
      }
      const check = await this.resolveSafeAbsolutePath(
        String(args.path || ''),
        mcpCfg.allowedRoots,
        'read',
        true
      );
      if (!check.ok) {
        repositoryStore.addMcpActivity({
          tool: 'read_file',
          targetPath: String(args.path || '').slice(0, 120),
          status: 'denied',
          message: check.error,
        });
        return { isError: true, content: [{ type: 'text', text: check.error }] };
      }
      const stat = await fs.stat(check.absPath);
      if (!stat.isFile()) {
        return { isError: true, content: [{ type: 'text', text: 'O caminho informado não é um arquivo.' }] };
      }
      if (stat.size > maxBytes) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Arquivo excede o limite de ${mcpCfg.maxFileSizeKb} KB.` }],
        };
      }
      const text = await fs.readFile(check.absPath, 'utf-8');
      repositoryStore.addMcpActivity({
        tool: 'read_file',
        targetPath: check.relPath,
        status: 'ok',
        message: `Leitura concluída (${stat.size} bytes).`,
      });
      return { content: [{ type: 'text', text }] };
    }

    if (toolName === 'search_code') {
      if (!mcpCfg.allowFileRead || !this.hasScope(scopes, 'mcp:read')) {
        return { isError: true, content: [{ type: 'text', text: 'Leitura de arquivos desabilitada.' }] };
      }
      const query = typeof args.query === 'string' ? args.query.trim() : '';
      if (query.length < 2) {
        return { isError: true, content: [{ type: 'text', text: 'A busca precisa de ao menos 2 caracteres.' }] };
      }
      const basePath = typeof args.path === 'string' ? args.path.trim() : '';
      const maxResults = Math.max(1, Math.min(50, Number(args.maxResults) || 25));
      const tree = await this.listWorkspaceTree(basePath, mcpCfg.allowedRoots, true, 250);
      const qLower = query.toLowerCase();
      const matches: Array<{ path: string; line: number; snippet: string }> = [];

      for (const item of tree) {
        if (item.type !== 'file' || matches.length >= maxResults) continue;
        if ((item.size ?? 0) > maxBytes) continue;
        const resolved = await this.resolveSafeAbsolutePath(item.path, mcpCfg.allowedRoots, 'read', true);
        if (!resolved.ok) continue;
        try {
          const content = await fs.readFile(resolved.absPath, 'utf-8');
          const lines = content.split('\n');
          for (let i = 0; i < lines.length; i += 1) {
            if (lines[i].toLowerCase().includes(qLower)) {
              matches.push({
                path: item.path,
                line: i + 1,
                snippet: lines[i].trim().slice(0, 200),
              });
              if (matches.length >= maxResults) break;
            }
          }
        } catch {
          // Skip binary or unreadable file
        }
      }

      repositoryStore.addMcpActivity({
        tool: 'search_code',
        targetPath: basePath || '/',
        status: 'ok',
        message: `${matches.length} correspondências encontradas.`,
      });
      return { content: [{ type: 'text', text: JSON.stringify(matches, null, 2) }] };
    }

    if (toolName === 'write_file') {
      if (!mcpCfg.allowFileWrite || !this.hasScope(scopes, 'mcp:write')) {
        repositoryStore.addMcpActivity({
          tool: 'write_file',
          targetPath: String(args.path || ''),
          status: 'denied',
          message: 'Escrita desabilitada nas configurações ou escopo OAuth insuficiente.',
        });
        return { isError: true, content: [{ type: 'text', text: 'Escrita de arquivos desabilitada no painel.' }] };
      }
      const content = typeof args.content === 'string' ? args.content : null;
      if (content === null) {
        return { isError: true, content: [{ type: 'text', text: 'Parâmetro content inválido.' }] };
      }
      if (Buffer.byteLength(content, 'utf-8') > maxBytes) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Conteúdo excede o limite de ${mcpCfg.maxFileSizeKb} KB.` }],
        };
      }
      const check = await this.resolveSafeAbsolutePath(
        String(args.path || ''),
        mcpCfg.allowedRoots,
        'write',
        false
      );
      if (!check.ok) {
        repositoryStore.addMcpActivity({
          tool: 'write_file',
          targetPath: String(args.path || '').slice(0, 120),
          status: 'denied',
          message: check.error,
        });
        return { isError: true, content: [{ type: 'text', text: check.error }] };
      }
      try {
        await fs.mkdir(path.dirname(check.absPath), { recursive: true });
        await fs.writeFile(check.absPath, content, 'utf-8');
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code === 'EROFS' || code === 'EACCES' || code === 'EPERM') {
          return {
            isError: true,
            content: [
              {
                type: 'text',
                text: 'O sistema de arquivos desta hospedagem serverless (ex.: Vercel) é somente leitura. As permissões MCP de edição estão ativas, mas para gravar arquivos diretamente no disco use um servidor Node persistente ou sincronize via Git/FTP.',
              },
            ],
          };
        }
        throw err;
      }
      repositoryStore.addMcpActivity({
        tool: 'write_file',
        targetPath: check.relPath,
        status: 'ok',
        message: `Arquivo salvo (${Buffer.byteLength(content, 'utf-8')} bytes).`,
      });
      return {
        content: [{ type: 'text', text: `Arquivo "${check.relPath}" salvo com sucesso.` }],
      };
    }

    if (toolName === 'patch_file') {
      if (!mcpCfg.allowFileWrite || !this.hasScope(scopes, 'mcp:write')) {
        repositoryStore.addMcpActivity({
          tool: 'patch_file',
          targetPath: String(args.path || ''),
          status: 'denied',
          message: 'Edição desabilitada nas configurações ou escopo OAuth insuficiente.',
        });
        return { isError: true, content: [{ type: 'text', text: 'Edição de arquivos desabilitada no painel.' }] };
      }
      const search = typeof args.search === 'string' ? args.search : '';
      const replace = typeof args.replace === 'string' ? args.replace : '';
      if (!search) {
        return { isError: true, content: [{ type: 'text', text: 'Parâmetro search obrigatório.' }] };
      }
      const check = await this.resolveSafeAbsolutePath(
        String(args.path || ''),
        mcpCfg.allowedRoots,
        'write',
        true
      );
      if (!check.ok) {
        repositoryStore.addMcpActivity({
          tool: 'patch_file',
          targetPath: String(args.path || '').slice(0, 120),
          status: 'denied',
          message: check.error,
        });
        return { isError: true, content: [{ type: 'text', text: check.error }] };
      }
      const current = await fs.readFile(check.absPath, 'utf-8');
      if (!current.includes(search)) {
        return {
          isError: true,
          content: [{ type: 'text', text: 'Trecho informado em search não foi encontrado no arquivo.' }],
        };
      }
      const updated = current.replace(search, replace);
      if (Buffer.byteLength(updated, 'utf-8') > maxBytes) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Resultado excede o limite de ${mcpCfg.maxFileSizeKb} KB.` }],
        };
      }
      try {
        await fs.writeFile(check.absPath, updated, 'utf-8');
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code === 'EROFS' || code === 'EACCES' || code === 'EPERM') {
          return {
            isError: true,
            content: [
              {
                type: 'text',
                text: 'O sistema de arquivos desta hospedagem serverless (ex.: Vercel) é somente leitura. As permissões MCP de edição estão ativas, mas para aplicar patches no disco use um servidor Node persistente ou sincronize via Git/FTP.',
              },
            ],
          };
        }
        throw err;
      }
      repositoryStore.addMcpActivity({
        tool: 'patch_file',
        targetPath: check.relPath,
        status: 'ok',
        message: 'Patch aplicado com sucesso.',
      });
      return {
        content: [{ type: 'text', text: `Patch aplicado com sucesso em "${check.relPath}".` }],
      };
    }

    if (toolName === 'delete_file') {
      if (!mcpCfg.allowFileDelete || !this.hasScope(scopes, 'mcp:delete')) {
        repositoryStore.addMcpActivity({
          tool: 'delete_file',
          targetPath: String(args.path || ''),
          status: 'denied',
          message: 'Exclusão desabilitada nas configurações ou escopo OAuth insuficiente.',
        });
        return { isError: true, content: [{ type: 'text', text: 'Exclusão de arquivos desabilitada no painel.' }] };
      }
      const check = await this.resolveSafeAbsolutePath(
        String(args.path || ''),
        mcpCfg.allowedRoots,
        'delete',
        true
      );
      if (!check.ok) {
        repositoryStore.addMcpActivity({
          tool: 'delete_file',
          targetPath: String(args.path || '').slice(0, 120),
          status: 'denied',
          message: check.error,
        });
        return { isError: true, content: [{ type: 'text', text: check.error }] };
      }
      const stat = await fs.stat(check.absPath);
      if (!stat.isFile()) {
        return { isError: true, content: [{ type: 'text', text: 'Somente arquivos individuais podem ser removidos.' }] };
      }
      try {
        await fs.unlink(check.absPath);
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code === 'EROFS' || code === 'EACCES' || code === 'EPERM') {
          return {
            isError: true,
            content: [
              {
                type: 'text',
                text: 'O sistema de arquivos desta hospedagem serverless (ex.: Vercel) é somente leitura. As permissões MCP de exclusão estão ativas, mas não podem modificar o bundle implantado na Vercel.',
              },
            ],
          };
        }
        throw err;
      }
      repositoryStore.addMcpActivity({
        tool: 'delete_file',
        targetPath: check.relPath,
        status: 'ok',
        message: 'Arquivo removido.',
      });
      return { content: [{ type: 'text', text: `Arquivo "${check.relPath}" removido com sucesso.` }] };
    }

    return { isError: true, content: [{ type: 'text', text: `Ferramenta desconhecida: ${toolName}` }] };
  }

  async handleMcpJsonRpc(
    body: unknown,
    authContext?: { method: 'oauth' | 'bearer'; scopes?: McpOAuthScope[]; clientName?: string }
  ): Promise<{ status: number; payload: unknown | null }> {
    const req = (body ?? {}) as JsonRpcRequest;
    const id = req.id ?? null;
    const method = typeof req.method === 'string' ? req.method : '';

    if (method === 'notifications/initialized' || method.startsWith('notifications/')) {
      return { status: 202, payload: null };
    }

    const mcpCfg = this.getConfig().mcp;
    const scopes = authContext?.scopes;

    try {
      if (method === 'initialize') {
        repositoryStore.addMcpActivity({
          tool: 'initialize',
          targetPath: authContext?.clientName,
          status: 'ok',
          message:
            authContext?.method === 'oauth'
              ? `Cliente OAuth "${authContext.clientName || 'IA'}" conectado (${(scopes ?? []).join(', ')}).`
              : 'Cliente IA conectado ao servidor MCP via Bearer Token.',
        });
        return {
          status: 200,
          payload: {
            jsonrpc: '2.0',
            id,
            result: {
              protocolVersion: MCP_PROTOCOL_VERSION,
              capabilities: {
                tools: { listChanged: false },
                resources: { listChanged: false },
              },
              serverInfo: {
                name: 'megastream-project-mcp',
                version: '1.1.0',
              },
            },
          },
        };
      }

      if (method === 'ping') {
        return { status: 200, payload: { jsonrpc: '2.0', id, result: {} } };
      }

      if (method === 'tools/list') {
        return {
          status: 200,
          payload: {
            jsonrpc: '2.0',
            id,
            result: { tools: this.getMcpTools(mcpCfg, scopes) },
          },
        };
      }

      if (method === 'tools/call') {
        const name = typeof req.params?.name === 'string' ? req.params.name : '';
        const args =
          req.params?.arguments && typeof req.params.arguments === 'object'
            ? (req.params.arguments as Record<string, unknown>)
            : {};
        const result = await this.executeMcpTool(name, args, mcpCfg, scopes);
        return { status: 200, payload: { jsonrpc: '2.0', id, result } };
      }

      if (method === 'resources/list') {
        return {
          status: 200,
          payload: {
            jsonrpc: '2.0',
            id,
            result: {
              resources: [
                {
                  uri: 'project://structure',
                  name: 'Estrutura do Projeto MegaStream',
                  description: 'Árvore de arquivos permitidos no workspace.',
                  mimeType: 'application/json',
                },
              ],
            },
          },
        };
      }

      if (method === 'resources/read') {
        const uri = typeof req.params?.uri === 'string' ? req.params.uri : '';
        if (uri !== 'project://structure' || !mcpCfg.allowDirectoryList || !this.hasScope(scopes, 'mcp:read')) {
          return {
            status: 200,
            payload: {
              jsonrpc: '2.0',
              id,
              error: { code: -32602, message: 'Recurso não encontrado ou desabilitado.' },
            },
          };
        }
        const tree = await this.listWorkspaceTree('', mcpCfg.allowedRoots, true, 200);
        return {
          status: 200,
          payload: {
            jsonrpc: '2.0',
            id,
            result: {
              contents: [
                {
                  uri,
                  mimeType: 'application/json',
                  text: JSON.stringify(tree, null, 2),
                },
              ],
            },
          },
        };
      }

      return {
        status: 200,
        payload: {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Método MCP não suportado: ${method}` },
        },
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro interno no servidor MCP.';
      repositoryStore.addMcpActivity({
        tool: method || 'unknown',
        status: 'error',
        message,
      });
      return {
        status: 200,
        payload: {
          jsonrpc: '2.0',
          id,
          error: { code: -32000, message },
        },
      };
    }
  }

  private async validateFtpHostPublic(rawHost: string): Promise<string> {
    const host = sanitizeFtpHost(rawHost);
    if (!host) {
      throw new Error('Informe um host FTP/FTPS válido (ex: ftp.seudominio.com).');
    }
    if (isBlockedOutboundHost(host)) {
      throw new Error('Endereços locais ou privados são bloqueados para conexões FTP.');
    }

    const records = await dns.lookup(host, { all: true }).catch(() => []);
    if (records.length === 0) {
      throw new Error(`Não foi possível resolver o host FTP "${host}".`);
    }
    for (const rec of records) {
      if (isBlockedOutboundHost(rec.address)) {
        throw new Error('O host FTP resolve para um endereço interno/bloqueado por segurança.');
      }
    }
    return host;
  }

  private async withFtpClient<T>(
    overrideConfig: Partial<FtpConnectionConfig> | undefined,
    overridePassword: string | undefined,
    fn: (client: FtpClient, cfg: FtpConnectionConfig) => Promise<T>
  ): Promise<{ result: T; latencyMs: number; cfg: FtpConnectionConfig }> {
    const cfg = sanitizeFtpConfig(overrideConfig, this.getConfig().ftp);
    const host = await this.validateFtpHostPublic(cfg.host);
    if (!cfg.username) {
      throw new Error('Informe o usuário FTP antes de conectar.');
    }
    const password = this.getActiveFtpPassword(overridePassword);
    if (!password) {
      throw new Error('Informe e salve a senha FTP antes de conectar.');
    }

    const client = new FtpClient(10_000);
    client.ftp.verbose = false;
    const started = Date.now();
    try {
      await client.access({
        host,
        port: cfg.port,
        user: cfg.username,
        password,
        secure: cfg.protocol === 'ftps',
        secureOptions:
          cfg.protocol === 'ftps' ? { rejectUnauthorized: cfg.rejectUnauthorized } : undefined,
      });
      if (!cfg.passive) {
        // Note: basic-ftp uses passive mode by default; active mode isn't generally viable behind cloud NAT
      }
      const result = await fn(client, { ...cfg, host });
      return { result, latencyMs: Date.now() - started, cfg: { ...cfg, host } };
    } finally {
      client.close();
    }
  }

  async testFtpConnection(
    overrideConfig?: Partial<FtpConnectionConfig>,
    overridePassword?: string
  ): Promise<FtpOperationResult> {
    const started = Date.now();
    try {
      const { result, latencyMs, cfg } = await this.withFtpClient(
        overrideConfig,
        overridePassword,
        async (client, resolvedCfg) => {
          const remoteDir = sanitizeRemotePath(resolvedCfg.remotePath, '/');
          const list = await client.list(remoteDir);
          return { count: list.length, remoteDir };
        }
      );
      repositoryStore.addLog({
        level: 'info',
        service: 'ConnectionsService',
        message: `Conexão ${cfg.protocol.toUpperCase()} validada com ${cfg.host}:${cfg.port} (${latencyMs}ms).`,
      });
      return {
        ok: true,
        latencyMs,
        remotePath: result.remoteDir,
        message: `Conectado com sucesso em ${cfg.host}:${cfg.port} (${result.count} itens em ${result.remoteDir}).`,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        message: err instanceof Error ? err.message : 'Falha ao conectar no servidor FTP/FTPS.',
      };
    }
  }

  async listFtpDirectory(
    remotePath?: string,
    overrideConfig?: Partial<FtpConnectionConfig>,
    overridePassword?: string
  ): Promise<FtpOperationResult> {
    const started = Date.now();
    try {
      const { result, latencyMs } = await this.withFtpClient(
        overrideConfig,
        overridePassword,
        async (client, cfg) => {
          const targetDir = sanitizeRemotePath(remotePath ?? cfg.remotePath, cfg.remotePath || '/');
          const items = await client.list(targetDir);
          const entries: FtpRemoteEntry[] = items
            .filter((item) => item.name !== '.' && item.name !== '..')
            .slice(0, 200)
            .map((item): FtpRemoteEntry => {
              const type: FtpRemoteEntry['type'] =
                item.type === FtpFileType.Directory
                  ? 'directory'
                  : item.type === FtpFileType.File
                    ? 'file'
                    : item.type === FtpFileType.SymbolicLink
                      ? 'symlink'
                      : 'other';
              return {
                name: item.name,
                type,
                size: item.size,
                modifiedAt: item.modifiedAt ? item.modifiedAt.toISOString() : '',
                path: sanitizeRemotePath(`${targetDir}/${item.name}`, '/'),
              };
            })
            .sort((a, b) => {
              if (a.type === 'directory' && b.type !== 'directory') return -1;
              if (a.type !== 'directory' && b.type === 'directory') return 1;
              return a.name.localeCompare(b.name);
            });
          return { entries, targetDir };
        }
      );
      return {
        ok: true,
        latencyMs,
        remotePath: result.targetDir,
        entries: result.entries,
        message: `${result.entries.length} itens encontrados em ${result.targetDir}.`,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        message: err instanceof Error ? err.message : 'Erro ao listar diretório remoto FTP.',
      };
    }
  }

  private async collectPushFiles(targetPath: string, maxFiles = 120): Promise<string[]> {
    const cfg = this.getConfig().mcp;
    const check = await this.resolveSafeAbsolutePath(targetPath, cfg.allowedRoots, 'ftp_push', true);
    if (!check.ok) {
      throw new Error(check.error);
    }
    const stat = await fs.stat(check.absPath);
    if (stat.isFile()) return [check.relPath];
    if (!stat.isDirectory()) return [];

    const out: string[] = [];
    const walk = async (relDir: string) => {
      if (out.length >= maxFiles) return;
      const abs = path.resolve(WORKSPACE_ROOT, relDir);
      if (!abs.startsWith(WORKSPACE_ROOT + path.sep)) return;
      const entries = await fs.readdir(abs, { withFileTypes: true });
      for (const entry of entries) {
        if (out.length >= maxFiles) break;
        if (entry.isSymbolicLink()) continue;
        const child = `${relDir}/${entry.name}`;
        if (entry.name.startsWith('.env') && entry.name !== '.env.example') continue;
        if (/\.(?:pem|key|p12|pfx)$/i.test(entry.name)) continue;
        if (relDir.split('/')[0]?.toLowerCase() !== 'dist' && isSensitiveWorkspacePath(child)) {
          continue;
        }
        if (entry.isDirectory()) {
          if (relDir.split('/')[0]?.toLowerCase() !== 'dist' && BLOCKED_DIR_SEGMENTS.has(entry.name.toLowerCase())) {
            continue;
          }
          await walk(child);
        } else if (entry.isFile()) {
          out.push(child);
        }
      }
    };
    await walk(check.relPath);
    return out;
  }

  async pushToFtp(params: {
    localPath: string;
    remoteSubPath?: string;
    overrideConfig?: Partial<FtpConnectionConfig>;
    overridePassword?: string;
  }): Promise<FtpOperationResult> {
    const started = Date.now();
    try {
      const files = await this.collectPushFiles(params.localPath, 150);
      if (files.length === 0) {
        return {
          ok: false,
          latencyMs: Date.now() - started,
          message: 'Nenhum arquivo elegível encontrado para envio.',
        };
      }

      const { result, latencyMs } = await this.withFtpClient(
        params.overrideConfig,
        params.overridePassword,
        async (client, cfg) => {
          const baseRemote = sanitizeRemotePath(
            params.remoteSubPath ? `${cfg.remotePath}/${params.remoteSubPath}` : cfg.remotePath,
            cfg.remotePath || '/'
          );
          let uploadedCount = 0;
          const failedFiles: string[] = [];

          for (const rel of files) {
            const localAbs = path.resolve(WORKSPACE_ROOT, rel);
            if (!localAbs.startsWith(WORKSPACE_ROOT + path.sep)) continue;
            const remoteTarget = sanitizeRemotePath(`${baseRemote}/${rel}`, baseRemote);
            const remoteDir = path.posix.dirname(remoteTarget);
            try {
              await client.ensureDir(remoteDir);
              await client.uploadFrom(localAbs, remoteTarget);
              uploadedCount += 1;
            } catch {
              failedFiles.push(rel);
            }
          }
          return { uploadedCount, failedFiles, baseRemote };
        }
      );

      repositoryStore.addLog({
        level: result.failedFiles.length > 0 ? 'warn' : 'info',
        service: 'ConnectionsService',
        message: `Envio FTP concluído: ${result.uploadedCount} enviados, ${result.failedFiles.length} falhas em ${result.baseRemote}.`,
      });

      return {
        ok: result.uploadedCount > 0 && result.failedFiles.length === 0,
        latencyMs,
        remotePath: result.baseRemote,
        uploadedCount: result.uploadedCount,
        failedFiles: result.failedFiles,
        message:
          result.failedFiles.length === 0
            ? `${result.uploadedCount} arquivo(s) enviados para ${result.baseRemote}.`
            : `${result.uploadedCount} enviado(s), ${result.failedFiles.length} falha(s) ao enviar.`,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        message: err instanceof Error ? err.message : 'Falha ao enviar arquivos via FTP.',
      };
    }
  }

  async pullFileFromFtp(params: {
    remoteFilePath: string;
    localTargetPath: string;
    overrideConfig?: Partial<FtpConnectionConfig>;
    overridePassword?: string;
  }): Promise<FtpOperationResult> {
    const started = Date.now();
    try {
      const mcpCfg = this.getConfig().mcp;
      const check = await this.resolveSafeAbsolutePath(
        params.localTargetPath,
        mcpCfg.allowedRoots,
        'write',
        false
      );
      if (!check.ok) {
        return { ok: false, latencyMs: Date.now() - started, message: check.error };
      }
      const remoteFile = sanitizeRemotePath(params.remoteFilePath, '');
      if (!remoteFile || remoteFile === '/') {
        return {
          ok: false,
          latencyMs: Date.now() - started,
          message: 'Informe um caminho de arquivo remoto válido.',
        };
      }

      const { result, latencyMs } = await this.withFtpClient(
        params.overrideConfig,
        params.overridePassword,
        async (client) => {
          const maxBytes = mcpCfg.maxFileSizeKb * 1024;
          const size = await client.size(remoteFile).catch(() => -1);
          if (size > maxBytes) {
            throw new Error(`Arquivo remoto excede o limite de ${mcpCfg.maxFileSizeKb} KB.`);
          }
          const chunks: Buffer[] = [];
          let totalBytes = 0;
          const limiter = new Writable({
            write(chunk, _encoding, callback) {
              const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
              totalBytes += buf.length;
              if (totalBytes > maxBytes) {
                callback(new Error(`Arquivo remoto excede o limite de ${mcpCfg.maxFileSizeKb} KB.`));
                return;
              }
              chunks.push(buf);
              callback();
            },
          });
          await client.downloadTo(limiter, remoteFile);
          await fs.mkdir(path.dirname(check.absPath), { recursive: true });
          const payload = Buffer.concat(chunks, totalBytes);
          await fs.writeFile(check.absPath, payload);
          return { bytes: payload.length };
        }
      );

      repositoryStore.addLog({
        level: 'info',
        service: 'ConnectionsService',
        message: `Arquivo baixado via FTP: ${remoteFile} -> ${check.relPath} (${result.bytes} bytes).`,
      });

      return {
        ok: true,
        latencyMs,
        remotePath: remoteFile,
        savedLocalPath: check.relPath,
        bytesTransferred: result.bytes,
        message: `Arquivo importado com sucesso para "${check.relPath}" (${result.bytes} bytes).`,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        message: err instanceof Error ? err.message : 'Falha ao baixar arquivo do FTP.',
      };
    }
  }
}

export const ConnectionsService = new ConnectionsServiceImpl();
