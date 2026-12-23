import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { deleteUser, type User } from 'firebase/auth';
import {
  AD_DAILY_LIMIT,
  AD_REWARD_POINTS,
  ADMIN_EMAIL,
  AVATAR_COLORS,
  STREAK_REWARDS,
  TOP100_REQUEST_COST,
} from '../data/shopItems';
import type {
  Anime,
  AnimeStats,
  AnimeStatus,
  AnimeType,
  Comment,
  Episode,
  EpisodeAudio,
  FriendMessage,
  Friendship,
  Genre,
  LatestEpisode,
  ModerationReport,
  ModeratorRole,
  MonthlyRankingEntry,
  PublicProfile,
  Rating,
  ReportStatus,
  ReportTargetType,
  ShopItem,
  Top100Request,
  Top100Status,
  UploaderRole,
  UserAccount,
  WatchedRankingEntry,
  WatchHistoryEntry,
} from '../types/anistream';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  clampText,
  currentMonthKey,
  generatePublicCode,
  getSyncedNowMs,
  ID_PATTERN,
  isIdbUrl,
  slugifyId,
  syncServerClock,
  todayKey,
} from './validators';

export const MIN_WATCHED_SECONDS = 1200; // 20 minutes

function buildRankingIdentity(account: UserAccount) {
  if (account.anonymousInRanking) {
    return {
      uid: account.uid,
      displayName: 'Usuário Anônimo',
      publicCode: 'ANON',
      color: '#475569',
      avatarUrl: '',
      equippedFrame: '',
      equippedTitle: '',
      anonymous: true,
    };
  }
  return {
    uid: account.uid,
    displayName: clampText(account.displayName || 'Usuário', 40),
    publicCode: account.publicCode,
    color: clampText(account.color || '#7c5cff', 16),
    avatarUrl: clampText(account.avatarUrl || '', 600),
    equippedFrame: clampText(account.equippedFrame || '', 40),
    equippedTitle: clampText(account.equippedTitle || '', 40),
    anonymous: false,
  };
}

function computeNextMonthlyPoints(account: UserAccount, delta: number): {
  monthKey: string;
  monthlyPoints: number;
} {
  const monthKey = currentMonthKey();
  const sameMonth = account.monthlyPointsMonth === monthKey;
  const baseMonthly =
    sameMonth && typeof account.monthlyPoints === 'number' && Number.isFinite(account.monthlyPoints)
      ? Math.floor(account.monthlyPoints)
      : 0;
  return {
    monthKey,
    monthlyPoints: baseMonthly + Math.floor(delta),
  };
}

async function syncRankingDisplayFields(account: UserAccount): Promise<void> {
  if (account.hideFromRanking) return;
  const monthKey = currentMonthKey();
  const identity = buildRankingIdentity(account);
  const displayUpdate = {
    displayName: identity.displayName,
    publicCode: identity.publicCode,
    color: identity.color,
    avatarUrl: identity.avatarUrl,
    equippedFrame: identity.equippedFrame,
    equippedTitle: identity.equippedTitle,
    anonymous: identity.anonymous,
    updatedAt: serverTimestamp(),
  };
  try {
    const monthlyRef = doc(db, 'monthlyRankings', monthKey, 'entries', account.uid);
    const watchedRef = doc(db, 'watchedRankings', account.uid);
    const [mSnap, wSnap] = await Promise.all([getDoc(monthlyRef), getDoc(watchedRef)]);
    const batch = writeBatch(db);
    let dirty = false;
    if (mSnap.exists()) {
      batch.update(monthlyRef, displayUpdate);
      dirty = true;
    }
    if (wSnap.exists()) {
      batch.update(watchedRef, displayUpdate);
      dirty = true;
    }
    if (dirty) await batch.commit();
  } catch {
    // Non-blocking cosmetic sync
  }
}

export interface EpisodeDraft {
  id?: string;
  number: number;
  title: string;
  url: string;
  durationLabel?: string;
  audio?: EpisodeAudio;
}

export interface AnimeDraft {
  id?: string;
  title: string;
  genre: Genre;
  type: AnimeType;
  year: number;
  coverUrl: string;
  bannerUrl: string;
  synopsis: string;
  status: AnimeStatus;
  featured: boolean;
  episodes: EpisodeDraft[];
}

// ------------------------------------------------------------------
// Roles & User Account
// ------------------------------------------------------------------
export async function checkUserRoles(
  user: User
): Promise<{ isAdmin: boolean; isUploader: boolean; isModerator: boolean }> {
  const emailAdmin = Boolean(user.emailVerified && user.email === ADMIN_EMAIL);
  let isAdmin = emailAdmin;
  let isUploader = emailAdmin;
  let isModerator = emailAdmin;

  if (!isAdmin) {
    try {
      const adminSnap = await getDoc(doc(db, 'admins', user.uid));
      if (adminSnap.exists()) {
        isAdmin = true;
        isUploader = true;
        isModerator = true;
      }
    } catch {
      // Non-admin read denial is expected when not in admins
    }
  }

  if (!isUploader) {
    try {
      const upSnap = await getDoc(doc(db, 'uploaders', user.uid));
      if (upSnap.exists()) {
        isUploader = true;
      }
    } catch {
      // Non-uploader read denial is expected
    }
  }

  if (!isModerator) {
    try {
      const modSnap = await getDoc(doc(db, 'moderators', user.uid));
      if (modSnap.exists()) {
        isModerator = true;
      }
    } catch {
      // Non-moderator read denial is expected
    }
  }

  return { isAdmin, isUploader, isModerator };
}

interface RewardSummaryDoc {
  uid: string;
  bonusPoints?: number;
  streakCount?: number;
  lastCheckinDate?: string;
  lastCheckinAt?: UserAccount['lastCheckinAt'];
  adRewardsDate?: string;
  adRewardsCount?: number;
  lastAdRewardAt?: UserAccount['lastAdRewardAt'];
  lastWatchRewardAt?: UserAccount['lastWatchRewardAt'];
  updatedAt?: UserAccount['updatedAt'];
}

export async function mergeRewardSummary(base: UserAccount): Promise<UserAccount> {
  try {
    const snap = await getDoc(doc(db, 'users', base.uid, 'rewards', 'summary'));
    if (!snap.exists()) return base;
    const s = snap.data() as RewardSummaryDoc;
    const bonusPoints =
      typeof s.bonusPoints === 'number' && Number.isFinite(s.bonusPoints)
        ? Math.floor(s.bonusPoints)
        : 0;
    const basePoints =
      typeof base.points === 'number' && Number.isFinite(base.points)
        ? Math.floor(base.points)
        : 0;

    const merged: UserAccount = {
      ...base,
      points: basePoints + bonusPoints,
    };

    const sumChkDate = typeof s.lastCheckinDate === 'string' ? s.lastCheckinDate : '';
    const baseChkDate = typeof base.lastCheckinDate === 'string' ? base.lastCheckinDate : '';
    const sumChkMs = s.lastCheckinAt?.toMillis?.() ?? 0;
    const baseChkMs = base.lastCheckinAt?.toMillis?.() ?? 0;
    if (sumChkDate && (sumChkDate > baseChkDate || (sumChkDate === baseChkDate && sumChkMs > baseChkMs))) {
      merged.lastCheckinDate = sumChkDate;
      if (s.lastCheckinAt) merged.lastCheckinAt = s.lastCheckinAt;
      if (typeof s.streakCount === 'number' && Number.isFinite(s.streakCount)) {
        merged.streakCount = Math.floor(s.streakCount);
      }
    }

    const sumAdDate = typeof s.adRewardsDate === 'string' ? s.adRewardsDate : '';
    const baseAdDate = typeof base.adRewardsDate === 'string' ? base.adRewardsDate : '';
    const sumAdMs = s.lastAdRewardAt?.toMillis?.() ?? 0;
    const baseAdMs = base.lastAdRewardAt?.toMillis?.() ?? 0;
    if (sumAdDate && sumAdDate > baseAdDate) {
      merged.adRewardsDate = sumAdDate;
      merged.adRewardsCount =
        typeof s.adRewardsCount === 'number' && Number.isFinite(s.adRewardsCount)
          ? Math.floor(s.adRewardsCount)
          : 0;
      if (s.lastAdRewardAt) merged.lastAdRewardAt = s.lastAdRewardAt;
      merged.adWindowStartedAt = undefined;
    } else if (sumAdDate && sumAdDate === baseAdDate) {
      const sumCount =
        typeof s.adRewardsCount === 'number' && Number.isFinite(s.adRewardsCount)
          ? Math.floor(s.adRewardsCount)
          : 0;
      const baseCount =
        typeof base.adRewardsCount === 'number' && Number.isFinite(base.adRewardsCount)
          ? Math.floor(base.adRewardsCount)
          : 0;
      if (sumCount >= baseCount) {
        merged.adRewardsCount = sumCount;
      }
      if (sumAdMs > baseAdMs && s.lastAdRewardAt) {
        merged.lastAdRewardAt = s.lastAdRewardAt;
      }
    }

    const sumWatchMs = s.lastWatchRewardAt?.toMillis?.() ?? 0;
    const baseWatchMs = base.lastWatchRewardAt?.toMillis?.() ?? 0;
    if (sumWatchMs > baseWatchMs && s.lastWatchRewardAt) {
      merged.lastWatchRewardAt = s.lastWatchRewardAt;
    }

    return merged;
  } catch {
    return base;
  }
}

export async function ensureUserAccount(user: User): Promise<UserAccount> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() as UserAccount;
      void syncPublicProfile(existing).catch(() => {
        // Non-blocking sync so login never fails on transient profile mirror error
      });
      return await mergeRewardSummary(existing);
    }

    const randomColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    const displayName = clampText(user.displayName || user.email?.split('@')[0] || 'Usuário', 40);
    const avatarUrl = user.photoURL && /^https?:\/\//.test(user.photoURL) ? user.photoURL.slice(0, 600) : '';
    const newAccount = {
      uid: user.uid,
      email: clampText(user.email || '', 160),
      displayName,
      publicCode: generatePublicCode(),
      color: randomColor,
      avatarUrl,
      bio: '',
      points: 0,
      ownedItems: [] as string[],
      equippedFrame: '',
      equippedBanner: '',
      equippedTitle: '',
      favorites: [] as string[],
      watchLater: [] as string[],
      streakCount: 0,
      lastCheckinDate: '',
      lastWatchRewardAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, newAccount);
    const created = await getDoc(ref);
    const createdAccount = created.data() as UserAccount;
    void syncPublicProfile(createdAccount).catch(() => {});
    return await mergeRewardSummary(createdAccount);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ------------------------------------------------------------------
