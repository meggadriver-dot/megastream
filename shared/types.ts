export type MediaType = 'movie' | 'tv';

export type ThemeId =
  | 'cinematografico'
  | 'neon-roxo'
  | 'minimalista'
  | 'gold-premium'
  | '3d-glass';

export type MegaEmbedDomain = 'mgeb.lat' | 'mgeb.space';

export type MegaEmbedPlayer = 'vidstack' | 'megaplay' | 'megatube' | 'clappr';

export type ChannelCategory =
  | 'Notícias'
  | 'Esportes'
  | 'Entretenimento'
  | 'Filmes'
  | 'Variedades'
  | 'Infantil';

export type PlanId = 'free' | 'monthly' | 'quarterly' | 'annual';

export interface GenreItem {
  id: number;
  name: string;
}

export interface MediaItem {
  id: number;
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  originalTitle: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string;
  releaseYear: string;
  voteAverage: number;
  voteCount: number;
  popularity: number;
  genreIds: number[];
  genres?: GenreItem[];
  originalLanguage: string;
  originCountry?: string[];
  adult?: boolean;
  source: 'tmdb' | 'demo';
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profilePath: string | null;
}

export interface VideoItem {
  id: string;
  key: string;
  name: string;
  site: string;
  type: string;
  official: boolean;
}

export interface EpisodeItem {
  id: number;
  episodeNumber: number;
  seasonNumber: number;
  name: string;
  overview: string;
  stillPath: string | null;
  runtime: number | null;
  airDate: string;
  voteAverage: number;
}

export interface SeasonSummary {
  id: number;
  seasonNumber: number;
  name: string;
  overview: string;
  posterPath: string | null;
  episodeCount: number;
  airDate: string;
}

export interface SeasonDetail extends SeasonSummary {
  episodes: EpisodeItem[];
}

export type CatalogSortBy =
  | 'popularity'
  | 'rating'
  | 'votes'
  | 'release_date'
  | 'release_date_asc'
  | 'title_asc';

export interface MediaCollectionSummary {
  id: number;
  name: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  parts: MediaItem[];
}

export interface MediaDetail extends MediaItem {
  runtime: number | null;
  status: string;
  tagline: string;
  director: string | null;
  cast: CastMember[];
  videos: VideoItem[];
  recommendations: MediaItem[];
  similar: MediaItem[];
  collection?: MediaCollectionSummary | null;
  numberOfSeasons?: number;
  numberOfEpisodes?: number;
  seasons?: SeasonSummary[];
}

export interface PaginatedCatalogResponse {
  items: MediaItem[];
  page: number;
  totalPages: number;
  totalResults: number;
  source: 'tmdb' | 'demo';
  demoMode: boolean;
}

export type PlayerSourceMode =
  | 'megastream_watcha'
  | 'myembed'
  | 'megaembed'
  | 'watchaflix'
  | 'custom_template';

export type WatchaFlixLang = 'pt' | 'en';

export type PlayerAspectMode = 'contain' | 'cover' | 'fill' | 'cinema';

export type PlayerSubtitleSize = 'sm' | 'md' | 'lg';

export type PlayerSubtitleColor = 'white' | 'yellow' | 'cyan';

export type PlayerSubtitleBg = 'box' | 'shadow' | 'none';

export type StreamKind = 'iframe' | 'video' | 'hls';

export type IframeSandboxPolicy = 'strict_no_ads' | 'none';

export type CatalogSourceMode = 'auto' | 'tmdb' | 'demo' | 'custom_only';

export type AiMode = 'auto' | 'gemini' | 'catalog_smart' | 'disabled';

export type TmdbLanguage = 'pt-BR' | 'en-US' | 'es-ES';

export type TmdbImageQuality = 'w342' | 'w500' | 'w780';

export type WatermarkPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export type WatermarkSize = 'sm' | 'md' | 'lg';

