import { useState } from 'react';
import { Tv } from 'lucide-react';
import {
  AD_DAILY_LIMIT,
  AD_REWARD_POINTS,
  getShopItem,
  SHOP_ITEMS,
} from '../data/shopItems';
import { buyShopItem, equipShopItem, getAdRewardsToday } from '../lib/firestoreService';
import type { ShopCategory, ShopItem, UserAccount } from '../types/anistream';
import { AvatarView } from './AvatarView';
import { BannerArtwork, FrameGojoOverlay } from './BannerArtwork';
import { RewardAdModal } from './RewardAdModal';
import { useToast } from './ToastProvider';

interface ShopViewProps {
  account: UserAccount | null;
  onSignIn: () => void;
  onAccountUpdated: (account: UserAccount) => void;
}

const CATEGORIES: { id: ShopCategory; label: string; count: number }[] = [
  { id: 'frame', label: 'Molduras', count: SHOP_ITEMS.filter((i) => i.type === 'frame').length },
  { id: 'banner', label: 'Banners', count: SHOP_ITEMS.filter((i) => i.type === 'banner').length },
  { id: 'title', label: 'Títulos', count: SHOP_ITEMS.filter((i) => i.type === 'title').length },
];

export function ShopView({ account, onSignIn, onAccountUpdated }: ShopViewProps) {
  const { notify } = useToast();
  const [category, setCategory] = useState<ShopCategory>('frame');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<ShopItem | null>(null);
  const [showAdModal, setShowAdModal] = useState(false);

  const items = SHOP_ITEMS.filter((i) => i.type === category);

  const previewFrameId =
    previewItem?.type === 'frame' ? previewItem.id : account?.equippedFrame;
  const previewBannerItem =
    previewItem?.type === 'banner'
      ? previewItem
      : getShopItem(account?.equippedBanner);
  const previewTitleItem =
    previewItem?.type === 'title'
      ? previewItem
      : getShopItem(account?.equippedTitle);

  const handleAction = async (item: ShopItem) => {
    if (!account) {
      notify('Entre na sua conta para comprar ou equipar itens.', 'info');
      onSignIn();
      return;
    }
    setBusyId(item.id);
    try {
      const owned = account.ownedItems.includes(item.id);
      if (owned) {
        const updated = await equipShopItem(account, item);
        onAccountUpdated(updated);
        setPreviewItem(null);
        const equippedNow =
          updated.equippedFrame === item.id ||
          updated.equippedBanner === item.id ||
          updated.equippedTitle === item.id;
        notify(equippedNow ? `${item.name} equipado.` : `${item.name} removido.`, 'success');
      } else {
        const updated = await buyShopItem(account, item);
        onAccountUpdated(updated);
        setPreviewItem(null);
        notify(`Compra concluída! ${item.name} foi equipado.`, 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Não foi possível concluir a ação.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-white/[0.08] pb-8">
        <div className="space-y-2 max-w-xl">
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            Loja de Personalização
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            Clique em qualquer item para testar no seu perfil ao vivo. Cada moldura e banner tem seu próprio cenário, forma e animação exclusiva.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {account ? (
            <>
              <button
                type="button"
                disabled={getAdRewardsToday(account) >= AD_DAILY_LIMIT}
                onClick={() => setShowAdModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-default tabular-nums"
              >
                <Tv className="w-4 h-4" />
                {getAdRewardsToday(account) >= AD_DAILY_LIMIT
                  ? `Limite diário (${AD_DAILY_LIMIT}/${AD_DAILY_LIMIT})`
                  : `Ver anúncio · +${AD_REWARD_POINTS} pts (${getAdRewardsToday(account)}/${AD_DAILY_LIMIT})`}
              </button>
              <div className="text-right">
                <p className="text-xs text-slate-400">Seu saldo</p>
                <p className="font-mono text-2xl font-bold text-amber-400 tabular-nums">
                  {account.points} pts
                </p>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="px-5 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-semibold transition-colors"
            >
              Entrar para comprar
            </button>
          )}
        </div>
      </div>

      {/* Live Profile Preview (works for logged in and visitors) */}
      <div className="rounded-2xl overflow-hidden border border-white/[0.08] bg-surface">
        <div
          className={`relative z-0 h-28 sm:h-32 overflow-hidden transition-all duration-300 ${
            previewBannerItem
              ? previewBannerItem.css
              : 'bg-gradient-to-r from-accent/25 via-elevated to-surface'
          }`}
        >
          <BannerArtwork bannerCss={previewBannerItem?.css} />
        </div>
        <div className="relative z-10 px-6 pb-5 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-start gap-4 min-w-0">
            <div className="-mt-8 shrink-0 self-start">
              <AvatarView
                name={account?.displayName || 'TFanimes'}
                color={account?.color || '#7c5cff'}
                avatarUrl={account?.avatarUrl}
                frameId={previewFrameId}
                sizeClass="w-16 h-16 rounded-full"
                textClass="text-2xl"
              />
            </div>
            <div className="pt-1 sm:pt-3 space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-display text-lg font-bold text-white">
                  {account?.displayName || 'Seu Perfil'}
                </p>
                {previewTitleItem && (
                  <span className={`title-badge ${previewTitleItem.css}`}>
                    {previewTitleItem.label || previewTitleItem.name}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                {previewItem
                  ? `Testando: ${previewItem.name}`
                  : 'Prévia em tempo real — clique em um card abaixo para testar'}
              </p>
            </div>
          </div>

          {previewItem && (
            <button
              type="button"
              onClick={() => setPreviewItem(null)}
              className="text-xs font-medium text-slate-400 hover:text-white transition-colors"
            >
              Limpar prévia
            </button>
          )}
        </div>
      </div>

      {/* Segmented Category Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-surface border border-white/[0.08] w-fit">
        {CATEGORIES.map((cat) => {
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                active ? 'bg-accent text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {cat.label} ({cat.count})
            </button>
          );
        })}
      </div>

      {/* Items Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {items.map((item) => {
          const owned = Boolean(account?.ownedItems.includes(item.id));
          const equipped =
            account?.equippedFrame === item.id ||
            account?.equippedBanner === item.id ||
            account?.equippedTitle === item.id;
          const isPreviewing = previewItem?.id === item.id;
          const busy = busyId === item.id;
          const canAfford = (account?.points || 0) >= item.price;

          return (
            <div
              key={item.id}
              onClick={() => setPreviewItem(item)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setPreviewItem(item);
                }
              }}
              className={`rounded-2xl bg-surface border p-4 flex flex-col justify-between gap-4 cursor-pointer transition-colors ${
                isPreviewing
                  ? 'border-accent'
                  : 'border-white/[0.08] hover:border-white/20'
              }`}
            >
              <div className="space-y-3">
                {item.type === 'frame' && (
                  <div className="h-24 flex items-center justify-center rounded-xl bg-[#07090e]">
                    <div className={`avatar-frame w-12 h-12 rounded-full ${item.css}`}>
                      <div className="relative z-[2] w-full h-full rounded-[inherit] bg-[#1b2233] flex items-center justify-center text-sm font-bold text-slate-200">
                        A
                      </div>
                      <FrameGojoOverlay frameCss={item.css} />
                    </div>
                  </div>
                )}
                {item.type === 'banner' && (
                  <div
                    className={`relative h-24 rounded-xl overflow-hidden border border-white/[0.08] ${item.css}`}
                  >
                    <BannerArtwork bannerCss={item.css} />
                  </div>
                )}
                {item.type === 'title' && (
                  <div className="h-24 flex flex-col items-center justify-center gap-1.5 rounded-xl bg-[#07090e] px-2 text-center">
                    <span className={`title-badge ${item.css}`}>
                      {item.label || item.name}
                    </span>
                    {item.anime && (
                      <span className="text-[11px] text-slate-500">{item.anime}</span>
                    )}
                  </div>
                )}

                <div>
                  <h3 className="text-sm font-semibold text-white">{item.name}</h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">{item.desc}</p>
                </div>
              </div>

              <button
                type="button"
                disabled={busy || (!owned && account !== null && !canAfford)}
                onClick={(e) => {
                  e.stopPropagation();
                  void handleAction(item);
                }}
                className={`w-full py-2.5 rounded-lg text-xs font-semibold transition-colors tabular-nums disabled:opacity-50 ${
                  equipped
                    ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/20'
                    : owned
                    ? 'bg-accent hover:bg-accent-hover text-white'
                    : 'bg-amber-500 hover:bg-amber-400 text-[#090b10]'
                }`}
              >
                {busy
                  ? 'Salvando...'
                  : equipped
                  ? 'Equipado'
                  : owned
                  ? 'Equipar'
                  : `Comprar · ${item.price} pts`}
              </button>
            </div>
          );
        })}
      </div>

      {showAdModal && account && (
        <RewardAdModal
          account={account}
          onClose={() => setShowAdModal(false)}
          onAccountUpdated={onAccountUpdated}
        />
      )}
    </div>
  );
}
