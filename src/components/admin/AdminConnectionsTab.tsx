import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Folder,
  FolderOpen,
  Globe2,
  KeyRound,
  Lock,
  Plug,
  Plus,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import {
  AVAILABLE_MCP_ROOTS,
  buildMcpClientSnippets,
} from '../../../shared/integrationsUtils';
import type {
  ConnectionSelfTestResult,
  FtpConnectionConfig,
  FtpOperationResult,
  FtpProtocol,
  IntegrationConnectionSecretsStatus,
  IntegrationConnectionsConfig,
  McpActivityLogEntry,
  McpAuthMode,
  OAuthClientPublic,
  OAuthDiscoveryUrls,
  OAuthTokenSessionPublic,
} from '../../../shared/types';

interface AdminConnectionsTabProps {
  config: IntegrationConnectionsConfig;
  secretsStatus: IntegrationConnectionSecretsStatus;
  mcpEndpointUrl: string;
  oauthUrls: OAuthDiscoveryUrls;
  oauthClients: OAuthClientPublic[];
  oauthSessions: OAuthTokenSessionPublic[];
  recentActivity: McpActivityLogEntry[];
  saving: boolean;
  onChange: (next: IntegrationConnectionsConfig) => void;
  onSave: (ftpPasswordInput: string) => Promise<void>;
  onQuickConnect: (allowWrite: boolean) => Promise<string | null>;
  onSelfTest: () => Promise<ConnectionSelfTestResult | null>;
  onClearFtpPassword: () => Promise<void>;
  onGenerateMcpToken: () => Promise<string | null>;
  onRevokeMcpToken: () => Promise<void>;
  onCreateOAuthClient: (input: {
    clientName: string;
    redirectUris: string[];
    isConfidential: boolean;
  }) => Promise<{ client: OAuthClientPublic; clientSecret?: string } | null>;
  onDeleteOAuthClient: (clientId: string) => Promise<void>;
  onRevokeOAuthSession: (tokenId: string) => Promise<void>;
  onTestFtp: (ftp: FtpConnectionConfig, ftpPasswordInput: string) => Promise<FtpOperationResult>;
  onListFtp: (
    remotePath: string,
    ftp: FtpConnectionConfig,
    ftpPasswordInput: string
  ) => Promise<FtpOperationResult>;
  onPushFtp: (
    localPath: string,
    remoteSubPath: string,
    ftp: FtpConnectionConfig,
    ftpPasswordInput: string
  ) => Promise<FtpOperationResult>;
  onPullFtp: (
    remoteFilePath: string,
    localTargetPath: string,
    ftp: FtpConnectionConfig,
    ftpPasswordInput: string
  ) => Promise<FtpOperationResult>;
  onRefresh: () => void;
}

