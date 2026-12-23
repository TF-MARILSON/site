import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  Film,
  Flag,
  MessageCircle,
  Play,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { getShopItem } from '../data/shopItems';
import {
  deleteFriendMessage,
  getChatReadMap,
  isFriendshipUnread,
  markChatRead,
  sendFriendMessage,
  subscribeFriendMessages,
} from '../lib/firestoreService';
import { safeImageUrl } from '../lib/validators';
import type { Anime, FriendMessage, Friendship, PublicProfile, UserAccount } from '../types/anistream';
import { AvatarView } from './AvatarView';
import { PublicProfileModal } from './PublicProfileModal';
import { ReportModal } from './ReportModal';
import { useToast } from './ToastProvider';
import { UserSearchPanel } from './UserSearchPanel';

interface FriendsViewProps {
  account: UserAccount | null;
  friendships: Friendship[];
  profiles: Record<string, PublicProfile>;
  animes?: Anime[];
  selectedChatId: string | null;
  onSelectChatId: (id: string | null) => void;
  onSignIn: () => void;
  onSendRequest: (recipientUid: string) => Promise<void>;
  onAcceptRequest: (friendshipId: string) => Promise<void>;
  onRemoveFriendship: (friendshipId: string) => Promise<void>;
  onToggleBlock?: (targetUid: string) => Promise<void>;
  onOpenAnime?: (anime: Anime) => void;
  onReadStateChange?: () => void;
}

type FriendsSubTab = 'chats' | 'requests' | 'find';

