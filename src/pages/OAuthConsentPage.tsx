import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bot,
  Check,
  Lock,
  LogOut,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import { useAuth } from '../contexts/AuthContext';
import type { McpOAuthScope, OAuthClientPublic } from '../../shared/types';

interface AuthorizeInfoResponse {
  ok: true;
  client: OAuthClientPublic;
  redirectUri: string;
  state: string;
  resource: string;
  requestedScopes: McpOAuthScope[];
}

const SCOPE_META: Record<McpOAuthScope, { label: string; description: string }> = {
  'mcp:read': {
    label: 'Ler e pesquisar código',
    description: 'Listar pastas permitidas, ler arquivos e buscar texto no projeto.',
  },
  'mcp:write': {
    label: 'Criar e editar código',
    description: 'Salvar ou aplicar alterações em arquivos dentro das pastas permitidas.',
  },
  'mcp:delete': {
    label: 'Excluir arquivos',
    description: 'Remover arquivos individuais dentro das pastas permitidas.',
  },
};

export function OAuthConsentPage() {
  const [searchParams] = useSearchParams();
  const { firebaseUser, profile, loading, signInWithGoogle, logout } = useAuth();
  const isAdmin = Boolean(
    firebaseUser &&
      firebaseUser.emailVerified &&
      (profile?.role === 'admin' || firebaseUser.email?.toLowerCase() === 'meggadriver@gmail.com')
  );

  const [info, setInfo] = useState<AuthorizeInfoResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [validating, setValidating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedScopes, setSelectedScopes] = useState<McpOAuthScope[]>(['mcp:read']);

  const oauthParams = useMemo(
    () => ({
      client_id: searchParams.get('client_id') || '',
      redirect_uri: searchParams.get('redirect_uri') || '',
      response_type: searchParams.get('response_type') || 'code',
      scope: searchParams.get('scope') || '',
      state: searchParams.get('state') || '',
      code_challenge: searchParams.get('code_challenge') || '',
      code_challenge_method: searchParams.get('code_challenge_method') || '',
      resource: searchParams.get('resource') || '',
    }),
    [searchParams]
  );

  useEffect(() => {
    if (loading || !firebaseUser || !isAdmin) return;
    let active = true;
    const validate = async () => {
      setValidating(true);
      setError(null);
      try {
        const res = await apiRequest<AuthorizeInfoResponse>('/api/oauth/authorize/info', {
          method: 'POST',
          body: JSON.stringify(oauthParams),
        });
        if (!active) return;
        setInfo(res);
        setSelectedScopes(res.requestedScopes);
      } catch (err) {
        if (!active) return;
        const msg =
          err instanceof Error ? err.message : 'Solicitação de autorização OAuth inválida.';
        setError(msg);
      } finally {
        if (active) setValidating(false);
      }
    };
    void validate();
    return () => {
      active = false;
    };
  }, [firebaseUser, isAdmin, loading, oauthParams]);

  const redirectHost = useMemo(() => {
    if (!info?.redirectUri) return '';
    try {
      return new URL(info.redirectUri).host;
    } catch {
      return info.redirectUri;
    }
  }, [info]);

  const toggleScope = (scope: McpOAuthScope) => {
    setSelectedScopes((prev) => {
      if (prev.includes(scope)) {
        const next = prev.filter((s) => s !== scope);
        return next.length > 0 ? next : prev;
      }
      return [...prev, scope];
    });
  };

  const submitDecision = async (approved: boolean) => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<{ redirectUrl: string }>('/api/oauth/authorize/decision', {
        method: 'POST',
        body: JSON.stringify({
          params: oauthParams,
          approved,
          grantedScopes: selectedScopes,
        }),
      });
      if (res.redirectUrl && /^https?:\/\//i.test(res.redirectUrl)) {
        window.location.assign(res.redirectUrl);
      } else {
        setError('URL de redirecionamento inválida retornada pelo servidor.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível concluir a autorização.');
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050814] flex items-center justify-center p-6">
        <div className="w-8 h-8 rounded-full border-2 border-sky-400 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="min-h-screen bg-[#050814] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl bg-[#0c1224] border border-white/10 p-7 space-y-5 text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center">
            <Lock className="w-5 h-5 text-sky-400" />
          </div>
          <div className="space-y-1.5">
            <p className="text-[11px] uppercase tracking-[0.18em] text-sky-400 font-semibold">
              Autorização OAuth MCP
            </p>
            <h1 className="font-display text-xl font-bold text-white">
              Conectar Assistente de IA
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Entre com sua conta administradora para revisar e autorizar o acesso de clientes externos (ChatGPT, Claude, Cursor, etc.) ao projeto.
            </p>
          </div>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="w-full h-11 rounded-xl text-sm font-semibold text-white cursor-pointer transition-opacity hover:opacity-90"
              style={{ backgroundColor: 'var(--ms-accent, #2563eb)' }}
            >
              Entrar com Google (Admin)
            </button>
            <Link
              to="/login"
              className="w-full h-11 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-medium text-slate-200 flex items-center justify-center"
            >
              Entrar com E-mail e Senha
            </Link>
            <Link
              to="/"
              className="block pt-1 text-xs text-slate-400 hover:text-white"
            >
              Voltar para o site
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#050814] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl bg-[#0c1224] border border-red-500/30 p-7 space-y-5 text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-red-500/15 border border-red-500/30 flex items-center justify-center">
            <XCircle className="w-5 h-5 text-red-400" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-lg font-bold text-white">Acesso restrito</h1>
            <p className="text-xs text-slate-400">
              A conta <span className="text-slate-200">{profile?.email || firebaseUser.email}</span> não tem permissão de administrador para autorizar conexões OAuth do projeto.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void logout()}
              className="w-full h-10 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Trocar de conta
            </button>
            <Link to="/" className="text-xs text-slate-400 hover:text-white pt-1">
              Voltar ao início
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050814] flex items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-2xl bg-[#0c1224] border border-white/10 p-7 space-y-5">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5 text-sky-400" />
          </div>
          <div className="space-y-1 min-w-0">
            <p className="text-[11px] uppercase tracking-[0.16em] text-sky-400 font-semibold">
              Autorização OAuth 2.1 — MCP
            </p>
            <h1 className="font-display text-lg font-bold text-white">
              {info
                ? `Autorizar ${info.client.clientName}?`
                : error && !validating
                  ? 'Não foi possível validar'
                  : 'Validando solicitação...'}
            </h1>
            <p className="text-xs text-slate-400">
              Conectado como <span className="text-slate-200">{firebaseUser.email}</span>
            </p>
          </div>
        </div>

        {validating && (
          <div className="py-8 flex items-center justify-center gap-2.5 text-xs text-slate-300">
            <div className="w-4 h-4 rounded-full border-2 border-sky-400 border-t-transparent animate-spin" />
            Verificando cliente e parâmetros de segurança...
          </div>
        )}

        {error && !validating && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-4 flex items-start gap-2.5 text-xs text-red-200">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">Não foi possível autorizar esta conexão</p>
              <p className="text-red-200/90">{error}</p>
            </div>
          </div>
        )}

        {info && !validating && (
          <>
            <div className="rounded-xl bg-black/35 border border-white/10 p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Aplicativo</span>
                <span className="text-white font-semibold truncate">{info.client.clientName}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Retorno verificado</span>
                <span className="font-mono-tabular text-sky-300 truncate">{redirectHost}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Origem</span>
                <span className="text-slate-200">
                  {info.client.source === 'dcr' ? 'Registro Dinâmico (DCR)' : 'Cliente Manual'}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Permissões concedidas a esta IA
              </p>
              <div className="space-y-2">
                {info.requestedScopes.map((scope) => {
                  const meta = SCOPE_META[scope];
                  const checked = selectedScopes.includes(scope);
                  return (
                    <label
                      key={scope}
                      className="flex items-start gap-2.5 p-3 rounded-xl bg-black/30 border border-white/10 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleScope(scope)}
                        className="w-4 h-4 mt-0.5 accent-sky-500"
                      />
                      <div className="space-y-0.5 text-xs">
                        <p className="font-semibold text-white">
                          {meta.label}{' '}
                          <span className="font-mono-tabular text-[11px] font-normal text-sky-300">
                            ({scope})
                          </span>
                        </p>
                        <p className="text-slate-400">{meta.description}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-400">
                Arquivos sensíveis (.env, credenciais, chaves privadas e .git) permanecem bloqueados. Você pode revogar este acesso a qualquer momento no painel admin.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitDecision(true)}
                className="flex-1 h-11 rounded-xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: 'var(--ms-accent, #2563eb)' }}
              >
                <Check className="w-4 h-4" />
                {submitting ? 'Autorizando...' : 'Autorizar Acesso'}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitDecision(false)}
                className="h-11 px-5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-medium text-slate-200 cursor-pointer disabled:opacity-60"
              >
                Recusar
              </button>
            </div>
          </>
        )}

        <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
          <Link to="/admin" className="hover:text-white">
            Abrir Painel Admin
          </Link>
          <button
            type="button"
            onClick={() => void logout()}
            className="hover:text-white cursor-pointer"
          >
            Sair da conta
          </button>
        </div>
      </div>
    </div>
  );
}
