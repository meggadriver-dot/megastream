import React from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { translateInline } from '../../i18n';
import {
  Activity,
  AlertTriangle,
  Bot,
  Check,
  Database,
  Globe,
  KeyRound,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AdminSecretsStatus,
  AiMode,
  CatalogSourceMode,
  DiagnosticResult,
  SystemSettings,
  TmdbImageQuality,
  TmdbLanguage,
} from '../../../shared/types';

interface AdminApiSourcesTabProps {
  systemSettings: SystemSettings;
  onChange: (next: SystemSettings) => void;
  secretsStatus: AdminSecretsStatus | null;
  tmdbTokenInput: string;
  onTmdbTokenInputChange: (v: string) => void;
  geminiKeyInput: string;
  onGeminiKeyInputChange: (v: string) => void;
  streamBetterKeyInput: string;
  onStreamBetterKeyInputChange: (v: string) => void;
  saving: boolean;
  testingTarget: 'tmdb' | 'player' | 'firestore' | 'streambetter' | null;
  tmdbDiagnostic: DiagnosticResult | null;
  streamBetterDiagnostic?: DiagnosticResult | null;
  customVideoSourcesCount?: number;
  onOpenVideoSources?: () => void;
  onSave: (e: React.FormEvent) => void;
  onClearSecret: (target: 'tmdb' | 'gemini' | 'streambetter') => void;
  onTestTmdb: () => void;
  onTestStreamBetter?: () => void;
  onResetDefaults: () => void;
}

const CATALOG_SOURCE_OPTIONS: Array<{
  id: CatalogSourceMode;
  title: string;
  desc: string;
}> = [
  {
    id: 'auto',
    title: 'Automático (Recomendado)',
    desc: 'Usa TMDB Ao Vivo quando houver token ativo; caso contrário usa catálogo Demo + Mídias Customizadas.',
  },
  {
    id: 'tmdb',
    title: 'TMDB API Ao Vivo',
    desc: 'Prioriza dados oficiais em tempo real da API do TMDB (com fallback seguro se o servidor externo falhar).',
  },
  {
    id: 'demo',
    title: 'Catálogo Local + Custom',
    desc: 'Não faz requisições externas ao TMDB. Ideal para testes offline ou operação controlada.',
  },
  {
    id: 'custom_only',
    title: 'Somente Mídias do Admin',
    desc: 'Exibe exclusivamente os filmes e séries cadastrados manualmente na aba Catálogo & Mídias.',
  },
];

const AI_MODE_OPTIONS: Array<{ id: AiMode; label: string }> = [
  { id: 'auto', label: 'Automático (Gemini IA + Fallback Inteligente)' },
  { id: 'gemini', label: 'Priorizar Gemini API' },
  { id: 'catalog_smart', label: 'Curadoria Local por Relevância (Sem API externa)' },
  { id: 'disabled', label: 'Desativada na Plataforma' },
];

