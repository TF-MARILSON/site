import type { Timestamp } from 'firebase/firestore';

export type Genre = 'Ação' | 'Fantasia' | 'Sci-Fi' | 'Aventura' | 'Drama' | 'Comédia';
export type EpisodeAudio = 'Legendado' | 'Dublado';
export type AnimeType = 'Legendado' | 'Dublado' | 'Dub/Leg';
export type AnimeStatus = 'Em Exibição' | 'Completo' | 'Em Breve';
export type Top100Status = 'pendente' | 'em_breve' | 'adicionado';
export type MainTab = 'inicio' | 'explorar' | 'ranking' | 'top100' | 'loja' | 'amigos' | 'perfil';
export type ShopCategory = 'frame' | 'banner' | 'title';
export type FriendshipStatus = 'pending' | 'accepted';
export type ReportTargetType = 'comment' | 'user' | 'message';
export type ReportStatus = 'open' | 'resolved' | 'dismissed';

export interface ShopItem {
  id: string;
  type: ShopCategory;
  name: string;
  price: number;
  desc: string;
  css: string;
  label?: string;
  anime?: string;
}

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  publicCode: string;
  color: string;
  avatarUrl: string;
  bio: string;
  points: number;
  ownedItems: string[];
  equippedFrame: string;
  equippedBanner: string;
  equippedTitle: string;
  favorites: string[];
  watchLater: string[];
  blockedUids?: string[];
  streakCount: number;
  lastCheckinDate: string;
  lastCheckinAt?: Timestamp | null;
  lastWatchRewardAt: Timestamp | null;
  adRewardsDate?: string;
  adRewardsCount?: number;
  lastAdRewardAt?: Timestamp | null;
  adWindowStartedAt?: Timestamp | null;
  hideFromRanking?: boolean;
  anonymousInRanking?: boolean;
  monthlyPointsMonth?: string;
  monthlyPoints?: number;
  watchedCount?: number;
  lastWatchedAnimeId?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PublicProfile {
  uid: string;
  displayName: string;
  displayNameLower: string;
  publicCode: string;
  color: string;
  avatarUrl: string;
  bio: string;
  equippedFrame: string;
  equippedBanner: string;
  equippedTitle: string;
  updatedAt: Timestamp | null;
}

export interface Friendship {
  id: string;
  users: [string, string];
  requesterUid: string;
  recipientUid: string;
  status: FriendshipStatus;
  lastMessageText: string;
  lastMessageSenderUid: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface FriendMessage {
  id: string;
  friendshipId: string;
  senderUid: string;
  text: string;
  animeId?: string;
  animeTitle?: string;
  animeCoverUrl?: string;
  animeGenre?: Genre;
  animeType?: AnimeType;
  createdAt: Timestamp | null;
}

export interface WatchHistoryEntry {
  animeId: string;
  animeTitle: string;
  coverUrl: string;
  episodeId: string;
  episodeTitle: string;
  episodeNumber: number;
  progressSeconds: number;
  durationSeconds: number;
  watchedSeconds?: number;
  updatedAt: Timestamp | null;
}

export interface UploaderRole {
  uid: string;
  displayName: string;
  publicCode: string;
  grantedBy: string;
  createdAt: Timestamp | null;
}

export interface ModeratorRole {
  uid: string;
  displayName: string;
  publicCode: string;
  grantedBy: string;
  createdAt: Timestamp | null;
}

export interface Anime {
  id: string;
  title: string;
  genre: Genre;
  type: AnimeType;
  year: number;
  coverUrl: string;
  bannerUrl: string;
  synopsis: string;
  status: AnimeStatus;
  featured: boolean;
  episodesCount: number;
  hasLocalEpisodes: boolean;
  createdByUid: string;
  createdByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Episode {
  id: string;
  animeId: string;
  number: number;
  title: string;
  url: string;
  isLocal: boolean;
  durationLabel: string;
  audio?: EpisodeAudio;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Comment {
  id: string;
  animeId: string;
  authorUid: string;
  authorName: string;
  authorColor: string;
  authorAvatarUrl: string;
  authorTitleLabel: string;
  authorTitleCss: string;
  text: string;
  spoiler: boolean;
  createdAt: Timestamp | null;
}

export interface Rating {
  animeId: string;
  userId: string;
  value: number;
  updatedAt: Timestamp | null;
}

export interface Top100Request {
  id: string;
  title: string;
  genre: Genre;
  requestedByUid: string;
  requestedByName: string;
  points: number;
  status: Top100Status;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface LocalVideoRecord {
  id: string;
  name: string;
  size: number;
  type: string;
  blob: Blob;
  createdAt: number;
}

export interface AnimeStats {
  animeId: string;
  views: number;
  updatedAt: Timestamp | null;
}

export interface LatestEpisode {
  id: string;
  animeId: string;
  animeTitle: string;
  animeCoverUrl: string;
  animeBannerUrl: string;
  animeGenre: Genre;
  animeType: AnimeType;
  number: number;
  title: string;
  durationLabel: string;
  updatedAt: Timestamp | null;
}

export interface ModerationReport {
  id: string;
  reporterUid: string;
  reporterName: string;
  targetType: ReportTargetType;
  targetId: string;
  targetUid: string;
  contextId: string;
  reason: string;
  details: string;
  excerpt?: string;
  status: ReportStatus;
  createdAt: Timestamp | null;
}

export interface WatchedAnimeEntry {
  animeId: string;
  watchedSeconds: number;
  countedAt: Timestamp | null;
}

export interface MonthlyRankingEntry {
  uid: string;
  monthKey: string;
  displayName: string;
  publicCode: string;
  color: string;
  avatarUrl: string;
  equippedFrame: string;
  equippedTitle: string;
  points: number;
  anonymous?: boolean;
  updatedAt: Timestamp | null;
}

export interface WatchedRankingEntry {
  uid: string;
  displayName: string;
  publicCode: string;
  color: string;
  avatarUrl: string;
  equippedFrame: string;
  equippedTitle: string;
  watchedCount: number;
  anonymous?: boolean;
  updatedAt: Timestamp | null;
}
