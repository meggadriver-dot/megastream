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
  | 'settings.themeApplied' | 'settings.privacy' | 'settings.privacyDescription';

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
