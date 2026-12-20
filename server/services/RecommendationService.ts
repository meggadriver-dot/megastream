import { GoogleGenAI, Type } from '@google/genai';
import { deduplicateMediaByTmdbId } from '../../shared/catalogUtils.ts';
import type {
  AIRecommendationResponse,
  FavoriteItem,
  HistoryItem,
  MediaItem,
} from '../../shared/types.ts';
import { repositoryStore } from '../repositories/interfaces.ts';
import { CatalogService } from './CatalogService.ts';
import { SystemSettingsService } from './SystemSettingsService.ts';
import { TMDBService } from './TMDBService.ts';

class RecommendationServiceImpl {
  isGeminiConfigured(): boolean {
    return Boolean(SystemSettingsService.getActiveGeminiKey().key);
  }

  private createClient(): GoogleGenAI | null {
    const { key } = SystemSettingsService.getActiveGeminiKey();
    if (!key) return null;
    return new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  async recommend(params: {
    prompt: string;
    favorites: FavoriteItem[];
    history: HistoryItem[];
    preferredMediaType?: 'all' | 'movie' | 'tv';
    locale?: 'pt-BR' | 'en-US' | 'es-ES';
  }): Promise<AIRecommendationResponse> {
    await SystemSettingsService.ensureHydrated();
    const sys = SystemSettingsService.getSettings();
    const maxItems = sys.aiMaxRecommendations || 12;
    const locale = params.locale || 'pt-BR';
    const languageName = locale === 'en-US' ? 'English' : locale === 'es-ES' ? 'Spanish' : 'Brazilian Portuguese';

    if (sys.aiMode === 'disabled') {
      return {
        summary: locale === 'en-US'
          ? 'AI-powered recommendations are temporarily disabled by the administrator.'
          : locale === 'es-ES'
            ? 'Las recomendaciones automáticas por IA están desactivadas temporalmente por el administrador.'
            : 'As recomendações automáticas por IA estão temporariamente desabilitadas pelo administrador.',
        strategyNote: locale === 'en-US'
          ? 'This feature is disabled in the admin settings.'
          : locale === 'es-ES'
            ? 'Esta función está desactivada en la configuración de administración.'
            : 'Recurso desativado nas configurações administrativas.',
        suggestedQueries: [],
        items: [],
        source: 'fallback',
      };
    }

    const syncedCatalog = await CatalogService.getSyncedCatalog();
    const userPrompt = params.prompt.trim();
    const favTitles = params.favorites.slice(0, 8).map((f) => `${f.title} (${f.mediaType})`);
    const historyTitles = params.history.slice(0, 8).map((h) => `${h.title} (${h.mediaType})`);

    if (sys.aiMode === 'catalog_smart') {
      return this.buildDeterministicFallback(
        userPrompt,
        syncedCatalog,
        favTitles,
        historyTitles,
        maxItems,
        locale
      );
    }

    const ai = this.createClient();
    if (!ai) {
      return this.buildDeterministicFallback(
        userPrompt,
        syncedCatalog,
        favTitles,
        historyTitles,
        maxItems,
        locale
      );
    }

    try {
      const catalogContext = syncedCatalog.slice(0, 28).map((m) => ({
        tmdbId: m.tmdbId,
        mediaType: m.mediaType,
        title: m.title,
        year: m.releaseYear,
        rating: m.voteAverage,
        genres: m.genreIds,
        overview: m.overview.slice(0, 140),
      }));

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: JSON.stringify({
          pedidoUsuario: userPrompt || (locale === 'en-US' ? 'Recommend the best titles based on my profile.' : locale === 'es-ES' ? 'Recomienda los mejores títulos según mi perfil.' : 'Recomende os melhores títulos com base no meu perfil.'),
          tipoPreferido: params.preferredMediaType ?? 'all',
          favoritosUsuario: favTitles,
          historicoRecente: historyTitles,
          catalogoDisponivel: catalogContext,
        }),
        config: {
          systemInstruction:
            `You are MegaStream Smart AI. Analyze the user's request, favorites, and watch history. Select ONLY real titles present in the available TMDB catalog or suggest real TMDB search terms. NEVER invent movies, series, ratings, or summaries. Respond in ${languageName} in a clear and engaging way.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: `A concise curated summary in ${languageName} explaining the recommendations.`,
              },
              strategyNote: {
                type: Type.STRING,
                description: `Criteria used (genre, pacing, watch history, or favorites), written in ${languageName}.`,
              },
              matchedTmdbIds: {
                type: Type.ARRAY,
                items: { type: Type.INTEGER },
                description: 'TMDB IDs selected directly from the available catalog.',
              },
              searchQueries: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Up to three real search terms for TMDB when needed.',
              },
              genreKeywords: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Suggestions for personalized lists or matching genres.',
              },
            },
            required: ['summary', 'strategyNote', 'matchedTmdbIds', 'searchQueries'],
          },
        },
      });

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson) as {
        summary?: string;
        strategyNote?: string;
        matchedTmdbIds?: number[];
        searchQueries?: string[];
        genreKeywords?: string[];
      };

      const matchedItems: MediaItem[] = [];
      for (const id of parsed.matchedTmdbIds ?? []) {
        const found = syncedCatalog.find((m) => m.tmdbId === id);
        if (found) matchedItems.push(found);
      }

      // If TMDB is live, enrich with real TMDB search queries proposed by Gemini
      if (TMDBService.isConfigured() && (parsed.searchQueries?.length ?? 0) > 0) {
        const searches = await Promise.all(
          (parsed.searchQueries ?? []).slice(0, 3).map((q) =>
            TMDBService.search(q, params.preferredMediaType ?? 'all', 1, null, locale).catch(() => null)
          )
        );
        for (const res of searches) {
          if (res?.items?.length) {
            matchedItems.push(...res.items.slice(0, 4));
          }
        }
      }

      const finalItems = deduplicateMediaByTmdbId(
        matchedItems.length > 0 ? matchedItems : syncedCatalog.slice(0, 6)
      ).slice(0, maxItems);

      return {
        summary:
          parsed.summary ||
          (locale === 'en-US' ? 'We selected real TMDB titles that match your profile and request.' : locale === 'es-ES' ? 'Seleccionamos títulos reales de TMDB que coinciden con tu perfil y solicitud.' : 'Selecionamos títulos reais do catálogo TMDB alinhados ao seu perfil e solicitação.'),
        strategyNote:
          parsed.strategyNote ||
          (locale === 'en-US' ? 'Curation combines Gemini semantic analysis with official TMDB data.' : locale === 'es-ES' ? 'La selección combina el análisis semántico de Gemini con datos oficiales de TMDB.' : 'Curadoria combinando análise semântica Gemini e dados oficiais do TMDB.'),
        suggestedQueries: parsed.genreKeywords ?? parsed.searchQueries ?? [],
        items: finalItems,
        source: TMDBService.isConfigured() ? 'gemini+tmdb' : 'gemini+demo',
      };
    } catch (err) {
      repositoryStore.addLog({
        level: 'warn',
        service: 'RecommendationService',
        message: `Fallback de recomendação acionado: ${err instanceof Error ? err.message : String(err)}`,
      });
      return this.buildDeterministicFallback(userPrompt, syncedCatalog, favTitles, historyTitles, maxItems, locale);
    }
  }

  private buildDeterministicFallback(
    prompt: string,
    catalog: MediaItem[],
    favTitles: string[],
    historyTitles: string[],
    maxItems = 8,
    locale: 'pt-BR' | 'en-US' | 'es-ES' = 'pt-BR'
  ): AIRecommendationResponse {
    const q = prompt.toLowerCase();
    const keywordMatches = catalog.filter((item) => {
      if (!q) return true;
      const hay = `${item.title} ${item.originalTitle} ${item.overview}`.toLowerCase();
      return q.split(/\s+/).some((word) => word.length > 3 && hay.includes(word));
    });

    const selected = (keywordMatches.length > 0 ? keywordMatches : catalog)
      .slice()
      .sort((a, b) => b.voteAverage - a.voteAverage)
      .slice(0, maxItems);

    const contextPieces: string[] = [];
    if (favTitles.length > 0) contextPieces.push(locale === 'en-US' ? `${favTitles.length} favorite(s)` : `${favTitles.length} favorito(s)`);
    if (historyTitles.length > 0) contextPieces.push(locale === 'en-US' ? `${historyTitles.length} history item(s)` : locale === 'es-ES' ? `${historyTitles.length} elementos del historial` : `${historyTitles.length} item(ns) no histórico`);

    const summary = locale === 'en-US'
      ? (q.length > 0 ? `Catalog results for "${prompt}", ranked by relevance and TMDB rating.` : 'Recommendations based on the highest-rated titles in the available catalog.')
      : locale === 'es-ES'
        ? (q.length > 0 ? `Resultados del catálogo para "${prompt}", ordenados por relevancia y puntuación de TMDB.` : 'Recomendaciones basadas en los títulos mejor valorados del catálogo disponible.')
        : (q.length > 0 ? `Resultados do catálogo para "${prompt}" ordenados por relevância e avaliação TMDB.` : 'Recomendações curadas com base nos títulos mais bem avaliados do catálogo disponível.');
    const strategyNote = contextPieces.length > 0
      ? locale === 'en-US'
        ? `Based on your profile (${contextPieces.join(' and ')}) and real catalog titles.`
        : locale === 'es-ES'
          ? `Basado en tu perfil (${contextPieces.join(' y ')}) y títulos reales del catálogo.`
          : `Baseado no seu perfil (${contextPieces.join(' e ')}) e títulos reais do catálogo.`
      : locale === 'en-US'
        ? 'Ranked by TMDB rating and thematic relevance in the loaded catalog.'
        : locale === 'es-ES'
          ? 'Ordenado por puntuación de TMDB y relevancia temática en el catálogo cargado.'
          : 'Ordenação por avaliação TMDB e correspondência temática no catálogo carregado.';

    return {
      summary,
      strategyNote,
      suggestedQueries: locale === 'en-US'
        ? ['Action and Thriller', 'Epic Science Fiction', 'Acclaimed Series']
        : locale === 'es-ES'
          ? ['Acción y suspense', 'Ciencia ficción épica', 'Series aclamadas']
          : ['Ação e Suspense', 'Ficção Científica Épica', 'Séries Aclamadas'],
      items: selected,
      source: 'fallback',
    };
  }
}

export const RecommendationService = new RecommendationServiceImpl();
