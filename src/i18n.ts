export type AppLocale = 'pt-BR' | 'en-US' | 'es-ES';

type TranslationKey =
  | 'nav.home' | 'nav.explore' | 'nav.list' | 'nav.history' | 'nav.channels'
  | 'nav.ai' | 'nav.plans' | 'nav.profile' | 'nav.settings' | 'nav.admin'
  | 'search.placeholder' | 'search.label' | 'search.loading' | 'search.empty'
  | 'search.total' | 'search.open'
  | 'settings.title' | 'settings.description' | 'settings.appearance'
  | 'settings.playback' | 'settings.interfaceLanguage' | 'settings.audioLanguage'
  | 'settings.subtitleLanguage' | 'settings.quality' | 'settings.notifications'
  | 'settings.notificationsDescription' | 'settings.parental'
  | 'settings.parentalDescription' | 'settings.save' | 'settings.saved'
  | 'settings.themeApplied' | 'settings.privacy' | 'settings.privacyDescription'
  | 'home.featuredSeries' | 'home.featuredMovie' | 'home.catalog' | 'home.playNow'
  | 'home.inList' | 'home.myList' | 'home.details' | 'home.continueWatching'
  | 'home.retry' | 'home.retryDescription' | 'home.catalogError'
  | 'home.viewCatalog' | 'home.allTitles' | 'home.movies' | 'home.series' | 'home.novelas'
  | 'home.anime' | 'home.doramas' | 'home.brazil' | 'home.streaming' | 'home.viewAll'
  | 'home.weeklyTrends' | 'home.popularMovies' | 'home.popularSeries' | 'home.onAir'
  | 'home.drama' | 'home.animations' | 'home.brazilianCinema' | 'home.asian'
  | 'home.releases' | 'home.topRated' | 'home.removeContinue' | 'home.movie'
  | 'details.notFound' | 'details.notFoundHelp' | 'details.explore' | 'details.favorite'
  | 'details.addFavorite' | 'details.trailer' | 'details.share' | 'details.copied'
  | 'details.about' | 'details.castTab' | 'details.recommendationsTab' | 'details.director'
  | 'details.unknown' | 'details.originalLanguage' | 'details.originCountry' | 'details.international'
  | 'details.seasons' | 'details.availability' | 'details.seasonCount' | 'details.available'
  | 'details.mainCast' | 'details.castUnavailable' | 'details.seasonsEpisodes'
  | 'details.selectSeason' | 'details.recommendations' | 'details.similar' | 'details.closeTrailer'
  | 'details.watchNow' | 'details.originalTitle';