type ConnectionsSection = 'oauth' | 'mcp' | 'ftp';
type SnippetClient = 'cursor' | 'vscode' | 'windsurf' | 'claude' | 'curl';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminConnectionsTab({
  config,
  secretsStatus,
  mcpEndpointUrl,
  oauthUrls,
  oauthClients,
  oauthSessions,
  recentActivity,
  saving,
  onChange,
  onSave,
  onQuickConnect,
  onSelfTest,
  onClearFtpPassword,
  onGenerateMcpToken,
  onRevokeMcpToken,
  onCreateOAuthClient,
  onDeleteOAuthClient,
  onRevokeOAuthSession,
  onTestFtp,
  onListFtp,
  onPushFtp,
  onPullFtp,
  onRefresh,
}: AdminConnectionsTabProps) {
  const [section, setSection] = useState<ConnectionsSection>('oauth');
  const [snippetClient, setSnippetClient] = useState<SnippetClient>('cursor');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [freshMcpToken, setFreshMcpToken] = useState<string | null>(null);
  const [tokenBusy, setTokenBusy] = useState(false);
  const [quickBusy, setQuickBusy] = useState(false);
  const [selfTestBusy, setSelfTestBusy] = useState(false);
  const [selfTestResult, setSelfTestResult] = useState<ConnectionSelfTestResult | null>(null);

  const [newRedirectHost, setNewRedirectHost] = useState('');
  const [newClientName, setNewClientName] = useState('');
  const [newClientRedirectUri, setNewClientRedirectUri] = useState(
    'https://chatgpt.com/connector_platform_oauth_redirect'
  );
  const [newClientConfidential, setNewClientConfidential] = useState(true);
  const [oauthBusy, setOauthBusy] = useState(false);
  const [freshOAuthClient, setFreshOAuthClient] = useState<{
    clientId: string;
    clientName: string;
    clientSecret?: string;
  } | null>(null);

  const [ftpPasswordInput, setFtpPasswordInput] = useState('');
  const [ftpBusy, setFtpBusy] = useState<string | null>(null);
  const [ftpResult, setFtpResult] = useState<FtpOperationResult | null>(null);
  const [browsePath, setBrowsePath] = useState(config.ftp.remotePath || '/');
  const [pushLocalPath, setPushLocalPath] = useState('src');
  const [pushRemoteSubPath, setPushRemoteSubPath] = useState('');
  const [pullRemotePath, setPullRemotePath] = useState('');
  const [pullLocalPath, setPullLocalPath] = useState('');

  const snippets = useMemo(
    () => buildMcpClientSnippets(mcpEndpointUrl, freshMcpToken || 'SEU_TOKEN_MCP'),
    [mcpEndpointUrl, freshMcpToken]
  );

  const activeSnippet =
    snippetClient === 'cursor'
      ? snippets.cursorConfig
      : snippetClient === 'vscode'
        ? snippets.vscodeConfig
        : snippetClient === 'windsurf'
          ? snippets.windsurfConfig
          : snippetClient === 'claude'
            ? snippets.claudeConfig
            : snippets.curlCheck;

  const handleQuickConnect = async () => {
    setQuickBusy(true);
    try {
      const token = await onQuickConnect(config.mcp.allowFileWrite);
      if (token) setFreshMcpToken(token);
      const test = await onSelfTest();
      if (test) setSelfTestResult(test);
    } finally {
      setQuickBusy(false);
    }
  };

  const handleRunSelfTest = async () => {
    setSelfTestBusy(true);
    try {
      const res = await onSelfTest();
      if (res) setSelfTestResult(res);
    } finally {
      setSelfTestBusy(false);
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 2000);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  const toggleRoot = (root: string) => {
    const exists = config.mcp.allowedRoots.includes(root);
    const nextRoots = exists
      ? config.mcp.allowedRoots.filter((r) => r !== root)
      : [...config.mcp.allowedRoots, root];
    if (nextRoots.length === 0) return;
    onChange({
      ...config,
      mcp: { ...config.mcp, allowedRoots: nextRoots },
    });
  };

  const handleGenerateToken = async () => {
    setTokenBusy(true);
    try {
      const token = await onGenerateMcpToken();
      if (token) setFreshMcpToken(token);
    } finally {
      setTokenBusy(false);
    }
  };

  const handleRevokeToken = async () => {
    setTokenBusy(true);
    try {
      await onRevokeMcpToken();
      setFreshMcpToken(null);
    } finally {
      setTokenBusy(false);
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSave(ftpPasswordInput);
    if (ftpPasswordInput) {
      setFtpPasswordInput('');
    }
  };

  const runFtpTest = async () => {
    setFtpBusy('test');
    try {
      const res = await onTestFtp(config.ftp, ftpPasswordInput);
      setFtpResult(res);
      if (res.remotePath) setBrowsePath(res.remotePath);
    } finally {
      setFtpBusy(null);
    }
  };

  const runFtpList = async (targetPath: string) => {
    setFtpBusy('list');
    try {
      const res = await onListFtp(targetPath, config.ftp, ftpPasswordInput);
      setFtpResult(res);
      if (res.remotePath) setBrowsePath(res.remotePath);
    } finally {
      setFtpBusy(null);
    }
  };

  const runFtpPush = async () => {
    setFtpBusy('push');
    try {
      const res = await onPushFtp(pushLocalPath, pushRemoteSubPath, config.ftp, ftpPasswordInput);
      setFtpResult(res);
    } finally {
      setFtpBusy(null);
    }
  };

  const runFtpPull = async () => {
    setFtpBusy('pull');
    try {
      const res = await onPullFtp(pullRemotePath, pullLocalPath, config.ftp, ftpPasswordInput);
      setFtpResult(res);
    } finally {
      setFtpBusy(null);
    }
  };

  const parentRemotePath = (() => {
    const clean = (browsePath || '/').replace(/\/+$/, '');
    if (!clean || clean === '/') return '/';
    const idx = clean.lastIndexOf('/');
    return idx <= 0 ? '/' : clean.slice(0, idx);
  })();

  const addRedirectHost = () => {
    const clean = newRedirectHost
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//i, '')
      .split('/')[0]
      ?.replace(/:\d+$/, '');
    if (!clean || !/^[a-z0-9.-]{1,253}$/.test(clean)) return;
    if (config.mcp.oauth.allowedRedirectHosts.includes(clean)) {
      setNewRedirectHost('');
      return;
    }
    onChange({
      ...config,
      mcp: {
        ...config.mcp,
        oauth: {
          ...config.mcp.oauth,
          allowedRedirectHosts: [...config.mcp.oauth.allowedRedirectHosts, clean],
        },
      },
    });
    setNewRedirectHost('');
  };

  const removeRedirectHost = (host: string) => {
    const next = config.mcp.oauth.allowedRedirectHosts.filter((h) => h !== host);
    if (next.length === 0) return;
    onChange({
      ...config,
      mcp: {
        ...config.mcp,
        oauth: { ...config.mcp.oauth, allowedRedirectHosts: next },
      },
    });
  };

  const handleCreateClient = async () => {
    const uris = newClientRedirectUri
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!newClientName.trim() || uris.length === 0) return;
    setOauthBusy(true);
    try {
      const created = await onCreateOAuthClient({
        clientName: newClientName.trim(),
        redirectUris: uris,
        isConfidential: newClientConfidential,
      });
      if (created) {
        setFreshOAuthClient({
          clientId: created.client.clientId,
          clientName: created.client.clientName,
          clientSecret: created.clientSecret,
        });
        setNewClientName('');
      }
    } finally {
      setOauthBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSaveForm(e)} className="space-y-6">
      {/* Universal 1-Click Auto-Connect Hero Card */}
      <section className="rounded-2xl bg-[#0c1224] border border-sky-500/30 p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Zap className="w-5 h-5 text-sky-400" />
                Conexão Automática — Qualquer IA (1 Clique)
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-md ${
                  config.mcp.enabled && config.mcp.oauth.enabled
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-200 border border-amber-500/30'
                }`}
              >
                {config.mcp.enabled && config.mcp.oauth.enabled
                  ? `Pronto • ${config.mcp.oauth.allowedRedirectHosts.length} IAs`
                  : 'Pendente ativação'}
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Ative em 1 clique o servidor MCP (Streamable HTTP + SSE) com OAuth 2.1, registro dinâmico automático (DCR), PKCE S256 e token Bearer para conectar ChatGPT, Claude, Cursor, VS Code, Windsurf, Gemini, n8n, Zapier e Make sem configurar nada manualmente.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={quickBusy || saving}
              onClick={() => void handleQuickConnect()}
              className="h-10 px-5 rounded-xl text-xs font-bold text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 shadow-lg shadow-sky-900/30"
              style={{ backgroundColor: 'var(--ms-accent)' }}
            >
              <Zap className="w-4 h-4" />
              {quickBusy ? 'Ativando...' : 'Ativar Conexão Universal'}
            </button>
            <button
              type="button"
              disabled={selfTestBusy}
              onClick={() => void handleRunSelfTest()}
              className="h-10 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Activity className={`w-3.5 h-3.5 text-sky-400 ${selfTestBusy ? 'animate-pulse' : ''}`} />
              {selfTestBusy ? 'Testando...' : 'Testar Tudo Agora'}
            </button>
          </div>
        </div>

        {/* Universal URL + Write Toggle */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
          <div className="lg:col-span-8 flex gap-2">
            <input
              type="text"
              readOnly
              aria-label="URL Universal do Servidor MCP"
              value={mcpEndpointUrl}
              className="flex-1 h-10 px-3.5 rounded-xl bg-black/45 border border-white/15 text-xs font-mono-tabular text-sky-300"
            />
            <button
              type="button"
              onClick={() => void copyText('hero-url', mcpEndpointUrl)}
              className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              {copiedKey === 'hero-url' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copiar URL
                </>
              )}
            </button>
          </div>

          <label className="lg:col-span-4 flex items-center justify-between gap-3 h-10 px-3.5 rounded-xl bg-black/35 border border-white/10 text-xs cursor-pointer">
            <span className="text-slate-200 font-medium truncate">
              Permitir que a IA edite arquivos
            </span>
            <input
              type="checkbox"
              checked={config.mcp.allowFileWrite}
              onChange={(e) =>
                onChange({
                  ...config,
                  mcp: { ...config.mcp, allowFileWrite: e.target.checked },
                })
              }
              className="w-4 h-4 accent-sky-500 shrink-0"
            />
          </label>
        </div>

        {/* One-time generated token alert */}
        {freshMcpToken && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 space-y-2">
            <p className="text-xs font-semibold text-emerald-200">
              Token Bearer criado automaticamente — copie agora se for usar em IDEs/cURL (não será exibido novamente):
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                aria-label="Token MCP gerado automaticamente"
                value={freshMcpToken}
                className="flex-1 h-9 px-3 rounded-lg bg-black/50 border border-emerald-400/30 text-xs font-mono-tabular text-emerald-200"
              />
              <button
                type="button"
                onClick={() => void copyText('hero-token', freshMcpToken)}
                className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {copiedKey === 'hero-token' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                Copiar
              </button>
            </div>
          </div>
        )}

        {/* Quick-Connect AI Platforms Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <button
            type="button"
            onClick={() => void copyText('ai-chatgpt', mcpEndpointUrl)}
            className="p-3 rounded-xl bg-black/35 hover:bg-white/5 border border-white/10 text-left space-y-1 cursor-pointer transition-colors"
          >
            <p className="text-xs font-bold text-white flex items-center justify-between gap-1">
              ChatGPT
              {copiedKey === 'ai-chatgpt' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3 text-slate-400" />
              )}
            </p>
            <p className="text-[10px] text-slate-400">OAuth • Copiar URL</p>
          </button>

          <button
            type="button"
            onClick={() => void copyText('ai-claude', mcpEndpointUrl)}
            className="p-3 rounded-xl bg-black/35 hover:bg-white/5 border border-white/10 text-left space-y-1 cursor-pointer transition-colors"
          >
            <p className="text-xs font-bold text-white flex items-center justify-between gap-1">
              Claude
              {copiedKey === 'ai-claude' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3 text-slate-400" />
              )}
            </p>
            <p className="text-[10px] text-slate-400">OAuth • Copiar URL</p>
          </button>

          <a
            href={snippets.cursorDeepLink}
            className="p-3 rounded-xl bg-black/35 hover:bg-sky-500/15 border border-sky-500/30 text-left space-y-1 transition-colors block"
          >
            <p className="text-xs font-bold text-sky-200 flex items-center justify-between gap-1">
              Cursor
              <ExternalLink className="w-3 h-3 text-sky-400" />
            </p>
            <p className="text-[10px] text-slate-300">Instalar 1 Clique</p>
          </a>

          <a
            href={snippets.vscodeDeepLink}
            className="p-3 rounded-xl bg-black/35 hover:bg-sky-500/15 border border-sky-500/30 text-left space-y-1 transition-colors block"
          >
            <p className="text-xs font-bold text-sky-200 flex items-center justify-between gap-1">
              VS Code
              <ExternalLink className="w-3 h-3 text-sky-400" />
            </p>
            <p className="text-[10px] text-slate-300">Instalar 1 Clique</p>
          </a>

          <button
            type="button"
            onClick={() => void copyText('ai-windsurf', snippets.windsurfConfig)}
            className="p-3 rounded-xl bg-black/35 hover:bg-white/5 border border-white/10 text-left space-y-1 cursor-pointer transition-colors"
          >
            <p className="text-xs font-bold text-white flex items-center justify-between gap-1">
              Windsurf
              {copiedKey === 'ai-windsurf' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3 text-slate-400" />
              )}
            </p>
            <p className="text-[10px] text-slate-400">Copiar JSON</p>
          </button>

          <button
            type="button"
            onClick={() => void copyText('ai-auto', mcpEndpointUrl)}
            className="p-3 rounded-xl bg-black/35 hover:bg-white/5 border border-white/10 text-left space-y-1 cursor-pointer transition-colors"
          >
            <p className="text-xs font-bold text-white flex items-center justify-between gap-1">
              Gemini / n8n
              {copiedKey === 'ai-auto' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3 text-slate-400" />
              )}
            </p>
            <p className="text-[10px] text-slate-400">Zapier/Make • URL</p>
          </button>
        </div>

        {/* Live Self-Test Results */}
        {selfTestResult && (
          <div
            className={`rounded-xl border p-4 space-y-2.5 ${
              selfTestResult.overallOk
                ? 'bg-emerald-500/10 border-emerald-500/35'
                : 'bg-amber-500/10 border-amber-500/35'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <p
                className={`font-bold flex items-center gap-2 ${
                  selfTestResult.overallOk ? 'text-emerald-200' : 'text-amber-200'
                }`}
              >
                {selfTestResult.overallOk ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                )}
                {selfTestResult.overallOk
                  ? 'Tudo pronto para conectar em qualquer IA!'
                  : 'Algumas etapas precisam de atenção:'}
              </p>
              <span className="text-[11px] font-mono-tabular text-slate-300">
                {selfTestResult.toolsCount} ferramentas • {selfTestResult.latencyMs}ms
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {selfTestResult.checks.map((chk) => (
                <div
                  key={chk.id}
                  className="p-2.5 rounded-lg bg-black/35 border border-white/10 flex items-start gap-2 text-xs"
                >
                  {chk.ok ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-white">{chk.label}</p>
                    <p className="text-[11px] text-slate-400">{chk.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Header & Section Switcher */}
      <div className="rounded-2xl bg-[#0c1224] border border-white/10 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Plug className="w-4 h-4 text-sky-400" />
            Conexões Externas: OAuth 2.1, MCP & FTP
          </h2>
          <p className="text-xs text-slate-400">
            Conecte ChatGPT, Claude, Cursor e outras IAs com autenticação OAuth 2.1 (PKCE + DCR) ou Token Bearer, além de FTP/FTPS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSection('oauth')}
            className={`h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              section === 'oauth'
                ? 'text-white'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
            style={section === 'oauth' ? { backgroundColor: 'var(--ms-accent)' } : undefined}
          >
            <Lock className="w-3.5 h-3.5" />
            OAuth 2.1 (ChatGPT / Claude)
          </button>
          <button
            type="button"
            onClick={() => setSection('mcp')}
            className={`h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              section === 'mcp'
                ? 'text-white'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
            style={section === 'mcp' ? { backgroundColor: 'var(--ms-accent)' } : undefined}
          >
            <Bot className="w-3.5 h-3.5" />
            MCP & Token
          </button>
          <button
            type="button"
            onClick={() => setSection('ftp')}
            className={`h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              section === 'ftp'
                ? 'text-white'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
            style={section === 'ftp' ? { backgroundColor: 'var(--ms-accent)' } : undefined}
          >
            <Server className="w-3.5 h-3.5" />
            FTP / FTPS
          </button>
        </div>
      </div>

      {/* SECTION: OAUTH 2.1 FOR CHATGPT / CLAUDE */}
      {section === 'oauth' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* OAuth Server Config */}
            <section className="rounded-2xl bg-[#0c1224] border border-white/10 p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                  <Lock className="w-4 h-4 text-sky-400" />
                  Servidor de Autorização OAuth 2.1
                </h3>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.mcp.enabled}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        mcp: { ...config.mcp, enabled: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-sky-500 rounded"
                  />
                  MCP {config.mcp.enabled ? 'Ativo' : 'Pausado'}
                </label>
              </div>

              <div>
                <label htmlFor="mcp-auth-mode" className="block text-xs text-slate-300 mb-1">
                  Modo de Autenticação do MCP
                </label>
                <select
                  id="mcp-auth-mode"
                  value={config.mcp.authMode}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      mcp: { ...config.mcp, authMode: e.target.value as McpAuthMode },
                    })
                  }
                  className="w-full h-10 px-3.5 rounded-xl bg-black/40 border border-white/10 text-xs text-white"
                >
                  <option value="both">Ambos: OAuth 2.1 (ChatGPT/Claude) + Bearer Token (IDE)</option>
                  <option value="oauth">Apenas OAuth 2.1 (Recomendado para ChatGPT e Claude)</option>
                  <option value="bearer">Apenas Bearer Token estático</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-black/30 border border-white/10 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.mcp.oauth.enabled}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        mcp: {
                          ...config.mcp,
                          oauth: { ...config.mcp.oauth, enabled: e.target.checked },
                        },
                      })
                    }
                    className="w-4 h-4 accent-sky-500"
                  />
                  <span className="text-slate-200">Habilitar OAuth 2.1</span>
                </label>
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-black/30 border border-white/10 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.mcp.oauth.allowDynamicRegistration}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        mcp: {
                          ...config.mcp,
                          oauth: {
                            ...config.mcp.oauth,
                            allowDynamicRegistration: e.target.checked,
                          },
                        },
                      })
                    }
                    className="w-4 h-4 accent-sky-500"
                  />
                  <span className="text-slate-200">Registro Dinâmico (DCR)</span>
                </label>
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-black/30 border border-white/10 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.mcp.oauth.requirePkce}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        mcp: {
                          ...config.mcp,
                          oauth: { ...config.mcp.oauth, requirePkce: e.target.checked },
                        },
                      })
                    }
                    className="w-4 h-4 accent-sky-500"
                  />
                  <span className="text-slate-200">Exigir PKCE (S256)</span>
                </label>
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-black/30 border border-white/10">
                  <label htmlFor="oauth-token-ttl" className="text-slate-300 shrink-0">
                    Token (min)
                  </label>
                  <input
                    id="oauth-token-ttl"
                    type="number"
                    min={5}
                    max={1440}
                    value={config.mcp.oauth.accessTokenTtlMinutes}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        mcp: {
                          ...config.mcp,
                          oauth: {
                            ...config.mcp.oauth,
                            accessTokenTtlMinutes: Number(e.target.value) || 60,
                          },
                        },
                      })
                    }
                    className="w-full bg-transparent text-right font-mono-tabular text-white outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-200">
                  Domínios de Retorno Permitidos (Redirect URIs)
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newRedirectHost}
                    onChange={(e) => setNewRedirectHost(e.target.value)}
                    placeholder="Ex: chatgpt.com ou meuapp.com"
                    className="flex-1 h-9 px-3 rounded-xl bg-black/40 border border-white/10 text-xs font-mono-tabular text-white"
                  />
                  <button
                    type="button"
                    onClick={addRedirectHost}
                    className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Adicionar
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {config.mcp.oauth.allowedRedirectHosts.map((host) => (
                    <span
                      key={host}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/40 border border-white/10 text-[11px] font-mono-tabular text-sky-200"
                    >
                      {host}
                      <button
                        type="button"
                        onClick={() => removeRedirectHost(host)}
                        aria-label={`Remover ${host}`}
                        className="text-slate-400 hover:text-red-300 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-1 flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: 'var(--ms-accent)' }}
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Salvando...' : 'Salvar OAuth & MCP'}
                </button>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="h-10 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Atualizar
                </button>
              </div>
            </section>

            {/* Discovery URLs & Quick Connect Guide */}
            <section className="rounded-2xl bg-[#0c1224] border border-white/10 p-6 space-y-4">
              <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                <Globe2 className="w-4 h-4 text-sky-400" />
                URLs para Conectar ChatGPT, Claude e Outras IAs
              </h3>

              <div className="space-y-2.5 text-xs">
                {[
                  { key: 'mcp-url', label: 'URL do Servidor MCP (cole no ChatGPT / Claude)', value: mcpEndpointUrl },
                  { key: 'prm-url', label: 'Protected Resource Metadata (RFC 9728)', value: oauthUrls.protectedResourceMetadataUrl },
                  { key: 'asm-url', label: 'Authorization Server Metadata (RFC 8414)', value: oauthUrls.authorizationServerMetadataUrl },
                  { key: 'auth-url', label: 'Authorization URL', value: oauthUrls.authorizationEndpoint },
                  { key: 'tok-url', label: 'Token URL', value: oauthUrls.tokenEndpoint },
                  { key: 'dcr-url', label: 'Dynamic Registration URL (DCR)', value: oauthUrls.registrationEndpoint },
                ].map((item) => (
                  <div key={item.key}>
                    <p className="text-[11px] text-slate-400 mb-1">{item.label}</p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        readOnly
                        aria-label={item.label}
                        value={item.value}
                        className="flex-1 h-9 px-3 rounded-lg bg-black/40 border border-white/10 text-[11px] font-mono-tabular text-sky-300"
                      />
                      <button
                        type="button"
                        onClick={() => void copyText(item.key, item.value)}
                        className="h-9 px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        {copiedKey === item.key ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-sky-500/10 border border-sky-400/25 p-3.5 text-[11px] text-slate-200 space-y-1.5 leading-relaxed">
                <p className="font-semibold text-sky-200">Como conectar rapidamente:</p>
                <p>1. Ative <strong>MCP Ativo</strong>, deixe <strong>OAuth 2.1</strong> + <strong>DCR</strong> marcados e clique em <strong>Salvar OAuth &amp; MCP</strong>.</p>
                <p>2. No <strong>ChatGPT</strong> (Conectores / Modo Desenvolvedor) ou <strong>Claude</strong> (Settings &gt; Connectors &gt; Add custom connector), cole a <strong>URL do Servidor MCP</strong> acima e escolha autenticação <strong>OAuth</strong>.</p>
                <p>3. Ao abrir a tela de login, entre com sua conta administradora e aprove as permissões desejadas.</p>
              </div>
            </section>
          </div>

          {/* Registered OAuth Clients & Active Sessions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* OAuth Clients */}
            <section className="rounded-2xl bg-[#0c1224] border border-white/10 p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                  <Bot className="w-4 h-4 text-sky-400" />
                  Clientes OAuth Registrados ({oauthClients.length})
                </h3>
              </div>

              <div className="rounded-xl bg-black/30 border border-white/10 p-4 space-y-3">
                <p className="text-xs font-semibold text-slate-200">
                  Cadastrar Cliente OAuth Manual (opcional)
                </p>
                <div className="grid grid-cols-1 gap-2.5">
                  <input
                    type="text"
                    value={newClientName}
                    onChange={(e) => setNewClientName(e.target.value)}
                    placeholder="Nome (ex: ChatGPT Produção)"
                    className="h-9 px-3 rounded-lg bg-black/40 border border-white/10 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={newClientRedirectUri}
                    onChange={(e) => setNewClientRedirectUri(e.target.value)}
                    placeholder="https://chatgpt.com/connector_platform_oauth_redirect"
                    className="h-9 px-3 rounded-lg bg-black/40 border border-white/10 text-xs font-mono-tabular text-white"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newClientConfidential}
                        onChange={(e) => setNewClientConfidential(e.target.checked)}
                        className="w-3.5 h-3.5 accent-sky-500"
                      />
                      Gerar Client Secret (confidencial)
                    </label>
                    <button
                      type="button"
                      disabled={oauthBusy || !newClientName.trim()}
                      onClick={() => void handleCreateClient()}
                      className="h-8 px-3.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {oauthBusy ? 'Criando...' : 'Criar Cliente'}
                    </button>
                  </div>
                </div>
              </div>

              {freshOAuthClient && (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 space-y-2 text-xs">
                  <p className="font-semibold text-emerald-200">
                    Cliente &ldquo;{freshOAuthClient.clientName}&rdquo; criado — copie agora o segredo (exibido apenas uma vez):
                  </p>
                  <div className="space-y-1.5">
                    <div className="flex gap-2 items-center">
                      <span className="text-[11px] text-emerald-300 w-20 shrink-0">Client ID</span>
                      <input
                        type="text"
                        readOnly
                        value={freshOAuthClient.clientId}
                        className="flex-1 h-8 px-2.5 rounded-lg bg-black/50 border border-emerald-400/30 text-[11px] font-mono-tabular text-emerald-200"
                      />
                      <button
                        type="button"
                        onClick={() => void copyText('new-cid', freshOAuthClient.clientId)}
                        className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                      >
                        {copiedKey === 'new-cid' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    {freshOAuthClient.clientSecret && (
                      <div className="flex gap-2 items-center">
                        <span className="text-[11px] text-emerald-300 w-20 shrink-0">Secret</span>
                        <input
                          type="text"
                          readOnly
                          value={freshOAuthClient.clientSecret}
                          className="flex-1 h-8 px-2.5 rounded-lg bg-black/50 border border-emerald-400/30 text-[11px] font-mono-tabular text-emerald-200"
                        />
                        <button
                          type="button"
                          onClick={() => void copyText('new-cs', freshOAuthClient.clientSecret || '')}
                          className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                        >
                          {copiedKey === 'new-cs' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {oauthClients.length === 0 ? (
                <p className="text-xs text-slate-400 py-3 text-center">
                  Nenhum cliente OAuth registrado ainda. Quando você conectar pelo ChatGPT ou Claude com DCR ativo, ele aparecerá aqui automaticamente.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {oauthClients.map((client) => (
                    <div
                      key={client.clientId}
                      className="p-3 rounded-xl bg-black/35 border border-white/10 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="font-semibold text-white truncate">
                          {client.clientName}{' '}
                          <span className="text-[10px] font-normal text-sky-300 uppercase">
                            [{client.source === 'dcr' ? 'DCR' : 'Manual'}]
                          </span>
                        </p>
                        <p className="font-mono-tabular text-[11px] text-slate-400 truncate">
                          {client.clientId}
                        </p>
                        <p className="font-mono-tabular text-[10px] text-slate-500 truncate">
                          {client.redirectUris[0]}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onDeleteOAuthClient(client.clientId)}
                        className="h-8 px-2.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-200 inline-flex items-center gap-1 cursor-pointer shrink-0"
                        aria-label={`Remover cliente ${client.clientName}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Active OAuth Sessions */}
            <section className="rounded-2xl bg-[#0c1224] border border-white/10 p-6 space-y-4">
              <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Sessões OAuth Autorizadas ({oauthSessions.length})
              </h3>

              {oauthSessions.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">
                  Nenhuma sessão OAuth ativa no momento.
                </p>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {oauthSessions.map((session) => (
                    <div
                      key={session.id}
                      className="p-3.5 rounded-xl bg-black/35 border border-white/10 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="font-semibold text-white truncate">{session.clientName}</p>
                        <p className="text-[11px] text-slate-400 truncate">
                          Escopos:{' '}
                          <span className="font-mono-tabular text-sky-300">
                            {session.scopes.join(', ')}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          Autorizado por {session.authorizedByEmail} • Token {session.accessTokenMask}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onRevokeOAuthSession(session.id)}
                        className="h-8 px-3 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-200 font-medium cursor-pointer shrink-0"
                      >
                        Revogar
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* SECTION: MCP SERVER */}
      {section === 'mcp' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* MCP Config & Permissions */}
            <section className="rounded-2xl bg-[#0c1224] border border-white/10 p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-sky-400" />
                  Servidor MCP HTTP (JSON-RPC 2.0)
                </h3>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.mcp.enabled}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        mcp: { ...config.mcp, enabled: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-sky-500 rounded"
                  />
                  {config.mcp.enabled ? 'Ativo' : 'Desativado'}
                </label>
              </div>

              <div>
                <label htmlFor="mcp-endpoint-url" className="block text-xs text-slate-300 mb-1">
                  URL do Endpoint MCP
                </label>
                <div className="flex gap-2">
                  <input
                    id="mcp-endpoint-url"
                    type="text"
                    readOnly
                    value={mcpEndpointUrl}
                    className="flex-1 h-10 px-3.5 rounded-xl bg-black/40 border border-white/10 text-xs font-mono-tabular text-sky-300"
                  />
                  <button
                    type="button"
                    onClick={() => void copyText('endpoint', mcpEndpointUrl)}
                    className="h-10 px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {copiedKey === 'endpoint' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    Copiar
                  </button>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <p className="text-xs font-semibold text-slate-200">Permissões das Ferramentas MCP</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <label className="flex items-center gap-2.5 p-3 rounded-xl bg-black/30 border border-white/10 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.mcp.allowDirectoryList}
                      onChange={(e) =>
                        onChange({
                          ...config,
                          mcp: { ...config.mcp, allowDirectoryList: e.target.checked },
                        })
                      }
                      className="w-4 h-4 accent-sky-500"
                    />
                    <span className="text-slate-200">Listar pastas e arquivos</span>
                  </label>
                  <label className="flex items-center gap-2.5 p-3 rounded-xl bg-black/30 border border-white/10 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.mcp.allowFileRead}
                      onChange={(e) =>
                        onChange({
                          ...config,
                          mcp: { ...config.mcp, allowFileRead: e.target.checked },
                        })
                      }
                      className="w-4 h-4 accent-sky-500"
                    />
                    <span className="text-slate-200">Ler arquivos e buscar</span>
                  </label>
                  <label className="flex items-center gap-2.5 p-3 rounded-xl bg-black/30 border border-white/10 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.mcp.allowFileWrite}
                      onChange={(e) =>
                        onChange({
                          ...config,
                          mcp: { ...config.mcp, allowFileWrite: e.target.checked },
                        })
                      }
                      className="w-4 h-4 accent-sky-500"
                    />
                    <span className="text-slate-200">Criar e editar código</span>
                  </label>
                  <label className="flex items-center gap-2.5 p-3 rounded-xl bg-black/30 border border-white/10 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.mcp.allowFileDelete}
                      onChange={(e) =>
                        onChange({
                          ...config,
                          mcp: { ...config.mcp, allowFileDelete: e.target.checked },
                        })
                      }
                      className="w-4 h-4 accent-red-500"
                    />
                    <span className="text-slate-200">Excluir arquivos</span>
                  </label>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-200">Pastas Liberadas para IAs</p>
                <div className="flex flex-wrap gap-2">
                  {AVAILABLE_MCP_ROOTS.map((root) => {
                    const active = config.mcp.allowedRoots.includes(root);
                    return (
                      <button
                        key={root}
                        type="button"
                        onClick={() => toggleRoot(root)}
                        className={`h-8 px-3 rounded-lg border text-xs font-mono-tabular cursor-pointer transition-colors ${
                          active
                            ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                            : 'bg-black/30 border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        /{root}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-400">
                  Arquivos sensíveis (.env, chaves privadas, credenciais, node_modules e .git) são sempre bloqueados.
                </p>
              </div>

              <div className="flex items-end gap-3 pt-1">
                <div className="w-44">
                  <label htmlFor="mcp-max-size" className="block text-xs text-slate-300 mb-1">
                    Limite por arquivo (KB)
                  </label>
                  <input
                    id="mcp-max-size"
                    type="number"
                    min={16}
                    max={2048}
                    value={config.mcp.maxFileSizeKb}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        mcp: { ...config.mcp, maxFileSizeKb: Number(e.target.value) || 512 },
                      })
                    }
                    className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-sm font-mono-tabular text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: 'var(--ms-accent)' }}
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Salvando...' : 'Salvar MCP'}
                </button>
              </div>
            </section>

            {/* MCP Token & Quick Client Setup */}
            <section className="rounded-2xl bg-[#0c1224] border border-white/10 p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-sky-400" />
                  Token de Autenticação MCP
                </h3>
                <span
                  className={`text-xs font-medium ${
                    secretsStatus.hasMcpToken ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {secretsStatus.hasMcpToken
                    ? `Configurado (${secretsStatus.mcpTokenSource === 'env' ? 'ENV' : secretsStatus.mcpTokenMask})`
                    : 'Não gerado'}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleGenerateToken()}
                  disabled={tokenBusy}
                  className="h-9 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {secretsStatus.hasMcpToken ? 'Rotacionar Token' : 'Gerar Token MCP'}
                </button>
                {secretsStatus.hasMcpToken && secretsStatus.mcpTokenSource === 'custom' && (
                  <button
                    type="button"
                    onClick={() => void handleRevokeToken()}
                    disabled={tokenBusy}
                    className="h-9 px-4 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-xs font-semibold text-red-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Revogar
                  </button>
                )}
              </div>

              {freshMcpToken && (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-emerald-200">
                    Novo token gerado — copie agora (ele não será exibido novamente):
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      aria-label="Novo token MCP gerado"
                      value={freshMcpToken}
                      className="flex-1 h-9 px-3 rounded-lg bg-black/50 border border-emerald-400/30 text-xs font-mono-tabular text-emerald-200"
                    />
                    <button
                      type="button"
                      onClick={() => void copyText('token', freshMcpToken)}
                      className="h-9 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedKey === 'token' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      Copiar
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2 pt-2 border-t border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-200">
                    Configuração Pronta para Clientes IA
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {(['cursor', 'vscode', 'windsurf', 'claude', 'curl'] as const).map((client) => (
                      <button
                        key={client}
                        type="button"
                        onClick={() => setSnippetClient(client)}
                        className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold uppercase cursor-pointer ${
                          snippetClient === client
                            ? 'text-white'
                            : 'bg-white/5 text-slate-400 hover:text-white'
                        }`}
                        style={
                          snippetClient === client ? { backgroundColor: 'var(--ms-accent)' } : undefined
                        }
                      >
                        {client === 'cursor'
                          ? 'Cursor'
                          : client === 'vscode'
                            ? 'VS Code'
                            : client === 'windsurf'
                              ? 'Windsurf'
                              : client === 'claude'
                                ? 'Claude'
                                : 'cURL'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative">
                  <pre className="p-3.5 pr-20 rounded-xl bg-black/50 border border-white/10 text-[11px] font-mono-tabular text-slate-200 overflow-x-auto max-h-56 leading-relaxed">
                    {activeSnippet}
                  </pre>
                  <button
                    type="button"
                    onClick={() => void copyText(`snippet-${snippetClient}`, activeSnippet)}
                    className="absolute top-2.5 right-2.5 h-7 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === `snippet-${snippetClient}` ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    Copiar
                  </button>
                </div>
              </div>
            </section>
          </div>

          {/* MCP Recent Activity */}
          <section className="rounded-2xl bg-[#0c1224] border border-white/10 p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-sky-400" />
                Atividade Recente do MCP ({recentActivity.length})
              </h3>
              <button
                type="button"
                onClick={onRefresh}
                className="h-8 px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Atualizar
              </button>
            </div>

            {recentActivity.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                Nenhuma conexão ou chamada MCP registrada ainda.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-60 overflow-y-auto font-mono-tabular text-xs">
                {recentActivity.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-xl bg-black/35 border border-white/5 flex flex-wrap items-center gap-2.5"
                  >
                    <span className="text-slate-500">
                      {new Date(item.timestamp).toLocaleTimeString('pt-BR')}
                    </span>
                    <span
                      className={
                        item.status === 'ok'
                          ? 'text-emerald-300'
                          : item.status === 'denied'
                            ? 'text-amber-300'
                            : 'text-red-300'
                      }
                    >
                      [{item.tool}]
                    </span>
                    {item.targetPath && <span className="text-sky-300">{item.targetPath}</span>}
                    <span className="text-slate-200">{item.message}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION: FTP / FTPS */}
      {section === 'ftp' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* FTP Credentials & Settings */}
            <section className="rounded-2xl bg-[#0c1224] border border-white/10 p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                  <Server className="w-4 h-4 text-sky-400" />
                  Credenciais FTP / FTPS
                </h3>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.ftp.enabled}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        ftp: { ...config.ftp, enabled: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-sky-500 rounded"
                  />
                  {config.ftp.enabled ? 'Ativa' : 'Desativada'}
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="ftp-protocol" className="block text-xs text-slate-300 mb-1">
                    Protocolo
                  </label>
                  <select
                    id="ftp-protocol"
                    value={config.ftp.protocol}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        ftp: { ...config.ftp, protocol: e.target.value as FtpProtocol },
                      })
                    }
                    className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white"
                  >
                    <option value="ftps">FTPS (TLS)</option>
                    <option value="ftp">FTP</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="ftp-host" className="block text-xs text-slate-300 mb-1">
                    Host do Servidor
                  </label>
                  <input
                    id="ftp-host"
                    type="text"
                    value={config.ftp.host}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        ftp: { ...config.ftp, host: e.target.value },
                      })
                    }
                    placeholder="ftp.seudominio.com"
                    className="w-full h-10 px-3.5 rounded-xl bg-black/40 border border-white/10 text-sm font-mono-tabular text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="ftp-port" className="block text-xs text-slate-300 mb-1">
                    Porta
                  </label>
                  <input
                    id="ftp-port"
                    type="number"
                    min={1}
                    max={65535}
                    value={config.ftp.port}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        ftp: { ...config.ftp, port: Number(e.target.value) || 21 },
                      })
                    }
                    className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-sm font-mono-tabular text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="ftp-username" className="block text-xs text-slate-300 mb-1">
                    Usuário FTP
                  </label>
                  <input
                    id="ftp-username"
                    type="text"
                    value={config.ftp.username}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        ftp: { ...config.ftp, username: e.target.value },
                      })
                    }
                    placeholder="usuario@seudominio.com"
                    className="w-full h-10 px-3.5 rounded-xl bg-black/40 border border-white/10 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="ftp-password" className="text-xs text-slate-300">
                    Senha FTP {secretsStatus.hasFtpPassword ? '(salva — deixe vazio para manter)' : ''}
                  </label>
                  {secretsStatus.hasFtpPassword && secretsStatus.ftpPasswordSource === 'custom' && (
                    <button
                      type="button"
                      onClick={() => void onClearFtpPassword()}
                      className="text-[11px] text-red-300 hover:text-red-200 cursor-pointer"
                    >
                      Limpar senha salva
                    </button>
                  )}
                </div>
                <input
                  id="ftp-password"
                  type="password"
                  autoComplete="new-password"
                  value={ftpPasswordInput}
                  onChange={(e) => setFtpPasswordInput(e.target.value)}
                  placeholder={
                    secretsStatus.hasFtpPassword ? secretsStatus.ftpPasswordMask || '••••••••' : 'Digite a senha FTP'
                  }
                  className="w-full h-10 px-3.5 rounded-xl bg-black/40 border border-white/10 text-sm text-white"
                />
              </div>

              <div>
                <label htmlFor="ftp-remote-path" className="block text-xs text-slate-300 mb-1">
                  Diretório Remoto Padrão
                </label>
                <input
                  id="ftp-remote-path"
                  type="text"
                  value={config.ftp.remotePath}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      ftp: { ...config.ftp, remotePath: e.target.value },
                    })
                  }
                  placeholder="/public_html"
                  className="w-full h-10 px-3.5 rounded-xl bg-black/40 border border-white/10 text-sm font-mono-tabular text-white"
                />
              </div>

              <div className="flex flex-wrap gap-4 text-xs text-slate-300">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.ftp.passive}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        ftp: { ...config.ftp, passive: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-sky-500"
                  />
                  Modo passivo (PASV)
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.ftp.rejectUnauthorized}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        ftp: { ...config.ftp, rejectUnauthorized: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-sky-500"
                  />
                  Validar certificado TLS (FTPS)
                </label>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: 'var(--ms-accent)' }}
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Salvando...' : 'Salvar FTP'}
                </button>
                <button
                  type="button"
                  onClick={() => void runFtpTest()}
                  disabled={ftpBusy !== null}
                  className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${ftpBusy === 'test' ? 'animate-spin' : ''}`} />
                  {ftpBusy === 'test' ? 'Testando...' : 'Testar Conexão'}
                </button>
                <button
                  type="button"
                  onClick={() => void runFtpList(browsePath || config.ftp.remotePath || '/')}
                  disabled={ftpBusy !== null}
                  className="h-10 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-sky-400" />
                  Explorar Remoto
                </button>
              </div>

              {ftpResult && (
                <div
                  role="status"
                  className={`rounded-xl p-3.5 text-xs flex items-start gap-2 border ${
                    ftpResult.ok
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                      : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                  }`}
                >
                  {ftpResult.ok ? (
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-0.5">
                    <p>{ftpResult.message}</p>
                    <p className="text-[11px] opacity-80 font-mono-tabular">
                      Tempo: {ftpResult.latencyMs} ms
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* Sync / Push / Pull */}
            <section className="rounded-2xl bg-[#0c1224] border border-white/10 p-6 space-y-5">
              <div className="space-y-3">
                <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                  <Upload className="w-4 h-4 text-sky-400" />
                  Enviar Arquivos do Projeto (Push FTP)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="ftp-push-local" className="block text-xs text-slate-300 mb-1">
                      Pasta ou arquivo local
                    </label>
                    <input
                      id="ftp-push-local"
                      type="text"
                      value={pushLocalPath}
                      onChange={(e) => setPushLocalPath(e.target.value)}
                      placeholder="src ou dist"
                      className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-xs font-mono-tabular text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="ftp-push-remote" className="block text-xs text-slate-300 mb-1">
                      Subpasta remota (opcional)
                    </label>
                    <input
                      id="ftp-push-remote"
                      type="text"
                      value={pushRemoteSubPath}
                      onChange={(e) => setPushRemoteSubPath(e.target.value)}
                      placeholder="backup"
                      className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-xs font-mono-tabular text-white"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void runFtpPush()}
                  disabled={ftpBusy !== null}
                  className="h-9 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5 text-sky-400" />
                  {ftpBusy === 'push' ? 'Enviando...' : 'Enviar para o FTP'}
                </button>
              </div>

              <div className="space-y-3 pt-4 border-t border-white/10">
                <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                  <Download className="w-4 h-4 text-sky-400" />
                  Importar Arquivo do FTP (Pull)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="ftp-pull-remote" className="block text-xs text-slate-300 mb-1">
                      Arquivo remoto
                    </label>
                    <input
                      id="ftp-pull-remote"
                      type="text"
                      value={pullRemotePath}
                      onChange={(e) => setPullRemotePath(e.target.value)}
                      placeholder="/public_html/src/App.tsx"
                      className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-xs font-mono-tabular text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="ftp-pull-local" className="block text-xs text-slate-300 mb-1">
                      Destino local permitido
                    </label>
                    <input
                      id="ftp-pull-local"
                      type="text"
                      value={pullLocalPath}
                      onChange={(e) => setPullLocalPath(e.target.value)}
                      placeholder="src/App.tsx"
                      className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-xs font-mono-tabular text-white"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void runFtpPull()}
                  disabled={ftpBusy !== null}
                  className="h-9 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  {ftpBusy === 'pull' ? 'Importando...' : 'Baixar para o Projeto'}
                </button>
              </div>
            </section>
          </div>

          {/* Remote FTP Directory Listing */}
          {ftpResult?.entries && (
            <section className="rounded-2xl bg-[#0c1224] border border-white/10 p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display text-sm font-bold text-white flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-sky-400" />
                  Remoto: <span className="font-mono-tabular text-sky-300">{ftpResult.remotePath}</span>
                </p>
                {browsePath !== '/' && (
                  <button
                    type="button"
                    onClick={() => void runFtpList(parentRemotePath)}
                    disabled={ftpBusy !== null}
                    className="h-8 px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 cursor-pointer"
                  >
                    Subir pasta
                  </button>
                )}
              </div>

              {ftpResult.entries.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">Pasta vazia.</p>
              ) : (
                <div className="divide-y divide-white/5 rounded-xl bg-black/30 border border-white/10 max-h-72 overflow-y-auto">
                  {ftpResult.entries.map((entry) => (
                    <div
                      key={entry.path}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-white/5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {entry.type === 'directory' ? (
                          <Folder className="w-4 h-4 text-sky-400 shrink-0" />
                        ) : (
                          <FileCode2 className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <span className="font-mono-tabular text-slate-200 truncate">{entry.name}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        {entry.type === 'file' && (
                          <span className="text-slate-500 font-mono-tabular">
                            {formatBytes(entry.size)}
                          </span>
                        )}
                        {entry.type === 'directory' ? (
                          <button
                            type="button"
                            onClick={() => void runFtpList(entry.path)}
                            className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-sky-300 cursor-pointer"
                          >
                            Abrir
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setPullRemotePath(entry.path);
                              if (!pullLocalPath) setPullLocalPath(`src/${entry.name}`);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-emerald-300 cursor-pointer"
                          >
                            Selecionar
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </form>
  );
}