export interface PlayerBrandingConfig {
  colorHex: string;
  preferredLang: WatchaFlixLang;
  defaultAspectMode: PlayerAspectMode;
  autoEnableSubtitles: boolean;
  defaultSubtitleSize: PlayerSubtitleSize;
  defaultSubtitleColor: PlayerSubtitleColor;
  defaultSubtitleBg: PlayerSubtitleBg;
  allowTvCast: boolean;
  allowPipMode: boolean;
  allowTheaterMode: boolean;
  watermarkEnabled: boolean;
  watermarkText: string;
  watermarkLogoUrl: string;
  watermarkPosition: WatermarkPosition;
  watermarkOpacity: number;
  watermarkSize: WatermarkSize;
  autoNextEpisode: boolean;
  autoNextCountdownSeconds: number;
}

export type CustomVideoSourceKind = 'api' | 'embed' | 'direct';

export type CustomVideoSourceLang = 'pt' | 'sub' | 'en' | 'es' | 'fr' | 'de' | 'it' | 'ja' | 'ko' | 'hi' | 'ru' | 'ar' | 'zh' | 'nl' | 'pl' | 'tr' | 'auto';

export interface CustomVideoSource {
  id: string;
  name: string;
  kind: CustomVideoSourceKind;
  movieTemplate: string;
  tvTemplate: string;
  lang: CustomVideoSourceLang;
  priority: number;
  active: boolean;
}

export type CustomSourceProbeStatus =
  | 'ok_direct'
  | 'blocked_cloudflare'
  | 'blocked_ads'
  | 'missing_placeholders'
  | 'unavailable';

export interface CustomSourceTestResult {
  id: string;
  name: string;
  status: CustomSourceProbeStatus;
  detectedLanguages: string[];
  streamKind?: StreamKind;
  testedUrl: string;
  message: string;
  latencyMs: number;
}

export interface DiscoveredM3uEntry {
  name: string;
  groupTitle: string;
  streamUrl: string;
  logoUrl?: string;
  lang: CustomVideoSourceLang;
  verified?: boolean;
}

export interface SourceDiscoveryResponse {
  sources: CustomVideoSource[];
  testResults: CustomSourceTestResult[];
  discoveredM3uEntries: DiscoveredM3uEntry[];
  summary: {
    totalScanned: number;
    activeCount: number;
    addedCount: number;
    pausedBrokenCount: number;
    m3uEntriesCount: number;
    elapsedMs: number;
  };
}

export interface NetworkInfoResponse {
  port: number;
  localOrigins: string[];
  preferredLanOrigin: string | null;
}

export interface PlayerConfig {
  sourceMode: PlayerSourceMode;
  defaultDomain: MegaEmbedDomain;
  fallbackDomain: MegaEmbedDomain;
  autoFallback: boolean;
  availableDomains: MegaEmbedDomain[];
  defaultPlayer: MegaEmbedPlayer;
  availablePlayers: MegaEmbedPlayer[];
  defaultColorHex: string;
  myembedBaseUrl: string;
  antiAdSandbox: boolean;
  preferImdbForMovies: boolean;
  watchaflixBaseUrl: string;
  watchaflixLang: WatchaFlixLang;
  customEmbedMovieTemplate: string;
  customEmbedTvTemplate: string;
  customSources?: CustomVideoSource[];
  embedTimeoutSeconds: number;
  defaultAspectMode: PlayerAspectMode;
  autoEnableSubtitles: boolean;
  defaultSubtitleSize: PlayerSubtitleSize;
  defaultSubtitleColor: PlayerSubtitleColor;
  defaultSubtitleBg: PlayerSubtitleBg;
  allowTvCast: boolean;
  allowPipMode: boolean;
  allowTheaterMode: boolean;
  watermarkEnabled: boolean;
  watermarkText: string;
  watermarkLogoUrl: string;
  watermarkPosition: WatermarkPosition;
  watermarkOpacity: number;
  watermarkSize: WatermarkSize;
  autoNextEpisode: boolean;
  autoNextCountdownSeconds: number;
  seriesSeasonEpisodeDocumented: boolean;
  seriesLimitationNote: string;
  updatedAt?: string;
}

export interface SubtitleTrack {
  id: string;
  label: string;
  lang: string;
  url: string;
  isDefault?: boolean;
}

export interface PlayerAudioOption {
  id: string;
  label: string;
  lang: string;
  streamUrl: string;
  streamKind: StreamKind;
  backupStreams?: Array<{ streamUrl: string; streamKind: StreamKind }>;
  sourceName?: string;
  languageLabel?: string;
  isCustomSource?: boolean;
}