export function AdminApiSourcesTab({
  systemSettings,
  onChange,
  secretsStatus,
  tmdbTokenInput,
  onTmdbTokenInputChange,
  geminiKeyInput,
  onGeminiKeyInputChange,
  streamBetterKeyInput,
  onStreamBetterKeyInputChange,
  saving,
  testingTarget,
  tmdbDiagnostic,
  streamBetterDiagnostic = null,
  customVideoSourcesCount = 0,
  onOpenVideoSources,
  onSave,
  onClearSecret,
  onTestTmdb,
  onTestStreamBetter,
  onResetDefaults,
}: AdminApiSourcesTabProps) {
  const { activeProfile, profile } = useAuth();
  const locale = activeProfile?.preferredLanguage || profile?.preferredLanguage || 'pt-BR';
  const tx = (pt: string, en: string, es: string = pt) => translateInline(locale, pt, en, es);
  return (
    <form onSubmit={onSave} className="space-y-6">
      {/* Catalog Source Mode */}
      <section className="rounded-2xl bg-[#0c1224] border border-white/10 p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Database className="w-4 h-4 text-sky-400" />
              {tx('Modo de Origem do Catálogo', 'Catalog Source Mode', 'Modo de origen del catálogo')}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {tx('Troque em tempo real de onde a plataforma obtém filmes, séries, tendências e buscas.', 'Change in real time where the platform gets movies, series, trends, and search results.', 'Cambia en tiempo real de dónde obtiene la plataforma películas, series, tendencias y búsquedas.')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onTestTmdb}
              disabled={testingTarget === 'tmdb'}
              className="h-9 px-3.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Activity className="w-3.5 h-3.5 text-sky-400" />
              {testingTarget === 'tmdb' ? tx('Testando TMDB...', 'Testing TMDB...', 'Probando TMDB...') : tx('Testar Conexão TMDB', 'Test TMDB Connection', 'Probar conexión TMDB')}
            </button>
            <button
              type="button"
              onClick={onResetDefaults}
              disabled={saving}
              className="h-9 px-3.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-xs font-semibold text-slate-300 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {tx('Restaurar Padrões', 'Restore Defaults', 'Restaurar valores predeterminados')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {CATALOG_SOURCE_OPTIONS.map((opt) => {
            const selected = systemSettings.catalogSource === opt.id;
            return (
              <label
                key={opt.id}
                className={`rounded-xl p-4 border cursor-pointer transition-colors flex items-start gap-3 ${
                  selected
                    ? 'bg-sky-500/10 border-sky-400/50'
                    : 'bg-black/30 border-white/10 hover:border-white/25'
                }`}
              >
                <input
                  type="radio"
                  name="catalogSource"
                  value={opt.id}
                  checked={selected}
                  onChange={() => onChange({ ...systemSettings, catalogSource: opt.id })}
                  className="mt-1 accent-sky-400 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white">{tx(opt.id === 'auto' ? 'Automático (Recomendado)' : opt.id === 'tmdb' ? 'TMDB API Ao Vivo' : opt.id === 'demo' ? 'Catálogo Local + Custom' : 'Somente Mídias do Admin', opt.id === 'auto' ? 'Automatic (Recommended)' : opt.id === 'tmdb' ? 'Live TMDB API' : opt.id === 'demo' ? 'Local + Custom Catalog' : 'Admin Media Only', opt.id === 'auto' ? 'Automático (Recomendado)' : opt.id === 'tmdb' ? 'API TMDB en vivo' : opt.id === 'demo' ? 'Catálogo local + personalizado' : 'Solo medios del administrador')}</p>
                  <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{tx(opt.id === 'auto' ? 'Usa TMDB Ao Vivo quando houver token ativo; caso contrário usa catálogo Demo + Mídias Customizadas.' : opt.id === 'tmdb' ? 'Prioriza dados oficiais em tempo real da API do TMDB (com fallback seguro se o servidor externo falhar).' : opt.id === 'demo' ? 'Não faz requisições externas ao TMDB. Ideal para testes offline ou operação controlada.' : 'Exibe exclusivamente os filmes e séries cadastrados manualmente na aba Catálogo & Mídias.', opt.id === 'auto' ? 'Uses live TMDB when an active token is available; otherwise uses the demo catalog and custom media.' : opt.id === 'tmdb' ? 'Prioritizes official real-time TMDB API data, with a safe fallback if the external server fails.' : opt.id === 'demo' ? 'Makes no external TMDB requests. Ideal for offline tests or controlled operation.' : 'Shows only movies and series manually added in Catalog & Media.', opt.id === 'auto' ? 'Usa TMDB en vivo cuando hay un token activo; de lo contrario usa el catálogo de demostración y medios personalizados.' : opt.id === 'tmdb' ? 'Prioriza datos oficiales en tiempo real de TMDB, con respaldo seguro si falla el servidor externo.' : opt.id === 'demo' ? 'No realiza solicitudes externas a TMDB. Ideal para pruebas sin conexión u operación controlada.' : 'Muestra exclusivamente películas y series añadidas manualmente en Catálogo y medios.')}</p>
                </div>
              </label>
            );
          })}
        </div>

        {tmdbDiagnostic && (
          <div
            className={`rounded-xl p-3.5 border text-xs flex flex-wrap items-center justify-between gap-2 ${
              tmdbDiagnostic.ok
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {tmdbDiagnostic.ok ? (
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              )}
              <span className="font-medium">{tmdbDiagnostic.message}</span>
            </div>
            <span className="font-mono-tabular text-[11px] opacity-80 shrink-0">
              {tmdbDiagnostic.latencyMs} ms
            </span>
          </div>
        )}
      </section>

      {/* TMDB Endpoints, Language, Cache & Quality */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl bg-[#0c1224] border border-white/10 p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Globe className="w-4 h-4 text-sky-400" />
            {tx('Endpoints & Parâmetros do TMDB', 'TMDB Endpoints & Parameters', 'Endpoints y parámetros de TMDB')}
          </h2>

          <div>
            <label htmlFor="api-tmdb-base" className="block text-xs text-slate-300 mb-1">
              URL Base da API TMDB (ou Proxy/Mirror)
            </label>
            <input
              id="api-tmdb-base"
              type="url"
              value={systemSettings.tmdbBaseUrl}
              onChange={(e) => onChange({ ...systemSettings, tmdbBaseUrl: e.target.value })}
              placeholder="https://api.themoviedb.org/3"
              className="w-full h-10 px-3.5 rounded-xl bg-black/40 border border-white/10 text-sm text-white font-mono-tabular"
            />
          </div>

          <div>
            <label htmlFor="api-tmdb-img" className="block text-xs text-slate-300 mb-1">
              URL Base da CDN de Imagens
            </label>
            <input
              id="api-tmdb-img"
              type="url"
              value={systemSettings.tmdbImageBaseUrl}
              onChange={(e) => onChange({ ...systemSettings, tmdbImageBaseUrl: e.target.value })}
              placeholder="https://image.tmdb.org/t/p/"
              className="w-full h-10 px-3.5 rounded-xl bg-black/40 border border-white/10 text-sm text-white font-mono-tabular"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="api-lang" className="block text-xs text-slate-300 mb-1">
                Idioma da API
              </label>
              <select
                id="api-lang"
                value={systemSettings.tmdbLanguage}
                onChange={(e) =>
                  onChange({ ...systemSettings, tmdbLanguage: e.target.value as TmdbLanguage })
                }
                className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white"
              >
                <option value="pt-BR">Português (pt-BR)</option>
                <option value="en-US">Inglês (en-US)</option>
                <option value="es-ES">Espanhol (es-ES)</option>
              </select>
            </div>

            <div>
              <label htmlFor="api-quality" className="block text-xs text-slate-300 mb-1">
                Qualidade de Capa
              </label>
              <select
                id="api-quality"
                value={systemSettings.tmdbImageQuality}
                onChange={(e) =>
                  onChange({
                    ...systemSettings,
                    tmdbImageQuality: e.target.value as TmdbImageQuality,
                  })
                }
                className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white font-mono-tabular"
              >
                <option value="w342">w342 (Leve)</option>
                <option value="w500">w500 (Padrão)</option>
                <option value="w780">w780 (Alta Definição)</option>
              </select>
            </div>

            <div>
              <label htmlFor="api-ttl" className="block text-xs text-slate-300 mb-1">
                Cache (minutos)
              </label>
              <input
                id="api-ttl"
                type="number"
                min={1}
                max={1440}
                value={systemSettings.cacheTtlMinutes}
                onChange={(e) =>
                  onChange({
                    ...systemSettings,
                    cacheTtlMinutes: Math.max(1, Math.min(1440, Number(e.target.value) || 10)),
                  })
                }
                className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white font-mono-tabular"
              />
            </div>
          </div>

          <label className="pt-2 border-t border-white/10 flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-xs font-semibold text-white">Incluir resultados adultos (+18)</p>
              <p className="text-[11px] text-slate-400">
                {tx('Quando desativado (recomendado), filtra conteúdo adulto nas buscas do TMDB.', 'When disabled (recommended), adult content is filtered from TMDB searches.', 'Cuando está desactivado (recomendado), se filtra el contenido adulto en las búsquedas de TMDB.')}
              </p>
            </div>
            <input
              type="checkbox"
              checked={systemSettings.includeAdult}
              onChange={(e) => onChange({ ...systemSettings, includeAdult: e.target.checked })}
              className="w-4 h-4 accent-sky-500 shrink-0"
            />
          </label>
        </section>

        {/* Runtime API Credentials & Gemini AI Settings */}
        <section className="rounded-2xl bg-[#0c1224] border border-white/10 p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-sky-400" />
            Credenciais em Runtime & IA Inteligente
          </h2>

          {/* TMDB Override Token */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="api-tmdb-token" className="text-xs text-slate-300">
                Token TMDB (v3 API Key ou v4 Bearer JWT)
              </label>
              <span className="text-[11px] font-mono-tabular text-sky-300">
                {secretsStatus?.hasCustomTmdbToken
                  ? `Custom (${secretsStatus.tmdbTokenMask})`
                  : secretsStatus?.hasEnvTmdbToken
                    ? 'Variável de Ambiente'
                    : 'Não configurado'}
              </span>
            </div>
            <div className="flex gap-2">
              <input
                id="api-tmdb-token"
                type="password"
                autoComplete="off"
                value={tmdbTokenInput}
                onChange={(e) => onTmdbTokenInputChange(e.target.value)}
                placeholder="Cole um novo token para substituir o atual..."
                className="flex-1 h-10 px-3.5 rounded-xl bg-black/40 border border-white/10 text-sm text-white font-mono-tabular"
              />
              {secretsStatus?.hasCustomTmdbToken && (
                <button
                  type="button"
                  onClick={() => onClearSecret('tmdb')}
                  disabled={saving}
                  title="Remover token customizado"
                  className="h-10 px-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-200 text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Limpar
                </button>
              )}
            </div>
          </div>

          {/* Gemini Key Override */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="api-gemini-key" className="text-xs text-slate-300">
                Chave Gemini API (Sobrescrita Segura)
              </label>
              <span className="text-[11px] font-mono-tabular text-sky-300">
                {secretsStatus?.hasCustomGeminiKey
                  ? `Custom (${secretsStatus.geminiKeyMask})`
                  : secretsStatus?.hasEnvGeminiKey
                    ? 'Variável de Ambiente'
                    : 'Não configurado'}
              </span>
            </div>
            <div className="flex gap-2">
              <input
                id="api-gemini-key"
                type="password"
                autoComplete="off"
                value={geminiKeyInput}
                onChange={(e) => onGeminiKeyInputChange(e.target.value)}
                placeholder="Cole uma nova Gemini API Key (opcional)..."
                className="flex-1 h-10 px-3.5 rounded-xl bg-black/40 border border-white/10 text-sm text-white font-mono-tabular"
              />
              {secretsStatus?.hasCustomGeminiKey && (
                <button
                  type="button"
                  onClick={() => onClearSecret('gemini')}
                  disabled={saving}
                  title="Remover chave Gemini customizada"
                  className="h-10 px-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-200 text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Limpar
                </button>
              )}
            </div>
          </div>

          {/* StreamBetter Secret Key Override */}
          <div className="space-y-1.5 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="api-streambetter-key" className="text-xs text-slate-300">
                Chave Secreta StreamBetter API (sb_sk_...)
              </label>
              <span className="text-[11px] font-mono-tabular text-sky-300">
                {secretsStatus?.hasCustomStreamBetterKey
                  ? `Custom (${secretsStatus.streamBetterKeyMask})`
                  : secretsStatus?.hasEnvStreamBetterKey
                    ? 'Variável de Ambiente'
                    : 'Feeds Públicos Sem Chave'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                id="api-streambetter-key"
                type="password"
                autoComplete="off"
                value={streamBetterKeyInput}
                onChange={(e) => onStreamBetterKeyInputChange(e.target.value)}
                placeholder="Cole sb_sk_... para habilitar extração direta /api/v1/stream..."
                className="flex-1 min-w-[220px] h-10 px-3.5 rounded-xl bg-black/40 border border-white/10 text-sm text-white font-mono-tabular"
              />
              {secretsStatus?.hasCustomStreamBetterKey && (
                <button
                  type="button"
                  onClick={() => onClearSecret('streambetter')}
                  disabled={saving}
                  title="Remover chave StreamBetter customizada"
                  className="h-10 px-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-200 text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Limpar
                </button>
              )}
              {onTestStreamBetter && (
                <button
                  type="button"
                  onClick={onTestStreamBetter}
                  disabled={testingTarget === 'streambetter'}
                  className="h-10 px-3 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <Activity className="w-3.5 h-3.5 text-sky-400" />
                  {testingTarget === 'streambetter'
                    ? 'Testando StreamBetter...'
                    : 'Testar StreamBetter JSON'}
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Canais ao vivo, jogos, eventos, EPG e episódios funcionam sem chave. A chave secreta libera links diretos .m3u8/.mp4 via <span className="font-mono-tabular">/api/v1/stream</span> com Bearer Auth exclusivamente no servidor.
            </p>
            {streamBetterDiagnostic && (
              <div
                className={`rounded-xl p-3 border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  streamBetterDiagnostic.ok
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                    : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {streamBetterDiagnostic.ok ? (
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  <span className="font-medium">{streamBetterDiagnostic.message}</span>
                </div>
                <span className="font-mono-tabular text-[11px] opacity-80 shrink-0">
                  {streamBetterDiagnostic.latencyMs} ms
                </span>
              </div>
            )}
          </div>

          {/* AI Mode & Limit */}
          <div className="pt-2 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="api-ai-mode" className="flex items-center gap-1.5 text-xs text-slate-300 mb-1">
                <Bot className="w-3.5 h-3.5 text-sky-400" />
                {tx('Motor da IA Inteligente', 'Smart AI Engine', 'Motor de IA inteligente')}
              </label>
              <select
                id="api-ai-mode"
                value={systemSettings.aiMode}
                onChange={(e) => onChange({ ...systemSettings, aiMode: e.target.value as AiMode })}
                className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white"
              >
                {AI_MODE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {tx(opt.id === 'auto' ? 'Automático (Gemini IA + Fallback Inteligente)' : opt.id === 'gemini' ? 'Priorizar Gemini API' : opt.id === 'catalog_smart' ? 'Curadoria Local por Relevância (Sem API externa)' : 'Desativada na Plataforma', opt.id === 'auto' ? 'Automatic (Gemini AI + Smart Fallback)' : opt.id === 'gemini' ? 'Prioritize Gemini API' : opt.id === 'catalog_smart' ? 'Local Relevance Curation (No External API)' : 'Disabled on Platform', opt.id === 'auto' ? 'Automático (Gemini IA + respaldo inteligente)' : opt.id === 'gemini' ? 'Priorizar API de Gemini' : opt.id === 'catalog_smart' ? 'Curación local por relevancia (sin API externa)' : 'Desactivada en la plataforma')}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="api-ai-limit" className="flex items-center gap-1.5 text-xs text-slate-300 mb-1">
                <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                {tx('Máx. Recomendações', 'Max Recommendations', 'Máx. recomendaciones')}
              </label>
              <input
                id="api-ai-limit"
                type="number"
                min={4}
                max={24}
                value={systemSettings.aiMaxRecommendations}
                onChange={(e) =>
                  onChange({
                    ...systemSettings,
                    aiMaxRecommendations: Math.max(
                      4,
                      Math.min(24, Number(e.target.value) || 12)
                    ),
                  })
                }
                className="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white font-mono-tabular"
              />
            </div>
          </div>
        </section>
      </div>

      {onOpenVideoSources && (
        <section className="rounded-2xl bg-[#0c1224] border border-sky-400/25 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h2 className="font-display text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Play className="w-4 h-4 text-sky-400" />
              {tx('APIs, Embeds & Fontes de Vídeo do WatchaPlayer', 'WatchaPlayer APIs, Embeds & Video Sources', 'APIs, embeds y fuentes de vídeo de WatchaPlayer')}
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              {tx('Adicione fontes autorizadas de API JSON, embeds ou streams diretos (.m3u8/.mp4) para filmes e séries. As fontes ativas são avaliadas por prioridade ({customVideoSourcesCount} fonte{customVideoSourcesCount === 1 ? '' : 's'} personalizada{customVideoSourcesCount === 1 ? '' : 's'} ativa{customVideoSourcesCount === 1 ? '' : 's'}).', 'Add authorized JSON APIs, embeds, or direct streams (.m3u8/.mp4) for movies and series. Active sources are evaluated by priority ({customVideoSourcesCount} custom source{customVideoSourcesCount === 1 ? '' : 's'} active).', 'Añade APIs JSON autorizadas, embeds o streams directos (.m3u8/.mp4) para películas y series. Las fuentes activas se evalúan por prioridad ({customVideoSourcesCount} fuente{customVideoSourcesCount === 1 ? '' : 's'} personalizada{customVideoSourcesCount === 1 ? '' : 's'} activa{customVideoSourcesCount === 1 ? '' : 's'}).')}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenVideoSources}
            className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Globe className="w-4 h-4 text-sky-400" />
            {tx('Gerenciar Fontes & APIs de Vídeo', 'Manage Video Sources & APIs', 'Administrar fuentes y APIs de vídeo')}
          </button>
        </section>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="h-11 px-6 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          style={{ backgroundColor: 'var(--ms-accent)' }}
        >
          {saving ? tx('Salvando Fontes de API...', 'Saving API Sources...', 'Guardando fuentes API...') : tx('Salvar Fontes de API', 'Save API Sources', 'Guardar fuentes API')}
        </button>
      </div>
    </form>
  );
}
