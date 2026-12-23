import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { Play } from 'lucide-react';
import {
  acceptFriendRequest,
  checkUserRoles,
  ensureUserAccount,
  fetchAnimeStats,
  fetchCatalog,
  fetchLatestEpisodes,
  fetchPublicProfileByUid,
  fetchTop100,
  fetchUserHistory,
  getChatReadMap,
  isFriendshipUnread,
  removeFriendship,
  sendFriendRequest,
  subscribeFriendships,
  updateBlockedUids,
  updateUserLists,
} from './lib/firestoreService';
import { auth, googleProvider } from './lib/firebase';
import { formatTime, safeImageUrl } from './lib/validators';
import type {
  Anime,
  AnimeStats,
  Friendship,
  LatestEpisode,
  MainTab,
  PublicProfile,
  Top100Request,
  UserAccount,
  WatchHistoryEntry,
} from './types/anistream';
import { AdminPanelModal } from './components/AdminPanelModal';
import { AnimeCard } from './components/AnimeCard';
import { DiscoverySections } from './components/DiscoverySections';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExploreView } from './components/ExploreView';
import { FriendsView } from './components/FriendsView';
import { HeroSection } from './components/HeroSection';
import { LegalModal, type LegalDocKey } from './components/LegalModal';
import { Navbar } from './components/Navbar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PlayerModal } from './components/PlayerModal';
import { ProfileView } from './components/ProfileView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RankingsView } from './components/RankingsView';
import { ShopView } from './components/ShopView';
import { ThemeModal } from './components/ThemeModal';
import { ToastProvider, useToast } from './components/ToastProvider';
import { Top100View } from './components/Top100View';

const HOME_FILTERS = ['Todos', 'Ação', 'Fantasia', 'Sci-Fi', 'Aventura', 'Drama', 'Comédia', 'Dublado', 'Legendado', 'Dub/Leg'];

const TAB_TO_PATH: Record<MainTab, string> = {
  inicio: '/',
  explorar: '/explorar',
  ranking: '/ranking',
  top100: '/top100',
  loja: '/loja',
  amigos: '/amigos',
  perfil: '/perfil',
};

function parseRoute(pathname: string, search: string): {
  tab: MainTab;
  animeId: string | null;
  epNumber: number | null;
  legalDoc: LegalDocKey | null;
} {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/termos') return { tab: 'inicio', animeId: null, epNumber: null, legalDoc: 'termos' };
  if (clean === '/privacidade') return { tab: 'inicio', animeId: null, epNumber: null, legalDoc: 'privacidade' };
  if (clean === '/dmca') return { tab: 'inicio', animeId: null, epNumber: null, legalDoc: 'dmca' };
  if (clean.startsWith('/anime/')) {
    const animeId = decodeURIComponent(clean.slice('/anime/'.length)).trim() || null;
    const epParam = new URLSearchParams(search).get('ep');
    const parsedEp = epParam ? Number(epParam) : NaN;
    return {
      tab: 'inicio',
      animeId,
      epNumber: Number.isFinite(parsedEp) && parsedEp >= 1 ? Math.floor(parsedEp) : null,
      legalDoc: null,
    };
  }
  const tabEntry = (Object.entries(TAB_TO_PATH) as [MainTab, string][]).find(([, p]) => p === clean);
  return { tab: tabEntry ? tabEntry[0] : 'inicio', animeId: null, epNumber: null, legalDoc: null };
}