function formatMessageTime(ts: FriendMessage['createdAt']): string {
  if (!ts || typeof ts.toDate !== 'function') return '';
  return ts.toDate().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function FriendsView({
  account,
  friendships,
  profiles,
  animes = [],
  selectedChatId,
  onSelectChatId,
  onSignIn,
  onSendRequest,
  onAcceptRequest,
  onRemoveFriendship,
  onToggleBlock,
  onOpenAnime,
  onReadStateChange,
}: FriendsViewProps) {
  const { notify } = useToast();
  const [subTab, setSubTab] = useState<FriendsSubTab>('chats');
  const [messages, setMessages] = useState<FriendMessage[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [viewingProfile, setViewingProfile] = useState<PublicProfile | null>(null);
  const [recPickerOpen, setRecPickerOpen] = useState(false);
  const [recSearch, setRecSearch] = useState('');
  const [recNote, setRecNote] = useState('');
  const [sendingRec, setSendingRec] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    uid: string;
    label: string;
    targetId: string;
    type: 'user' | 'message';
    contextId: string;
    excerpt?: string;
  } | null>(null);
  const [readMap, setReadMap] = useState<Record<string, number>>(() => getChatReadMap());
  const [hideStrangerWarning, setHideStrangerWarning] = useState<boolean>(() => {
    if (!account?.uid) return false;
    try {
      return window.localStorage.getItem(`anistream_hide_stranger_warning_v1:${account.uid}`) === '1';
    } catch {
      return false;
    }
  });
  const endRef = useRef<HTMLDivElement | null>(null);
  const onReadStateChangeRef = useRef(onReadStateChange);
  onReadStateChangeRef.current = onReadStateChange;
  const lastReadBumpRef = useRef<Record<string, number>>({});

  useEffect(() => {
    if (!account?.uid) {
      setHideStrangerWarning(false);
      return;
    }
    try {
      setHideStrangerWarning(
        window.localStorage.getItem(`anistream_hide_stranger_warning_v1:${account.uid}`) === '1'
      );
    } catch {
      setHideStrangerWarning(false);
    }
  }, [account?.uid]);

  const dismissStrangerWarningForever = () => {
    setHideStrangerWarning(true);
    if (!account?.uid) return;
    try {
      window.localStorage.setItem(`anistream_hide_stranger_warning_v1:${account.uid}`, '1');
    } catch {
      // Ignore storage errors (e.g., private browsing quota)
    }
  };

  const accepted = useMemo(
    () => friendships.filter((f) => f.status === 'accepted'),
    [friendships]
  );
  const incoming = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.recipientUid === account?.uid),
    [friendships, account?.uid]
  );
  const outgoing = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.requesterUid === account?.uid),
    [friendships, account?.uid]
  );

  const activeFriendship = useMemo(
    () => accepted.find((f) => f.id === selectedChatId) || null,
    [accepted, selectedChatId]
  );

  const getOtherUid = (f: Friendship): string =>
    f.users[0] === account?.uid ? f.users[1] : f.users[0];

  const activeOtherProfile = activeFriendship
    ? profiles[getOtherUid(activeFriendship)] || null
    : null;

  // Keep live subscription strictly bound to the currently selected accepted chat
  useEffect(() => {
    if (!activeFriendship || !account) {
      setMessages([]);
      return;
    }
    const friendshipId = activeFriendship.id;
    setLoadingMsgs(true);
    const unsub = subscribeFriendMessages(
      friendshipId,
      (list) => {
        setMessages(list);
        setLoadingMsgs(false);
        const lastMsg = list[list.length - 1];
        const latestMsgMs = lastMsg?.createdAt?.toMillis?.() ?? 0;
        const prevBumpedMs = lastReadBumpRef.current[friendshipId] || 0;
        if (prevBumpedMs === 0 || latestMsgMs > prevBumpedMs) {
          const markMs = Math.max(Date.now(), latestMsgMs);
          lastReadBumpRef.current[friendshipId] = markMs;
          markChatRead(friendshipId, markMs);
          setReadMap((prev) => ({ ...prev, [friendshipId]: markMs }));
          onReadStateChangeRef.current?.();
        }
      },
      () => {
        setLoadingMsgs(false);
        notify('Não foi possível carregar as mensagens deste chat.', 'error');
      }
    );
    return () => unsub();
  }, [activeFriendship?.id, account?.uid, notify]);

  // Auto-scroll to latest message
  useEffect(() => {
    if (messages.length > 0) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, activeFriendship?.id]);

  // When a friendship is opened externally, switch to the Chats tab
  useEffect(() => {
    if (selectedChatId) {
      setSubTab('chats');
    }
  }, [selectedChatId]);

  if (!account) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center space-y-5 animate-fade-in">
        <Users className="w-12 h-12 text-accent mx-auto" />
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
          Amigos e Chat
        </h1>
        <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
          Entre com sua conta Google para adicionar outros membros, aceitar pedidos de amizade e conversar em tempo real.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="px-6 py-3 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-semibold transition-colors"
        >
          Entrar com Google
        </button>
      </div>
    );
  }

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFriendship) return;
    const text = draft.trim();
    if (!text) return;
    setSending(true);
    setDraft('');
    try {
      await sendFriendMessage(activeFriendship.id, account.uid, text);
    } catch {
      setDraft(text);
      notify('Não foi possível enviar a mensagem.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!activeFriendship) return;
    try {
      await deleteFriendMessage(activeFriendship.id, messageId);
    } catch {
      notify('Não foi possível apagar a mensagem.', 'error');
    }
  };

  const handleUnfriend = async (friendshipId: string) => {
    try {
      await onRemoveFriendship(friendshipId);
      if (selectedChatId === friendshipId) {
        onSelectChatId(null);
      }
      setViewingProfile(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao remover amigo.', 'error');
    }
  };

  const handleSendRecommendation = async (anime: Anime) => {
    if (!activeFriendship || sendingRec) return;
    setSendingRec(true);
    try {
      await sendFriendMessage(activeFriendship.id, account.uid, recNote, {
        id: anime.id,
        title: anime.title,
        coverUrl: anime.coverUrl,
        genre: anime.genre,
        type: anime.type,
      });
      setRecPickerOpen(false);
      setRecNote('');
      setRecSearch('');
      notify(`${anime.title} recomendado no chat!`, 'success');
    } catch {
      notify('Não foi possível enviar a recomendação.', 'error');
    } finally {
      setSendingRec(false);
    }
  };

  const filteredRecAnimes = animes.filter((a) => {
    const q = recSearch.trim().toLowerCase();
    if (!q) return true;
    return a.title.toLowerCase().includes(q) || a.genre.toLowerCase().includes(q);
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            Amigos e Chat
          </h1>
          <p className="text-sm text-slate-400">
            Converse em tempo real com seus amigos e gerencie pedidos de amizade.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-surface border border-white/[0.08] w-fit">
          <button
            type="button"
            onClick={() => setSubTab('chats')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
              subTab === 'chats' ? 'bg-accent text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Conversas ({accepted.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('requests')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums inline-flex items-center gap-1.5 ${
              subTab === 'requests' ? 'bg-accent text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Pedidos
            {incoming.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-[#090b10] text-[10px] font-bold leading-none">
                {incoming.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('find')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'find' ? 'bg-accent text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Adicionar
          </button>
        </div>
      </div>

      {/* Safety warning when viewing Pedidos or Adicionar */}
      {(subTab === 'requests' || subTab === 'find') && !hideStrangerWarning && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fade-in"
        >
          <div className="flex items-start gap-3 min-w-0">
            <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <p className="text-sm font-semibold text-amber-200">
                Cuidado ao adicionar ou conversar com desconhecidos
              </p>
              <p className="text-xs text-amber-100/80 leading-relaxed">
                Aceite pedidos apenas de pessoas em quem você confia. Nunca compartilhe senhas, dados pessoais, endereço, telefone ou links suspeitos no chat. Se algo parecer impróprio, use o botão de denunciar ou bloqueie o usuário.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissStrangerWarningForever}
            className="px-3.5 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 text-xs font-semibold text-amber-100 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            Não mostrar novamente
          </button>
        </div>
      )}

      {/* Subtab: Find & Add Friends */}
      {subTab === 'find' && (
        <UserSearchPanel
          currentUid={account.uid}
          friendships={friendships}
          onSignIn={onSignIn}
          onSendRequest={onSendRequest}
          onAcceptRequest={onAcceptRequest}
          onRemoveFriendship={onRemoveFriendship}
          onOpenChat={(id) => {
            onSelectChatId(id);
            setSubTab('chats');
          }}
        />
      )}

      {/* Subtab: Friend Requests */}
      {subTab === 'requests' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-2xl bg-surface border border-white/[0.08] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Pedidos recebidos</h2>
              <span className="text-xs text-slate-400 tabular-nums">{incoming.length}</span>
            </div>
            {incoming.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Nenhum pedido pendente no momento.
              </p>
            ) : (
              <div className="space-y-2.5">
                {incoming.map((f) => {
                  const p = profiles[f.requesterUid];
                  const titleItem = getShopItem(p?.equippedTitle);
                  return (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-canvas border border-white/[0.06]"
                    >
                      <button
                        type="button"
                        onClick={() => p && setViewingProfile(p)}
                        className="flex items-center gap-3 min-w-0 text-left"
                      >
                        <AvatarView
                          name={p?.displayName || 'Usuário'}
                          color={p?.color || '#7c5cff'}
                          avatarUrl={p?.avatarUrl}
                          frameId={p?.equippedFrame}
                          sizeClass="w-10 h-10 rounded-full"
                          textClass="text-sm"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-sm font-semibold text-white truncate">
                              {p?.displayName || 'Carregando...'}
                            </span>
                            {titleItem && (
                              <span className={`title-badge ${titleItem.css}`}>
                                {titleItem.label || titleItem.name}
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-[11px] text-slate-400 truncate">
                            {p?.publicCode || f.requesterUid.slice(0, 8)}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void onAcceptRequest(f.id)}
                          className="p-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#090b10] transition-colors"
                          title="Aceitar pedido"
                          aria-label="Aceitar pedido"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onRemoveFriendship(f.id)}
                          className="p-2 rounded-lg bg-white/[0.06] hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 transition-colors"
                          title="Recusar pedido"
                          aria-label="Recusar pedido"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-2xl bg-surface border border-white/[0.08] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Pedidos enviados</h2>
              <span className="text-xs text-slate-400 tabular-nums">{outgoing.length}</span>
            </div>
            {outgoing.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Você não tem pedidos enviados aguardando resposta.
              </p>
            ) : (
              <div className="space-y-2.5">
                {outgoing.map((f) => {
                  const p = profiles[f.recipientUid];
                  return (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-canvas border border-white/[0.06]"
                    >
                      <button
                        type="button"
                        onClick={() => p && setViewingProfile(p)}
                        className="flex items-center gap-3 min-w-0 text-left"
                      >
                        <AvatarView
                          name={p?.displayName || 'Usuário'}
                          color={p?.color || '#7c5cff'}
                          avatarUrl={p?.avatarUrl}
                          frameId={p?.equippedFrame}
                          sizeClass="w-10 h-10 rounded-full"
                          textClass="text-sm"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <span className="block text-sm font-semibold text-white truncate">
                            {p?.displayName || 'Carregando...'}
                          </span>
                          <p className="font-mono text-[11px] text-slate-400 truncate">
                            {p?.publicCode || f.recipientUid.slice(0, 8)}
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => void onRemoveFriendship(f.id)}
                        className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-rose-500/15 text-xs font-medium text-slate-300 hover:text-rose-200 transition-colors shrink-0"
                      >
                        Cancelar
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Subtab: Friends List + Live Chat */}
      {subTab === 'chats' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[520px]">
          {/* Friends Sidebar */}
          <aside
            className={`lg:col-span-4 rounded-2xl bg-surface border border-white/[0.08] overflow-hidden flex flex-col ${
              activeFriendship ? 'hidden lg:flex' : 'flex'
            }`}
          >
            <div className="px-4 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
              <span className="text-xs font-bold text-white uppercase tracking-wider">
                Seus amigos
              </span>
              <button
                type="button"
                onClick={() => setSubTab('find')}
                className="text-xs font-medium text-accent-soft hover:text-white transition-colors"
              >
                + Adicionar
              </button>
            </div>

            {accepted.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
                <Users className="w-8 h-8 text-slate-600" />
                <p className="text-sm font-semibold text-white">Sua lista está vazia</p>
                <p className="text-xs text-slate-400">
                  Busque outros usuários pelo nome ou ID para enviar um pedido de amizade.
                </p>
                <button
                  type="button"
                  onClick={() => setSubTab('find')}
                  className="px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition-colors"
                >
                  Procurar pessoas
                </button>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto custom-scroll divide-y divide-white/[0.05]">
                {accepted.map((f) => {
                  const otherUid = getOtherUid(f);
                  const p = profiles[otherUid];
                  const active = f.id === activeFriendship?.id;
                  const unread = !active && isFriendshipUnread(f, account.uid, readMap);
                  const lastText = f.lastMessageText
                    ? f.lastMessageSenderUid === account.uid
                      ? `Você: ${f.lastMessageText}`
                      : f.lastMessageText
                    : 'Toque para iniciar a conversa';
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        onSelectChatId(f.id);
                        const now = Date.now();
                        markChatRead(f.id, now);
                        setReadMap((prev) => ({ ...prev, [f.id]: now }));
                        onReadStateChange?.();
                      }}
                      className={`w-full flex items-center gap-3 px-4 py-3.5 text-left transition-colors ${
                        active ? 'bg-accent/15' : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <AvatarView
                        name={p?.displayName || 'Amigo'}
                        color={p?.color || '#7c5cff'}
                        avatarUrl={p?.avatarUrl}
                        frameId={p?.equippedFrame}
                        sizeClass="w-11 h-11 rounded-full"
                        textClass="text-base"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className={`text-sm truncate ${unread ? 'font-bold text-white' : 'font-semibold text-white'}`}>
                            {p?.displayName || 'Carregando...'}
                          </p>
                          {unread && (
                            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0" title="Mensagem não lida" />
                          )}
                        </div>
                        <p className={`text-xs truncate ${unread ? 'text-slate-200 font-medium' : 'text-slate-400'}`}>
                          {lastText}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Chat Area */}
          <section
            className={`lg:col-span-8 rounded-2xl bg-surface border border-white/[0.08] overflow-hidden flex flex-col max-h-[640px] min-h-[480px] ${
              !activeFriendship ? 'hidden lg:flex' : 'flex'
            }`}
          >
            {!activeFriendship ? (
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-2">
                <MessageCircle className="w-10 h-10 text-slate-600" />
                <p className="text-base font-semibold text-white">Selecione uma conversa</p>
                <p className="text-xs text-slate-400 max-w-xs">
                  Escolha um amigo na lista ao lado para conversar em tempo real.
                </p>
              </div>
            ) : (
              <>
                {/* Chat Header */}
                <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-3 bg-[#0e121b]">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectChatId(null)}
                      aria-label="Voltar para lista de amigos"
                      className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08]"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => activeOtherProfile && setViewingProfile(activeOtherProfile)}
                      className="flex items-center gap-3 min-w-0 text-left group"
                    >
                      <AvatarView
                        name={activeOtherProfile?.displayName || 'Amigo'}
                        color={activeOtherProfile?.color || '#7c5cff'}
                        avatarUrl={activeOtherProfile?.avatarUrl}
                        frameId={activeOtherProfile?.equippedFrame}
                        sizeClass="w-10 h-10 rounded-full"
                        textClass="text-sm"
                      />
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="text-sm font-bold text-white truncate group-hover:text-accent-soft transition-colors">
                            {activeOtherProfile?.displayName || 'Amigo'}
                          </span>
                          {activeOtherProfile?.equippedTitle && (() => {
                            const t = getShopItem(activeOtherProfile.equippedTitle);
                            return t ? (
                              <span className={`title-badge ${t.css}`}>
                                {t.label || t.name}
                              </span>
                            ) : null;
                          })()}
                        </div>
                        <p className="font-mono text-[11px] text-slate-400 truncate">
                          {activeOtherProfile?.publicCode || ''}
                        </p>
                      </div>
                    </button>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const otherUid = getOtherUid(activeFriendship);
                        setReportTarget({
                          uid: otherUid,
                          label: `Conversa com ${activeOtherProfile?.displayName || 'usuário'}`,
                          targetId: activeFriendship.id,
                          type: 'user',
                          contextId: activeFriendship.id,
                        });
                      }}
                      title="Denunciar usuário"
                      aria-label="Denunciar usuário"
                      className="p-2 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-amber-500/15 transition-colors"
                    >
                      <Flag className="w-4 h-4" />
                    </button>
                    {onToggleBlock && (
                      <button
                        type="button"
                        onClick={() => {
                          const otherUid = getOtherUid(activeFriendship);
                          void (async () => {
                            await onToggleBlock(otherUid);
                            await handleUnfriend(activeFriendship.id);
                          })();
                        }}
                        title="Bloquear e remover amigo"
                        aria-label="Bloquear usuário"
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 transition-colors"
                      >
                        <Ban className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleUnfriend(activeFriendship.id)}
                      title="Remover amigo"
                      aria-label="Remover amigo"
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 transition-colors"
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Messages Feed */}
                <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-3 bg-canvas/60">
                  {loadingMsgs ? (
                    <p className="text-xs text-slate-500 text-center py-10">
                      Carregando conversa...
                    </p>
                  ) : messages.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-12">
                      Nenhuma mensagem ainda. Mande um oi!
                    </p>
                  ) : (
                    messages.map((msg) => {
                      const mine = msg.senderUid === account.uid;
                      return (
                        <div
                          key={msg.id}
                          className={`group flex items-end gap-2 ${mine ? 'justify-end' : 'justify-start'}`}
                        >
                          {mine && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteMessage(msg.id)}
                              aria-label="Apagar mensagem"
                              title="Apagar mensagem"
                              className="opacity-0 group-hover:opacity-100 p-1 text-slate-500 hover:text-rose-400 transition-opacity"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <div
                            className={`max-w-[82%] sm:max-w-[75%] rounded-2xl px-3.5 py-2.5 space-y-2 break-words ${
                              mine
                                ? 'bg-accent text-white rounded-br-sm'
                                : 'bg-elevated text-slate-100 border border-white/[0.06] rounded-bl-sm'
                            }`}
                          >
                            {msg.animeId && msg.animeTitle && (() => {
                              const recCover = safeImageUrl(msg.animeCoverUrl);
                              const catalogMatch = animes.find((a) => a.id === msg.animeId);
                              return (
                                <button
                                  type="button"
                                  disabled={!catalogMatch || !onOpenAnime}
                                  onClick={() => catalogMatch && onOpenAnime?.(catalogMatch)}
                                  className={`w-full text-left flex items-center gap-3 p-2 rounded-xl border transition-colors ${
                                    mine
                                      ? 'bg-black/20 border-white/15 hover:bg-black/30'
                                      : 'bg-canvas border-white/[0.08] hover:border-accent/50'
                                  } disabled:cursor-default`}
                                >
                                  {recCover ? (
                                    <img
                                      src={recCover}
                                      alt={msg.animeTitle}
                                      referrerPolicy="no-referrer"
                                      className="w-11 h-16 rounded-lg object-cover shrink-0 bg-elevated"
                                    />
                                  ) : (
                                    <div className="w-11 h-16 rounded-lg bg-surface flex items-center justify-center shrink-0">
                                      <Film className="w-4 h-4 text-slate-400" />
                                    </div>
                                  )}
                                  <div className="min-w-0 flex-1 space-y-0.5">
                                    <p
                                      className={`inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider ${
                                        mine ? 'text-white/80' : 'text-accent-soft'
                                      }`}
                                    >
                                      <Sparkles className="w-3 h-3 shrink-0" />
                                      Recomendação
                                    </p>
                                    <p className="text-xs font-bold text-white truncate">{msg.animeTitle}</p>
                                    <p className={`text-[11px] truncate ${mine ? 'text-white/75' : 'text-slate-400'}`}>
                                      {msg.animeGenre} · {msg.animeType}
                                    </p>
                                    {catalogMatch && onOpenAnime && (
                                      <span
                                        className={`inline-flex items-center gap-1 text-[11px] font-semibold pt-0.5 ${
                                          mine ? 'text-white' : 'text-accent-light'
                                        }`}
                                      >
                                        <Play className="w-3 h-3 fill-current" />
                                        Assistir
                                      </span>
                                    )}
                                  </div>
                                </button>
                              );
                            })()}
                            <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                            <p
                              className={`text-[10px] text-right tabular-nums ${
                                mine ? 'text-white/70' : 'text-slate-500'
                              }`}
                            >
                              {formatMessageTime(msg.createdAt)}
                            </p>
                          </div>
                          {!mine && (
                            <button
                              type="button"
                              onClick={() =>
                                setReportTarget({
                                  uid: msg.senderUid,
                                  label: `Mensagem de ${activeOtherProfile?.displayName || 'usuário'}`,
                                  targetId: msg.id,
                                  type: 'message',
                                  contextId: activeFriendship.id,
                                  excerpt: msg.text,
                                })
                              }
                              aria-label="Denunciar mensagem"
                              title="Denunciar mensagem"
                              className="opacity-60 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 p-1 text-slate-500 hover:text-amber-300 transition-opacity"
                            >
                              <Flag className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                  <div ref={endRef} />
                </div>

                {/* Composer */}
                <form
                  onSubmit={(e) => void handleSendMessage(e)}
                  className="p-3 border-t border-white/[0.08] bg-surface flex items-center gap-2"
                >
                  {animes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setRecPickerOpen(true)}
                      title="Recomendar anime"
                      aria-label="Recomendar anime"
                      className="p-2.5 rounded-xl bg-white/[0.06] hover:bg-accent/25 border border-white/[0.08] hover:border-accent/40 text-accent-light transition-colors shrink-0"
                    >
                      <Film className="w-4 h-4" />
                    </button>
                  )}
                  <input
                    type="text"
                    maxLength={500}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Escreva uma mensagem..."
                    aria-label="Mensagem"
                    className="flex-1 rounded-xl bg-canvas border border-white/[0.08] px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-accent"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    aria-label="Enviar mensagem"
                    className="p-2.5 rounded-xl bg-accent hover:bg-accent-hover disabled:opacity-40 text-white transition-colors shrink-0"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      )}

      {viewingProfile && (
        <PublicProfileModal
          profile={viewingProfile}
          currentUid={account.uid}
          currentAccount={account}
          friendship={
            friendships.find(
              (f) => f.users.includes(account.uid) && f.users.includes(viewingProfile.uid)
            ) || null
          }
          onClose={() => setViewingProfile(null)}
          onSendRequest={onSendRequest}
          onAcceptRequest={onAcceptRequest}
          onRemoveFriendship={handleUnfriend}
          onToggleBlock={onToggleBlock}
          onOpenChat={(id) => {
            onSelectChatId(id);
            setSubTab('chats');
          }}
        />
      )}

      {reportTarget && (
        <ReportModal
          reporter={account}
          targetType={reportTarget.type}
          targetId={reportTarget.targetId}
          targetUid={reportTarget.uid}
          contextId={reportTarget.contextId}
          targetLabel={reportTarget.label}
          excerpt={reportTarget.excerpt}
          onClose={() => setReportTarget(null)}
        />
      )}

      {recPickerOpen && activeFriendship && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Recomendar anime no chat"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setRecPickerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-surface border border-white/[0.08] shadow-2xl overflow-hidden animate-fade-in"
          >
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.08]">
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold text-white">Recomendar anime</h2>
                <p className="text-xs text-slate-400 truncate">
                  Para {activeOtherProfile?.displayName || 'seu amigo'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRecPickerOpen(false)}
                aria-label="Fechar seletor"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={recSearch}
                  onChange={(e) => setRecSearch(e.target.value)}
                  placeholder="Buscar anime pelo nome ou gênero..."
                  className="w-full rounded-xl bg-canvas border border-white/[0.08] pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-accent"
                />
              </div>

              <input
                type="text"
                maxLength={240}
                value={recNote}
                onChange={(e) => setRecNote(e.target.value)}
                placeholder="Comentário opcional (ex.: Assiste esse hoje!)"
                className="w-full rounded-xl bg-canvas border border-white/[0.08] px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-accent"
              />

              <div className="space-y-2 max-h-64 overflow-y-auto custom-scroll pr-1">
                {filteredRecAnimes.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">
                    Nenhum anime encontrado.
                  </p>
                ) : (
                  filteredRecAnimes.map((anime) => {
                    const cover = safeImageUrl(anime.coverUrl);
                    return (
                      <div
                        key={anime.id}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-canvas border border-white/[0.06]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {cover ? (
                            <img
                              src={cover}
                              alt={anime.title}
                              referrerPolicy="no-referrer"
                              className="w-10 h-14 rounded-md object-cover shrink-0 bg-elevated"
                            />
                          ) : (
                            <div className="w-10 h-14 rounded-md bg-elevated flex items-center justify-center shrink-0">
                              <Film className="w-4 h-4 text-slate-500" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">{anime.title}</p>
                            <p className="text-[11px] text-slate-400 truncate">
                              {anime.genre} · {anime.type}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={sendingRec}
                          onClick={() => void handleSendRecommendation(anime)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-50 text-xs font-semibold text-white shrink-0"
                        >
                          <Send className="w-3 h-3" />
                          Enviar
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
