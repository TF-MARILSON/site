import { useState } from 'react';
import { reauthenticateWithPopup } from 'firebase/auth';
import { AlertCircle, CalendarCheck, Copy, Eye, EyeOff, LogOut, Palette, Pencil, Search, Shield, Trash2, Trophy, Tv, Upload, X } from 'lucide-react';
import {
  AD_DAILY_LIMIT,
  AD_REWARD_POINTS,
  AVATAR_COLORS,
  getShopItem,
  STREAK_REWARDS,
} from '../data/shopItems';
import { auth, googleProvider } from '../lib/firebase';
import {
  claimDailyCheckin,
  deleteUserAccountData,
  getAdRewardsToday,
  setRankingPrivacy,
  syncPublicProfile,
  updateUserProfile,
} from '../lib/firestoreService';
import { currentMonthKey, formatTime, todayKey } from '../lib/validators';
import type { Anime, UserAccount, WatchHistoryEntry } from '../types/anistream';
import { AnimeCard } from './AnimeCard';
import { AvatarView } from './AvatarView';
import { BannerArtwork } from './BannerArtwork';
import { PWAInstallButton } from './PWAInstallButton';
import { RewardAdModal } from './RewardAdModal';
import { ThemePickerPanel } from './ThemeModal';
import { useToast } from './ToastProvider';

interface ProfileViewProps {
  account: UserAccount | null;
  isAdmin: boolean;
  isUploader: boolean;
  isModerator?: boolean;
  animes: Anime[];
  history: WatchHistoryEntry[];
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenAnime: (anime: Anime) => void;
  onOpenAdmin: () => void;
  onOpenShop: () => void;
  onOpenUserSearch: () => void;
  onAccountUpdated: (account: UserAccount) => void;
}

function formatCheckinError(err: unknown): string {
  const raw = err instanceof Error ? err.message : '';
  if (!raw) return 'Não foi possível fazer check-in agora.';
  if (raw.startsWith('CHECKIN_DENIED|')) {
    const [, diag = '', detail = ''] = raw.split('|');
    return `O servidor recusou o check-in (${detail || 'permissão negada'}). Detalhe: ${diag}`;
  }
  try {
    const parsed = JSON.parse(raw) as {
      error?: string;
      authInfo?: { emailVerified?: boolean | null };
    };
    if (parsed && typeof parsed === 'object' && typeof parsed.error === 'string') {
      if (parsed.authInfo?.emailVerified === false) {
        return 'Seu e-mail precisa estar verificado para fazer check-in.';
      }
      if (parsed.error.toLowerCase().includes('permission')) {
        return 'O servidor recusou o check-in agora (permissão negada). Recarregue a página e tente novamente.';
      }
      if (parsed.error.toLowerCase().includes('quota')) {
        return 'Limite diário gratuito do banco de dados atingido. Tente novamente amanhã.';
      }
      return `Não foi possível fazer check-in: ${parsed.error}`;
    }
  } catch {
    // Plain user-facing error message
  }
  return raw;
}

