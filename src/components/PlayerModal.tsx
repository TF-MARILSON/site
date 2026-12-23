import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Bookmark,
  ExternalLink,
  Flag,
  Heart,
  Play,
  RotateCcw,
  RotateCw,
  Send,
  Share2,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { getShopItem } from '../data/shopItems';
import {
  addComment,
  claimWatchTimeReward,
  deleteAnimeRating,
  deleteComment,
  fetchComments,
  fetchEpisodes,
  fetchPublicProfileByUid,
  fetchRatings,
  getFriendshipId,
  incrementAnimeView,
  markAnimeAsWatched,
  MIN_WATCHED_SECONDS,
  saveWatchHistory,
  setAnimeRating,
} from '../lib/firestoreService';
import { idbGetVideo } from '../lib/idb';
import { formatBytes, formatTime, formatTimestampDate, isDirectVideoUrl, isIdbUrl, isValidMediaUrl } from '../lib/validators';
import type { Anime, Comment, Episode, EpisodeAudio, Friendship, PublicProfile, Rating, UserAccount, WatchHistoryEntry } from '../types/anistream';
import { AvatarView } from './AvatarView';
import { PublicProfileModal } from './PublicProfileModal';
import { RecommendAnimeModal } from './RecommendAnimeModal';
import { ReportModal } from './ReportModal';
import { useToast } from './ToastProvider';

const countedViewsSession = new Set<string>();

interface PlayerModalProps {
  anime: Anime;
  account: UserAccount | null;
  isAdmin: boolean;
  isModerator?: boolean;
  initialHistory?: WatchHistoryEntry | null;
  initialEpisodeNumber?: number | null;
  friendships?: Friendship[];
  friendProfiles?: Record<string, PublicProfile>;
  onClose: () => void;
  onSignIn: () => void;
  onToggleFavorite: (animeId: string) => void;
  onToggleWatchLater: (animeId: string) => void;
  onHistoryUpdated: (entry: WatchHistoryEntry) => void;
  onAccountUpdated: (account: UserAccount) => void;
  onViewCounted?: (animeId: string, nextViews: number) => void;
  onSendRequest?: (recipientUid: string) => Promise<void>;
  onAcceptRequest?: (friendshipId: string) => Promise<void>;
  onRemoveFriendship?: (friendshipId: string) => Promise<void>;
  onToggleBlock?: (targetUid: string) => Promise<void>;
  onOpenChat?: (friendshipId: string) => void;
  onGoToFriends?: () => void;
}

