import { Palette } from 'lucide-react';
import type { MainTab, UserAccount } from '../types/anistream';
import { AvatarView } from './AvatarView';

interface NavbarProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  account: UserAccount | null;
  authLoading: boolean;
  pendingRequests?: number;
  unreadChats?: number;
  onSignIn: () => void;
  onOpenTheme: () => void;
}

const NAV_ITEMS: { id: MainTab; label: string }[] = [
  { id: 'inicio', label: 'Início' },
  { id: 'explorar', label: 'Explorar' },
  { id: 'ranking', label: 'Ranking' },
  { id: 'top100', label: 'Top 100' },
  { id: 'loja', label: 'Loja' },
  { id: 'amigos', label: 'Amigos' },
  { id: 'perfil', label: 'Perfil' },
];

export function Navbar({
  activeTab,
  onSelectTab,
  account,
  authLoading,
  pendingRequests = 0,
  unreadChats = 0,
  onSignIn,
  onOpenTheme,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 bg-canvas/90 backdrop-blur-md border-b border-white/[0.08]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('inicio')}
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg"
        >
          <img
            src="/assets/aistudio/T_f30c9137.png"
            alt="TFanimes"
            className="w-8 h-8 rounded-lg object-cover shrink-0 border border-white/10"
          />
          <span className="font-display text-lg font-extrabold tracking-tight text-white">
            TFanimes
          </span>
        </button>

        {/* Zone 2: 5 clean single-line text navigation links */}
        <nav aria-label="Navegação principal" className="hidden md:flex items-center gap-6">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none ${
                  active ? 'text-white' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  {item.label}
                  {item.id === 'amigos' && (pendingRequests + unreadChats) > 0 && (
                    <span
                      title={
                        pendingRequests > 0 && unreadChats > 0
                          ? `${pendingRequests} pedido(s) e ${unreadChats} conversa(s) não lida(s)`
                          : pendingRequests > 0
                          ? `${pendingRequests} pedido(s) pendente(s)`
                          : `${unreadChats} conversa(s) não lida(s)`
                      }
                      className="px-1.5 py-0.5 rounded-full bg-amber-500 text-[#090b10] text-[10px] font-bold leading-none tabular-nums"
                    >
                      {pendingRequests + unreadChats}
                    </span>
                  )}
                </span>
                {active && (
                  <span className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-accent rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme button + primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenTheme}
            title="Personalizar cores do tema"
            aria-label="Personalizar cores do tema"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/[0.08] border border-white/[0.08] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Palette className="w-4 h-4" />
          </button>

          {authLoading ? (
            <div className="w-24 h-9 rounded-lg bg-white/5 animate-pulse" />
          ) : account ? (
            <button
              type="button"
              onClick={() => onSelectTab('perfil')}
              className="inline-flex items-center gap-2.5 py-1.5 px-2.5 rounded-lg hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <AvatarView
                name={account.displayName}
                color={account.color}
                avatarUrl={account.avatarUrl}
                frameId={account.equippedFrame}
                sizeClass="w-7 h-7 rounded-full"
                textClass="text-xs"
              />
              <span className="hidden sm:inline text-sm font-medium text-white max-w-[110px] truncate">
                {account.displayName}
              </span>
              <span className="font-mono tabular-nums text-xs font-medium text-amber-400">
                {account.points} pts
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
            >
              Entrar
            </button>
          )}
        </div>
      </div>

      {/* Slim mobile navigation bar (keeps total sticky height compact) */}
      <nav
        aria-label="Navegação móvel"
        className="md:hidden flex items-center gap-1 px-3 pb-2 overflow-x-auto no-scrollbar border-t border-white/[0.05] pt-1.5"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex-1 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                active ? 'bg-accent text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <span className="inline-flex items-center justify-center gap-1">
                {item.label}
                {item.id === 'amigos' && (pendingRequests + unreadChats) > 0 && (
                  <span className="px-1 py-0.5 rounded-full bg-amber-500 text-[#090b10] text-[9px] font-bold leading-none tabular-nums">
                    {pendingRequests + unreadChats}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </nav>
    </header>
  );
}
