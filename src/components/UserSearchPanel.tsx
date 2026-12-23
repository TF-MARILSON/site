import { useEffect, useState } from 'react';
import { Search, Users, X } from 'lucide-react';
import { getShopItem } from '../data/shopItems';
import { fetchRecentPublicProfiles, getFriendshipId, searchPublicProfiles } from '../lib/firestoreService';
import type { Friendship, PublicProfile } from '../types/anistream';
import { AvatarView } from './AvatarView';
import { BannerArtwork } from './BannerArtwork';
import { PublicProfileModal } from './PublicProfileModal';
import { useToast } from './ToastProvider';

interface UserSearchPanelProps {
  currentUid?: string;
  friendships?: Friendship[];
  onSignIn?: () => void;
  onSendRequest?: (recipientUid: string) => Promise<void>;
  onAcceptRequest?: (friendshipId: string) => Promise<void>;
  onRemoveFriendship?: (friendshipId: string) => Promise<void>;
  onOpenChat?: (friendshipId: string) => void;
  onEditOwnProfile?: () => void;
}

export function UserSearchPanel({
  currentUid,
  friendships = [],
  onSignIn,
  onSendRequest,
  onAcceptRequest,
  onRemoveFriendship,
  onOpenChat,
  onEditOwnProfile,
}: UserSearchPanelProps) {
  const { notify } = useToast();
  const [input, setInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [results, setResults] = useState<PublicProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<PublicProfile | null>(null);

  const loadProfiles = async (q: string) => {
    setLoading(true);
    try {
      const list = q.trim()
        ? await searchPublicProfiles(q)
        : await fetchRecentPublicProfiles(12);
      setResults(list);
      setActiveQuery(q.trim());
    } catch {
      notify('Não foi possível buscar perfis agora.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const trimmed = input.trim();
    const delay = trimmed === '' ? 0 : 250;
    const timer = window.setTimeout(() => {
      void loadProfiles(trimmed);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [input]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadProfiles(input);
  };

  const handleClear = () => {
    setInput('');
    void loadProfiles('');
  };

  const getRelationship = (targetUid: string): Friendship | null => {
    if (!currentUid || currentUid === targetUid) return null;
    const id = getFriendshipId(currentUid, targetUid);
    return friendships.find((f) => f.id === id) || null;
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Digite o nome ou ID (ex: USR-ABCD-2026)..."
            aria-label="Pesquisar perfil por nome ou ID"
            className="w-full rounded-xl bg-surface border border-white/[0.08] pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-accent"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-5 py-2.5 rounded-xl bg-accent hover:bg-accent-hover disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          {loading ? 'Buscando...' : 'Buscar perfil'}
        </button>
      </form>

      <div className="flex items-center justify-between text-xs text-slate-400">
        <span className="tabular-nums">
          {activeQuery
            ? `${results.length} perfil(is) encontrado(s) para "${activeQuery}"`
            : `${results.length} perfil(is) recente(s)`}
        </span>
        {activeQuery && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            Mostrar recentes
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="rounded-2xl bg-surface border border-white/[0.08] overflow-hidden animate-pulse">
              <div className="h-16 bg-white/[0.04]" />
              <div className="p-4 space-y-2">
                <div className="h-4 w-1/2 rounded bg-white/[0.06]" />
                <div className="h-3 w-1/3 rounded bg-white/[0.04]" />
              </div>
            </div>
          ))}
        </div>
      ) : results.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-surface/60 py-14 px-4 text-center space-y-2">
          <Users className="w-8 h-8 text-slate-600 mx-auto" />
          <p className="text-base font-semibold text-white">Nenhum perfil encontrado</p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Verifique se digitou o início do nome ou o ID público completo (ex: USR-XXXX-2026). Novos usuários aparecem aqui assim que fazem login.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {results.map((profile) => {
            const bannerItem = getShopItem(profile.equippedBanner);
            const titleItem = getShopItem(profile.equippedTitle);
            const rel = getRelationship(profile.uid);
            const statusLabel =
              profile.uid === currentUid
                ? 'Você'
                : rel?.status === 'accepted'
                ? 'Amigo'
                : rel?.status === 'pending'
                ? rel.recipientUid === currentUid
                  ? 'Pedido recebido'
                  : 'Pendente'
                : '';

            return (
              <button
                key={profile.uid}
                type="button"
                onClick={() => setSelected(profile)}
                className="group text-left rounded-2xl overflow-hidden bg-surface border border-white/[0.08] hover:border-accent/50 transition-colors"
              >
                <div
                  className={`relative z-0 h-16 overflow-hidden ${
                    bannerItem
                      ? bannerItem.css
                      : 'bg-gradient-to-r from-accent/25 via-elevated to-surface'
                  }`}
                >
                  <BannerArtwork bannerCss={bannerItem?.css} />
                </div>
                <div className="relative z-10 px-4 pb-4 flex items-start gap-3">
                  <div className="-mt-7 shrink-0">
                    <AvatarView
                      name={profile.displayName}
                      color={profile.color}
                      avatarUrl={profile.avatarUrl}
                      frameId={profile.equippedFrame}
                      sizeClass="w-12 h-12 rounded-full"
                      textClass="text-base"
                    />
                  </div>
                  <div className="pt-2 min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="text-sm font-bold text-white truncate group-hover:text-accent-soft transition-colors">
                        {profile.displayName}
                      </span>
                      {titleItem && (
                        <span className={`title-badge ${titleItem.css}`}>
                          {titleItem.label || titleItem.name}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono text-slate-400 truncate">
                        {profile.publicCode}
                      </span>
                      {statusLabel && (
                        <span className="text-[#14b8a6] font-medium shrink-0">
                          {statusLabel}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {selected && (
        <PublicProfileModal
          profile={selected}
          currentUid={currentUid}
          friendship={getRelationship(selected.uid)}
          onClose={() => setSelected(null)}
          onSignIn={onSignIn}
          onSendRequest={onSendRequest}
          onAcceptRequest={onAcceptRequest}
          onRemoveFriendship={onRemoveFriendship}
          onOpenChat={onOpenChat}
          onEditOwnProfile={onEditOwnProfile}
        />
      )}
    </div>
  );
}