function AniStreamShell() {
  const { notify } = useToast();

  const [authReady, setAuthReady] = useState(false);
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isUploader, setIsUploader] = useState(false);
  const [isModerator, setIsModerator] = useState(false);

  const [cloudAnimes, setCloudAnimes] = useState<Anime[]>([]);
  const [cloudTop100, setCloudTop100] = useState<Top100Request[]>([]);
  const [animeStats, setAnimeStats] = useState<AnimeStats[]>([]);
  const [latestEpisodes, setLatestEpisodes] = useState<LatestEpisode[]>([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [history, setHistory] = useState<WatchHistoryEntry[]>([]);

  const initialRoute = useMemo(() => parseRoute(window.location.pathname, window.location.search), []);

  const [activeTab, setActiveTabState] = useState<MainTab>(initialRoute.tab);
  const [exploreMode, setExploreMode] = useState<'animes' | 'perfis'>('animes');
  const [homeFilter, setHomeFilter] = useState('Todos');
  const [activeAnime, setActiveAnime] = useState<Anime | null>(null);
  const [initialEpisodeNumber, setInitialEpisodeNumber] = useState<number | null>(initialRoute.epNumber);
  const [pendingAnimeId, setPendingAnimeId] = useState<string | null>(initialRoute.animeId);
  const [legalDoc, setLegalDoc] = useState<LegalDocKey | null>(initialRoute.legalDoc);
  const [adminOpen, setAdminOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);

  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [friendProfiles, setFriendProfiles] = useState<Record<string, PublicProfile>>({});
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [readVersion, setReadVersion] = useState(0);

  const setActiveTab = useCallback((tab: MainTab, pushUrl = true) => {
    setActiveTabState(tab);
    if (pushUrl) {
      const targetPath = TAB_TO_PATH[tab];
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
  }, []);

  const openLegalDoc = useCallback((docKey: LegalDocKey | null, pushUrl = true) => {
    setLegalDoc(docKey);
    if (pushUrl) {
      const targetPath = docKey ? `/${docKey}` : TAB_TO_PATH[activeTab];
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
  }, [activeTab]);

  const animes = cloudAnimes;
  const top100 = cloudTop100;
  const featuredAnime = useMemo(
    () => animes.find((a) => a.featured) || animes[0] || null,
    [animes]
  );

  const refreshLatestEpisodes = useCallback(async () => {
    try {
      const list = await fetchLatestEpisodes(12);
      setLatestEpisodes(list);
    } catch {
      // Keep current list on transient fetch error
    }
  }, []);

  const refreshAnimeStats = useCallback(async () => {
    try {
      const list = await fetchAnimeStats(50);
      setAnimeStats(list);
    } catch {
      // Keep current stats on transient fetch error
    }
  }, []);

  const refreshCatalog = useCallback(async () => {
    try {
      const list = await fetchCatalog();
      setCloudAnimes(list);
      void refreshLatestEpisodes();
    } catch {
      // Keep current list on transient fetch error
    } finally {
      setCatalogLoaded(true);
    }
  }, [refreshLatestEpisodes]);

  const refreshTop100 = useCallback(async () => {
    try {
      const list = await fetchTop100();
      setCloudTop100(list);
    } catch {
      // Keep current ranking on transient fetch error
    }
  }, []);

  const handleOpenAnime = useCallback((anime: Anime, episodeNumber: number | null = null) => {
    setInitialEpisodeNumber(episodeNumber);
    setActiveAnime(anime);
    setPendingAnimeId(null);
    const epQuery = episodeNumber ? `?ep=${episodeNumber}` : '';
    const targetUrl = `/anime/${encodeURIComponent(anime.id)}${epQuery}`;
    if (window.location.pathname + window.location.search !== targetUrl) {
      window.history.pushState({}, '', targetUrl);
    }
  }, []);

  const handleClosePlayer = useCallback(() => {
    setActiveAnime(null);
    setInitialEpisodeNumber(null);
    const targetPath = TAB_TO_PATH[activeTab];
    if (window.location.pathname.startsWith('/anime/')) {
      window.history.pushState({}, '', targetPath);
    }
  }, [activeTab]);

  // Resolve deep-linked anime once catalog loads
  useEffect(() => {
    if (!catalogLoaded || !pendingAnimeId) return;
    const match = cloudAnimes.find((a) => a.id === pendingAnimeId);
    if (match) {
      setActiveAnime(match);
    }
    setPendingAnimeId(null);
  }, [catalogLoaded, pendingAnimeId, cloudAnimes]);

  // Sync browser Back/Forward navigation
  useEffect(() => {
    const onPopState = () => {
      const route = parseRoute(window.location.pathname, window.location.search);
      setActiveTabState(route.tab);
      setLegalDoc(route.legalDoc);
      if (route.animeId) {
        const match = cloudAnimes.find((a) => a.id === route.animeId);
        if (match) {
          setInitialEpisodeNumber(route.epNumber);
          setActiveAnime(match);
        } else {
          setPendingAnimeId(route.animeId);
          setInitialEpisodeNumber(route.epNumber);
        }
      } else {
        setActiveAnime(null);
        setInitialEpisodeNumber(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [cloudAnimes]);

  const handleViewCounted = useCallback((animeId: string, nextViews: number) => {
    setAnimeStats((prev) => {
      const rest = prev.filter((s) => s.animeId !== animeId);
      const updated = [...rest, { animeId, views: nextViews, updatedAt: null }];
      updated.sort((a, b) => b.views - a.views);
      return updated;
    });
  }, []);

  const handleReadStateChange = useCallback(() => {
    setReadVersion((v) => v + 1);
  }, []);

  const handleGoToFriends = useCallback(() => {
    setActiveTab('amigos');
  }, []);

  // Load public catalog, Top 100, stats & latest episodes on boot
  useEffect(() => {
    void Promise.all([
      refreshCatalog(),
      refreshTop100(),
      refreshAnimeStats(),
    ]);
  }, [refreshCatalog, refreshTop100, refreshAnimeStats]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setAccount(null);
        setIsAdmin(false);
        setIsUploader(false);
        setIsModerator(false);
        setHistory([]);
        setAuthReady(true);
        return;
      }

      try {
        const [acc, roles, hist] = await Promise.all([
          ensureUserAccount(firebaseUser),
          checkUserRoles(firebaseUser),
          fetchUserHistory(firebaseUser.uid),
        ]);
        setAccount(acc);
        setIsAdmin(roles.isAdmin);
        setIsUploader(roles.isUploader);
        setIsModerator(roles.isModerator);
        setHistory(hist);
      } catch {
        notify('Não foi possível sincronizar seu perfil agora.', 'error');
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [notify]);

  // Live subscription to signed-in user's friendships & pending requests
  useEffect(() => {
    if (!account?.uid) {
      setFriendships([]);
      setFriendProfiles({});
      setSelectedChatId(null);
      return;
    }
    const unsub = subscribeFriendships(account.uid, (list) => {
      setFriendships(list);
    });
    return () => unsub();
  }, [account?.uid]);

  // Fetch public profiles for any friend / requester UID not yet cached
  useEffect(() => {
    if (!account?.uid || friendships.length === 0) return;
    const needed = new Set<string>();
    for (const f of friendships) {
      for (const u of f.users) {
        if (u !== account.uid && !friendProfiles[u]) {
          needed.add(u);
        }
      }
    }
    if (needed.size === 0) return;
    let cancelled = false;
    void Promise.all(
      Array.from(needed).map(async (uid) => {
        try {
          const profile = await fetchPublicProfileByUid(uid);
          return profile ? ([uid, profile] as const) : null;
        } catch {
          return null;
        }
      })
    ).then((entries) => {
      if (cancelled) return;
      const updates: Record<string, PublicProfile> = {};
      for (const entry of entries) {
        if (entry) updates[entry[0]] = entry[1];
      }
      if (Object.keys(updates).length > 0) {
        setFriendProfiles((prev) => ({ ...prev, ...updates }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [account?.uid, friendships, friendProfiles]);

  const pendingFriendRequests = useMemo(
    () =>
      account
        ? friendships.filter((f) => f.status === 'pending' && f.recipientUid === account.uid).length
        : 0,
    [account, friendships]
  );

  const unreadChats = useMemo(() => {
    if (!account) return 0;
    const readMap = getChatReadMap();
    return friendships.filter((f) => isFriendshipUnread(f, account.uid, readMap)).length;
  }, [account, friendships, readVersion]);

  const handleToggleBlock = useCallback(async (targetUid: string) => {
    if (!account) return;
    const current = account.blockedUids || [];
    const exists = current.includes(targetUid);
    const next = exists ? current.filter((id) => id !== targetUid) : [...current, targetUid];
    setAccount({ ...account, blockedUids: next });
    try {
      await updateBlockedUids(account.uid, next);
      notify(exists ? 'Usuário desbloqueado.' : 'Usuário bloqueado.', 'info');
    } catch {
      setAccount(account);
      notify('Não foi possível atualizar a lista de bloqueios.', 'error');
    }
  }, [account, notify]);

  const handleSendFriendRequest = async (recipientUid: string) => {
    if (!account) {
      void handleSignIn();
      return;
    }
    await sendFriendRequest(account.uid, recipientUid);
    notify('Pedido de amizade enviado.', 'success');
  };

  const handleAcceptFriendRequest = async (friendshipId: string) => {
    await acceptFriendRequest(friendshipId);
    notify('Pedido aceito! Vocês agora são amigos.', 'success');
  };

  const handleRemoveFriendship = async (friendshipId: string) => {
    await removeFriendship(friendshipId);
    if (selectedChatId === friendshipId) setSelectedChatId(null);
    notify('Vínculo atualizado.', 'info');
  };

  const handleOpenFriendChat = (friendshipId: string) => {
    setSelectedChatId(friendshipId);
    setActiveTab('amigos');
  };

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      notify('Login realizado com sucesso.', 'success');
    } catch {
      notify('Login cancelado ou bloqueado pelo navegador.', 'info');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setActiveTab('inicio');
      notify('Você saiu da sua conta.', 'info');
    } catch {
      notify('Não foi possível encerrar a sessão.', 'error');
    }
  };

  const handleToggleFavorite = async (animeId: string) => {
    if (!account) {
      notify('Entre na sua conta para favoritar animes.', 'info');
      void handleSignIn();
      return;
    }
    const exists = account.favorites.includes(animeId);
    const nextFavs = exists
      ? account.favorites.filter((id) => id !== animeId)
      : [...account.favorites, animeId];
    setAccount({ ...account, favorites: nextFavs });
    try {
      await updateUserLists(account.uid, nextFavs, account.watchLater);
      notify(exists ? 'Removido dos favoritos.' : 'Adicionado aos favoritos.', 'success');
    } catch {
      setAccount(account);
      notify('Falha ao atualizar favoritos.', 'error');
    }
  };

  const handleToggleWatchLater = async (animeId: string) => {
    if (!account) {
      notify('Entre na sua conta para salvar em Assistir Depois.', 'info');
      void handleSignIn();
      return;
    }
    const exists = account.watchLater.includes(animeId);
    const nextList = exists
      ? account.watchLater.filter((id) => id !== animeId)
      : [...account.watchLater, animeId];
    setAccount({ ...account, watchLater: nextList });
    try {
      await updateUserLists(account.uid, account.favorites, nextList);
      notify(exists ? 'Removido de Assistir Depois.' : 'Salvo em Assistir Depois.', 'success');
    } catch {
      setAccount(account);
      notify('Falha ao atualizar sua lista.', 'error');
    }
  };

  const filteredHomeAnimes = useMemo(() => {
    return animes.filter((a) => {
      if (homeFilter === 'Todos') return true;
      if (homeFilter === 'Dublado') return a.type === 'Dublado' || a.type === 'Dub/Leg';
      if (homeFilter === 'Legendado') return a.type === 'Legendado' || a.type === 'Dub/Leg';
      return a.genre === homeFilter || a.type === homeFilter;
    });
  }, [animes, homeFilter]);

  const activeHistory = activeAnime
    ? history.find((h) => h.animeId === activeAnime.id) || null
    : null;

  const refreshAccountAfterTop100 = async () => {
    await refreshTop100();
    if (auth.currentUser) {
      const fresh = await ensureUserAccount(auth.currentUser);
      setAccount(fresh);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-slate-100">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        account={account}
        authLoading={!authReady}
        pendingRequests={pendingFriendRequests}
        unreadChats={unreadChats}
        onSignIn={() => void handleSignIn()}
        onOpenTheme={() => setThemeOpen(true)}
      />

      <main className="flex-1">
        {activeTab === 'inicio' && (
          <div className="animate-fade-in">
            {featuredAnime && (
              <HeroSection
                anime={featuredAnime}
                isFavorite={Boolean(account?.favorites.includes(featuredAnime.id))}
                onWatch={(a) => handleOpenAnime(a, null)}
                onToggleFavorite={(id) => void handleToggleFavorite(id)}
              />
            )}

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-12">
              {/* Continue Watching */}
              {account && history.length > 0 && (
                <section className="space-y-4">
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight">
                    Continuar assistindo
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {history.slice(0, 4).map((entry) => {
                      const target = animes.find((a) => a.id === entry.animeId);
                      if (!target) return null;
                      const pct =
                        entry.durationSeconds > 0
                          ? Math.min(100, Math.round((entry.progressSeconds / entry.durationSeconds) * 100))
                          : 0;
                      return (
                        <button
                          key={entry.animeId}
                          type="button"
                          onClick={() => handleOpenAnime(target, null)}
                          className="group flex items-center gap-3 p-3 rounded-xl bg-surface border border-white/[0.08] hover:border-accent/50 text-left transition-colors"
                        >
                          {safeImageUrl(entry.coverUrl) ? (
                            <img
                              src={safeImageUrl(entry.coverUrl)}
                              alt={entry.animeTitle}
                              referrerPolicy="no-referrer"
                              className="w-14 h-20 object-cover rounded-lg shrink-0 bg-elevated"
                            />
                          ) : (
                            <div className="w-14 h-20 rounded-lg shrink-0 bg-elevated flex items-center justify-center">
                              <Play className="w-5 h-5 text-slate-500" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <p className="text-sm font-semibold text-white truncate group-hover:text-accent-soft transition-colors">
                              {entry.animeTitle}
                            </p>
                            <p className="text-xs text-slate-400 truncate tabular-nums">
                              Ep. {entry.episodeNumber} · {formatTime(entry.progressSeconds)}
                            </p>
                            <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
                              <div
                                className="h-full bg-accent"
                                style={{ width: `${Math.max(pct, 6)}%` }}
                              />
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Discovery Sections: Últimos episódios, Mais assistidos & Recomendações */}
              {catalogLoaded && animes.length > 0 && (
                <DiscoverySections
                  animes={animes}
                  latestEpisodes={latestEpisodes}
                  animeStats={animeStats}
                  account={account}
                  history={history}
                  onOpenAnime={handleOpenAnime}
                />
              )}

              {/* Catalog Section */}
              <section className="space-y-6">
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                    <div className="space-y-1">
                      <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                        Catálogo
                      </h2>
                      <p className="text-sm text-slate-400">
                        Ganhe +10 pontos a cada 15 minutos assistidos com sua conta conectada.
                      </p>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums shrink-0">
                      {filteredHomeAnimes.length} título(s)
                    </span>
                  </div>

                  {/* Interactive Filter Bar — wraps cleanly with zero clipping */}
                  <div className="flex flex-wrap items-center gap-1 p-1.5 rounded-xl bg-surface border border-white/[0.08]">
                    {HOME_FILTERS.map((f) => {
                      const active = homeFilter === f;
                      return (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setHomeFilter(f)}
                          aria-pressed={active}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                            active ? 'bg-accent text-white' : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
                          }`}
                        >
                          {f}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {!catalogLoaded ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-6">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="space-y-2.5 animate-pulse">
                        <div className="aspect-[3/4] rounded-xl bg-white/[0.05]" />
                        <div className="h-4 w-3/4 rounded bg-white/[0.05]" />
                        <div className="h-3 w-1/2 rounded bg-white/[0.05]" />
                      </div>
                    ))}
                  </div>
                ) : animes.length === 0 ? (
                  <div className="rounded-2xl border border-white/[0.08] bg-surface/60 py-16 px-4 text-center space-y-3">
                    <p className="font-display text-lg font-bold text-white">
                      Nenhum anime cadastrado ainda
                    </p>
                    <p className="text-sm text-slate-400 max-w-md mx-auto">
                      {isAdmin || isUploader
                        ? 'Abra o painel de gerenciamento para cadastrar seu primeiro anime e episódios.'
                        : 'O catálogo está sendo preparado pela equipe. Volte em breve para conferir as novidades.'}
                    </p>
                    {(isAdmin || isUploader) && (
                      <button
                        type="button"
                        onClick={() => setAdminOpen(true)}
                        className="mt-2 px-5 py-2.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition-colors"
                      >
                        {isAdmin ? 'Abrir Painel ADM' : 'Adicionar anime'}
                      </button>
                    )}
                  </div>
                ) : filteredHomeAnimes.length === 0 ? (
                  <div className="rounded-2xl border border-white/[0.08] bg-surface/60 py-14 text-center space-y-2">
                    <p className="text-sm font-semibold text-white">Nenhum título neste filtro</p>
                    <p className="text-xs text-slate-400">
                      Selecione outro gênero ou clique em Todos.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-6">
                    {filteredHomeAnimes.map((anime) => (
                      <AnimeCard
                        key={anime.id}
                        anime={anime}
                        isFavorite={Boolean(account?.favorites.includes(anime.id))}
                        onOpen={(a) => handleOpenAnime(a, null)}
                      />
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {activeTab === 'explorar' && (
          <ExploreView
            animes={animes}
            favorites={account?.favorites || []}
            initialMode={exploreMode}
            onModeChange={setExploreMode}
            onOpenAnime={(a) => handleOpenAnime(a, null)}
            currentUid={account?.uid}
            friendships={friendships}
            onSignIn={() => void handleSignIn()}
            onSendRequest={handleSendFriendRequest}
            onAcceptRequest={handleAcceptFriendRequest}
            onRemoveFriendship={handleRemoveFriendship}
            onOpenChat={handleOpenFriendChat}
            onEditOwnProfile={() => setActiveTab('perfil')}
          />
        )}

        {activeTab === 'ranking' && (
          <RankingsView
            account={account}
            friendships={friendships}
            onSignIn={() => void handleSignIn()}
            onGoToProfile={() => setActiveTab('perfil')}
            onSendRequest={handleSendFriendRequest}
            onAcceptRequest={handleAcceptFriendRequest}
            onRemoveFriendship={handleRemoveFriendship}
            onToggleBlock={handleToggleBlock}
            onOpenChat={handleOpenFriendChat}
          />
        )}

        {activeTab === 'top100' && (
          <Top100View
            requests={top100}
            account={account}
            isAdmin={isAdmin}
            onSignIn={() => void handleSignIn()}
            onRefresh={refreshAccountAfterTop100}
          />
        )}

        {activeTab === 'loja' && (
          <ShopView
            account={account}
            onSignIn={() => void handleSignIn()}
            onAccountUpdated={setAccount}
          />
        )}

        {activeTab === 'amigos' && (
          <FriendsView
            account={account}
            friendships={friendships}
            profiles={friendProfiles}
            animes={animes}
            selectedChatId={selectedChatId}
            onSelectChatId={setSelectedChatId}
            onSignIn={() => void handleSignIn()}
            onSendRequest={handleSendFriendRequest}
            onAcceptRequest={handleAcceptFriendRequest}
            onRemoveFriendship={handleRemoveFriendship}
            onToggleBlock={handleToggleBlock}
            onOpenAnime={(a) => handleOpenAnime(a, null)}
            onReadStateChange={handleReadStateChange}
          />
        )}

        {activeTab === 'perfil' && (
          <ProfileView
            account={account}
            isAdmin={isAdmin}
            isUploader={isUploader}
            isModerator={isModerator}
            animes={animes}
            history={history}
            onSignIn={() => void handleSignIn()}
            onSignOut={() => void handleSignOut()}
            onOpenAnime={(a) => handleOpenAnime(a, null)}
            onOpenAdmin={() => setAdminOpen(true)}
            onOpenShop={() => setActiveTab('loja')}
            onOpenUserSearch={() => {
              setExploreMode('perfis');
              setActiveTab('explorar');
            }}
            onAccountUpdated={setAccount}
          />
        )}
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-white/[0.08] bg-canvas mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2 text-slate-300 font-display font-bold">
            <img
              src="/assets/aistudio/T_f30c9137.png"
              alt="TFanimes"
              className="w-5 h-5 rounded-md object-cover border border-white/10"
            />
            <span>TFanimes</span>
          </div>
          <p>© {new Date().getFullYear()} TFanimes. Catálogo e comunidade de animes.</p>
          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-5">
            <button
              type="button"
              onClick={() => setActiveTab('explorar')}
              className="hover:text-white transition-colors"
            >
              Explorar
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('top100')}
              className="hover:text-white transition-colors"
            >
              Top 100
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('loja')}
              className="hover:text-white transition-colors"
            >
              Loja
            </button>
            <button
              type="button"
              onClick={() => openLegalDoc('termos')}
              className="hover:text-white transition-colors"
            >
              Termos
            </button>
            <button
              type="button"
              onClick={() => openLegalDoc('privacidade')}
              className="hover:text-white transition-colors"
            >
              Privacidade
            </button>
            <button
              type="button"
              onClick={() => openLegalDoc('dmca')}
              className="hover:text-white transition-colors"
            >
              DMCA
            </button>
            <PWAInstallButton compact />
            {(isAdmin || isUploader || isModerator) && (
              <button
                type="button"
                onClick={() => setAdminOpen(true)}
                className="text-[#14b8a6] hover:text-teal-300 transition-colors"
              >
                {isAdmin ? 'Administração' : isModerator && !isUploader ? 'Moderação' : 'Uploader'}
              </button>
            )}
          </div>
        </div>
      </footer>

      {activeAnime && (
        <PlayerModal
          anime={activeAnime}
          account={account}
          isAdmin={isAdmin}
          isModerator={isModerator}
          initialHistory={activeHistory}
          initialEpisodeNumber={initialEpisodeNumber}
          friendships={friendships}
          friendProfiles={friendProfiles}
          onClose={handleClosePlayer}
          onSignIn={() => void handleSignIn()}
          onToggleFavorite={(id) => void handleToggleFavorite(id)}
          onToggleWatchLater={(id) => void handleToggleWatchLater(id)}
          onHistoryUpdated={(entry) =>
            setHistory((prev) => [entry, ...prev.filter((h) => h.animeId !== entry.animeId)])
          }
          onAccountUpdated={setAccount}
          onViewCounted={handleViewCounted}
          onSendRequest={handleSendFriendRequest}
          onAcceptRequest={handleAcceptFriendRequest}
          onRemoveFriendship={handleRemoveFriendship}
          onToggleBlock={handleToggleBlock}
          onOpenChat={handleOpenFriendChat}
          onGoToFriends={handleGoToFriends}
        />
      )}

      {legalDoc && (
        <LegalModal
          activeDoc={legalDoc}
          onChangeDoc={(docKey) => openLegalDoc(docKey)}
          onClose={() => openLegalDoc(null)}
        />
      )}

      {themeOpen && <ThemeModal onClose={() => setThemeOpen(false)} />}

      <OfflineIndicator />

      {adminOpen && account && (isAdmin || isUploader || isModerator) && (
        <AdminPanelModal
          account={account}
          isAdmin={isAdmin}
          isUploader={isUploader}
          isModerator={isModerator}
          animes={animes}
          top100={top100}
          onClose={() => setAdminOpen(false)}
          onRefreshCatalog={refreshCatalog}
          onRefreshTop100={refreshTop100}
          onAccountUpdated={setAccount}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AniStreamShell />
      </ToastProvider>
    </ErrorBoundary>
  );
}