export function ProfileView({
  account,
  isAdmin,
  isUploader,
  isModerator = false,
  animes,
  history,
  onSignIn,
  onSignOut,
  onOpenAnime,
  onOpenAdmin,
  onOpenShop,
  onOpenUserSearch,
  onAccountUpdated,
}: ProfileViewProps) {
  const { notify } = useToast();
  const [editing, setEditing] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkinError, setCheckinError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [showAdModal, setShowAdModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [updatingPrivacy, setUpdatingPrivacy] = useState(false);

  const [draftName, setDraftName] = useState(account?.displayName || '');
  const [draftBio, setDraftBio] = useState(account?.bio || '');
  const [draftColor, setDraftColor] = useState(account?.color || AVATAR_COLORS[0]);
  const [draftAvatar, setDraftAvatar] = useState(account?.avatarUrl || '');

  if (!account) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center space-y-5 animate-fade-in">
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
          Sua conta TFanimes
        </h1>
        <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
          Entre com sua conta Google para sincronizar favoritos, histórico de reprodução, check-in diário, pontos e itens da loja em qualquer dispositivo.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="px-6 py-3 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-semibold transition-colors"
        >
          Entrar com Google
        </button>

        <div className="mt-10 text-left rounded-2xl bg-surface border border-white/[0.08] p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-accent/15 text-accent-soft flex items-center justify-center shrink-0">
              <Palette className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-white">Tema e Cores</h2>
              <p className="text-xs text-slate-400">
                Personalize as cores do TFanimes neste navegador
              </p>
            </div>
          </div>
          <ThemePickerPanel
            compact
            onThemeApplied={(name) => notify(`Tema alterado para ${name}`, 'success')}
          />
        </div>
      </div>
    );
  }

  const bannerItem = getShopItem(account.equippedBanner);
  const titleItem = getShopItem(account.equippedTitle);
  const today = todayKey();
  const checkedToday = account.lastCheckinDate === today;
  const nextDay = checkedToday ? account.streakCount : ((account.streakCount || 0) % 7) + 1;
  const nextReward = STREAK_REWARDS[Math.min(nextDay - 1, STREAK_REWARDS.length - 1)];
  const adsToday = getAdRewardsToday(account);
  const adsLimitReached = adsToday >= AD_DAILY_LIMIT;
  const thisMonthPts =
    account.monthlyPointsMonth === currentMonthKey() ? account.monthlyPoints || 0 : 0;
  const watchedAnimesTotal = account.watchedCount || 0;
  const hiddenFromRanking = Boolean(account.hideFromRanking);
  const anonymousInRanking = Boolean(account.anonymousInRanking);
  const privacyMode: 'visible' | 'anonymous' | 'hidden' = hiddenFromRanking
    ? 'hidden'
    : anonymousInRanking
    ? 'anonymous'
    : 'visible';

  const handleSetRankingPrivacy = async (nextMode: 'visible' | 'anonymous' | 'hidden') => {
    if (nextMode === privacyMode) return;
    setUpdatingPrivacy(true);
    try {
      const updated = await setRankingPrivacy(account, {
        hideFromRanking: nextMode === 'hidden',
        anonymousInRanking: nextMode === 'anonymous',
      });
      onAccountUpdated(updated);
      notify(
        nextMode === 'hidden'
          ? 'Seu perfil foi removido dos rankings públicos.'
          : nextMode === 'anonymous'
          ? 'Suas informações estão ocultas no ranking (você aparece como Usuário Anônimo).'
          : 'Seu perfil voltou a aparecer normalmente nos rankings.',
        'info'
      );
    } catch {
      notify('Não foi possível atualizar sua privacidade no ranking.', 'error');
    } finally {
      setUpdatingPrivacy(false);
    }
  };

  const favAnimes = account.favorites
    .map((id) => animes.find((a) => a.id === id))
    .filter((a): a is Anime => Boolean(a));
  const watchLaterAnimes = account.watchLater
    .map((id) => animes.find((a) => a.id === id))
    .filter((a): a is Anime => Boolean(a));
  const watchedEntries = history
    .map((entry) => {
      const anime = animes.find((a) => a.id === entry.animeId);
      return anime ? { entry, anime } : null;
    })
    .filter((item): item is { entry: WatchHistoryEntry; anime: Anime } => Boolean(item));
  const watchedIds = new Set(history.map((h) => h.animeId));
  const watchedGenres = new Set(
    history.map((h) => animes.find((a) => a.id === h.animeId)?.genre).filter(Boolean)
  );
  const recommended = animes
    .filter((a) => watchedGenres.has(a.genre) && !watchedIds.has(a.id))
    .slice(0, 5);

  const openEdit = () => {
    setDraftName(account.displayName);
    setDraftBio(account.bio);
    setDraftColor(account.color);
    setDraftAvatar(account.avatarUrl);
    setEditing(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draftName.trim();
    if (!cleanName) return;
    setSavingProfile(true);
    try {
      await updateUserProfile(account.uid, {
        displayName: cleanName,
        bio: draftBio.trim(),
        color: draftColor,
        avatarUrl: draftAvatar.trim(),
      });
      const updatedAccount: UserAccount = {
        ...account,
        displayName: cleanName,
        bio: draftBio.trim(),
        color: draftColor,
        avatarUrl: draftAvatar.trim(),
      };
      void syncPublicProfile(updatedAccount).catch(() => {});
      onAccountUpdated(updatedAccount);
      setEditing(false);
      notify('Perfil atualizado.', 'success');
    } catch {
      notify('Erro ao salvar alterações do perfil.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCheckin = async () => {
    if (checkedToday) return;
    setCheckingIn(true);
    setCheckinError(null);
    try {
      const { account: updated, reward } = await claimDailyCheckin(account);
      onAccountUpdated(updated);
      notify(`Check-in Dia ${updated.streakCount}: +${reward} pontos adicionados.`, 'success');
    } catch (err) {
      const message = formatCheckinError(err);
      setCheckinError(message);
      notify(message, 'error');
    } finally {
      setCheckingIn(false);
    }
  };

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(account.publicCode);
      notify(`ID ${account.publicCode} copiado.`, 'success');
    } catch {
      notify(`Seu ID: ${account.publicCode}`, 'info');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-10 animate-fade-in">
      {/* Profile Header */}
      <div className="rounded-2xl overflow-hidden bg-surface border border-white/[0.08]">
        <div
          className={`relative z-0 h-32 sm:h-40 overflow-hidden ${
            bannerItem
              ? bannerItem.css
              : 'bg-gradient-to-r from-accent/25 via-elevated to-surface'
          }`}
        >
          <BannerArtwork bannerCss={bannerItem?.css} />
        </div>
        <div className="relative z-10 px-6 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div className="flex flex-col sm:flex-row sm:items-start gap-4 min-w-0">
            <div className="-mt-10 shrink-0 self-start">
              <AvatarView
                name={account.displayName}
                color={account.color}
                avatarUrl={account.avatarUrl}
                frameId={account.equippedFrame}
                sizeClass="w-20 h-20 rounded-full"
                textClass="text-3xl"
              />
            </div>
            <div className="pt-1 sm:pt-3 min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-extrabold text-white truncate">
                  {account.displayName}
                </h1>
                {titleItem && (
                  <span className={`title-badge ${titleItem.css}`}>
                    {titleItem.label || titleItem.name}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <button
                  type="button"
                  onClick={() => void copyId()}
                  className="inline-flex items-center gap-1 font-mono hover:text-white transition-colors"
                  title="Copiar seu ID"
                >
                  {account.publicCode}
                  <Copy className="w-3 h-3" />
                </button>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-amber-400 tabular-nums">{account.points} pts</span>
                {(isAdmin || isUploader || isModerator) && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#14b8a6] font-medium">
                      {isAdmin
                        ? 'Administrador'
                        : isUploader && isModerator
                        ? 'Uploader e Moderador'
                        : isModerator
                        ? 'Moderador'
                        : 'Uploader'}
                    </span>
                  </>
                )}
              </div>
              {account.bio && <p className="text-xs text-slate-300 max-w-lg">{account.bio}</p>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(isAdmin || isUploader || isModerator) && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#14b8a6]/15 border border-[#14b8a6]/35 text-teal-200 hover:bg-[#14b8a6]/25 text-xs font-semibold transition-colors"
              >
                {isAdmin || isModerator ? <Shield className="w-3.5 h-3.5" /> : <Upload className="w-3.5 h-3.5" />}
                {isAdmin ? 'Painel ADM' : isModerator && !isUploader ? 'Moderação' : 'Gerenciar Animes'}
              </button>
            )}
            <button
              type="button"
              onClick={onOpenUserSearch}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-medium text-slate-100 transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
              Buscar perfil
            </button>
            <button
              type="button"
              onClick={openEdit}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-medium text-slate-100 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              Editar perfil
            </button>
            <PWAInstallButton />
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/[0.04] hover:bg-rose-500/15 border border-white/[0.08] hover:border-rose-500/30 text-xs font-medium text-slate-300 hover:text-rose-200 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sair
            </button>
          </div>
        </div>
      </div>

      {/* Daily Check-in + Rewarded Ads + Shop Shortcut */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-surface border border-white/[0.08] p-5 flex flex-col justify-center gap-3">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <h2 className="text-sm font-semibold text-white">Check-in diário</h2>
              <p className="text-xs text-slate-400 tabular-nums">
                Sequência: {account.streakCount || 0} dia(s) · +{nextReward} pts
              </p>
            </div>
            <button
              type="button"
              disabled={checkedToday || checkingIn}
              onClick={() => void handleCheckin()}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                checkedToday
                  ? 'bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 cursor-default'
                  : 'bg-accent hover:bg-accent-hover text-white'
              }`}
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              {checkedToday ? 'Resgatado' : `+${nextReward} pts`}
            </button>
          </div>
          {checkinError && (
            <div className="flex flex-col gap-2 rounded-lg bg-rose-500/10 border border-rose-500/25 px-3 py-2 text-[11px] text-rose-200 break-words select-text">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                <span className="min-w-0 flex-1">{checkinError}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(checkinError).then(
                    () => notify('Detalhe do erro copiado.', 'success'),
                    () => notify('Selecione e copie o texto acima.', 'info')
                  );
                }}
                className="self-start inline-flex items-center gap-1 px-2 py-1 rounded bg-white/[0.08] hover:bg-white/[0.14] text-[10px] font-semibold text-white transition-colors"
              >
                <Copy className="w-3 h-3" />
                Copiar detalhe
              </button>
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-surface border border-white/[0.08] p-5 flex items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <h2 className="text-sm font-semibold text-white">Anúncios premiados</h2>
            <p className="text-xs text-slate-400 tabular-nums">
              {adsToday}/{AD_DAILY_LIMIT} hoje · +{AD_REWARD_POINTS} pts cada
            </p>
          </div>
          <button
            type="button"
            disabled={adsLimitReached}
            onClick={() => setShowAdModal(true)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              adsLimitReached
                ? 'bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 cursor-default'
                : 'bg-amber-500 hover:bg-amber-400 text-[#090b10]'
            }`}
          >
            <Tv className="w-3.5 h-3.5" />
            {adsLimitReached ? 'Concluído' : 'Ver anúncio'}
          </button>
        </div>

        <div className="rounded-2xl bg-surface border border-white/[0.08] p-5 flex items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <h2 className="text-sm font-semibold text-white">Loja de personalização</h2>
            <p className="text-xs text-slate-400 tabular-nums">
              {account.ownedItems.length} item(ns) desbloqueado(s)
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenShop}
            className="px-3.5 py-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            Abrir loja
          </button>
        </div>
      </div>

      {/* Rankings Progress & Privacy */}
      <div className="rounded-2xl bg-surface border border-white/[0.08] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-white">
            <Trophy className="w-4 h-4 text-amber-400" />
            Rankings e Privacidade
          </h2>
          <p className="text-xs text-slate-400 tabular-nums">
            Pontos ganhos neste mês: <strong className="text-amber-300">{thisMonthPts} pts</strong>
            <span aria-hidden="true" className="mx-2">·</span>
            Animes vistos (20 min+): <strong className="text-teal-300">{watchedAnimesTotal}</strong>
          </p>
          <p className="text-[11px] text-slate-500">
            {privacyMode === 'hidden'
              ? 'Seu perfil não aparece nas listas públicas de ranking.'
              : privacyMode === 'anonymous'
              ? 'Você mantém sua posição e pontuação no ranking, mas aparece como "Usuário Anônimo" (sem foto, nome, ID, moldura ou título).'
              : 'Seu perfil aparece nos rankings usando apenas pontos ganhos no mês e animes com 20 min+ (seu saldo total continua privado).'}
          </p>
        </div>
        <div
          role="group"
          aria-label="Visibilidade nos rankings"
          className="flex items-center gap-1 p-1 rounded-xl bg-canvas border border-white/[0.08] shrink-0 self-start lg:self-center"
        >
          <button
            type="button"
            disabled={updatingPrivacy}
            onClick={() => void handleSetRankingPrivacy('visible')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
              privacyMode === 'visible'
                ? 'bg-emerald-500/20 text-emerald-200'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Visível
          </button>
          <button
            type="button"
            disabled={updatingPrivacy}
            onClick={() => void handleSetRankingPrivacy('anonymous')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
              privacyMode === 'anonymous'
                ? 'bg-accent/25 text-accent-light'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <EyeOff className="w-3.5 h-3.5" />
            Anônimo
          </button>
          <button
            type="button"
            disabled={updatingPrivacy}
            onClick={() => void handleSetRankingPrivacy('hidden')}
            className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
              privacyMode === 'hidden'
                ? 'bg-white/[0.12] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Sair
          </button>
        </div>
      </div>

      {/* Theme Color Switcher */}
      <section className="rounded-2xl bg-surface border border-white/[0.08] p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-accent/15 text-accent-soft flex items-center justify-center shrink-0">
            <Palette className="w-4 h-4" />
          </span>
          <div>
            <h2 className="font-display text-base font-bold text-white">Tema e Cores</h2>
            <p className="text-xs text-slate-400">
              Escolha um visual pronto ou defina sua cor personalizada (salvo neste navegador)
            </p>
          </div>
        </div>
        <ThemePickerPanel
          compact
          onThemeApplied={(name) => notify(`Tema alterado para ${name}`, 'success')}
        />
      </section>

      {/* Favorites */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-xl font-bold text-white">Favoritos</h2>
          <span className="text-xs text-slate-400 tabular-nums">{favAnimes.length} título(s)</span>
        </div>
        {favAnimes.length === 0 ? (
          <p className="text-sm text-slate-500">Você ainda não favoritou nenhum anime.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-6">
            {favAnimes.map((a) => (
              <AnimeCard key={a.id} anime={a} isFavorite onOpen={onOpenAnime} />
            ))}
          </div>
        )}
      </section>

      {/* Watch Later */}
      <section className="space-y-4 border-t border-white/[0.06] pt-8">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-xl font-bold text-white">Assistir depois</h2>
          <span className="text-xs text-slate-400 tabular-nums">
            {watchLaterAnimes.length} título(s)
          </span>
        </div>
        {watchLaterAnimes.length === 0 ? (
          <p className="text-sm text-slate-500">Sua lista para assistir depois está vazia.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-6">
            {watchLaterAnimes.map((a) => (
              <AnimeCard
                key={a.id}
                anime={a}
                isFavorite={account.favorites.includes(a.id)}
                onOpen={onOpenAnime}
              />
            ))}
          </div>
        )}
      </section>

      {/* Watched */}
      <section className="space-y-4 border-t border-white/[0.06] pt-8">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-xl font-bold text-white">Vistos</h2>
          <span className="text-xs text-slate-400 tabular-nums">
            {watchedEntries.length} título(s)
          </span>
        </div>
        {watchedEntries.length === 0 ? (
          <p className="text-sm text-slate-500">Você ainda não assistiu a nenhum anime.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-6">
            {watchedEntries.map(({ entry, anime }) => {
              const pct =
                entry.durationSeconds > 0
                  ? Math.min(100, Math.round((entry.progressSeconds / entry.durationSeconds) * 100))
                  : 0;
              return (
                <div key={anime.id} className="space-y-1.5">
                  <AnimeCard
                    anime={anime}
                    isFavorite={account.favorites.includes(anime.id)}
                    onOpen={onOpenAnime}
                  />
                  <div className="space-y-1 px-0.5">
                    <p className="text-[11px] text-slate-400 truncate tabular-nums">
                      Ep. {entry.episodeNumber}
                      {entry.progressSeconds > 0 ? ` · ${formatTime(entry.progressSeconds)}` : ''}
                    </p>
                    {pct > 0 && (
                      <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full bg-[#14b8a6]" style={{ width: `${Math.max(pct, 6)}%` }} />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recommended */}
      {recommended.length > 0 && (
        <section className="space-y-4 border-t border-white/[0.06] pt-8">
          <h2 className="font-display text-xl font-bold text-white">Recomendados para você</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-6">
            {recommended.map((a) => (
              <AnimeCard
                key={a.id}
                anime={a}
                isFavorite={account.favorites.includes(a.id)}
                onOpen={onOpenAnime}
              />
            ))}
          </div>
        </section>
      )}

      {/* Edit Profile Modal */}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Editar perfil"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="w-full max-w-md bg-surface border border-white/[0.08] rounded-2xl p-6 space-y-4 animate-fade-in"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">Editar perfil</h3>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="p-1.5 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Nome de exibição</span>
              <input
                type="text"
                required
                maxLength={40}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="w-full rounded-lg bg-canvas border border-white/[0.08] px-3 py-2 text-sm text-white focus:outline-none focus:border-accent"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Bio</span>
              <input
                type="text"
                maxLength={140}
                value={draftBio}
                onChange={(e) => setDraftBio(e.target.value)}
                placeholder="Uma frase sobre seus animes favoritos"
                className="w-full rounded-lg bg-canvas border border-white/[0.08] px-3 py-2 text-sm text-white focus:outline-none focus:border-accent"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">URL da foto de avatar</span>
              <input
                type="url"
                maxLength={600}
                value={draftAvatar}
                onChange={(e) => setDraftAvatar(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-lg bg-canvas border border-white/[0.08] px-3 py-2 text-sm text-white focus:outline-none focus:border-accent"
              />
            </label>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Cor de destaque</span>
              <div className="flex flex-wrap gap-2">
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setDraftColor(c)}
                    className={`w-7 h-7 rounded-full border-2 transition-transform ${
                      draftColor === c ? 'border-white scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={`Cor ${c}`}
                  />
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-4 py-2 rounded-lg bg-white/[0.06] text-xs font-medium text-slate-200 hover:bg-white/[0.12]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-50 text-xs font-semibold text-white"
              >
                {savingProfile ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Privacy & LGPD Account Deletion */}
      <section className="border-t border-white/[0.06] pt-8">
        <div className="rounded-2xl bg-surface border border-rose-500/20 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <h2 className="text-sm font-semibold text-white">Privacidade e Exclusão de Conta (LGPD)</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Você pode excluir permanentemente sua conta, perfil público, histórico, pontos, amizades e itens da loja a qualquer momento. Esta ação não pode ser desfeita.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDeleteText('');
              setShowDeleteConfirm(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Excluir conta
          </button>
        </div>
      </section>

      {showDeleteConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar exclusão da conta"
          onClick={() => !deletingAccount && setShowDeleteConfirm(false)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-surface border border-rose-500/30 p-6 space-y-4 shadow-2xl animate-fade-in"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-white">Excluir conta permanentemente</h3>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setShowDeleteConfirm(false)}
                className="p-1.5 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Todos os seus dados (perfil público, histórico, pontos, favoritos, itens e amizades) serão apagados definitivamente. Digite{' '}
              <span className="font-mono font-bold text-rose-300">EXCLUIR</span> para confirmar.
            </p>
            <input
              type="text"
              value={deleteText}
              onChange={(e) => setDeleteText(e.target.value)}
              placeholder="EXCLUIR"
              className="w-full rounded-lg bg-canvas border border-white/[0.1] px-3 py-2 text-sm text-white font-mono uppercase focus:outline-none focus:border-rose-500"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setShowDeleteConfirm(false)}
                className="px-4 py-2 rounded-lg bg-white/[0.06] text-xs font-medium text-slate-200 hover:bg-white/[0.12]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingAccount || deleteText.trim().toUpperCase() !== 'EXCLUIR'}
                onClick={async () => {
                  const currentUser = auth.currentUser;
                  if (!currentUser) return;
                  setDeletingAccount(true);
                  try {
                    await deleteUserAccountData(currentUser);
                    setShowDeleteConfirm(false);
                    notify('Sua conta e seus dados foram excluídos permanentemente.', 'info');
                  } catch (err) {
                    if (err instanceof Error && err.message === 'REAUTH_REQUIRED') {
                      try {
                        await reauthenticateWithPopup(currentUser, googleProvider);
                        await deleteUserAccountData(currentUser);
                        setShowDeleteConfirm(false);
                        notify('Sua conta e seus dados foram excluídos permanentemente.', 'info');
                      } catch {
                        notify('Confirme seu login Google para concluir a exclusão da conta.', 'error');
                      }
                    } else {
                      notify('Não foi possível excluir a conta agora. Tente novamente.', 'error');
                    }
                  } finally {
                    setDeletingAccount(false);
                  }
                }}
                className="px-5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-45 text-xs font-semibold text-white transition-colors"
              >
                {deletingAccount ? 'Excluindo...' : 'Confirmar exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showAdModal && (
        <RewardAdModal
          account={account}
          onClose={() => setShowAdModal(false)}
          onAccountUpdated={onAccountUpdated}
        />
      )}
    </div>
  );
}