export interface EmbedPlayResponse {
  tmdbId: number;
  mediaType: MediaType;
  embedUrl: string;
  domain: MegaEmbedDomain;
  player: MegaEmbedPlayer;
  colorHex: string;
  streamKind?: StreamKind;
  sandboxPolicy?: IframeSandboxPolicy;
  referrerPolicy?: 'no-referrer' | 'strict-origin';
  seasonNumber?: number;
  episodeNumber?: number;
  seriesSupportNote?: string;
  branding?: PlayerBrandingConfig;
  audioOptions?: PlayerAudioOption[];
  subtitles?: SubtitleTrack[];
  posterUrl?: string | null;
  streamUnavailableReason?: string | null;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  photoUrl?: string;
  plan: PlanId;
  role: 'user' | 'admin';
  blocked: boolean;
  preferredTheme: ThemeId;
  preferredLanguage: string;
  preferredQuality: string;
  parentalControl: boolean;
  notificationsEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export type AvatarCategory = 'todos' | 'desenhos' | 'series' | 'filmes' | 'infantil';

export interface AvatarPresetMeta {
  id: string;
  label: string;
  category: Exclude<AvatarCategory, 'todos'>;
  fallbackPath: string;
}

export interface StreamProfile {
  id: string;
  userId: string;
  name: string;
  avatarId: string;
  avatarUrl: string;
  hasPin: boolean;
  isKids: boolean;
  preferredTheme: ThemeId;
  preferredLanguage: string;
  preferredQuality: string;
  preferredAudioLanguage?: string;
  preferredSubtitleLanguage?: string;
  autoplayNext: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StoredStreamProfile extends StreamProfile {
  pinHash?: string;
}

export interface FavoriteItem {
  id: string;
  userId: string;
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  voteAverage: number;
  releaseYear: string;
  createdAt: string;
}

export interface HistoryItem {
  id: string;
  userId: string;
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  backdropPath: string | null;
  progressPercent: number;
  seasonNumber?: number;
  episodeNumber?: number;
  playerProvider?: MegaEmbedPlayer;
  watchedAt: string;
}

export interface LiveChannel {
  id: string;
  name: string;
  category: ChannelCategory;
  streamUrl: string;
  logoUrl?: string;
  description?: string;
  active: boolean;
  createdAt: string;
}

export interface SubscriptionPlan {
  id: Exclude<PlanId, 'free'>;
  name: string;
  subtitle: string;
  priceBrl: number;
  billingLabel: string;
  periodDays: number;
  popular?: boolean;
  benefits: string[];
}

export interface SubscriptionRecord {
  userId: string;
  planId: Exclude<PlanId, 'free'>;
  status: 'pending_gateway' | 'active' | 'canceled' | 'expired';
  amountBrl: number;
  expiresAt?: string;
  gatewayReady: boolean;
  gatewayNotice: string;
  updatedAt: string;
}

export interface SystemLogEntry {
  id: string;
  level: 'info' | 'warn' | 'error';
  service: string;
  message: string;
  timestamp: string;
}

export interface IntegrationStatus {
  tmdbConfigured: boolean;
  tmdbRuntimeSource: CatalogSourceMode;
  tmdbActiveTokenSource: 'env' | 'admin_override' | 'none';
  geminiConfigured: boolean;
  geminiActiveKeySource: 'env' | 'admin_override' | 'none';
  streamBetterConfigured?: boolean;
  streamBetterActiveKeySource?: 'env' | 'admin_override' | 'none';
  firebaseConfigured: boolean;
  megaEmbedConfigured: boolean;
  playerSourceMode: PlayerSourceMode;
  paymentGatewayConfigured: boolean;
  demoMode: boolean;
  cacheEntries: number;
  lastSyncAt: string | null;
  catalogSyncedCount: number;
}

export interface SystemSettings {
  catalogSource: CatalogSourceMode;
  tmdbBaseUrl: string;
  tmdbImageBaseUrl: string;
  tmdbLanguage: TmdbLanguage;
  tmdbImageQuality: TmdbImageQuality;
  includeAdult: boolean;
  cacheTtlMinutes: number;
  aiMode: AiMode;
  aiMaxRecommendations: number;
  allowRegistration: boolean;
  requireAuthForPlayer: boolean;
  allowGuestFavorites: boolean;
  maxProfilesPerAccount: number;
  defaultUserPlan: PlanId;
  maintenanceMessage: string;
  updatedAt: string;
}

export interface PublicRuntimeSettings {
  allowRegistration: boolean;
  requireAuthForPlayer: boolean;
  allowGuestFavorites: boolean;
  maxProfilesPerAccount: number;
  maintenanceMessage: string;
  aiEnabled: boolean;
  embedTimeoutSeconds: number;
  playerBranding?: PlayerBrandingConfig;
  updatedAt: string;
}

export interface AdminSecretsStatus {
  hasCustomTmdbToken: boolean;
  tmdbTokenMask: string;
  hasEnvTmdbToken: boolean;
  hasCustomGeminiKey: boolean;
  geminiKeyMask: string;
  hasEnvGeminiKey: boolean;
  hasCustomStreamBetterKey?: boolean;
  streamBetterKeyMask?: string;
  hasEnvStreamBetterKey?: boolean;
}

export interface AdminSystemSettingsResponse {
  settings: SystemSettings;
  secretsStatus: AdminSecretsStatus;
}

export interface DiagnosticResult {
  target: 'tmdb' | 'player' | 'firestore' | 'streambetter';
  ok: boolean;
  latencyMs: number;
  statusCode?: number;
  message: string;
  detail?: string;
  testedAt: string;
}

export interface LiveEpgProgram {
  title: string;
  startAt: string;
  stopAt: string;
  isLive: boolean;
  image?: string | null;
  description?: string | null;
}

export interface LiveHubChannel extends LiveChannel {
  slug?: string;
  source?: 'admin' | 'direct' | 'streambetter';
  isDirectStream?: boolean;
  directStreamUrl?: string;
  backupDirectUrls?: string[];
  rawCategories?: string[];
  nowPlaying?: LiveEpgProgram | null;
  nextProgram?: LiveEpgProgram | null;
}

export interface LiveGameCard {
  id: string;
  slug: string;
  title: string;
  sport: string;
  league?: string;
  startTime?: string;
  homeTeam?: { name: string; image?: string | null };
  awayTeam?: { name: string; image?: string | null };
  players: string[];
  primaryUrl: string;
}

export interface LiveEventCard {
  id: string;
  slug: string;
  title: string;
  category: string;
  image?: string | null;
  startTime?: string;
  players: string[];
  primaryUrl: string;
}

export interface LiveHubResponse {
  channels: LiveHubChannel[];
  games: LiveGameCard[];
  events: LiveEventCard[];
  categories: string[];
  sports: string[];
  hasStreamBetterKey: boolean;
}

export interface LivePlayResolution {
  id: string;
  title: string;
  streamUrl: string;
  streamKind: StreamKind;
  sandboxPolicy: IframeSandboxPolicy;
  referrerPolicy: 'no-referrer' | 'strict-origin';
  subtitles?: SubtitleTrack[];
  audioOptions?: PlayerAudioOption[];
  resolvedFromApi: boolean;
}

export interface AdminDashboardStats {
  totalUsers: number;
  activeUsers: number;
  catalogMovies: number;
  catalogSeries: number;
  totalPlaybacks: number;
  activeSubscriptions: number;
  channelsCount: number;
  usageSeries: { label: string; playbacks: number; searches: number }[];
}

export interface AIRecommendationResponse {
  summary: string;
  strategyNote: string;
  suggestedQueries: string[];
  items: MediaItem[];
  source: 'gemini+tmdb' | 'gemini+demo' | 'fallback';
}

export interface SiteConfig {
  siteName: string;
  siteSlogan: string;
  logoUrl: string;
  defaultTheme: ThemeId;
  accentColorHex: string;
  announcementEnabled: boolean;
  announcementText: string;
  enableChannels: boolean;
  enableAiPage: boolean;
  enablePlansPage: boolean;
  maintenanceMode: boolean;
  footerText: string;
  updatedAt: string;
}

export interface CustomMediaItem {
  id: string;
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  originalTitle: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseYear: string;
  voteAverage: number;
  genreIds: number[];
  customStreamUrl?: string;
  featured: boolean;
  active: boolean;
  updatedAt: string;
}

export type McpAuthMode = 'oauth' | 'bearer' | 'both';

export type McpOAuthScope = 'mcp:read' | 'mcp:write' | 'mcp:delete';

export interface McpOAuthConfig {
  enabled: boolean;
  allowDynamicRegistration: boolean;
  requirePkce: boolean;
  accessTokenTtlMinutes: number;
  allowedRedirectHosts: string[];
  updatedAt: string;
}

export interface McpServerConfig {
  enabled: boolean;
  authMode: McpAuthMode;
  oauth: McpOAuthConfig;
  allowFileRead: boolean;
  allowFileWrite: boolean;
  allowFileDelete: boolean;
  allowDirectoryList: boolean;
  allowedRoots: string[];
  maxFileSizeKb: number;
  updatedAt: string;
}

export type FtpProtocol = 'ftps' | 'ftp';

export interface FtpConnectionConfig {
  enabled: boolean;
  protocol: FtpProtocol;
  host: string;
  port: number;
  username: string;
  remotePath: string;
  passive: boolean;
  rejectUnauthorized: boolean;
  updatedAt: string;
}

export interface IntegrationConnectionsConfig {
  mcp: McpServerConfig;
  ftp: FtpConnectionConfig;
  updatedAt: string;
}

export interface IntegrationConnectionSecretsStatus {
  hasMcpToken: boolean;
  mcpTokenSource: 'env' | 'custom' | 'none';
  mcpTokenMask: string;
  hasFtpPassword: boolean;
  ftpPasswordSource: 'env' | 'custom' | 'none';
  ftpPasswordMask: string;
}

export interface McpActivityLogEntry {
  id: string;
  tool: string;
  targetPath?: string;
  status: 'ok' | 'denied' | 'error';
  message: string;
  timestamp: string;
}

export interface OAuthClientPublic {
  clientId: string;
  clientName: string;
  redirectUris: string[];
  grantTypes: string[];
  tokenEndpointAuthMethod: 'none' | 'client_secret_post' | 'client_secret_basic';
  hasClientSecret: boolean;
  clientSecretMask?: string;
  source: 'dcr' | 'manual';
  createdAt: string;
  lastUsedAt?: string;
}

export interface OAuthTokenSessionPublic {
  id: string;
  clientId: string;
  clientName: string;
  scopes: McpOAuthScope[];
  authorizedByEmail: string;
  accessTokenMask: string;
  accessExpiresAt: string;
  refreshExpiresAt: string;
  createdAt: string;
  lastUsedAt?: string;
}

export interface OAuthDiscoveryUrls {
  issuer: string;
  protectedResourceMetadataUrl: string;
  authorizationServerMetadataUrl: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  registrationEndpoint: string;
  revocationEndpoint: string;
}

export interface AdminConnectionsResponse {
  config: IntegrationConnectionsConfig;
  secretsStatus: IntegrationConnectionSecretsStatus;
  mcpEndpointUrl: string;
  oauthUrls: OAuthDiscoveryUrls;
  oauthClients: OAuthClientPublic[];
  oauthSessions: OAuthTokenSessionPublic[];
  availableRoots: string[];
  recentActivity: McpActivityLogEntry[];
}

export interface ConnectionSelfTestCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

export interface ConnectionSelfTestResult {
  overallOk: boolean;
  latencyMs: number;
  checkedAt: string;
  checks: ConnectionSelfTestCheck[];
  toolsCount: number;
}

export interface FtpRemoteEntry {
  name: string;
  type: 'file' | 'directory' | 'symlink' | 'other';
  size: number;
  modifiedAt: string;
  path: string;
}

export interface FtpOperationResult {
  ok: boolean;
  latencyMs: number;
  message: string;
  remotePath?: string;
  entries?: FtpRemoteEntry[];
  uploadedCount?: number;
  skippedCount?: number;
  failedFiles?: string[];
  savedLocalPath?: string;
  bytesTransferred?: number;
}

export type AdminTab =
  | 'dashboard'
  | 'site'
  | 'apis'
  | 'players'
  | 'connections'
  | 'catalog'
  | 'channels'
  | 'users'
  | 'logs';


