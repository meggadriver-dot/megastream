import React from 'react';
import { History, Play, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export function HistoryPage() {
  const { history, removeFromHistory, profile, activeProfile } = useAuth();
  const locale = (activeProfile?.preferredLanguage || profile?.preferredLanguage || 'pt-BR').toLowerCase();
  const tx = (pt: string, en: string, es: string = pt) => locale.startsWith('en') ? en : locale.startsWith('es') ? es : pt;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
          {tx('Histórico de Reprodução', 'Watch History', 'Historial de reproducción')}
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          {tx('Retome filmes e episódios exatamente de onde você parou.', 'Resume movies and episodes right where you left off.', 'Continúa películas y episodios justo donde los dejaste.')}
        </p>
      </div>

      {history.length === 0 ? (
        <div className="ms-glass rounded-3xl p-10 text-center space-y-4">
          <History className="w-10 h-10 text-sky-400 mx-auto" />
          <h2 className="font-display text-lg font-bold text-white">
            {tx('Nenhuma reprodução registrada ainda', 'No playback history yet', 'Todavía no hay reproducciones registradas')}
          </h2>
          <p className="text-sm text-slate-400">
            {tx('Ao assistir qualquer filme ou série no MegaStream, seu histórico aparecerá aqui automaticamente.', 'When you watch a movie or series on MegaStream, it will appear here automatically.', 'Cuando veas una película o serie en MegaStream, aparecerá aquí automáticamente.')}
          </p>
          <Link
            to="/explore"
            className="inline-block px-5 py-2.5 rounded-xl text-sm font-semibold text-white"
            style={{ backgroundColor: 'var(--ms-accent)' }}
          >
            {tx('Descobrir títulos', 'Discover titles', 'Descubrir títulos')}
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {history.map((item) => {
            const watchUrl = `/watch/${item.mediaType}/${item.tmdbId}${
              item.seasonNumber
                ? `?season=${item.seasonNumber}&episode=${item.episodeNumber || 1}`
                : ''
            }`;
            return (
              <article
                key={item.id}
                className="ms-glass rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4 min-w-0">
                  {item.posterPath ? (
                    <img
                      src={item.posterPath}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-14 h-20 rounded-xl object-cover shrink-0 border border-white/10"
                    />
                  ) : (
                    <div className="w-14 h-20 rounded-xl bg-slate-900 shrink-0" />
                  )}

                  <div className="min-w-0 space-y-1">
                    <h2 className="font-display text-base font-bold text-white truncate">
                      {item.title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono-tabular">
                      <span>{item.mediaType === 'tv' ? tx('Série', 'Series', 'Serie') : tx('Filme', 'Movie', 'Película')}</span>
                      <span aria-hidden="true">·</span>
                      <span>TMDB #{item.tmdbId}</span>
                      {item.seasonNumber ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            T{item.seasonNumber} · Ep.{item.episodeNumber || 1}
                          </span>
                        </>
                      ) : null}
                      <span aria-hidden="true">·</span>
                      <span>{new Date(item.watchedAt).toLocaleDateString(locale.startsWith('en') ? 'en-US' : locale.startsWith('es') ? 'es-ES' : 'pt-BR')}</span>
                    </div>

                    <div className="w-48 max-w-full h-1.5 rounded-full bg-white/10 overflow-hidden mt-1.5">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, Math.max(5, item.progressPercent))}%`,
                          backgroundColor: 'var(--ms-accent-bright)',
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    to={watchUrl}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white whitespace-nowrap"
                    style={{ backgroundColor: 'var(--ms-accent)' }}
                  >
                    <Play className="w-4 h-4 fill-current" />
                    {tx('Retomar', 'Resume', 'Continuar')} ({Math.round(item.progressPercent)}%)
                  </Link>

                  <button
                    type="button"
                    onClick={() => void removeFromHistory(item.tmdbId, item.mediaType)}
                    aria-label={`Remover ${item.title} do histórico`}
                    title={tx("Remover do histórico", "Remove from history", "Eliminar del historial")}
                    className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/5 border border-white/10 text-slate-300 hover:text-white hover:bg-red-600/80 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
