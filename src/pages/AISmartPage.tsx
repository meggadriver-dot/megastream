import React, { useState } from 'react';
import { Bot, Send, Sparkles } from 'lucide-react';
import type { AIRecommendationResponse } from '../../shared/types';
import { MediaCard } from '../components/MediaCard';
import { useSiteConfig } from '../contexts/SiteConfigContext';
import { apiRequest } from '../services/apiClient';
import { useAuth } from '../contexts/AuthContext';
import { translateInline } from '../i18n';

const SAMPLE_PROMPTS: Record<'pt-BR' | 'en-US' | 'es-ES', string[]> = {
  'pt-BR': [
    'Quero um filme de ação com muita adrenalina e uma história surpreendente.',
    'Séries de ficção científica envolventes para maratonar no fim de semana.',
    'Sugira títulos baseados nos meus favoritos e no meu histórico recente.',
    'Filmes com fotografia épica e nota acima de 8.0 no TMDB.',
  ],
  'en-US': [
    'Find an intense action movie with a surprising story.',
    'Suggest engaging science-fiction series for a weekend binge.',
    'Recommend titles based on my favorites and recent watch history.',
    'Find visually epic movies rated above 8.0 on TMDB.',
  ],
  'es-ES': [
    'Quiero una película de acción intensa con una historia sorprendente.',
    'Series de ciencia ficción interesantes para ver el fin de semana.',
    'Sugiere títulos basados en mis favoritos y mi historial reciente.',
    'Películas con fotografía épica y una puntuación superior a 8.0 en TMDB.',
  ],
};

export function AISmartPage() {
  const { runtimeSettings } = useSiteConfig();
  const { profile, activeProfile } = useAuth();
  const locale = activeProfile?.preferredLanguage || profile?.preferredLanguage || 'pt-BR';
  const tx = (pt: string, en: string, es: string = pt) => translateInline(locale, pt, en, es);
  const samplePrompts = SAMPLE_PROMPTS[locale.startsWith('en') ? 'en-US' : locale.startsWith('es') ? 'es-ES' : 'pt-BR'];
  const [prompt, setPrompt] = useState('');
  const [mediaType, setMediaType] = useState<'all' | 'movie' | 'tv'>('all');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AIRecommendationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runRecommendation = async (customPrompt?: string) => {
    const query = (customPrompt ?? prompt).trim();
    if (customPrompt) setPrompt(customPrompt);
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<AIRecommendationResponse>('/api/ai/recommend', {
        method: 'POST',
        body: JSON.stringify({ prompt: query, mediaType, locale }),
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : tx('Falha ao consultar IA Inteligente.', 'Could not reach Smart AI.', 'No se pudo consultar la IA inteligente.'));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runRecommendation();
  };

  if (!runtimeSettings.aiEnabled) {
    return (
      <div className="ms-glass rounded-3xl p-8 sm:p-10 text-center space-y-3 max-w-2xl mx-auto my-6">
        <Bot className="w-10 h-10 text-sky-400 mx-auto" />
        <h1 className="font-display text-2xl font-extrabold text-white">
          {tx('IA Inteligente desativada pelo administrador', 'Smart AI disabled by administrator', 'IA inteligente desactivada por el administrador')}
        </h1>
        <p className="text-sm text-slate-300">
          {tx('O módulo de recomendações inteligentes está temporariamente pausado nas configurações de Fontes de API.', 'The smart recommendations module is temporarily paused in API Source settings.', 'El módulo de recomendaciones inteligentes está pausado temporalmente en la configuración de fuentes API.')}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="ms-glass rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="flex items-start gap-4">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shrink-0 ms-glow"
            style={{ backgroundColor: 'var(--ms-accent)' }}
          >
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
              {tx('IA Inteligente MegaStream', 'MegaStream Smart AI', 'IA inteligente MegaStream')}
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              {tx('Pesquise em linguagem natural, analise seu histórico e favoritos e receba listas personalizadas com títulos reais do TMDB.', 'Search in natural language, use your history and favorites as context, and get personalized lists of real TMDB titles.', 'Busca en lenguaje natural, utiliza tu historial y favoritos como contexto y recibe listas personalizadas con títulos reales de TMDB.')}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={tx('Ex: "Quero um filme de ação com muita adrenalina e história surpreendente"', 'E.g. "Find an intense action movie with a surprising story"', 'Ej.: "Quiero una película de acción intensa con una historia sorprendente"')}
              aria-label={tx('Descreva o que deseja assistir', 'Describe what you want to watch', 'Describe qué quieres ver')}
              className="flex-1 h-12 px-4 rounded-xl bg-black/40 border text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/60"
              style={{ borderColor: 'var(--ms-border)' }}
            />
            <select
              value={mediaType}
              onChange={(e) => setMediaType(e.target.value as 'all' | 'movie' | 'tv')}
              aria-label={tx('Filtrar tipo de conteúdo na IA', 'Filter AI content type', 'Filtrar el tipo de contenido en IA')}
              className="h-12 px-4 rounded-xl bg-black/40 border text-sm text-white"
              style={{ borderColor: 'var(--ms-border)' }}
            >
              <option value="all">{tx('Filmes e Séries', 'Movies and Series', 'Películas y series')}</option>
              <option value="movie">{tx('Apenas Filmes', 'Movies Only', 'Solo películas')}</option>
              <option value="tv">{tx('Apenas Séries', 'Series Only', 'Solo series')}</option>
            </select>
            <button
              type="submit"
              disabled={loading}
              className="h-12 px-6 rounded-xl text-sm font-semibold text-white ms-glow flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              style={{ backgroundColor: 'var(--ms-accent)' }}
            >
              <Send className="w-4 h-4" />
              {loading ? tx('Analisando...', 'Analyzing...', 'Analizando...') : tx('Recomendar', 'Recommend', 'Recomendar')}
            </button>
          </div>
        </form>

        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-400">{tx('Sugestões rápidas:', 'Quick suggestions:', 'Sugerencias rápidas:')}</p>
          <div className="flex flex-wrap gap-2">
            {samplePrompts.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => void runRecommendation(sample)}
                className="text-left px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border text-xs text-slate-200 transition-colors cursor-pointer"
                style={{ borderColor: 'var(--ms-border)' }}
              >
                {sample}
              </button>
            ))}
          </div>
        </div>
      </section>

      {error && (
        <div role="alert" className="p-4 rounded-2xl bg-red-500/15 border border-red-500/40 text-sm text-red-200">
          {error}
        </div>
      )}

      {result && (
        <section className="space-y-5">
          <div className="ms-glass rounded-2xl p-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-sky-300">
                <Sparkles className="w-4 h-4" />
                {tx('Curadoria Inteligente', 'Smart Curation', 'Curación inteligente')}
              </span>
              <span className="text-xs text-slate-400 font-mono-tabular">
                {tx('Fonte:', 'Source:', 'Fuente:')} {result.source}
              </span>
            </div>
            <p className="text-base font-medium text-white">{result.summary}</p>
            <p className="text-xs text-slate-400">{result.strategyNote}</p>

            {result.suggestedQueries.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {result.suggestedQueries.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void runRecommendation(q)}
                    className="px-3 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-sky-300 cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {result.items.map((item) => (
              <MediaCard key={`${item.mediaType}-${item.tmdbId}`} item={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