export function PlayerModal({
  anime,
  account,
  isAdmin,
  isModerator = false,
  initialHistory,
  initialEpisodeNumber = null,
  friendships = [],
  friendProfiles = {},
  onClose,
  onSignIn,
  onToggleFavorite,
  onToggleWatchLater,
  onHistoryUpdated,
  onAccountUpdated,
  onViewCounted,
  onSendRequest,
  onAcceptRequest,
  onRemoveFriendship,
  onToggleBlock,
  onOpenChat,
  onGoToFriends,
}: PlayerModalProps) {
  const { notify } = useToast();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const lastSavedSecRef = useRef<number>(0);
  const watchSecondsRef = useRef<number>(0);
  const animeWatchedSecondsRef = useRef<number>(Math.max(0, Math.floor(initialHistory?.watchedSeconds || 0)));
  const watchedAttemptedRef = useRef<boolean>(false);
  const accountRef = useRef<UserAccount | null>(account);
  accountRef.current = account;

  const [allEpisodes, setAllEpisodes] = useState<Episode[]>([]);
  const [selectedAudio, setSelectedAudio] = useState<EpisodeAudio>(
    anime.type === 'Dublado' ? 'Dublado' : 'Legendado'
  );
  const [loadingEpisodes, setLoadingEpisodes] = useState(true);
  const [activeEpIdx, setActiveEpIdx] = useState(0);
  const [videoSrc, setVideoSrc] = useState<string>('');
  const [isEmbed, setIsEmbed] = useState(false);
  const [playerNotice, setPlayerNotice] = useState('');
  const [autoNextSeconds, setAutoNextSeconds] = useState<number | null>(null);

  const [comments, setComments] = useState<Comment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [commentSpoiler, setCommentSpoiler] = useState(false);
  const [submittingComment, setSubmittingComment] = useState(false);

  const [ratings, setRatings] = useState<Rating[]>([]);
  const [showRatingsMod, setShowRatingsMod] = useState(false);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Set<string>>(new Set());
  const [selectedProfile, setSelectedProfile] = useState<PublicProfile | null>(null);
  const [reportingComment, setReportingComment] = useState<Comment | null>(null);
  const [recommendOpen, setRecommendOpen] = useState(false);
  const canModerate = isAdmin || isModerator;

  const legEpisodes = allEpisodes.filter((e) => e.audio !== 'Dublado');
  const dubEpisodes = allEpisodes.filter((e) => e.audio === 'Dublado');
  const hasDualTracks = legEpisodes.length > 0 && dubEpisodes.length > 0;
  const episodes = hasDualTracks
    ? selectedAudio === 'Dublado'
      ? dubEpisodes
      : legEpisodes
    : allEpisodes;

  const handleOpenCommentAuthor = async (uid: string) => {
    try {
      const profile = await fetchPublicProfileByUid(uid);
      if (profile) {
        setSelectedProfile(profile);
      } else {
        notify('Perfil público ainda não disponível para este usuário.', 'info');
      }
    } catch {
      notify('Não foi possível abrir o perfil agora.', 'error');
    }
  };

  const isFavorite = Boolean(account?.favorites.includes(anime.id));
  const isWatchLater = Boolean(account?.watchLater.includes(anime.id));
  const activeEpisode = episodes[activeEpIdx] || null;

  const avgRating =
    ratings.length > 0
      ? (ratings.reduce((sum, r) => sum + r.value, 0) / ratings.length).toFixed(1)
      : null;
  const myRating = account ? ratings.find((r) => r.userId === account.uid)?.value || 0 : 0;

  // Lock body scroll and listen for Escape
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [onClose]);

  // Load episodes, comments, ratings
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoadingEpisodes(true);
      try {
        const [eps, cmts, rts] = await Promise.all([
          fetchEpisodes(anime.id),
          fetchComments(anime.id),
          fetchRatings(anime.id),
        ]);
        if (!cancelled) {
          setAllEpisodes(eps);
          setComments(cmts);
          setRatings(rts);
          const legList = eps.filter((e) => e.audio !== 'Dublado');
          const dubList = eps.filter((e) => e.audio === 'Dublado');
          const dual = legList.length > 0 && dubList.length > 0;
          const savedEp = initialHistory
            ? eps.find((e) => e.id === initialHistory.episodeId)
            : null;
          const initialAudio: EpisodeAudio = dual
            ? savedEp?.audio === 'Dublado' && initialEpisodeNumber == null
              ? 'Dublado'
              : 'Legendado'
            : dubList.length > 0 && legList.length === 0
            ? 'Dublado'
            : anime.type === 'Dublado'
            ? 'Dublado'
            : 'Legendado';
          setSelectedAudio(initialAudio);

          const activeList = dual
            ? initialAudio === 'Dublado'
              ? dubList
              : legList
            : eps;
          const requestedIdx =
            initialEpisodeNumber != null
              ? activeList.findIndex((e) => e.number === initialEpisodeNumber)
              : -1;
          const savedIdx = initialHistory
            ? activeList.findIndex((e) => e.id === initialHistory.episodeId)
            : -1;
          setActiveEpIdx(requestedIdx >= 0 ? requestedIdx : savedIdx >= 0 ? savedIdx : 0);
        }
      } catch {
        if (!cancelled) notify('Erro ao carregar episódios deste anime.', 'error');
      } finally {
        if (!cancelled) setLoadingEpisodes(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [anime.id, initialEpisodeNumber, initialHistory, notify]);

  // Increment real public view count once per session for signed-in verified users
  useEffect(() => {
    if (!account?.uid || countedViewsSession.has(anime.id)) return;
    countedViewsSession.add(anime.id);
    let cancelled = false;
    void incrementAnimeView(anime.id)
      .then((nextViews) => {
        if (!cancelled && typeof nextViews === 'number') {
          onViewCounted?.(anime.id, nextViews);
        }
      })
      .catch(() => {
        // Non-blocking view counter update
      });
    return () => {
      cancelled = true;
    };
  }, [anime.id, account?.uid, onViewCounted]);

  // Resolve active episode source
  useEffect(() => {
    let cancelled = false;
    async function resolveSource() {
      setAutoNextSeconds(null);
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      if (!activeEpisode) {
        setVideoSrc('');
        setIsEmbed(false);
        setPlayerNotice('');
        return;
      }

      if (isIdbUrl(activeEpisode.url)) {
        try {
          const rec = await idbGetVideo(activeEpisode.url.replace('idb://', ''));
          if (cancelled) return;
          if (!rec || !rec.blob) {
            setVideoSrc('');
            setIsEmbed(false);
            setPlayerNotice('Vídeo local não encontrado neste navegador.');
          } else {
            const url = URL.createObjectURL(rec.blob);
            objectUrlRef.current = url;
            setVideoSrc(url);
            setIsEmbed(false);
            setPlayerNotice(`Reproduzindo arquivo local (${formatBytes(rec.size)}).`);
          }
        } catch {
          if (!cancelled) {
            setVideoSrc('');
            setPlayerNotice('Falha ao abrir vídeo armazenado localmente.');
          }
        }
      } else if (isDirectVideoUrl(activeEpisode.url)) {
        setVideoSrc(activeEpisode.url);
        setIsEmbed(false);
        setPlayerNotice('');
      } else if (isValidMediaUrl(activeEpisode.url)) {
        setVideoSrc(activeEpisode.url);
        setIsEmbed(true);
        setPlayerNotice('Caso o player externo bloqueie incorporação, use "Abrir em nova aba".');
      } else {
        setVideoSrc('');
        setIsEmbed(false);
        setPlayerNotice('URL do episódio inválida.');
      }
    }
    void resolveSource();
    return () => {
      cancelled = true;
    };
  }, [activeEpisode]);

  // Attach hls.js for .m3u8 streams on browsers without native HLS (Chrome/Firefox/Edge)
  useEffect(() => {
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    const video = videoRef.current;
    if (!video || !videoSrc || isEmbed) return;

    const isHls = /\.m3u8(\?.*)?$/i.test(videoSrc);
    if (!isHls) return;

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = videoSrc;
      return;
    }

    if (Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true });
      hlsRef.current = hls;
      hls.loadSource(videoSrc);
      hls.attachMedia(video);
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          setPlayerNotice('Erro ao reproduzir este stream HLS (.m3u8). Tente abrir em nova aba.');
          hls.destroy();
          hlsRef.current = null;
        }
      });
      return () => {
        hls.destroy();
        hlsRef.current = null;
      };
    }

    setPlayerNotice('Seu navegador não suporta reprodução HLS (.m3u8).');
  }, [videoSrc, isEmbed]);

  const handleCopyAnimeLink = async () => {
    const epQuery = activeEpisode ? `?ep=${activeEpisode.number}` : '';
    const shareUrl = `${window.location.origin}/anime/${encodeURIComponent(anime.id)}${epQuery}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      notify('Link do anime copiado.', 'success');
    } catch {
      notify(shareUrl, 'info');
    }
  };

  // Auto-next countdown
  useEffect(() => {
    if (autoNextSeconds === null) return;
    if (autoNextSeconds <= 0) {
      setAutoNextSeconds(null);
      if (activeEpIdx + 1 < episodes.length) {
        setActiveEpIdx((i) => i + 1);
      }
      return;
    }
    const timer = window.setTimeout(() => {
      setAutoNextSeconds((s) => (s !== null ? s - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [autoNextSeconds, activeEpIdx, episodes.length]);

  const persistProgress = async (force = false) => {
    if (!account || !activeEpisode) return;
    const video = videoRef.current;
    const currentSec = video && !isEmbed ? Math.floor(video.currentTime || 0) : 0;
    const durationSec = video && !isEmbed && isFinite(video.duration) ? Math.floor(video.duration) : 0;
    if (!force && Math.abs(currentSec - lastSavedSecRef.current) < 15) return;
    lastSavedSecRef.current = currentSec;

    const entry: Omit<WatchHistoryEntry, 'updatedAt'> = {
      animeId: anime.id,
      animeTitle: anime.title,
      coverUrl: anime.coverUrl,
      episodeId: activeEpisode.id,
      episodeTitle: activeEpisode.title,
      episodeNumber: activeEpisode.number,
      progressSeconds: currentSec,
      durationSeconds: durationSec,
      watchedSeconds: animeWatchedSecondsRef.current,
    };
    try {
      await saveWatchHistory(account.uid, entry);
      onHistoryUpdated({ ...entry, updatedAt: null });
    } catch {
      // Silent progress sync error to avoid disrupting playback
    }
  };

  // Reward & ranking tracker (+10 pts every 15 min, +1 watched anime at >=20 min)
  useEffect(() => {
    if (!account?.uid || isEmbed) return;
    watchedAttemptedRef.current = false;
    const interval = window.setInterval(() => {
      const video = videoRef.current;
      const currentAccount = accountRef.current;
      if (!video || !currentAccount || video.paused || video.ended) return;

      watchSecondsRef.current += 1;
      animeWatchedSecondsRef.current += 1;

      if (watchSecondsRef.current >= 900) {
        watchSecondsRef.current = 0;
        void claimWatchTimeReward(currentAccount)
          .then((updated) => {
            accountRef.current = updated;
            onAccountUpdated(updated);
            notify('Você ganhou +10 pontos por assistir 15 minutos.', 'success');
          })
          .catch(() => {
            // Server timestamp cooldown guard prevents duplicate rewards
          });
      }

      if (
        !watchedAttemptedRef.current &&
        animeWatchedSecondsRef.current >= MIN_WATCHED_SECONDS
      ) {
        watchedAttemptedRef.current = true;
        void markAnimeAsWatched(currentAccount, anime.id, animeWatchedSecondsRef.current)
          .then(({ account: updated, countedNow }) => {
            if (countedNow) {
              accountRef.current = updated;
              onAccountUpdated(updated);
              notify('Anime contabilizado no ranking (20 min assistidos).', 'success');
            }
          })
          .catch(() => {
            // Non-blocking ranking write error
          });
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [account?.uid, anime.id, isEmbed, notify, onAccountUpdated]);

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (
      video &&
      initialHistory &&
      activeEpisode &&
      initialHistory.episodeId === activeEpisode.id &&
      initialHistory.progressSeconds > 5
    ) {
      video.currentTime = initialHistory.progressSeconds;
      setPlayerNotice(`Retomando de ${formatTime(initialHistory.progressSeconds)}.`);
    }
  };

  const handleRate = async (value: number) => {
    if (!account) {
      notify('Entre na sua conta para avaliar este anime.', 'info');
      onSignIn();
      return;
    }
    try {
      await setAnimeRating(anime.id, account.uid, value);
      setRatings((prev) => {
        const filtered = prev.filter((r) => r.userId !== account.uid);
        return [...filtered, { animeId: anime.id, userId: account.uid, value, updatedAt: null }];
      });
      notify(`Avaliação salva: ${value} estrela(s).`, 'success');
    } catch {
      notify('Não foi possível salvar sua avaliação.', 'error');
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) {
      notify('Entre na sua conta para comentar.', 'info');
      onSignIn();
      return;
    }
    const text = commentText.trim();
    if (!text) return;

    setSubmittingComment(true);
    try {
      const equippedTitle = getShopItem(account.equippedTitle);
      const created = await addComment(
        anime.id,
        account,
        text,
        commentSpoiler,
        equippedTitle?.label || '',
        equippedTitle?.css || ''
      );
      setComments((prev) => [created, ...prev]);
      setCommentText('');
      setCommentSpoiler(false);
      notify('Comentário publicado.', 'success');
    } catch {
      notify('Não foi possível enviar seu comentário.', 'error');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await deleteComment(anime.id, commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      notify('Comentário removido.', 'info');
    } catch {
      notify('Falha ao remover comentário.', 'error');
    }
  };

  const handleDeleteRating = async (userId: string) => {
    try {
      await deleteAnimeRating(anime.id, userId);
      setRatings((prev) => prev.filter((r) => r.userId !== userId));
      notify('Avaliação removida.', 'info');
    } catch {
      notify('Falha ao remover avaliação.', 'error');
    }
  };

  const seekBy = (delta: number) => {
    const video = videoRef.current;
    if (!video || isEmbed) return;
    const maxDur = isFinite(video.duration) ? video.duration : Infinity;
    video.currentTime = Math.max(0, Math.min(maxDur, (video.currentTime || 0) + delta));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Player de ${anime.title}`}
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm overflow-y-auto p-3 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          void persistProgress(true);
          onClose();
        }
      }}
    >
      <div className="max-w-6xl mx-auto bg-surface border border-white/[0.08] rounded-2xl overflow-hidden shadow-2xl my-auto animate-fade-in">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/[0.08]">
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-xl font-bold text-white truncate">
              {anime.title}
            </h2>
            <p className="text-xs text-slate-400 truncate mt-0.5 tabular-nums">
              {activeEpisode
                ? `Episódio ${activeEpisode.number} · ${activeEpisode.title}${
                    hasDualTracks ? ` · ${selectedAudio}` : ''
                  }`
                : `${anime.genre} · ${anime.type} · ${anime.year}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void persistProgress(true);
              onClose();
            }}
            aria-label="Fechar player"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3">
          {/* Left: Video + Details + Community */}
          <div className="lg:col-span-2 p-4 sm:p-6 space-y-5">
            <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-black border border-white/[0.08] flex items-center justify-center">
              {loadingEpisodes ? (
                <p className="text-xs text-slate-400">Carregando player...</p>
              ) : videoSrc && !isEmbed ? (
                <video
                  ref={videoRef}
                  src={/\.m3u8(\?.*)?$/i.test(videoSrc) ? undefined : videoSrc}
                  controls
                  playsInline
                  onLoadedMetadata={handleLoadedMetadata}
                  onTimeUpdate={() => void persistProgress(false)}
                  onPause={() => void persistProgress(true)}
                  onEnded={() => {
                    void persistProgress(true);
                    if (activeEpIdx + 1 < episodes.length) {
                      setAutoNextSeconds(5);
                    }
                  }}
                  className="w-full h-full bg-black"
                />
              ) : videoSrc && isEmbed ? (
                <iframe
                  src={videoSrc}
                  title={activeEpisode?.title || anime.title}
                  referrerPolicy="no-referrer"
                  allowFullScreen
                  sandbox="allow-scripts allow-same-origin allow-forms allow-presentation"
                  className="w-full h-full bg-black"
                />
              ) : (
                <div className="text-center p-6 space-y-2">
                  <Play className="w-8 h-8 text-slate-600 mx-auto" />
                  <p className="text-sm font-medium text-slate-300">
                    {episodes.length === 0
                      ? 'Nenhum episódio cadastrado ainda.'
                      : 'Selecione um episódio para assistir.'}
                  </p>
                </div>
              )}

              {/* Auto-Next Overlay */}
              {autoNextSeconds !== null && episodes[activeEpIdx + 1] && (
                <div className="absolute inset-0 bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <p className="text-xs font-medium text-slate-400">Próximo episódio em</p>
                  <p className="font-mono text-5xl font-bold text-white tabular-nums">
                    {autoNextSeconds}
                  </p>
                  <p className="text-sm font-semibold text-slate-200">
                    Ep. {episodes[activeEpIdx + 1].number} · {episodes[activeEpIdx + 1].title}
                  </p>
                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setAutoNextSeconds(null)}
                      className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAutoNextSeconds(null);
                        setActiveEpIdx((i) => i + 1);
                      }}
                      className="px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-xs font-semibold text-white transition-colors"
                    >
                      Assistir Agora
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Action bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {videoSrc && !isEmbed && (
                  <>
                    <button
                      type="button"
                      onClick={() => seekBy(-10)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-slate-200 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      -10s
                    </button>
                    <button
                      type="button"
                      onClick={() => seekBy(10)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-slate-200 transition-colors"
                    >
                      +10s
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => onToggleFavorite(anime.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                    isFavorite
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                      : 'bg-white/[0.06] border-white/[0.08] text-slate-200 hover:bg-white/[0.12]'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current text-rose-400' : ''}`} />
                  {isFavorite ? 'Favoritado' : 'Favoritar'}
                </button>

                <button
                  type="button"
                  onClick={() => onToggleWatchLater(anime.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                    isWatchLater
                      ? 'bg-[#14b8a6]/15 border-[#14b8a6]/40 text-teal-200'
                      : 'bg-white/[0.06] border-white/[0.08] text-slate-200 hover:bg-white/[0.12]'
                  }`}
                >
                  <Bookmark className={`w-3.5 h-3.5 ${isWatchLater ? 'fill-current text-[#14b8a6]' : ''}`} />
                  {isWatchLater ? 'Na Lista' : 'Assistir Depois'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyAnimeLink()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border bg-white/[0.06] border-white/[0.08] text-xs font-medium text-slate-200 hover:bg-white/[0.12] transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Copiar link
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!account) {
                      notify('Entre com sua conta Google para recomendar animes a amigos.', 'info');
                      onSignIn();
                      return;
                    }
                    setRecommendOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border bg-accent/15 border-accent/35 text-xs font-semibold text-accent-light hover:bg-accent/25 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  Recomendar
                </button>
              </div>

              {activeEpisode && !isIdbUrl(activeEpisode.url) && isValidMediaUrl(activeEpisode.url) && (
                <a
                  href={activeEpisode.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-soft hover:text-white transition-colors"
                >
                  Abrir em nova aba
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {playerNotice && <p className="text-xs text-slate-400">{playerNotice}</p>}

            <p className="text-sm text-slate-300 leading-relaxed border-t border-white/[0.08] pt-4">
              {anime.synopsis}
            </p>

            {/* Rating & Comments */}
            <div className="border-t border-white/[0.08] pt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-white">Avaliação e Comentários</h3>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1" aria-label="Avaliar anime">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => void handleRate(star)}
                        className="p-0.5 text-slate-600 hover:text-amber-400 transition-colors"
                        aria-label={`Avaliar com ${star} estrela(s)`}
                      >
                        <Star
                          className={`w-4 h-4 ${
                            star <= myRating ? 'fill-amber-400 text-amber-400' : ''
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {avgRating ? `${avgRating} (${ratings.length})` : 'Sem notas'}
                  </span>
                  {canModerate && ratings.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowRatingsMod((v) => !v)}
                      className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-medium text-slate-300 transition-colors"
                    >
                      {showRatingsMod ? 'Ocultar notas' : 'Moderar notas'}
                    </button>
                  )}
                </div>
              </div>

              {canModerate && showRatingsMod && ratings.length > 0 && (
                <div className="rounded-xl bg-canvas border border-white/[0.08] p-3 space-y-2 max-h-40 overflow-y-auto custom-scroll">
                  <p className="text-[11px] font-semibold text-slate-400">
                    Avaliações deste anime ({ratings.length})
                  </p>
                  {ratings.map((r) => (
                    <div
                      key={r.userId}
                      className="flex items-center justify-between gap-2 text-xs bg-surface rounded-lg px-3 py-1.5 border border-white/[0.05]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="inline-flex items-center gap-0.5 text-amber-400 font-mono font-semibold shrink-0 tabular-nums">
                          {r.value} <Star className="w-3 h-3 fill-amber-400" />
                        </span>
                        <span className="font-mono text-[11px] text-slate-400 truncate">
                          {r.userId}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteRating(r.userId)}
                        aria-label="Remover avaliação"
                        className="text-rose-400 hover:text-rose-300 text-[11px] font-medium shrink-0"
                      >
                        Remover
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={(e) => void handleCommentSubmit(e)} className="space-y-2.5">
                <textarea
                  rows={2}
                  maxLength={400}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder={
                    account
                      ? 'Compartilhe sua opinião sobre este anime...'
                      : 'Entre na sua conta para comentar.'
                  }
                  className="w-full rounded-xl bg-canvas border border-white/[0.08] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-accent"
                />
                <div className="flex items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={commentSpoiler}
                      onChange={(e) => setCommentSpoiler(e.target.checked)}
                      className="rounded border-white/20 bg-canvas text-accent focus:ring-0"
                    />
                    Contém spoiler
                  </label>
                  <button
                    type="submit"
                    disabled={submittingComment || !commentText.trim()}
                    className="px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-50 text-xs font-semibold text-white transition-colors"
                  >
                    {submittingComment ? 'Enviando...' : 'Publicar comentário'}
                  </button>
                </div>
              </form>

              <div className="space-y-3 max-h-64 overflow-y-auto custom-scroll pr-1">
                {comments.filter((c) => !account?.blockedUids?.includes(c.authorUid)).length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    Nenhum comentário ainda. Seja o primeiro a opinar.
                  </p>
                ) : (
                  comments
                    .filter((c) => !account?.blockedUids?.includes(c.authorUid))
                    .map((c) => {
                      const revealed = revealedSpoilers.has(c.id);
                      const canDelete = canModerate || account?.uid === c.authorUid;
                    return (
                      <div
                        key={c.id}
                        className="flex gap-3 p-3.5 rounded-xl bg-canvas/70 border border-white/[0.06]"
                      >
                        <button
                          type="button"
                          onClick={() => void handleOpenCommentAuthor(c.authorUid)}
                          className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                          title={`Ver perfil de ${c.authorName}`}
                        >
                          <AvatarView
                            name={c.authorName}
                            color={c.authorColor}
                            avatarUrl={c.authorAvatarUrl}
                            sizeClass="w-8 h-8 rounded-full"
                            textClass="text-xs"
                          />
                        </button>
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <button
                                type="button"
                                onClick={() => void handleOpenCommentAuthor(c.authorUid)}
                                className="text-xs font-semibold text-white hover:text-accent-soft truncate transition-colors"
                              >
                                {c.authorName}
                              </button>
                              {c.authorTitleLabel && (
                                <span className={`title-badge ${c.authorTitleCss}`}>
                                  {c.authorTitleLabel}
                                </span>
                              )}
                              <span className="text-[11px] text-slate-500 tabular-nums">
                                {formatTimestampDate(c.createdAt)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {account && account.uid !== c.authorUid && (
                                <button
                                  type="button"
                                  onClick={() => setReportingComment(c)}
                                  aria-label="Denunciar comentário"
                                  title="Denunciar comentário"
                                  className="text-slate-500 hover:text-amber-300 transition-colors"
                                >
                                  <Flag className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteComment(c.id)}
                                  aria-label="Remover comentário"
                                  className="text-slate-500 hover:text-rose-400 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                          <p
                            onClick={() => {
                              if (!c.spoiler) return;
                              setRevealedSpoilers((prev) => {
                                const next = new Set(prev);
                                if (next.has(c.id)) next.delete(c.id);
                                else next.add(c.id);
                                return next;
                              });
                            }}
                            className={`text-xs text-slate-300 leading-relaxed break-words ${
                              c.spoiler && !revealed ? 'spoiler-blur' : ''
                            }`}
                          >
                            {c.spoiler && (
                              <span className="text-rose-400 font-semibold mr-1.5">
                                [Spoiler]
                              </span>
                            )}
                            {c.text}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Right: Episodes Sidebar */}
          <aside className="border-t lg:border-t-0 lg:border-l border-white/[0.08] p-4 sm:p-5 bg-canvas/40 flex flex-col max-h-[760px]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-white">Episódios</h3>
              <span className="text-xs text-slate-400 tabular-nums">{episodes.length} ep.</span>
            </div>

            {hasDualTracks && (
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface border border-white/[0.08] mb-3">
                {(['Legendado', 'Dublado'] as EpisodeAudio[]).map((track) => {
                  const active = selectedAudio === track;
                  const trackList = track === 'Dublado' ? dubEpisodes : legEpisodes;
                  return (
                    <button
                      key={track}
                      type="button"
                      onClick={() => {
                        if (track === selectedAudio) return;
                        void persistProgress(true);
                        const currentEpNumber = activeEpisode?.number;
                        const matchingIdx =
                          currentEpNumber != null
                            ? trackList.findIndex((e) => e.number === currentEpNumber)
                            : -1;
                        setSelectedAudio(track);
                        setActiveEpIdx(matchingIdx >= 0 ? matchingIdx : 0);
                      }}
                      className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors tabular-nums ${
                        active
                          ? track === 'Dublado'
                            ? 'bg-[#14b8a6] text-[#090b10]'
                            : 'bg-accent text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {track} ({trackList.length})
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex-1 overflow-y-auto custom-scroll space-y-1.5 pr-1">
              {episodes.length === 0 && !loadingEpisodes ? (
                <p className="text-xs text-slate-500 py-8 text-center">
                  Nenhum episódio disponível.
                </p>
              ) : (
                episodes.map((ep, idx) => {
                  const active = idx === activeEpIdx;
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => {
                        void persistProgress(true);
                        setActiveEpIdx(idx);
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl text-left transition-colors ${
                        active
                          ? 'bg-accent text-white'
                          : 'bg-surface hover:bg-elevated text-slate-200 border border-white/[0.06]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">
                          Ep. {ep.number} · {ep.title}
                        </p>
                        <p
                          className={`text-[11px] mt-0.5 tabular-nums ${
                            active ? 'text-white/80' : 'text-slate-500'
                          }`}
                        >
                          {ep.durationLabel || '24 min'}
                          {ep.isLocal ? ' · Local' : ''}
                        </p>
                      </div>
                      <Play className={`w-3.5 h-3.5 shrink-0 ${active ? 'fill-current' : 'opacity-50'}`} />
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      </div>

      {selectedProfile && (
        <PublicProfileModal
          profile={selectedProfile}
          currentUid={account?.uid}
          currentAccount={account}
          friendship={
            account && account.uid !== selectedProfile.uid
              ? friendships.find((f) => f.id === getFriendshipId(account.uid, selectedProfile.uid)) || null
              : null
          }
          onClose={() => setSelectedProfile(null)}
          onSignIn={onSignIn}
          onSendRequest={onSendRequest}
          onAcceptRequest={onAcceptRequest}
          onRemoveFriendship={onRemoveFriendship}
          onToggleBlock={onToggleBlock}
          onOpenChat={(chatId) => {
            onOpenChat?.(chatId);
            onClose();
          }}
        />
      )}

      {reportingComment && account && (
        <ReportModal
          reporter={account}
          targetType="comment"
          targetId={reportingComment.id}
          targetUid={reportingComment.authorUid}
          contextId={anime.id}
          targetLabel={`Comentário de ${reportingComment.authorName}`}
          excerpt={reportingComment.text}
          onClose={() => setReportingComment(null)}
        />
      )}

      {recommendOpen && account && (
        <RecommendAnimeModal
          anime={anime}
          account={account}
          friendships={friendships}
          profiles={friendProfiles}
          onClose={() => setRecommendOpen(false)}
          onGoToAddFriends={
            onGoToFriends
              ? () => {
                  onClose();
                  onGoToFriends();
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