// Public Profiles (Zero-PII Searchable Mirror)
// ------------------------------------------------------------------
export async function syncPublicProfile(account: UserAccount): Promise<void> {
  const path = `publicProfiles/${account.uid}`;
  const cleanName = clampText(account.displayName || 'Usuário', 40);
  const payload = {
    uid: account.uid,
    displayName: cleanName,
    displayNameLower: cleanName.toLowerCase(),
    publicCode: account.publicCode,
    color: clampText(account.color || '#7c5cff', 16),
    avatarUrl: clampText(account.avatarUrl || '', 600),
    bio: clampText(account.bio || '', 140),
    equippedFrame: clampText(account.equippedFrame || '', 40),
    equippedBanner: clampText(account.equippedBanner || '', 40),
    equippedTitle: clampText(account.equippedTitle || '', 40),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'publicProfiles', account.uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchRecentPublicProfiles(maxCount = 12): Promise<PublicProfile[]> {
  const path = 'publicProfiles';
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PublicProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchPublicProfileByUid(uid: string): Promise<PublicProfile | null> {
  const path = `publicProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', uid));
    return snap.exists() ? (snap.data() as PublicProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function searchPublicProfiles(rawQuery: string): Promise<PublicProfile[]> {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return fetchRecentPublicProfiles(12);
  }
  const path = 'publicProfiles';
  const lower = clampText(trimmed.toLowerCase(), 40);
  const upper = clampText(trimmed.toUpperCase(), 24);
  try {
    const tasks: Promise<PublicProfile[]>[] = [];

    // Prefix search by lowercase displayName
    const nameQuery = query(
      collection(db, path),
      where('displayNameLower', '>=', lower),
      where('displayNameLower', '<=', `${lower}\uf8ff`),
      limit(12)
    );
    tasks.push(getDocs(nameQuery).then((snap) => snap.docs.map((d) => d.data() as PublicProfile)));

    // Exact match by public ID (e.g. USR-ABCD-2026)
    if (/^[A-Z0-9-]+$/.test(upper) && upper.length >= 4) {
      const codeQuery = query(
        collection(db, path),
        where('publicCode', '==', upper),
        limit(5)
      );
      tasks.push(getDocs(codeQuery).then((snap) => snap.docs.map((d) => d.data() as PublicProfile)));
    }

    const batches = await Promise.all(tasks);
    const map = new Map<string, PublicProfile>();
    for (const list of batches) {
      for (const profile of list) {
        map.set(profile.uid, profile);
      }
    }
    return Array.from(map.values()).slice(0, 12);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: { displayName: string; bio: string; color: string; avatarUrl: string }
): Promise<void> {
  const path = `users/${uid}`;
  const cleanName = clampText(updates.displayName, 40);
  if (!cleanName) {
    throw new Error('Informe um nome válido.');
  }
  const cleanBio = clampText(updates.bio, 140);
  const cleanColor = clampText(updates.color, 16);
  const rawAvatar = clampText(updates.avatarUrl, 600);
  const cleanAvatar =
    !rawAvatar
      ? ''
      : /^https?:\/\/[^\s]+$/.test(rawAvatar) ||
        (/^\/src\/assets\/[a-zA-Z0-9._\-/]+$/.test(rawAvatar) && !rawAvatar.includes('..'))
      ? rawAvatar
      : (() => {
          throw new Error('Informe uma URL de imagem válida (http:// ou https://).');
        })();
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: cleanName,
      bio: cleanBio,
      color: cleanColor,
      avatarUrl: cleanAvatar,
      updatedAt: serverTimestamp(),
    });
    const pubRef = doc(db, 'publicProfiles', uid);
    const pubSnap = await getDoc(pubRef);
    if (pubSnap.exists()) {
      await updateDoc(pubRef, {
        displayName: cleanName,
        displayNameLower: cleanName.toLowerCase(),
        bio: cleanBio,
        color: cleanColor,
        avatarUrl: cleanAvatar,
        updatedAt: serverTimestamp(),
      });
    }
    const freshSnap = await getDoc(doc(db, 'users', uid));
    if (freshSnap.exists()) {
      void syncRankingDisplayFields(freshSnap.data() as UserAccount);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserLists(
  uid: string,
  favorites: string[],
  watchLater: string[]
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      favorites: favorites.slice(0, 100),
      watchLater: watchLater.slice(0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function buyShopItem(account: UserAccount, item: ShopItem): Promise<UserAccount> {
  const path = `users/${account.uid}`;
  const userRef = doc(db, 'users', account.uid);

  try {
    const updatedAccount = await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) {
        throw new Error('Conta não encontrada.');
      }
      const live = snap.data() as UserAccount;
      const liveOwned = Array.isArray(live.ownedItems) ? live.ownedItems : [];
      const livePoints =
        typeof live.points === 'number' && Number.isFinite(live.points) ? Math.floor(live.points) : 0;

      if (liveOwned.includes(item.id)) {
        throw new Error('Você já possui este item.');
      }
      if (livePoints < item.price) {
        throw new Error(`Pontos insuficientes (${livePoints}/${item.price} pts).`);
      }

      const nextPoints = livePoints - item.price;
      const nextOwned = [...liveOwned, item.id];
      const equippedFrame = item.type === 'frame' ? item.id : live.equippedFrame || '';
      const equippedBanner = item.type === 'banner' ? item.id : live.equippedBanner || '';
      const equippedTitle = item.type === 'title' ? item.id : live.equippedTitle || '';

      tx.update(userRef, {
        points: nextPoints,
        ownedItems: nextOwned,
        equippedFrame,
        equippedBanner,
        equippedTitle,
        updatedAt: serverTimestamp(),
      });

      return {
        ...live,
        points: nextPoints,
        ownedItems: nextOwned,
        equippedFrame,
        equippedBanner,
        equippedTitle,
      };
    });

    void syncPublicProfile(updatedAccount).catch(() => {});
    void syncRankingDisplayFields(updatedAccount);
    return await mergeRewardSummary(updatedAccount);
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Você já possui') ||
        err.message.includes('Pontos insuficientes') ||
        err.message.includes('Conta não encontrada'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function equipShopItem(account: UserAccount, item: ShopItem): Promise<UserAccount> {
  const path = `users/${account.uid}`;
  const userRef = doc(db, 'users', account.uid);

  try {
    const updatedAccount = await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) {
        throw new Error('Conta não encontrada.');
      }
      const live = snap.data() as UserAccount;
      const liveOwned = Array.isArray(live.ownedItems) ? live.ownedItems : [];
      if (!liveOwned.includes(item.id)) {
        throw new Error('Você ainda não possui este item.');
      }

      const currentSlot =
        item.type === 'frame'
          ? live.equippedFrame || ''
          : item.type === 'banner'
          ? live.equippedBanner || ''
          : live.equippedTitle || '';
      const nextValue = currentSlot === item.id ? '' : item.id;
      const equippedFrame = item.type === 'frame' ? nextValue : live.equippedFrame || '';
      const equippedBanner = item.type === 'banner' ? nextValue : live.equippedBanner || '';
      const equippedTitle = item.type === 'title' ? nextValue : live.equippedTitle || '';

      tx.update(userRef, {
        equippedFrame,
        equippedBanner,
        equippedTitle,
        updatedAt: serverTimestamp(),
      });

      return { ...live, equippedFrame, equippedBanner, equippedTitle };
    });

    void syncPublicProfile(updatedAccount).catch(() => {});
    void syncRankingDisplayFields(updatedAccount);
    return await mergeRewardSummary(updatedAccount);
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Você ainda não possui') || err.message.includes('Conta não encontrada'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

const CHECKIN_COOLDOWN_MS = 20 * 60 * 60 * 1000;
const WATCH_REWARD_COOLDOWN_MS = 15 * 60 * 1000;

export async function claimDailyCheckin(
  account: UserAccount
): Promise<{ account: UserAccount; reward: number }> {
  await syncServerClock();
  const today = todayKey();
  const monthKey = currentMonthKey();
  const userRef = doc(db, 'users', account.uid);
  let liveSnapshot: Record<string, unknown> | null = null;
  let creditedLive: UserAccount | null = null;
  let creditedMonthlyPoints = 0;
  let attemptInfo = '';

  const runCheckin = async (includeMonthly: boolean): Promise<number> => {
    return runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) {
        throw new Error('Conta não encontrada.');
      }
      const live = snap.data() as UserAccount;
      liveSnapshot = snap.data() as Record<string, unknown>;
      if (live.lastCheckinDate && live.lastCheckinDate >= today) {
        throw new Error('Check-in de hoje já foi resgatado.');
      }
      const nowMs = getSyncedNowMs();
      const lastCheckinMs = live.lastCheckinAt?.toMillis?.() ?? 0;
      if (lastCheckinMs > 0 && nowMs - lastCheckinMs < CHECKIN_COOLDOWN_MS + 10_000) {
        const waitMs = Math.max(0, lastCheckinMs + CHECKIN_COOLDOWN_MS - nowMs);
        const waitHours = Math.floor(waitMs / (60 * 60 * 1000));
        const waitMins = Math.max(1, Math.ceil((waitMs % (60 * 60 * 1000)) / (60 * 1000)));
        const waitLabel = waitHours > 0 ? `${waitHours}h ${waitMins}min` : `${waitMins}min`;
        throw new Error(`Próximo check-in disponível em ${waitLabel}.`);
      }

      const nextStreak = ((live.streakCount || 0) % 7) + 1;
      const stepReward = STREAK_REWARDS[Math.min(nextStreak - 1, STREAK_REWARDS.length - 1)];
      const basePoints =
        typeof live.points === 'number' && Number.isFinite(live.points) ? Math.floor(live.points) : 0;
      const nextPoints = basePoints + stepReward;
      creditedLive = live;

      const payload: Record<string, unknown> = {
        streakCount: nextStreak,
        lastCheckinDate: today,
        lastCheckinAt: serverTimestamp(),
        points: nextPoints,
        updatedAt: serverTimestamp(),
      };
      if (includeMonthly) {
        const computed = computeNextMonthlyPoints(live, stepReward);
        creditedMonthlyPoints = computed.monthlyPoints;
        payload.monthlyPointsMonth = computed.monthKey;
        payload.monthlyPoints = computed.monthlyPoints;
        attemptInfo = `out=${today}:${nextStreak}:${nextPoints}:${stepReward}:${computed.monthlyPoints}`;
      } else {
        creditedMonthlyPoints = 0;
        attemptInfo = `out=classic:${today}:${nextStreak}:${nextPoints}:${stepReward}`;
      }

      tx.update(userRef, payload);
      return stepReward;
    });
  };

  const rewardsRef = doc(db, 'users', account.uid, 'rewards', 'summary');

  const runCheckinInRewards = async (): Promise<number> => {
    return runTransaction(db, async (tx) => {
      const [userSnap, rewSnap] = await Promise.all([tx.get(userRef), tx.get(rewardsRef)]);
      const baseUser = userSnap.exists() ? (userSnap.data() as UserAccount) : null;
      const rew = rewSnap.exists() ? (rewSnap.data() as RewardSummaryDoc) : null;
      if (userSnap.exists()) {
        liveSnapshot = userSnap.data() as Record<string, unknown>;
      }

      const lastDate =
        rew?.lastCheckinDate && baseUser?.lastCheckinDate
          ? rew.lastCheckinDate > baseUser.lastCheckinDate
            ? rew.lastCheckinDate
            : baseUser.lastCheckinDate
          : rew?.lastCheckinDate || baseUser?.lastCheckinDate || '';
      if (lastDate && lastDate >= today) {
        throw new Error('Check-in de hoje já foi resgatado.');
      }

      const nowMs = getSyncedNowMs();
      const lastMs = Math.max(
        rew?.lastCheckinAt?.toMillis?.() ?? 0,
        baseUser?.lastCheckinAt?.toMillis?.() ?? 0
      );
      if (lastMs > 0 && nowMs - lastMs < CHECKIN_COOLDOWN_MS + 10_000) {
        const waitMs = Math.max(0, lastMs + CHECKIN_COOLDOWN_MS - nowMs);
        const waitHours = Math.floor(waitMs / (60 * 60 * 1000));
        const waitMins = Math.max(1, Math.ceil((waitMs % (60 * 60 * 1000)) / (60 * 1000)));
        const waitLabel = waitHours > 0 ? `${waitHours}h ${waitMins}min` : `${waitMins}min`;
        throw new Error(`Próximo check-in disponível em ${waitLabel}.`);
      }

      const hasRewStreak = rew && typeof rew.streakCount === 'number' && Number.isFinite(rew.streakCount);
      const hasUserStreak =
        baseUser && typeof baseUser.streakCount === 'number' && Number.isFinite(baseUser.streakCount);
      const prevStreak = hasRewStreak
        ? Math.floor(rew!.streakCount!)
        : hasUserStreak
        ? Math.floor(baseUser!.streakCount!)
        : 0;
      const nextStreak = (prevStreak % 7) + 1;
      const stepReward = STREAK_REWARDS[Math.min(nextStreak - 1, STREAK_REWARDS.length - 1)];
      const existingBonus =
        rew && typeof rew.bonusPoints === 'number' && Number.isFinite(rew.bonusPoints)
          ? Math.floor(rew.bonusPoints)
          : 0;
      const nextBonus = existingBonus + stepReward;
      attemptInfo = `out=rewards:${today}:${nextStreak}:${nextBonus}:${stepReward}`;

      if (!rewSnap.exists()) {
        tx.set(rewardsRef, {
          uid: account.uid,
          bonusPoints: stepReward,
          streakCount: nextStreak,
          lastCheckinDate: today,
          lastCheckinAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(rewardsRef, {
          bonusPoints: nextBonus,
          streakCount: nextStreak,
          lastCheckinDate: today,
          lastCheckinAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      return stepReward;
    });
  };

  try {
    let reward: number;
    let usedMonthly = true;
    try {
      reward = await runCheckin(true);
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
      if (
        msg.includes('já foi resgatado') ||
        msg.includes('Próximo check-in') ||
        msg.includes('Conta não encontrada')
      ) {
        throw firstErr;
      }
      usedMonthly = false;
      try {
        reward = await runCheckin(false);
      } catch (secondErr) {
        const msg2 = secondErr instanceof Error ? secondErr.message : String(secondErr);
        if (
          msg2.includes('já foi resgatado') ||
          msg2.includes('Próximo check-in') ||
          msg2.includes('Conta não encontrada')
        ) {
          throw secondErr;
        }
        reward = await runCheckinInRewards();
      }
    }

    // Sync monthly ranking entry separately so points credit is never rolled back
    if (usedMonthly && creditedLive && !(creditedLive as UserAccount).hideFromRanking && creditedMonthlyPoints >= 1) {
      try {
        const liveAcc = creditedLive as UserAccount;
        await setDoc(doc(db, 'monthlyRankings', monthKey, 'entries', liveAcc.uid), {
          ...buildRankingIdentity(liveAcc),
          monthKey,
          points: creditedMonthlyPoints,
          updatedAt: serverTimestamp(),
        });
      } catch (rankErr) {
        console.warn('Ranking sync after check-in failed:', rankErr);
      }
    }

    const fresh = await getDoc(userRef);
    const baseAccount = (fresh.data() as UserAccount) || account;
    return {
      account: await mergeRewardSummary(baseAccount),
      reward,
    };
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('já foi resgatado') ||
        err.message.includes('Próximo check-in') ||
        err.message.includes('Conta não encontrada'))
    ) {
      throw err;
    }
    let tokVer = 'unknown';
    try {
      const tokenRes = await auth.currentUser?.getIdTokenResult();
      tokVer = String(tokenRes?.claims?.email_verified);
    } catch {
      tokVer = 'err';
    }
    const diag = buildSafeUserDiag(liveSnapshot, monthKey, 'checkin', `${attemptInfo} tokVer=${tokVer}`);
    const code = err instanceof Error ? err.message : String(err);
    throw new Error(`CHECKIN_DENIED|${diag}|${code}`);
  }
}

export async function claimWatchTimeReward(account: UserAccount): Promise<UserAccount> {
  await syncServerClock();
  const monthKey = currentMonthKey();
  const userRef = doc(db, 'users', account.uid);
  const path = `users/${account.uid}`;
  let creditedLive: UserAccount | null = null;
  let creditedMonthlyPoints = 0;

  const runWatchReward = async (includeMonthly: boolean) => {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) {
        throw new Error('Conta não encontrada.');
      }
      const live = snap.data() as UserAccount;
      const nowMs = getSyncedNowMs();
      const lastWatchMs = live.lastWatchRewardAt?.toMillis?.() ?? 0;
      if (lastWatchMs > 0 && nowMs - lastWatchMs < WATCH_REWARD_COOLDOWN_MS + 10_000) {
        throw new Error('WATCH_REWARD_COOLDOWN');
      }

      const basePoints =
        typeof live.points === 'number' && Number.isFinite(live.points) ? Math.floor(live.points) : 0;
      const nextPoints = basePoints + 10;
      creditedLive = live;

      const payload: Record<string, unknown> = {
        points: nextPoints,
        lastWatchRewardAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (includeMonthly) {
        const computed = computeNextMonthlyPoints(live, 10);
        creditedMonthlyPoints = computed.monthlyPoints;
        payload.monthlyPointsMonth = computed.monthKey;
        payload.monthlyPoints = computed.monthlyPoints;
      } else {
        creditedMonthlyPoints = 0;
      }

      tx.update(userRef, payload);
    });
  };

  const rewardsRef = doc(db, 'users', account.uid, 'rewards', 'summary');

  const runWatchRewardInRewards = async () => {
    await runTransaction(db, async (tx) => {
      const [userSnap, rewSnap] = await Promise.all([tx.get(userRef), tx.get(rewardsRef)]);
      const baseUser = userSnap.exists() ? (userSnap.data() as UserAccount) : null;
      const rew = rewSnap.exists() ? (rewSnap.data() as RewardSummaryDoc) : null;
      const nowMs = getSyncedNowMs();
      const lastWatchMs = Math.max(
        rew?.lastWatchRewardAt?.toMillis?.() ?? 0,
        baseUser?.lastWatchRewardAt?.toMillis?.() ?? 0
      );
      if (lastWatchMs > 0 && nowMs - lastWatchMs < WATCH_REWARD_COOLDOWN_MS + 10_000) {
        throw new Error('WATCH_REWARD_COOLDOWN');
      }
      const existingBonus =
        rew && typeof rew.bonusPoints === 'number' && Number.isFinite(rew.bonusPoints)
          ? Math.floor(rew.bonusPoints)
          : 0;
      if (!rewSnap.exists()) {
        tx.set(rewardsRef, {
          uid: account.uid,
          bonusPoints: 10,
          lastWatchRewardAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(rewardsRef, {
          bonusPoints: existingBonus + 10,
          lastWatchRewardAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  };

  try {
    let usedMonthly = true;
    try {
      await runWatchReward(true);
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
      if (msg === 'WATCH_REWARD_COOLDOWN' || msg.includes('Conta não encontrada')) {
        throw firstErr;
      }
      usedMonthly = false;
      try {
        await runWatchReward(false);
      } catch (secondErr) {
        const msg2 = secondErr instanceof Error ? secondErr.message : String(secondErr);
        if (msg2 === 'WATCH_REWARD_COOLDOWN' || msg2.includes('Conta não encontrada')) {
          throw secondErr;
        }
        await runWatchRewardInRewards();
      }
    }

    if (usedMonthly && creditedLive && !(creditedLive as UserAccount).hideFromRanking && creditedMonthlyPoints >= 1) {
      try {
        const liveAcc = creditedLive as UserAccount;
        await setDoc(doc(db, 'monthlyRankings', monthKey, 'entries', liveAcc.uid), {
          ...buildRankingIdentity(liveAcc),
          monthKey,
          points: creditedMonthlyPoints,
          updatedAt: serverTimestamp(),
        });
      } catch (rankErr) {
        console.warn('Ranking sync after watch reward failed:', rankErr);
      }
    }

    const fresh = await getDoc(userRef);
    const baseAccount = (fresh.data() as UserAccount) || account;
    return await mergeRewardSummary(baseAccount);
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message === 'WATCH_REWARD_COOLDOWN' || err.message.includes('Conta não encontrada'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export const AD_WINDOW_MS = 20 * 60 * 60 * 1000;

export function getAdWindowStatus(account: UserAccount): {
  used: number;
  remaining: number;
  resetAtMs: number;
  isLimitReached: boolean;
} {
  const windowMs = account.adWindowStartedAt?.toMillis?.() ?? 0;
  const nowMs = getSyncedNowMs();
  const hasActiveWindow = windowMs > 0 && nowMs - windowMs < AD_WINDOW_MS;
  if (!hasActiveWindow) {
    const legacyUsed =
      !windowMs && account.adRewardsDate === todayKey()
        ? Math.min(account.adRewardsCount || 0, AD_DAILY_LIMIT)
        : 0;
    return {
      used: legacyUsed,
      remaining: Math.max(0, AD_DAILY_LIMIT - legacyUsed),
      resetAtMs: 0,
      isLimitReached: legacyUsed >= AD_DAILY_LIMIT,
    };
  }
  const used = Math.min(account.adRewardsCount || 0, AD_DAILY_LIMIT);
  return {
    used,
    remaining: Math.max(0, AD_DAILY_LIMIT - used),
    resetAtMs: windowMs + AD_WINDOW_MS,
    isLimitReached: used >= AD_DAILY_LIMIT,
  };
}

export function getAdRewardsToday(account: UserAccount): number {
  return getAdWindowStatus(account).used;
}

const ALLOWED_USER_KEYS = new Set([
  'uid', 'email', 'displayName', 'publicCode', 'color', 'avatarUrl', 'bio',
  'points', 'ownedItems', 'equippedFrame', 'equippedBanner', 'equippedTitle',
  'favorites', 'watchLater', 'blockedUids', 'streakCount', 'lastCheckinDate',
  'lastCheckinAt', 'lastWatchRewardAt', 'adRewardsDate', 'adRewardsCount',
  'lastAdRewardAt', 'adWindowStartedAt', 'hideFromRanking', 'anonymousInRanking',
  'monthlyPointsMonth', 'monthlyPoints', 'watchedCount', 'lastWatchedAnimeId',
  'createdAt', 'updatedAt',
]);

function tsStatus(val: unknown, nowMs: number, unit: 'h' | 's'): string {
  if (val === undefined) return 'miss';
  const obj = val as { toMillis?: () => number } | null;
  if (!obj || typeof obj.toMillis !== 'function') return `nonts:${typeof val}`;
  const diff = nowMs - obj.toMillis();
  return unit === 'h' ? (diff / 3600000).toFixed(1) : String(Math.round(diff / 1000));
}

function buildSafeUserDiag(
  live: Record<string, unknown> | null,
  monthKey: string,
  step: string,
  attemptInfo = ''
): string {
  if (!live) return `step=${step}`;
  const extraKeys = Object.keys(live).filter((k) => !ALLOWED_USER_KEYS.has(k));
  const nowMs = getSyncedNowMs();
  const isTs = (v: unknown) =>
    Boolean(v && typeof (v as { toMillis?: () => number }).toMillis === 'function');
  const avatarValid =
    typeof live.avatarUrl === 'string' &&
    live.avatarUrl.length <= 600 &&
    (live.avatarUrl === '' ||
      /^https?:\/\/[^\s]+$/.test(live.avatarUrl) ||
      (/^\/src\/assets\/[a-zA-Z0-9._\-/]+$/.test(live.avatarUrl) && !live.avatarUrl.includes('..')));

  const bad: string[] = [];
  if (typeof live.uid !== 'string' || !ID_PATTERN.test(live.uid)) bad.push('uid');
  if (typeof live.email !== 'string' || live.email.length < 3 || live.email.length > 160) bad.push('email');
  if (typeof live.displayName !== 'string' || live.displayName.length < 1 || live.displayName.length > 40) bad.push('name');
  if (typeof live.publicCode !== 'string' || live.publicCode.length < 4 || live.publicCode.length > 24 || !/^[A-Z0-9-]+$/.test(live.publicCode)) bad.push('code');
  if (typeof live.color !== 'string' || live.color.length < 4 || live.color.length > 16) bad.push('color');
  if (!avatarValid) bad.push('avatar');
  if (typeof live.bio !== 'string' || live.bio.length > 140) bad.push('bio');
  if (typeof live.points !== 'number' || !Number.isInteger(live.points) || live.points < 0 || live.points > 10000000) bad.push(`pts:${typeof live.points}`);
  if (typeof live.streakCount !== 'number' || !Number.isInteger(live.streakCount) || live.streakCount < 0 || live.streakCount > 365) bad.push(`stk:${typeof live.streakCount}`);
  if (typeof live.lastCheckinDate !== 'string' || live.lastCheckinDate.length > 12) bad.push('chkDate');
  if ('lastCheckinAt' in live && !isTs(live.lastCheckinAt)) bad.push('chkAt');
  if (!isTs(live.lastWatchRewardAt)) bad.push('watchAt');
  if (!isTs(live.createdAt)) bad.push('createdAt');
  if (!isTs(live.updatedAt)) bad.push('updatedAt');
  if ('adRewardsDate' in live && (typeof live.adRewardsDate !== 'string' || live.adRewardsDate.length > 12)) bad.push('adDate');
  if ('adRewardsCount' in live && (typeof live.adRewardsCount !== 'number' || !Number.isInteger(live.adRewardsCount) || live.adRewardsCount < 0 || live.adRewardsCount > 5)) bad.push(`adCnt:${String(live.adRewardsCount)}`);
  if ('lastAdRewardAt' in live && !isTs(live.lastAdRewardAt)) bad.push('lastAdAt');
  if ('adWindowStartedAt' in live && !isTs(live.adWindowStartedAt)) bad.push('adWinAt');
  if ('hideFromRanking' in live && typeof live.hideFromRanking !== 'boolean') bad.push(`hide:${typeof live.hideFromRanking}`);
  if ('anonymousInRanking' in live && typeof live.anonymousInRanking !== 'boolean') bad.push(`anon:${typeof live.anonymousInRanking}`);
  if ('monthlyPointsMonth' in live && (typeof live.monthlyPointsMonth !== 'string' || !/^\d{4}-\d{2}$/.test(live.monthlyPointsMonth))) bad.push('umk');
  if ('monthlyPoints' in live && (typeof live.monthlyPoints !== 'number' || !Number.isInteger(live.monthlyPoints) || live.monthlyPoints < 0 || live.monthlyPoints > 10000000)) bad.push(`mpts:${typeof live.monthlyPoints}`);
  if ('watchedCount' in live && (typeof live.watchedCount !== 'number' || !Number.isInteger(live.watchedCount) || live.watchedCount < 0 || live.watchedCount > 50000)) bad.push('watchedCnt');
  if ('lastWatchedAnimeId' in live && (typeof live.lastWatchedAnimeId !== 'string' || !ID_PATTERN.test(live.lastWatchedAnimeId))) bad.push(`watchedId:${String(live.lastWatchedAnimeId || 'EMPTY')}`);
  for (const k of ['ownedItems', 'favorites', 'watchLater', 'blockedUids'] as const) {
    if (k in live) {
      const arr = live[k];
      if (!Array.isArray(arr) || arr.length > 100) bad.push(k);
      else if (arr.length > 0 && typeof arr[0] !== 'string') bad.push(`${k}[0]:${typeof arr[0]}`);
    }
  }
  for (const k of ['equippedFrame', 'equippedBanner', 'equippedTitle'] as const) {
    if (typeof live[k] !== 'string' || (live[k] as string).length > 40) bad.push(k);
  }
  if (auth.currentUser?.uid && live.uid !== auth.currentUser.uid) bad.push('uidMismatch');
  const missingReq = [
    'uid', 'email', 'displayName', 'publicCode', 'color', 'avatarUrl', 'bio',
    'points', 'ownedItems', 'equippedFrame', 'equippedBanner', 'equippedTitle',
    'favorites', 'watchLater', 'streakCount', 'lastCheckinDate',
    'lastWatchRewardAt', 'createdAt', 'updatedAt',
  ].filter((k) => !(k in live));

  const chkTs = live.lastCheckinAt as { toDate?: () => Date } | undefined;
  const chkIso = chkTs?.toDate ? chkTs.toDate().toISOString() : 'none';
  const nowIso = new Date(nowMs).toISOString();
  const parts = [
    `step=${step}`,
    `mk=${monthKey}`,
    `now=${nowIso}`,
    `chkIso=${chkIso}`,
    `umk=${String(live.monthlyPointsMonth ?? 'miss')}`,
    `pts=${typeof live.points}:${String(live.points)}`,
    `mpts=${typeof live.monthlyPoints}:${String(live.monthlyPoints)}`,
    `stk=${typeof live.streakCount}:${String(live.streakCount)}`,
    `chkDate=${String(live.lastCheckinDate ?? 'miss')}`,
    `chkH=${tsStatus(live.lastCheckinAt, nowMs, 'h')}`,
    `adCnt=${typeof live.adRewardsCount}:${String(live.adRewardsCount ?? 'miss')}`,
    `adDate=${String(live.adRewardsDate ?? 'miss')}`,
    `winH=${tsStatus(live.adWindowStartedAt, nowMs, 'h')}`,
    `lastS=${tsStatus(live.lastAdRewardAt, nowMs, 's')}`,
    `ver=${String(Boolean(auth.currentUser?.emailVerified))}`,
    `uidOk=${String(Boolean(auth.currentUser?.uid && auth.currentUser.uid === live.uid))}`,
    `keys=${Object.keys(live).length}`,
    `arr=${Array.isArray(live.ownedItems) ? live.ownedItems.length : 'X'}/${Array.isArray(live.favorites) ? live.favorites.length : 'X'}/${Array.isArray(live.watchLater) ? live.watchLater.length : 'X'}`,
  ];
  if (attemptInfo) parts.push(attemptInfo);
  if (bad.length > 0) parts.push(`bad=${bad.join(',')}`);
  if (missingReq.length > 0) parts.push(`miss=${missingReq.join(',')}`);
  if (extraKeys.length > 0) parts.push(`extra=${extraKeys.join(',')}`);
  return parts.join(' ');
}

export async function claimAdReward(account: UserAccount): Promise<UserAccount> {
  await syncServerClock();
  const today = todayKey();
  const monthKey = currentMonthKey();
  const userRef = doc(db, 'users', account.uid);
  let liveSnapshot: Record<string, unknown> | null = null;
  let creditedLive: UserAccount | null = null;
  let creditedMonthlyPoints = 0;
  let attemptInfo = '';

  const runAdClaim = async (includeMonthlyAndWindow: boolean) => {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) {
        throw new Error('Conta não encontrada.');
      }
      const live = snap.data() as UserAccount;
      liveSnapshot = snap.data() as Record<string, unknown>;
      const nowMs = getSyncedNowMs();

      const lastAdMs = live.lastAdRewardAt?.toMillis?.() ?? 0;
      if (lastAdMs > 0 && nowMs - lastAdMs < 13_000) {
        const waitSec = Math.max(1, Math.ceil((13_000 - (nowMs - lastAdMs)) / 1000));
        throw new Error(`Aguarde ${waitSec}s antes de resgatar o próximo anúncio.`);
      }

      const basePoints =
        typeof live.points === 'number' && Number.isFinite(live.points) ? Math.floor(live.points) : 0;
      const nextPoints = basePoints + AD_REWARD_POINTS;
      creditedLive = live;

      if (includeMonthlyAndWindow) {
        const windowMs = live.adWindowStartedAt?.toMillis?.() ?? 0;
        const windowExpired = !windowMs || nowMs - windowMs >= AD_WINDOW_MS + 10_000;
        const isNewWindow = windowExpired || !live.adRewardsDate;
        if (!windowExpired && !live.adRewardsDate) {
          const waitMs = Math.max(0, windowMs + AD_WINDOW_MS - nowMs);
          const waitHours = Math.floor(waitMs / (60 * 60 * 1000));
          const waitMins = Math.max(1, Math.ceil((waitMs % (60 * 60 * 1000)) / (60 * 1000)));
          throw new Error(`Janela de anúncios em reinício. Tente novamente em ${waitHours}h ${waitMins}min.`);
        }
        const usedInWindow = isNewWindow
          ? 0
          : Math.min(live.adRewardsCount || 0, AD_DAILY_LIMIT);

        if (usedInWindow >= AD_DAILY_LIMIT) {
          const waitMs = Math.max(0, windowMs + AD_WINDOW_MS - nowMs);
          const waitHours = Math.floor(waitMs / (60 * 60 * 1000));
          const waitMins = Math.max(1, Math.ceil((waitMs % (60 * 60 * 1000)) / (60 * 1000)));
          const waitLabel = waitHours > 0 ? `${waitHours}h ${waitMins}min` : `${waitMins}min`;
          throw new Error(
            `Você já atingiu o limite de ${AD_DAILY_LIMIT} anúncios nesta janela de 20h. Libera em ${waitLabel}.`
          );
        }

        const nextCount = usedInWindow + 1;
        const computed = computeNextMonthlyPoints(live, AD_REWARD_POINTS);
        creditedMonthlyPoints = computed.monthlyPoints;
        attemptInfo = `out=${today}:${nextCount}:${nextPoints}:${computed.monthlyPoints}:new=${String(isNewWindow)}`;

        const userUpdate: Record<string, unknown> = {
          points: nextPoints,
          adRewardsCount: nextCount,
          lastAdRewardAt: serverTimestamp(),
          monthlyPointsMonth: computed.monthKey,
          monthlyPoints: computed.monthlyPoints,
          updatedAt: serverTimestamp(),
        };
        if (isNewWindow) {
          userUpdate.adRewardsDate = today;
          userUpdate.adWindowStartedAt = serverTimestamp();
        }
        tx.update(userRef, userUpdate);
      } else {
        const isNewDay = !live.adRewardsDate || live.adRewardsDate < today;
        const usedToday = isNewDay ? 0 : Math.min(live.adRewardsCount || 0, AD_DAILY_LIMIT);
        if (usedToday >= AD_DAILY_LIMIT) {
          throw new Error(
            `Você já atingiu o limite de ${AD_DAILY_LIMIT} anúncios por hoje.`
          );
        }
        const nextCount = usedToday + 1;
        creditedMonthlyPoints = 0;
        attemptInfo = `out=classic:${today}:${nextCount}:${nextPoints}`;
        tx.update(userRef, {
          points: nextPoints,
          adRewardsDate: today,
          adRewardsCount: nextCount,
          lastAdRewardAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  };

  const rewardsRef = doc(db, 'users', account.uid, 'rewards', 'summary');

  const runAdClaimInRewards = async () => {
    await runTransaction(db, async (tx) => {
      const [userSnap, rewSnap] = await Promise.all([tx.get(userRef), tx.get(rewardsRef)]);
      const baseUser = userSnap.exists() ? (userSnap.data() as UserAccount) : null;
      const rew = rewSnap.exists() ? (rewSnap.data() as RewardSummaryDoc) : null;
      if (userSnap.exists()) {
        liveSnapshot = userSnap.data() as Record<string, unknown>;
      }
      const nowMs = getSyncedNowMs();
      const lastAdMs = Math.max(
        rew?.lastAdRewardAt?.toMillis?.() ?? 0,
        baseUser?.lastAdRewardAt?.toMillis?.() ?? 0
      );
      if (lastAdMs > 0 && nowMs - lastAdMs < 13_000) {
        const waitSec = Math.max(1, Math.ceil((13_000 - (nowMs - lastAdMs)) / 1000));
        throw new Error(`Aguarde ${waitSec}s antes de resgatar o próximo anúncio.`);
      }

      const existingBonus =
        rew && typeof rew.bonusPoints === 'number' && Number.isFinite(rew.bonusPoints)
          ? Math.floor(rew.bonusPoints)
          : 0;

      if (!rewSnap.exists()) {
        const usedToday =
          baseUser?.adRewardsDate === today
            ? Math.min(Math.floor(baseUser.adRewardsCount || 0), AD_DAILY_LIMIT)
            : 0;
        if (usedToday >= AD_DAILY_LIMIT) {
          throw new Error(`Você já atingiu o limite de ${AD_DAILY_LIMIT} anúncios por hoje.`);
        }
        const nextCount = usedToday + 1;
        attemptInfo = `out=rewards:${today}:${nextCount}:${AD_REWARD_POINTS}:create`;
        tx.set(rewardsRef, {
          uid: account.uid,
          bonusPoints: AD_REWARD_POINTS,
          adRewardsDate: today,
          adRewardsCount: nextCount,
          lastAdRewardAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const hasRewAdDate = Boolean(rew?.adRewardsDate);
        const sameDay = hasRewAdDate && rew!.adRewardsDate === today;
        if (sameDay) {
          const usedToday = Math.min(Math.floor(rew!.adRewardsCount || 0), AD_DAILY_LIMIT);
          if (usedToday >= AD_DAILY_LIMIT) {
            throw new Error(`Você já atingiu o limite de ${AD_DAILY_LIMIT} anúncios por hoje.`);
          }
          const nextCount = usedToday + 1;
          const nextBonus = existingBonus + AD_REWARD_POINTS;
          attemptInfo = `out=rewards:${today}:${nextCount}:${nextBonus}:same`;
          tx.update(rewardsRef, {
            bonusPoints: nextBonus,
            adRewardsDate: today,
            adRewardsCount: nextCount,
            lastAdRewardAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          if (baseUser?.adRewardsDate && baseUser.adRewardsDate >= today) {
            throw new Error(`Você já atingiu o limite de ${AD_DAILY_LIMIT} anúncios por hoje.`);
          }
          const nextBonus = existingBonus + AD_REWARD_POINTS;
          attemptInfo = `out=rewards:${today}:1:${nextBonus}:new`;
          tx.update(rewardsRef, {
            bonusPoints: nextBonus,
            adRewardsDate: today,
            adRewardsCount: 1,
            lastAdRewardAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    });
  };

  let usedMonthly = true;
  try {
    try {
      await runAdClaim(true);
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
      if (
        msg.includes('janela de 20h') ||
        msg.includes('Janela de anúncios') ||
        msg.includes('por hoje') ||
        msg.includes('Aguarde ') ||
        msg.includes('Conta não encontrada')
      ) {
        throw firstErr;
      }
      usedMonthly = false;
      try {
        await runAdClaim(false);
      } catch (secondErr) {
        const msg2 = secondErr instanceof Error ? secondErr.message : String(secondErr);
        if (
          msg2.includes('janela de 20h') ||
          msg2.includes('Janela de anúncios') ||
          msg2.includes('por hoje') ||
          msg2.includes('Aguarde ') ||
          msg2.includes('Conta não encontrada')
        ) {
          throw secondErr;
        }
        await runAdClaimInRewards();
      }
    }
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('janela de 20h') ||
        err.message.includes('Janela de anúncios') ||
        err.message.includes('por hoje') ||
        err.message.includes('Aguarde ') ||
        err.message.includes('Conta não encontrada'))
    ) {
      throw err;
    }
    let tokVer = 'unknown';
    try {
      const tokenRes = await auth.currentUser?.getIdTokenResult();
      tokVer = String(tokenRes?.claims?.email_verified);
    } catch {
      tokVer = 'err';
    }
    const diag = buildSafeUserDiag(liveSnapshot, monthKey, 'users', `${attemptInfo} tokVer=${tokVer}`);
    const code = err instanceof Error ? err.message : String(err);
    throw new Error(`CLAIM_DENIED|${diag}|${code}`);
  }

  // Step 2: Sync monthly ranking entry separately so points credit is never rolled back
  if (usedMonthly && creditedLive && !(creditedLive as UserAccount).hideFromRanking && creditedMonthlyPoints >= 1) {
    try {
      const liveAcc = creditedLive as UserAccount;
      await setDoc(doc(db, 'monthlyRankings', monthKey, 'entries', liveAcc.uid), {
        ...buildRankingIdentity(liveAcc),
        monthKey,
        points: creditedMonthlyPoints,
        updatedAt: serverTimestamp(),
      });
    } catch (rankErr) {
      const diag = buildSafeUserDiag(liveSnapshot, monthKey, 'ranking');
      console.error('Ranking sync after ad reward failed:', diag, rankErr);
    }
  }

  try {
    const fresh = await getDoc(userRef);
    const baseAccount = (fresh.data() as UserAccount) || account;
    return await mergeRewardSummary(baseAccount);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${account.uid}`);
  }
}

export async function fetchUserHistory(uid: string): Promise<WatchHistoryEntry[]> {
  const path = `users/${uid}/history`;
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as WatchHistoryEntry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveWatchHistory(
  uid: string,
  entry: Omit<WatchHistoryEntry, 'updatedAt'>
): Promise<void> {
  const path = `users/${uid}/history/${entry.animeId}`;
  try {
    const payload: Record<string, unknown> = {
      animeId: entry.animeId,
      animeTitle: clampText(entry.animeTitle, 120),
      coverUrl: clampText(entry.coverUrl, 600),
      episodeId: entry.episodeId,
      episodeTitle: clampText(entry.episodeTitle, 120),
      episodeNumber: Math.max(1, Math.floor(entry.episodeNumber)),
      progressSeconds: Math.max(0, Math.min(86400, Math.floor(entry.progressSeconds))),
      durationSeconds: Math.max(0, Math.min(86400, Math.floor(entry.durationSeconds))),
      updatedAt: serverTimestamp(),
    };
    if (typeof entry.watchedSeconds === 'number' && Number.isFinite(entry.watchedSeconds)) {
      payload.watchedSeconds = Math.max(0, Math.min(864000, Math.floor(entry.watchedSeconds)));
    }
    await setDoc(doc(db, 'users', uid, 'history', entry.animeId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ------------------------------------------------------------------
// Community Rankings (Monthly Earned Points & >=20m Watched Animes)
// ------------------------------------------------------------------
export async function markAnimeAsWatched(
  account: UserAccount,
  animeId: string,
  watchedSeconds: number
): Promise<{ account: UserAccount; countedNow: boolean }> {
  const safeSeconds = Math.max(0, Math.min(864000, Math.floor(watchedSeconds)));
  if (safeSeconds < MIN_WATCHED_SECONDS) {
    return { account, countedNow: false };
  }
  const path = `users/${account.uid}/watched/${animeId}`;
  const userRef = doc(db, 'users', account.uid);
  const watchedRef = doc(db, 'users', account.uid, 'watched', animeId);

  try {
    const result = await runTransaction(db, async (tx) => {
      const [userSnap, existingWatched] = await Promise.all([tx.get(userRef), tx.get(watchedRef)]);
      if (!userSnap.exists() || existingWatched.exists()) {
        return { countedNow: false as const, live: null as UserAccount | null, nextCount: 0 };
      }
      const live = userSnap.data() as UserAccount;
      const nextWatchedCount = (live.watchedCount || 0) + 1;
      tx.set(watchedRef, {
        animeId,
        watchedSeconds: safeSeconds,
        countedAt: serverTimestamp(),
      });
      tx.update(userRef, {
        watchedCount: nextWatchedCount,
        lastWatchedAnimeId: animeId,
        updatedAt: serverTimestamp(),
      });
      return { countedNow: true as const, live, nextCount: nextWatchedCount };
    });

    if (!result.countedNow || !result.live) {
      return { account, countedNow: false };
    }

    if (!result.live.hideFromRanking) {
      try {
        await setDoc(doc(db, 'watchedRankings', result.live.uid), {
          ...buildRankingIdentity(result.live),
          watchedCount: result.nextCount,
          updatedAt: serverTimestamp(),
        });
      } catch (rankErr) {
        console.warn('Watched ranking sync failed:', rankErr);
      }
    }

    const fresh = await getDoc(userRef);
    return {
      account: (fresh.data() as UserAccount) || {
        ...result.live,
        watchedCount: result.nextCount,
        lastWatchedAnimeId: animeId,
      },
      countedNow: true,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function setRankingPrivacy(
  account: UserAccount,
  options: { hideFromRanking: boolean; anonymousInRanking: boolean }
): Promise<UserAccount> {
  await syncServerClock();
  const path = `users/${account.uid}`;
  const userRef = doc(db, 'users', account.uid);
  const monthKey = currentMonthKey();

  try {
    const updatedLive = await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) {
        throw new Error('Conta não encontrada.');
      }
      const live = snap.data() as UserAccount;
      tx.update(userRef, {
        hideFromRanking: options.hideFromRanking,
        anonymousInRanking: options.anonymousInRanking,
        updatedAt: serverTimestamp(),
      });
      return {
        ...live,
        hideFromRanking: options.hideFromRanking,
        anonymousInRanking: options.anonymousInRanking,
      };
    });

    // Update ranking mirrors separately using fresh server values so privacy toggle never fails on stale counts
    const monthlyRef = doc(db, 'monthlyRankings', monthKey, 'entries', updatedLive.uid);
    const watchedRef = doc(db, 'watchedRankings', updatedLive.uid);
    try {
      if (options.hideFromRanking) {
        await Promise.all([
          deleteDoc(monthlyRef).catch(() => {}),
          deleteDoc(watchedRef).catch(() => {}),
        ]);
      } else {
        const identity = buildRankingIdentity(updatedLive);
        const currentMonthPts =
          updatedLive.monthlyPointsMonth === monthKey ? updatedLive.monthlyPoints || 0 : 0;
        const ops: Promise<unknown>[] = [];
        if (currentMonthPts >= 1) {
          ops.push(
            setDoc(monthlyRef, {
              ...identity,
              monthKey,
              points: currentMonthPts,
              updatedAt: serverTimestamp(),
            })
          );
        }
        if ((updatedLive.watchedCount || 0) >= 1) {
          ops.push(
            setDoc(watchedRef, {
              ...identity,
              watchedCount: updatedLive.watchedCount || 0,
              updatedAt: serverTimestamp(),
            })
          );
        }
        if (ops.length > 0) await Promise.all(ops);
      }
    } catch (rankErr) {
      console.warn('Ranking mirror sync after privacy change failed:', rankErr);
    }

    return updatedLive;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function syncOwnRankingEntries(account: UserAccount): Promise<boolean> {
  if (account.hideFromRanking) return false;
  const monthKey = currentMonthKey();
  const currentMonthPts =
    account.monthlyPointsMonth === monthKey ? account.monthlyPoints || 0 : 0;
  const watchedTotal = account.watchedCount || 0;
  if (currentMonthPts < 1 && watchedTotal < 1) return false;
  const identity = buildRankingIdentity(account);
  const batch = writeBatch(db);
  if (currentMonthPts >= 1) {
    batch.set(doc(db, 'monthlyRankings', monthKey, 'entries', account.uid), {
      ...identity,
      monthKey,
      points: currentMonthPts,
      updatedAt: serverTimestamp(),
    });
  }
  if (watchedTotal >= 1) {
    batch.set(doc(db, 'watchedRankings', account.uid), {
      ...identity,
      watchedCount: watchedTotal,
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
  return true;
}

export async function fetchMonthlyRanking(
  monthKey = currentMonthKey(),
  maxCount = 50
): Promise<MonthlyRankingEntry[]> {
  const path = `monthlyRankings/${monthKey}/entries`;
  try {
    const q = query(collection(db, path), orderBy('points', 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MonthlyRankingEntry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchWatchedRanking(maxCount = 50): Promise<WatchedRankingEntry[]> {
  const path = 'watchedRankings';
  try {
    const q = query(collection(db, path), orderBy('watchedCount', 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as WatchedRankingEntry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// ------------------------------------------------------------------
// Catalog: Animes & Episodes
// ------------------------------------------------------------------
export async function fetchCatalog(): Promise<Anime[]> {
  const path = 'animes';
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Anime);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchEpisodes(animeId: string): Promise<Episode[]> {
  const path = `animes/${animeId}/episodes`;
  try {
    const q = query(collection(db, path), orderBy('number', 'asc'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Episode);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveAnimeWithEpisodes(
  draft: AnimeDraft,
  author: { uid: string; displayName: string }
): Promise<string> {
  const animeId = draft.id || slugifyId(draft.title, 'anime');
  const animePath = `animes/${animeId}`;
  const validEpisodes = draft.episodes.filter((ep) => ep.url.trim().length > 0);
  const hasLocalEpisodes = validEpisodes.some((ep) => isIdbUrl(ep.url.trim()));
  const episodesCount =
    draft.type === 'Dub/Leg'
      ? new Set(validEpisodes.map((ep, idx) => Math.max(1, Math.floor(ep.number || idx + 1)))).size
      : validEpisodes.length;

  try {
    const animeRef = doc(db, 'animes', animeId);
    const existingSnap = draft.id ? await getDoc(animeRef) : null;

    const batch = writeBatch(db);
    if (existingSnap && existingSnap.exists()) {
      batch.update(animeRef, {
        title: clampText(draft.title, 120),
        genre: draft.genre,
        type: draft.type,
        year: Math.max(1960, Math.min(2035, Math.floor(draft.year))),
        coverUrl: clampText(draft.coverUrl, 600),
        bannerUrl: clampText(draft.bannerUrl || draft.coverUrl, 600),
        synopsis: clampText(draft.synopsis, 1200),
        status: draft.status,
        featured: draft.featured,
        episodesCount,
        hasLocalEpisodes,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(animeRef, {
        id: animeId,
        title: clampText(draft.title, 120),
        genre: draft.genre,
        type: draft.type,
        year: Math.max(1960, Math.min(2035, Math.floor(draft.year))),
        coverUrl: clampText(draft.coverUrl, 600),
        bannerUrl: clampText(draft.bannerUrl || draft.coverUrl, 600),
        synopsis: clampText(draft.synopsis, 1200),
        status: draft.status,
        featured: draft.featured,
        episodesCount,
        hasLocalEpisodes,
        createdByUid: author.uid,
        createdByName: clampText(author.displayName, 40),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    // Sync episodes subcollection
    const existingEpsSnap = await getDocs(collection(db, animePath, 'episodes'));
    const keepIds = new Set<string>();
    const newEpisodeRecords: Array<{ epId: string; number: number; title: string; durationLabel: string }> = [];
    const savedEpisodes: Array<{ epId: string; number: number; title: string; durationLabel: string }> = [];
    const epBatch = writeBatch(db);

    validEpisodes.forEach((ep, idx) => {
      const epAudio: EpisodeAudio =
        draft.type === 'Dub/Leg'
          ? ep.audio === 'Dublado'
            ? 'Dublado'
            : 'Legendado'
          : draft.type;
      const epNumber =
        draft.type === 'Dub/Leg'
          ? Math.max(1, Math.min(5000, Math.floor(ep.number || idx + 1)))
          : idx + 1;
      const epPrefix = epAudio === 'Dublado' ? 'ep-dub' : 'ep-leg';
      const epId = ep.id || `${epPrefix}-${String(epNumber).padStart(2, '0')}-${Math.random().toString(36).slice(2, 5)}`;
      keepIds.add(epId);
      const epRef = doc(db, 'animes', animeId, 'episodes', epId);
      const existingEp = existingEpsSnap.docs.find((d) => d.id === epId);
      const url = clampText(ep.url.trim(), 1000);
      const epTitle = clampText(ep.title || `Episódio ${epNumber}`, 120);
      const durationLabel = clampText(ep.durationLabel || '24 min', 20);
      const record = { epId, number: epNumber, title: epTitle, durationLabel };
      savedEpisodes.push(record);

      if (existingEp) {
        epBatch.update(epRef, {
          number: epNumber,
          title: epTitle,
          url,
          isLocal: isIdbUrl(url),
          durationLabel,
          audio: epAudio,
          updatedAt: serverTimestamp(),
        });
      } else {
        newEpisodeRecords.push(record);
        epBatch.set(epRef, {
          id: epId,
          animeId,
          number: epNumber,
          title: epTitle,
          url,
          isLocal: isIdbUrl(url),
          durationLabel,
          audio: epAudio,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    existingEpsSnap.docs.forEach((oldDoc) => {
      if (!keepIds.has(oldDoc.id)) {
        epBatch.delete(oldDoc.ref);
      }
    });

    await epBatch.commit();

    // Best-effort sync of /latestEpisodes feed (keep feed fresh with new/last episode and prune removed ones)
    try {
      const latestSnap = await getDocs(
        query(collection(db, 'latestEpisodes'), where('animeId', '==', animeId), limit(50))
      );
      const existingLatestById = new Map(latestSnap.docs.map((d) => [d.id, d]));
      const latestBatch = writeBatch(db);
      let latestOps = 0;

      const makeLatestId = (epId: string) => `${animeId}_${epId}`.slice(0, 128);
      const toUpsert = new Map<string, { epId: string; number: number; title: string; durationLabel: string }>();

      for (const rec of newEpisodeRecords.slice(-5)) {
        toUpsert.set(makeLatestId(rec.epId), rec);
      }
      if (savedEpisodes.length > 0) {
        const lastEp = savedEpisodes.reduce((best, cur) => (cur.number >= best.number ? cur : best), savedEpisodes[0]);
        toUpsert.set(makeLatestId(lastEp.epId), lastEp);
      }
      // Refresh metadata on any already-mirrored episode that still exists
      for (const rec of savedEpisodes) {
        const lid = makeLatestId(rec.epId);
        if (existingLatestById.has(lid)) {
          toUpsert.set(lid, rec);
        }
      }

      const animeTitle = clampText(draft.title, 120);
      const animeCoverUrl = clampText(draft.coverUrl, 600);
      const animeBannerUrl = clampText(draft.bannerUrl || draft.coverUrl, 600);

      for (const [lid, rec] of toUpsert.entries()) {
        if (latestOps >= 400) break;
        const ref = doc(db, 'latestEpisodes', lid);
        if (existingLatestById.has(lid)) {
          latestBatch.update(ref, {
            animeTitle,
            animeCoverUrl,
            animeBannerUrl,
            animeGenre: draft.genre,
            animeType: draft.type,
            number: rec.number,
            title: rec.title,
            durationLabel: rec.durationLabel,
            updatedAt: serverTimestamp(),
          });
        } else {
          latestBatch.set(ref, {
            id: lid,
            animeId,
            animeTitle,
            animeCoverUrl,
            animeBannerUrl,
            animeGenre: draft.genre,
            animeType: draft.type,
            number: rec.number,
            title: rec.title,
            durationLabel: rec.durationLabel,
            updatedAt: serverTimestamp(),
          });
        }
        latestOps += 1;
      }

      const keepLatestIds = new Set(savedEpisodes.map((rec) => makeLatestId(rec.epId)));
      for (const oldDoc of latestSnap.docs) {
        if (!keepLatestIds.has(oldDoc.id) && latestOps < 450) {
          latestBatch.delete(oldDoc.ref);
          latestOps += 1;
        }
      }

      if (latestOps > 0) {
        await latestBatch.commit();
      }
    } catch {
      // Non-blocking mirror sync so anime creation/editing always succeeds
    }

    return animeId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, animePath);
  }
}

export async function deleteAnime(animeId: string): Promise<void> {
  const path = `animes/${animeId}`;
  try {
    const eps = await getDocs(collection(db, path, 'episodes'));
    const batch = writeBatch(db);
    eps.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'animes', animeId));
    await batch.commit();

    // Best-effort cleanup of latestEpisodes mirrors
    try {
      const latestSnap = await getDocs(
        query(collection(db, 'latestEpisodes'), where('animeId', '==', animeId), limit(50))
      );
      if (!latestSnap.empty) {
        const cleanBatch = writeBatch(db);
        latestSnap.docs.forEach((d) => cleanBatch.delete(d.ref));
        await cleanBatch.commit();
      }
    } catch {
      // Non-blocking cleanup
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Comments & Ratings
// ------------------------------------------------------------------
export async function fetchComments(animeId: string): Promise<Comment[]> {
  const path = `animes/${animeId}/comments`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Comment);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addComment(
  animeId: string,
  account: UserAccount,
  text: string,
  spoiler: boolean,
  titleLabel = '',
  titleCss = ''
): Promise<Comment> {
  const commentId = `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `animes/${animeId}/comments/${commentId}`;
  const payload = {
    id: commentId,
    animeId,
    authorUid: account.uid,
    authorName: clampText(account.displayName, 40),
    authorColor: clampText(account.color || '#7c5cff', 16),
    authorAvatarUrl: clampText(account.avatarUrl || '', 600),
    authorTitleLabel: clampText(titleLabel, 40),
    authorTitleCss: clampText(titleCss, 40),
    text: clampText(text, 400),
    spoiler,
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'animes', animeId, 'comments', commentId), payload);
    const created = await getDoc(doc(db, 'animes', animeId, 'comments', commentId));
    return created.data() as Comment;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteComment(animeId: string, commentId: string): Promise<void> {
  const path = `animes/${animeId}/comments/${commentId}`;
  try {
    await deleteDoc(doc(db, 'animes', animeId, 'comments', commentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchRatings(animeId: string): Promise<Rating[]> {
  const path = `animes/${animeId}/ratings`;
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Rating);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function setAnimeRating(animeId: string, userId: string, value: number): Promise<void> {
  const path = `animes/${animeId}/ratings/${userId}`;
  try {
    await setDoc(doc(db, 'animes', animeId, 'ratings', userId), {
      animeId,
      userId,
      value: Math.max(1, Math.min(5, Math.round(value))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteAnimeRating(animeId: string, userId: string): Promise<void> {
  const path = `animes/${animeId}/ratings/${userId}`;
  try {
    await deleteDoc(doc(db, 'animes', animeId, 'ratings', userId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Top 100 Community Requests
// ------------------------------------------------------------------
export async function fetchTop100(): Promise<Top100Request[]> {
  const path = 'top100';
  try {
    const q = query(collection(db, path), orderBy('points', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Top100Request);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createTop100Request(
  account: UserAccount,
  title: string,
  genre: Genre,
  isAdmin: boolean
): Promise<void> {
  const requestId = slugifyId(title, 'req');
  const path = `top100/${requestId}`;
  const userRef = doc(db, 'users', account.uid);
  const reqRef = doc(db, 'top100', requestId);
  try {
    await runTransaction(db, async (tx) => {
      if (!isAdmin) {
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) {
          throw new Error('Conta não encontrada.');
        }
        const live = userSnap.data() as UserAccount;
        const livePoints =
          typeof live.points === 'number' && Number.isFinite(live.points) ? Math.floor(live.points) : 0;
        if (livePoints < TOP100_REQUEST_COST) {
          throw new Error(`Você precisa de ${TOP100_REQUEST_COST} pts (saldo atual: ${livePoints} pts).`);
        }
        tx.update(userRef, {
          points: livePoints - TOP100_REQUEST_COST,
          updatedAt: serverTimestamp(),
        });
      }
      tx.set(reqRef, {
        id: requestId,
        title: clampText(title, 80),
        genre,
        requestedByUid: account.uid,
        requestedByName: clampText(account.displayName, 40),
        points: TOP100_REQUEST_COST,
        status: 'pendente' satisfies Top100Status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Você precisa de') || err.message.includes('Conta não encontrada'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function boostTop100Request(
  account: UserAccount,
  req: Top100Request,
  amount: number
): Promise<void> {
  const validAmount = Math.floor(amount);
  if (validAmount < 1 || validAmount > 5000) {
    throw new Error('Informe um valor entre 1 e 5.000 pontos.');
  }
  const path = `top100/${req.id}`;
  const userRef = doc(db, 'users', account.uid);
  const reqRef = doc(db, 'top100', req.id);
  try {
    await runTransaction(db, async (tx) => {
      const [userSnap, reqSnap] = await Promise.all([tx.get(userRef), tx.get(reqRef)]);
      if (!userSnap.exists()) {
        throw new Error('Conta não encontrada.');
      }
      if (!reqSnap.exists()) {
        throw new Error('Pedido não encontrado.');
      }
      const liveUser = userSnap.data() as UserAccount;
      const liveReq = reqSnap.data() as Top100Request;
      const livePoints =
        typeof liveUser.points === 'number' && Number.isFinite(liveUser.points)
          ? Math.floor(liveUser.points)
          : 0;
      if (livePoints < validAmount) {
        throw new Error(`Pontos insuficientes (saldo: ${livePoints} pts).`);
      }
      tx.update(userRef, {
        points: livePoints - validAmount,
        updatedAt: serverTimestamp(),
      });
      tx.update(reqRef, {
        points: (liveReq.points || 0) + validAmount,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Pontos insuficientes') ||
        err.message.includes('Conta não encontrada') ||
        err.message.includes('Pedido não encontrado'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateTop100Status(requestId: string, status: Top100Status): Promise<void> {
  const path = `top100/${requestId}`;
  try {
    await updateDoc(doc(db, 'top100', requestId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteTop100Request(requestId: string): Promise<void> {
  const path = `top100/${requestId}`;
  try {
    await deleteDoc(doc(db, 'top100', requestId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Admin Management
// ------------------------------------------------------------------
export async function fetchAllUsersAdmin(): Promise<UserAccount[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserAccount);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminGrantPoints(target: UserAccount, delta: number): Promise<number> {
  const path = `users/${target.uid}`;
  const nextPoints = Math.max(0, Math.min(10000000, Math.floor(target.points + delta)));
  try {
    await updateDoc(doc(db, 'users', target.uid), {
      points: nextPoints,
      updatedAt: serverTimestamp(),
    });
    return nextPoints;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchUploadersAdmin(): Promise<UploaderRole[]> {
  const path = 'uploaders';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UploaderRole);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminToggleUploader(
  target: UserAccount,
  adminUid: string,
  grant: boolean
): Promise<void> {
  const path = `uploaders/${target.uid}`;
  try {
    if (grant) {
      await setDoc(doc(db, 'uploaders', target.uid), {
        uid: target.uid,
        displayName: clampText(target.displayName, 40),
        publicCode: target.publicCode,
        grantedBy: adminUid,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, 'uploaders', target.uid));
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchModeratorsAdmin(): Promise<ModeratorRole[]> {
  const path = 'moderators';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ModeratorRole);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminToggleModerator(
  target: UserAccount,
  adminUid: string,
  grant: boolean
): Promise<void> {
  const path = `moderators/${target.uid}`;
  try {
    if (grant) {
      await setDoc(doc(db, 'moderators', target.uid), {
        uid: target.uid,
        displayName: clampText(target.displayName, 40),
        publicCode: target.publicCode,
        grantedBy: adminUid,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, 'moderators', target.uid));
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ------------------------------------------------------------------
// Friends & Real-Time Direct Chat
// ------------------------------------------------------------------
export function getFriendshipId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}_${uidB}` : `${uidB}_${uidA}`;
}

export function subscribeFriendships(
  myUid: string,
  onChange: (friendships: Friendship[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'friendships';
  const q = query(
    collection(db, path),
    where('users', 'array-contains', myUid),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as Friendship);
      list.sort((a, b) => {
        const ta = a.updatedAt?.toMillis?.() ?? 0;
        const tb = b.updatedAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onChange(list);
    },
    (err) => {
      if (onError) onError(err);
      else console.error('Friendships subscription error:', err);
    }
  );
}

export async function sendFriendRequest(myUid: string, recipientUid: string): Promise<string> {
  if (myUid === recipientUid) {
    throw new Error('Você não pode adicionar a si mesmo.');
  }
  const friendshipId = getFriendshipId(myUid, recipientUid);
  const path = `friendships/${friendshipId}`;
  const ref = doc(db, 'friendships', friendshipId);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const existing = existingSnap.data() as Friendship;
      if (existing.status === 'accepted') {
        throw new Error('Vocês já são amigos.');
      }
      throw new Error('Já existe um pedido pendente entre vocês.');
    }
    const sortedUsers: [string, string] =
      myUid < recipientUid ? [myUid, recipientUid] : [recipientUid, myUid];
    await setDoc(ref, {
      id: friendshipId,
      users: sortedUsers,
      requesterUid: myUid,
      recipientUid,
      status: 'pending',
      lastMessageText: '',
      lastMessageSenderUid: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return friendshipId;
  } catch (err) {
    if (err instanceof Error && (err.message.includes('amigos') || err.message.includes('pendente'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function acceptFriendRequest(friendshipId: string): Promise<void> {
  const path = `friendships/${friendshipId}`;
  try {
    await updateDoc(doc(db, 'friendships', friendshipId), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeFriendship(friendshipId: string): Promise<void> {
  const path = `friendships/${friendshipId}`;
  try {
    await deleteDoc(doc(db, 'friendships', friendshipId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeFriendMessages(
  friendshipId: string,
  onChange: (messages: FriendMessage[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `friendships/${friendshipId}/messages`;
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'desc'),
    limit(80)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as FriendMessage).reverse();
      onChange(list);
    },
    (err) => {
      if (onError) onError(err);
      else console.error('Messages subscription error:', err);
    }
  );
}

export async function sendFriendMessage(
  friendshipId: string,
  senderUid: string,
  rawText: string,
  animeRec?: Pick<Anime, 'id' | 'title' | 'coverUrl' | 'genre' | 'type'>
): Promise<void> {
  const defaultRecText = animeRec ? `Recomendo assistir ${clampText(animeRec.title, 120)}!` : '';
  const cleanText = clampText(rawText || defaultRecText, 500);
  if (!cleanText) return;
  if (animeRec && !ID_PATTERN.test(animeRec.id)) {
    throw new Error('Identificador de anime inválido para recomendação.');
  }
  const messageId = `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `friendships/${friendshipId}/messages/${messageId}`;
  const previewText = animeRec
    ? clampText(`Recomendação: ${animeRec.title}${rawText.trim() ? ` — ${rawText.trim()}` : ''}`, 200)
    : clampText(cleanText, 200);
  const messagePayload: Record<string, unknown> = {
    id: messageId,
    friendshipId,
    senderUid,
    text: cleanText,
    createdAt: serverTimestamp(),
  };
  if (animeRec) {
    messagePayload.animeId = animeRec.id;
    messagePayload.animeTitle = clampText(animeRec.title, 120);
    messagePayload.animeCoverUrl = clampText(animeRec.coverUrl || '', 600);
    messagePayload.animeGenre = animeRec.genre;
    messagePayload.animeType = animeRec.type;
  }
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'friendships', friendshipId, 'messages', messageId), messagePayload);
    batch.update(doc(db, 'friendships', friendshipId), {
      lastMessageText: previewText,
      lastMessageSenderUid: senderUid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteFriendMessage(friendshipId: string, messageId: string): Promise<void> {
  const path = `friendships/${friendshipId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'friendships', friendshipId, 'messages', messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchFriendshipAdmin(friendshipId: string): Promise<Friendship | null> {
  const cleanId = friendshipId.trim();
  if (!ID_PATTERN.test(cleanId)) {
    throw new Error('Identificador de conversa inválido.');
  }
  const path = `friendships/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'friendships', cleanId));
    return snap.exists() ? (snap.data() as Friendship) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function fetchReportedMessagesAdmin(
  friendshipId: string,
  maxCount = 50
): Promise<FriendMessage[]> {
  const cleanId = friendshipId.trim();
  if (!ID_PATTERN.test(cleanId)) {
    throw new Error('Identificador de conversa inválido.');
  }
  const safeLimit = Math.max(1, Math.min(80, Math.floor(maxCount)));
  const path = `friendships/${cleanId}/messages`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(safeLimit));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as FriendMessage).reverse();
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// ------------------------------------------------------------------
// Discovery: Most Watched (/animeStats) & Latest Episodes (/latestEpisodes)
// ------------------------------------------------------------------
export async function fetchAnimeStats(maxCount = 50): Promise<AnimeStats[]> {
  const path = 'animeStats';
  try {
    const q = query(collection(db, path), orderBy('views', 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AnimeStats);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function incrementAnimeView(animeId: string): Promise<number> {
  const path = `animeStats/${animeId}`;
  const ref = doc(db, 'animeStats', animeId);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        tx.set(ref, {
          animeId,
          views: 1,
          updatedAt: serverTimestamp(),
        });
        return 1;
      }
      const currentViews = typeof snap.data()?.views === 'number' ? Math.floor(snap.data().views) : 0;
      const nextViews = Math.min(100000000, currentViews + 1);
      tx.update(ref, {
        views: nextViews,
        updatedAt: serverTimestamp(),
      });
      return nextViews;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchLatestEpisodes(maxCount = 12): Promise<LatestEpisode[]> {
  const path = 'latestEpisodes';
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LatestEpisode);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// ------------------------------------------------------------------
// Moderation: Block Users, Reports & LGPD Account Deletion
// ------------------------------------------------------------------
export async function updateBlockedUids(uid: string, blockedUids: string[]): Promise<void> {
  const path = `users/${uid}`;
  const sanitized = Array.from(
    new Set(blockedUids.map((id) => id.trim()).filter((id) => id && id !== uid && ID_PATTERN.test(id)))
  ).slice(0, 100);
  try {
    await updateDoc(doc(db, 'users', uid), {
      blockedUids: sanitized,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function submitReport(input: {
  reporterUid: string;
  reporterName: string;
  targetType: ReportTargetType;
  targetId: string;
  targetUid: string;
  contextId: string;
  reason: string;
  details: string;
  excerpt?: string;
}): Promise<void> {
  const cleanTargetId = clampText(input.targetId, 128);
  const cleanTargetUid = clampText(input.targetUid || '', 128);
  const cleanContextId = clampText(input.contextId || '', 128);
  if (
    (input.targetType === 'message' || input.targetType === 'comment') &&
    (!cleanContextId || !ID_PATTERN.test(cleanContextId))
  ) {
    throw new Error('Contexto inválido para registrar esta denúncia.');
  }
  const reportId = `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `reports/${reportId}`;
  try {
    await setDoc(doc(db, 'reports', reportId), {
      id: reportId,
      reporterUid: input.reporterUid,
      reporterName: clampText(input.reporterName || 'Usuário', 40),
      targetType: input.targetType,
      targetId: cleanTargetId,
      targetUid: cleanTargetUid,
      contextId: cleanContextId,
      reason: clampText(input.reason, 80),
      details: clampText(input.details || '', 300),
      ...(input.excerpt ? { excerpt: clampText(input.excerpt, 500) } : {}),
      status: 'open' satisfies ReportStatus,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchReportsAdmin(): Promise<ModerationReport[]> {
  const path = 'reports';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ModerationReport);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function updateReportStatus(reportId: string, status: ReportStatus): Promise<void> {
  const path = `reports/${reportId}`;
  try {
    await updateDoc(doc(db, 'reports', reportId), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteReport(reportId: string): Promise<void> {
  const path = `reports/${reportId}`;
  try {
    await deleteDoc(doc(db, 'reports', reportId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteUserAccountData(firebaseUser: User): Promise<void> {
  const uid = firebaseUser.uid;
  try {
    // 1. Delete user watch history and watched subcollections
    const [histSnap, watchedSnap] = await Promise.all([
      getDocs(collection(db, 'users', uid, 'history')),
      getDocs(collection(db, 'users', uid, 'watched')),
    ]);
    if (!histSnap.empty) {
      const batch = writeBatch(db);
      histSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    if (!watchedSnap.empty) {
      const batch = writeBatch(db);
      watchedSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }

    // 2. Delete friendships involving this user
    try {
      const fSnap = await getDocs(
        query(collection(db, 'friendships'), where('users', 'array-contains', uid), limit(60))
      );
      if (!fSnap.empty) {
        const fBatch = writeBatch(db);
        fSnap.docs.forEach((d) => fBatch.delete(d.ref));
        await fBatch.commit();
      }
    } catch {
      // Non-blocking cleanup if no friendships exist
    }

    // 3. Delete public rankings, public profile, and private user document
    const mainBatch = writeBatch(db);
    mainBatch.delete(doc(db, 'monthlyRankings', currentMonthKey(), 'entries', uid));
    mainBatch.delete(doc(db, 'watchedRankings', uid));
    mainBatch.delete(doc(db, 'publicProfiles', uid));
    mainBatch.delete(doc(db, 'users', uid, 'rewards', 'summary'));
    mainBatch.delete(doc(db, 'users', uid));
    await mainBatch.commit();

    // 4. Delete Firebase Auth account
    await deleteUser(firebaseUser);
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/requires-recent-login') {
      throw new Error('REAUTH_REQUIRED');
    }
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}

// ------------------------------------------------------------------
// Local-only unread chat indicators (zero extra Firestore reads)
// ------------------------------------------------------------------
const CHAT_READ_KEY = 'anistream_chat_read_ms_v1';

export function getChatReadMap(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(CHAT_READ_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function markChatRead(friendshipId: string, timestampMs = Date.now()): void {
  try {
    const map = getChatReadMap();
    map[friendshipId] = timestampMs;
    window.localStorage.setItem(CHAT_READ_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function isFriendshipUnread(f: Friendship, myUid: string, readMap: Record<string, number>): boolean {
  if (f.status !== 'accepted' || !f.lastMessageText || f.lastMessageSenderUid === myUid) return false;
  const updatedMs = f.updatedAt?.toMillis?.() ?? 0;
  return updatedMs > (readMap[f.id] || 0);
}