const messages: Record<AppLocale, Record<TranslationKey, string>> = {
  'pt-BR': {
    'nav.home': 'Início', 'nav.explore': 'Explorar', 'nav.list': 'Minha Lista',
    'nav.history': 'Histórico', 'nav.channels': 'Canais', 'nav.ai': 'IA Inteligente',
    'nav.plans': 'Planos', 'nav.profile': 'Perfil', 'nav.settings': 'Configurações',
    'nav.admin': 'Painel Admin', 'search.placeholder': 'Buscar no TMDB (título, ator, ID)...',
    'search.label': 'Buscar filmes, séries e pessoas no TMDB',
    'search.loading': 'Buscando no catálogo TMDB...',
    'search.empty': 'Nenhum resultado rápido encontrado para esta busca.',
    'search.total': 'resultados encontrados', 'search.open': 'Ver todos os resultados',
    'settings.title': 'Configurações',
    'settings.description': 'Personalize o tema visual, preferências de reprodução, privacidade e segurança.',
    'settings.appearance': 'Aparência e Temas Exclusivos',
    'settings.playback': 'Reprodução e Idioma',
    'settings.interfaceLanguage': 'Idioma da Interface e Catálogo',
    'settings.audioLanguage': 'Idioma preferencial do áudio',
    'settings.subtitleLanguage': 'Idioma preferencial das legendas',
    'settings.quality': 'Qualidade Preferencial',
    'settings.notifications': 'Notificações de Lançamentos',
    'settings.notificationsDescription': 'Receber avisos de novos episódios e filmes populares',
    'settings.parental': 'Controle Parental',
    'settings.parentalDescription': 'Ocultar títulos adultos ou com classificação restrita nas buscas',
    'settings.save': 'Salvar Preferências', 'settings.saved': 'Preferências salvas com sucesso.',
    'settings.themeApplied': 'Tema visual aplicado.', 'settings.privacy': 'Privacidade e Segurança',
    'settings.privacyDescription': 'Sua sessão é protegida com autenticação segura e tokens verificados no servidor. Todas as integrações e credenciais privadas permanecem isoladas exclusivamente no ambiente do servidor.',
    'home.featuredSeries': 'Série em Destaque', 'home.featuredMovie': 'Filme em Destaque',
    'home.catalog': 'Explorar Catálogo TMDB', 'home.playNow': 'Assistir Agora',
    'home.inList': 'Na Minha Lista', 'home.myList': 'Minha Lista', 'home.details': 'Mais detalhes',
    'home.continueWatching': 'Continuar Assistindo', 'home.retry': 'Tentar novamente',
    'home.retryDescription': 'Tente novamente em alguns instantes.', 'home.catalogError': 'Não foi possível carregar o catálogo',
    'details.notFound': 'Conteúdo não encontrado', 'details.notFoundHelp': 'Verifique o endereço ou explore o catálogo disponível.', 'details.explore': 'Explorar catálogo', 'details.favorite': 'Na Minha Lista', 'details.addFavorite': 'Adicionar aos Favoritos', 'details.trailer': 'Ver Trailer', 'details.share': 'Compartilhar', 'details.copied': 'Link copiado', 'details.about': 'Sobre', 'details.castTab': 'Elenco e Direção', 'details.recommendationsTab': 'Recomendações', 'details.director': 'Direção / Criação', 'details.unknown': 'Informação não informada', 'details.originalLanguage': 'Idioma Original', 'details.originCountry': 'País de Origem', 'details.international': 'Internacional', 'details.seasons': 'Temporadas', 'details.availability': 'Disponibilidade', 'details.seasonCount': 'temporada(s)', 'details.available': 'Disponível', 'details.mainCast': 'Elenco Principal', 'details.castUnavailable': 'Informações de elenco indisponíveis.', 'details.seasonsEpisodes': 'Temporadas e Episódios', 'details.selectSeason': 'Selecionar temporada', 'details.recommendations': 'Recomendações', 'details.similar': 'Títulos Semelhantes', 'details.closeTrailer': 'Fechar trailer', 'details.watchNow': 'Assistir Agora', 'details.originalTitle': 'Título original:',
    'home.viewCatalog': 'Ver catálogo completo', 'home.allTitles': 'Todos os Títulos', 'home.movies': 'Filmes', 'home.series': 'Séries', 'home.novelas': 'Novelas', 'home.anime': 'Animes', 'home.doramas': 'Doramas', 'home.brazil': 'Brasil', 'home.streaming': 'Por Streaming:', 'home.viewAll': 'Ver todos', 'home.weeklyTrends': 'Tendências da Semana', 'home.popularMovies': 'Filmes Populares', 'home.popularSeries': 'Séries Populares', 'home.onAir': 'Séries no Ar e Episódios de Hoje', 'home.drama': 'Novelas e Dramaturgia', 'home.animations': 'Animes e Animações', 'home.brazilianCinema': 'Cinema e Séries do Brasil', 'home.asian': 'Doramas e Produções Asiáticas', 'home.releases': 'Lançamentos e Em Cartaz', 'home.topRated': 'Mais Bem Avaliados', 'home.removeContinue': 'Remover de Continuar Assistindo', 'home.movie': 'Filme',
  },
  'en-US': {
    'nav.home': 'Home', 'nav.explore': 'Explore', 'nav.list': 'My List',
    'nav.history': 'History', 'nav.channels': 'Channels', 'nav.ai': 'Smart AI',
    'nav.plans': 'Plans', 'nav.profile': 'Profile', 'nav.settings': 'Settings',
    'nav.admin': 'Admin Panel', 'search.placeholder': 'Search TMDB (title, actor, ID)...',
    'search.label': 'Search TMDB movies, series, and people',
    'search.loading': 'Searching the TMDB catalog...',
    'search.empty': 'No quick results found for this search.',
    'search.total': 'results found', 'search.open': 'View all results',
    'settings.title': 'Settings',
    'settings.description': 'Customize the visual theme, playback preferences, privacy, and security.',
    'settings.appearance': 'Appearance and Exclusive Themes',
    'settings.playback': 'Playback and Language',
    'settings.interfaceLanguage': 'Interface and Catalog Language',
    'settings.audioLanguage': 'Preferred audio language',
    'settings.subtitleLanguage': 'Preferred subtitle language',
    'settings.quality': 'Preferred Quality',
    'settings.notifications': 'New Release Notifications',
    'settings.notificationsDescription': 'Get alerts about new episodes and popular movies',
    'settings.parental': 'Parental Controls',
    'settings.parentalDescription': 'Hide adult or restricted-rated titles from search results',
    'settings.save': 'Save Preferences', 'settings.saved': 'Preferences saved successfully.',
    'settings.themeApplied': 'Visual theme applied.', 'settings.privacy': 'Privacy and Security',
    'settings.privacyDescription': 'Your session is protected by secure authentication and server-verified tokens. Integrations and private credentials remain isolated in the server environment.',
    'home.featuredSeries': 'Featured Series', 'home.featuredMovie': 'Featured Movie',
    'home.catalog': 'Explore the TMDB Catalog', 'home.playNow': 'Watch Now',
    'home.inList': 'In My List', 'home.myList': 'My List', 'home.details': 'More Details',
    'home.continueWatching': 'Continue Watching', 'home.retry': 'Try Again',
    'home.retryDescription': 'Please try again in a moment.', 'home.catalogError': 'Unable to load the catalog',
    'details.notFound': 'Content Not Found', 'details.notFoundHelp': 'Check the address or explore the available catalog.', 'details.explore': 'Explore Catalog', 'details.favorite': 'In My List', 'details.addFavorite': 'Add to Favorites', 'details.trailer': 'Watch Trailer', 'details.share': 'Share', 'details.copied': 'Link copied', 'details.about': 'About', 'details.castTab': 'Cast and Crew', 'details.recommendationsTab': 'Recommendations', 'details.director': 'Director / Creator', 'details.unknown': 'Information unavailable', 'details.originalLanguage': 'Original Language', 'details.originCountry': 'Country of Origin', 'details.international': 'International', 'details.seasons': 'Seasons', 'details.availability': 'Availability', 'details.seasonCount': 'season(s)', 'details.available': 'Available', 'details.mainCast': 'Main Cast', 'details.castUnavailable': 'Cast information unavailable.', 'details.seasonsEpisodes': 'Seasons and Episodes', 'details.selectSeason': 'Select season', 'details.recommendations': 'Recommendations', 'details.similar': 'Similar Titles', 'details.closeTrailer': 'Close trailer', 'details.watchNow': 'Watch Now', 'details.originalTitle': 'Original title:',
    'home.viewCatalog': 'View Full Catalog', 'home.allTitles': 'All Titles', 'home.movies': 'Movies', 'home.series': 'Series', 'home.novelas': 'Soap Operas', 'home.anime': 'Anime', 'home.doramas': 'K-Dramas', 'home.brazil': 'Brazil', 'home.streaming': 'Streaming Services:', 'home.viewAll': 'View All', 'home.weeklyTrends': 'Weekly Trends', 'home.popularMovies': 'Popular Movies', 'home.popularSeries': 'Popular Series', 'home.onAir': 'On Air and Today’s Episodes', 'home.drama': 'Soap Operas and Drama', 'home.animations': 'Anime and Animation', 'home.brazilianCinema': 'Brazilian Movies and Series', 'home.asian': 'Asian Dramas and Productions', 'home.releases': 'New Releases and Now Playing', 'home.topRated': 'Top Rated', 'home.removeContinue': 'Remove from Continue Watching', 'home.movie': 'Movie',
  },
  'es-ES': {
    'nav.home': 'Inicio', 'nav.explore': 'Explorar', 'nav.list': 'Mi Lista',
    'nav.history': 'Historial', 'nav.channels': 'Canales', 'nav.ai': 'IA Inteligente',
    'nav.plans': 'Planes', 'nav.profile': 'Perfil', 'nav.settings': 'Configuración',
    'nav.admin': 'Panel de Administración', 'search.placeholder': 'Buscar en TMDB (título, actor, ID)...',
    'search.label': 'Buscar películas, series y personas en TMDB',
    'search.loading': 'Buscando en el catálogo TMDB...',
    'search.empty': 'No se encontraron resultados rápidos para esta búsqueda.',
    'search.total': 'resultados encontrados', 'search.open': 'Ver todos los resultados',
    'settings.title': 'Configuración',
    'settings.description': 'Personaliza el tema visual, las preferencias de reproducción, la privacidad y la seguridad.',
    'settings.appearance': 'Apariencia y Temas Exclusivos',
    'settings.playback': 'Reproducción e Idioma',
    'settings.interfaceLanguage': 'Idioma de la Interfaz y del Catálogo',
    'settings.audioLanguage': 'Idioma preferido del audio',
    'settings.subtitleLanguage': 'Idioma preferido de los subtítulos',
    'settings.quality': 'Calidad Preferida',
    'settings.notifications': 'Notificaciones de Estrenos',
    'settings.notificationsDescription': 'Recibe avisos de nuevos episodios y películas populares',
    'settings.parental': 'Control Parental',
    'settings.parentalDescription': 'Ocultar títulos para adultos o con clasificación restringida en las búsquedas',
    'settings.save': 'Guardar Preferencias', 'settings.saved': 'Preferencias guardadas correctamente.',
    'settings.themeApplied': 'Tema visual aplicado.', 'settings.privacy': 'Privacidad y Seguridad',
    'settings.privacyDescription': 'Tu sesión está protegida mediante autenticación segura y tokens verificados en el servidor. Las integraciones y credenciales privadas permanecen aisladas en el servidor.',
    'home.featuredSeries': 'Serie Destacada', 'home.featuredMovie': 'Película Destacada',
    'home.catalog': 'Explorar Catálogo TMDB', 'home.playNow': 'Ver Ahora',
    'home.inList': 'En Mi Lista', 'home.myList': 'Mi Lista', 'home.details': 'Más Detalles',
    'home.continueWatching': 'Seguir Viendo', 'home.retry': 'Reintentar',
    'home.retryDescription': 'Inténtalo de nuevo en unos momentos.', 'home.catalogError': 'No se pudo cargar el catálogo',
    'details.notFound': 'Contenido No Encontrado', 'details.notFoundHelp': 'Comprueba la dirección o explora el catálogo disponible.', 'details.explore': 'Explorar Catálogo', 'details.favorite': 'En Mi Lista', 'details.addFavorite': 'Añadir a Favoritos', 'details.trailer': 'Ver Tráiler', 'details.share': 'Compartir', 'details.copied': 'Enlace copiado', 'details.about': 'Acerca de', 'details.castTab': 'Reparto y Dirección', 'details.recommendationsTab': 'Recomendaciones', 'details.director': 'Dirección / Creación', 'details.unknown': 'Información no disponible', 'details.originalLanguage': 'Idioma Original', 'details.originCountry': 'País de Origen', 'details.international': 'Internacional', 'details.seasons': 'Temporadas', 'details.availability': 'Disponibilidad', 'details.seasonCount': 'temporada(s)', 'details.available': 'Disponible', 'details.mainCast': 'Reparto Principal', 'details.castUnavailable': 'Información del reparto no disponible.', 'details.seasonsEpisodes': 'Temporadas y Episodios', 'details.selectSeason': 'Seleccionar temporada', 'details.recommendations': 'Recomendaciones', 'details.similar': 'Títulos Similares', 'details.closeTrailer': 'Cerrar tráiler', 'details.watchNow': 'Ver Ahora', 'details.originalTitle': 'Título original:',
    'home.viewCatalog': 'Ver Catálogo Completo', 'home.allTitles': 'Todos los Títulos', 'home.movies': 'Películas', 'home.series': 'Series', 'home.novelas': 'Telenovelas', 'home.anime': 'Anime', 'home.doramas': 'Doramas', 'home.brazil': 'Brasil', 'home.streaming': 'Por Streaming:', 'home.viewAll': 'Ver Todos', 'home.weeklyTrends': 'Tendencias de la Semana', 'home.popularMovies': 'Películas Populares', 'home.popularSeries': 'Series Populares', 'home.onAir': 'Series en Emisión y Episodios de Hoy', 'home.drama': 'Telenovelas y Dramas', 'home.animations': 'Anime y Animación', 'home.brazilianCinema': 'Cine y Series de Brasil', 'home.asian': 'Dramas y Producciones Asiáticas', 'home.releases': 'Estrenos y En Cartelera', 'home.topRated': 'Mejor Valorados', 'home.removeContinue': 'Quitar de Seguir Viendo', 'home.movie': 'Película',
  },
};

export function normalizeAppLocale(value?: string | null): AppLocale {
  const normalized = (value || '').trim().toLowerCase();
  if (normalized.startsWith('en')) return 'en-US';
  if (normalized.startsWith('es')) return 'es-ES';
  return 'pt-BR';
}

export function translate(locale: string | null | undefined, key: TranslationKey): string {
  return messages[normalizeAppLocale(locale)][key];
}
