import React, { useState } from 'react';
import { Bookmark, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { MediaItem } from '../../shared/types';
import { MediaCard } from '../components/MediaCard';
import { useAuth } from '../contexts/AuthContext';
import { useSiteConfig } from '../contexts/SiteConfigContext';

export function FavoritesPage() {
  const { favorites, toggleFavorite, firebaseUser, profile, activeProfile } = useAuth();
  const { runtimeSettings } = useSiteConfig();
  const locale = (activeProfile?.preferredLanguage || profile?.preferredLanguage || 'pt-BR').toLowerCase();
  const tx = (pt: string, en: string, es: string = pt) => locale.startsWith('en') ? en : locale.startsWith('es') ? es : pt;
  const [filter, setFilter] = useState<'all' | 'movie' | 'tv'>('all');

  const filtered = favorites.filter((f) => (filter === 'all' ? true : f.mediaType === filter));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            {tx('Minha Lista', 'My List', 'Mi Lista')}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {firebaseUser
              ? tx('Seus filmes e séries salvos e sincronizados com sua conta.', 'Your saved movies and series are synced with your account.', 'Tus películas y series guardadas están sincronizadas con tu cuenta.')
              : runtimeSettings.allowGuestFavorites
                ? tx('Salvos neste navegador. Entre na sua conta para sincronizar na nuvem.', 'Saved in this browser. Sign in to sync them to the cloud.', 'Guardados en este navegador. Inicia sesión para sincronizarlos en la nube.')
                : tx('O administrador exige login na plataforma para salvar favoritos na Minha Lista.', 'The administrator requires sign-in to save favorites to My List.', 'El administrador requiere iniciar sesión para guardar favoritos en Mi Lista.')}
          </p>
        </div>

        <div className="flex items-center gap-1.5 p-1 ms-glass rounded-xl" role="group" aria-label={tx("Filtrar Minha Lista", "Filter My List", "Filtrar Mi Lista")}>
          {(
            [
              { id: 'all', label: tx('Todos', 'All', 'Todos') },
              { id: 'movie', label: tx('Filmes', 'Movies', 'Películas') },
              { id: 'tv', label: tx('Séries', 'Series', 'Series') },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium cursor-pointer transition-colors ${
                filter === tab.id ? 'text-white' : 'text-slate-400 hover:text-white'
              }`}
              style={filter === tab.id ? { backgroundColor: 'var(--ms-accent)' } : undefined}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="ms-glass rounded-3xl p-10 text-center space-y-4">
          <Bookmark className="w-10 h-10 text-sky-400 mx-auto" />
          <h2 className="font-display text-lg font-bold text-white">
            {tx('Sua lista está vazia', 'Your list is empty', 'Tu lista está vacía')}
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            {tx('Explore filmes e séries do catálogo TMDB e toque no ícone de marcador para salvar seus favoritos aqui.', 'Explore movies and series in the TMDB catalog and tap the bookmark icon to save favorites here.', 'Explora películas y series del catálogo TMDB y toca el icono de marcador para guardar tus favoritos aquí.')}
          </p>
          <Link
            to="/explore"
            className="inline-block px-5 py-2.5 rounded-xl text-sm font-semibold text-white"
            style={{ backgroundColor: 'var(--ms-accent)' }}
          >
            {tx('Explorar catálogo', 'Explore catalog', 'Explorar catálogo')}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {filtered.map((fav) => {
            const mediaItem: MediaItem = {
              id: fav.tmdbId,
              tmdbId: fav.tmdbId,
              mediaType: fav.mediaType,
              title: fav.title,
              originalTitle: fav.title,
              overview: '',
              posterPath: fav.posterPath,
              backdropPath: null,
              releaseDate: '',
              releaseYear: fav.releaseYear,
              voteAverage: fav.voteAverage,
              voteCount: 0,
              popularity: 0,
              genreIds: [],
              originalLanguage: 'pt',
              source: 'tmdb',
            };
            return (
              <div key={fav.id} className="space-y-2">
                <MediaCard item={mediaItem} />
                <button
                  type="button"
                  onClick={() => toggleFavorite(mediaItem)}
                  className="w-full py-2 rounded-xl ms-glass text-xs font-medium text-red-300 hover:bg-red-500/15 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {tx('Remover', 'Remove', 'Eliminar')}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
