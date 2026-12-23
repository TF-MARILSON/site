import { useMemo, useState } from 'react';
import { Check, Film, Search, Send, Users, X } from 'lucide-react';
import { sendFriendMessage } from '../lib/firestoreService';
import { safeImageUrl } from '../lib/validators';
import type { Anime, Friendship, PublicProfile, UserAccount } from '../types/anistream';
import { AvatarView } from './AvatarView';
import { useToast } from './ToastProvider';

interface RecommendAnimeModalProps {
  anime: Anime;
  account: UserAccount;
  friendships: Friendship[];
  profiles: Record<string, PublicProfile>;
  onClose: () => void;
  onGoToAddFriends?: () => void;
}

export function RecommendAnimeModal({
  anime,
  account,
  friendships,
  profiles,
  onClose,
  onGoToAddFriends,
}: RecommendAnimeModalProps) {
  const { notify } = useToast();
  const [search, setSearch] = useState('');
  const [note, setNote] = useState('');
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sentIds, setSentIds] = useState<Set<string>>(() => new Set());

  const accepted = useMemo(
    () => friendships.filter((f) => f.status === 'accepted'),
    [friendships]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accepted.filter((f) => {
      if (!q) return true;
      const otherUid = f.users[0] === account.uid ? f.users[1] : f.users[0];
      const p = profiles[otherUid];
      return (
        (p?.displayName || '').toLowerCase().includes(q) ||
        (p?.publicCode || '').toLowerCase().includes(q)
      );
    });
  }, [accepted, account.uid, profiles, search]);

  const handleRecommend = async (friendshipId: string, friendName: string) => {
    if (sendingId || sentIds.has(friendshipId)) return;
    setSendingId(friendshipId);
    try {
      await sendFriendMessage(friendshipId, account.uid, note, {
        id: anime.id,
        title: anime.title,
        coverUrl: anime.coverUrl,
        genre: anime.genre,
        type: anime.type,
      });
      setSentIds((prev) => new Set(prev).add(friendshipId));
      notify(`${anime.title} recomendado para ${friendName}!`, 'success');
    } catch {
      notify('Não foi possível enviar a recomendação agora.', 'error');
    } finally {
      setSendingId(null);
    }
  };

  const safeCover = safeImageUrl(anime.coverUrl);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Recomendar anime para amigo"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-surface border border-white/[0.08] shadow-2xl overflow-hidden animate-fade-in"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.08]">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-white">Recomendar a um amigo</h2>
            <p className="text-xs text-slate-400 truncate">
              Envie direto no chat de amigos adicionados
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar recomendação"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Selected anime preview */}
          <div className="flex items-center gap-3 p-3 rounded-xl bg-canvas border border-white/[0.06]">
            {safeCover ? (
              <img
                src={safeCover}
                alt={anime.title}
                referrerPolicy="no-referrer"
                className="w-11 h-16 rounded-lg object-cover shrink-0 bg-elevated"
              />
            ) : (
              <div className="w-11 h-16 rounded-lg bg-elevated flex items-center justify-center shrink-0">
                <Film className="w-5 h-5 text-slate-500" />
              </div>
            )}
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-semibold text-white truncate">{anime.title}</p>
              <p className="text-xs text-slate-400 truncate">
                {anime.genre} · {anime.type} · {anime.episodesCount} ep.
              </p>
            </div>
          </div>

          {accepted.length === 0 ? (
            <div className="py-6 text-center space-y-3">
              <Users className="w-8 h-8 text-slate-600 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">Nenhum amigo adicionado ainda</p>
                <p className="text-xs text-slate-400">
                  Adicione amigos na aba Amigos para poder recomendar animes diretamente no chat.
                </p>
              </div>
              {onGoToAddFriends && (
                <button
                  type="button"
                  onClick={() => {
                    onGoToAddFriends();
                    onClose();
                  }}
                  className="px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-xs font-semibold text-white transition-colors"
                >
                  Ir para Amigos
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Mensagem opcional
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={`Ex.: Você vai curtir muito ${anime.title}!`}
                  className="w-full rounded-xl bg-canvas border border-white/[0.08] px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-accent"
                />
              </div>

              {accepted.length > 3 && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar amigo..."
                    className="w-full rounded-xl bg-canvas border border-white/[0.08] pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-accent"
                  />
                </div>
              )}

              <div className="space-y-2 max-h-60 overflow-y-auto custom-scroll pr-1">
                {filtered.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">
                    Nenhum amigo encontrado com esse filtro.
                  </p>
                ) : (
                  filtered.map((f) => {
                    const otherUid = f.users[0] === account.uid ? f.users[1] : f.users[0];
                    const p = profiles[otherUid];
                    const friendName = p?.displayName || 'Amigo';
                    const isSent = sentIds.has(f.id);
                    const isSending = sendingId === f.id;
                    return (
                      <div
                        key={f.id}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-canvas border border-white/[0.06]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <AvatarView
                            name={friendName}
                            color={p?.color || '#7c5cff'}
                            avatarUrl={p?.avatarUrl}
                            frameId={p?.equippedFrame}
                            sizeClass="w-9 h-9 rounded-full"
                            textClass="text-xs"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">{friendName}</p>
                            <p className="font-mono text-[10px] text-slate-500 truncate">
                              {p?.publicCode || otherUid.slice(0, 8)}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={isSending || isSent}
                          onClick={() => void handleRecommend(f.id, friendName)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 ${
                            isSent
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                              : 'bg-accent hover:bg-accent-hover disabled:opacity-50 text-white'
                          }`}
                        >
                          {isSent ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              Enviado
                            </>
                          ) : (
                            <>
                              <Send className="w-3 h-3" />
                              {isSending ? 'Enviando...' : 'Enviar'}
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
