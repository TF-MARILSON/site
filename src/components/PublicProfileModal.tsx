import { useState } from 'react';
import { Ban, Check, Copy, Flag, MessageCircle, Pencil, UserMinus, UserPlus, X } from 'lucide-react';
import { getShopItem } from '../data/shopItems';
import type { Friendship, PublicProfile, UserAccount } from '../types/anistream';
import { AvatarView } from './AvatarView';
import { BannerArtwork } from './BannerArtwork';
import { ReportModal } from './ReportModal';
import { useToast } from './ToastProvider';

interface PublicProfileModalProps {
  profile: PublicProfile;
  currentUid?: string;
  currentAccount?: UserAccount | null;
  friendship?: Friendship | null;
  onClose: () => void;
  onSignIn?: () => void;
  onSendRequest?: (recipientUid: string) => Promise<void>;
  onAcceptRequest?: (friendshipId: string) => Promise<void>;
  onRemoveFriendship?: (friendshipId: string) => Promise<void>;
  onToggleBlock?: (targetUid: string) => Promise<void>;
  onOpenChat?: (friendshipId: string) => void;
  onEditOwnProfile?: () => void;
}

export function PublicProfileModal({
  profile,
  currentUid,
  currentAccount,
  friendship,
  onClose,
  onSignIn,
  onSendRequest,
  onAcceptRequest,
  onRemoveFriendship,
  onToggleBlock,
  onOpenChat,
  onEditOwnProfile,
}: PublicProfileModalProps) {
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);
  const [showReport, setShowReport] = useState(false);

  const bannerItem = getShopItem(profile.equippedBanner);
  const titleItem = getShopItem(profile.equippedTitle);
  const isSelf = Boolean(currentUid && currentUid === profile.uid);
  const isBlocked = Boolean(currentAccount?.blockedUids?.includes(profile.uid));

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(profile.publicCode);
      notify(`ID ${profile.publicCode} copiado.`, 'success');
    } catch {
      notify(`ID: ${profile.publicCode}`, 'info');
    }
  };

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Não foi possível concluir a ação.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const showFriendControls = !isSelf && (onSendRequest || onAcceptRequest || onRemoveFriendship || onOpenChat || onSignIn);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Perfil de ${profile.displayName}`}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-2xl overflow-hidden bg-surface border border-white/[0.08] shadow-2xl animate-fade-in"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar perfil"
          className="absolute top-3 right-3 z-20 p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-slate-200 hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Banner */}
        <div
          className={`relative z-0 h-32 overflow-hidden ${
            bannerItem
              ? bannerItem.css
              : 'bg-gradient-to-r from-accent/25 via-elevated to-surface'
          }`}
        >
          <BannerArtwork bannerCss={bannerItem?.css} />
        </div>

        {/* Profile Body */}
        <div className="relative z-10 px-6 pb-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start gap-4">
            <div className="-mt-10 shrink-0 self-start">
              <AvatarView
                name={profile.displayName}
                color={profile.color}
                avatarUrl={profile.avatarUrl}
                frameId={profile.equippedFrame}
                sizeClass="w-20 h-20 rounded-full"
                textClass="text-3xl"
              />
            </div>

            <div className="pt-1 sm:pt-3 min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl font-extrabold text-white truncate">
                  {profile.displayName}
                </h2>
                {titleItem && (
                  <span className={`title-badge ${titleItem.css}`}>
                    {titleItem.label || titleItem.name}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => void copyId()}
                className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-400 hover:text-white transition-colors"
                title="Copiar ID público"
              >
                {profile.publicCode}
                <Copy className="w-3 h-3" />
              </button>
            </div>
          </div>

          {profile.bio ? (
            <p className="text-sm text-slate-300 leading-relaxed border-t border-white/[0.06] pt-4">
              {profile.bio}
            </p>
          ) : (
            <p className="text-xs text-slate-500 border-t border-white/[0.06] pt-4">
              Este usuário ainda não escreveu uma bio.
            </p>
          )}

          {isSelf && onEditOwnProfile && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditOwnProfile();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
                Editar nome e perfil
              </button>
            </div>
          )}

          {showFriendControls && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]">
              {!currentUid ? (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Entrar para adicionar
                </button>
              ) : !friendship ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onSendRequest && void runAction(() => onSendRequest(profile.uid))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {busy ? 'Enviando...' : 'Adicionar amigo'}
                </button>
              ) : friendship.status === 'accepted' ? (
                <>
                  {onOpenChat && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenChat(friendship.id);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Enviar mensagem
                    </button>
                  )}
                  {onRemoveFriendship && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runAction(() => onRemoveFriendship(friendship.id))}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/[0.05] hover:bg-rose-500/15 border border-white/[0.08] hover:border-rose-500/35 text-slate-300 hover:text-rose-200 text-xs font-medium transition-colors"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      Remover amigo
                    </button>
                  )}
                </>
              ) : friendship.recipientUid === currentUid ? (
                <>
                  {onAcceptRequest && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runAction(() => onAcceptRequest(friendship.id))}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#090b10] text-xs font-bold transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {busy ? 'Aceitando...' : 'Aceitar pedido'}
                    </button>
                  )}
                  {onRemoveFriendship && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runAction(() => onRemoveFriendship(friendship.id))}
                      className="px-3.5 py-2 rounded-lg bg-white/[0.05] hover:bg-rose-500/15 border border-white/[0.08] text-slate-300 hover:text-rose-200 text-xs font-medium transition-colors"
                    >
                      Recusar
                    </button>
                  )}
                </>
              ) : (
                <>
                  <span className="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-medium">
                    Pedido enviado
                  </span>
                  {onRemoveFriendship && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runAction(() => onRemoveFriendship(friendship.id))}
                      className="px-3.5 py-2 rounded-lg bg-white/[0.05] hover:bg-rose-500/15 border border-white/[0.08] text-slate-300 hover:text-rose-200 text-xs font-medium transition-colors"
                    >
                      Cancelar
                    </button>
                  )}
                </>
              )}
            </div>
          )}
          {!isSelf && currentAccount && (
            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-white/[0.06] text-xs">
              {onToggleBlock && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runAction(() => onToggleBlock(profile.uid))}
                  className="inline-flex items-center gap-1.5 text-slate-400 hover:text-rose-300 transition-colors"
                >
                  <Ban className="w-3.5 h-3.5" />
                  {isBlocked ? 'Desbloquear usuário' : 'Bloquear usuário'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowReport(true)}
                className="inline-flex items-center gap-1.5 text-slate-400 hover:text-amber-300 transition-colors"
              >
                <Flag className="w-3.5 h-3.5" />
                Denunciar perfil
              </button>
            </div>
          )}
        </div>
      </div>

      {showReport && currentAccount && (
        <ReportModal
          reporter={currentAccount}
          targetType="user"
          targetId={profile.uid}
          targetUid={profile.uid}
          targetLabel={`${profile.displayName} (${profile.publicCode})`}
          onClose={() => setShowReport(false)}
        />
      )}
    </div>
  );
}
