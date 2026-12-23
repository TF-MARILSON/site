import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Clock, EyeOff, Film, Medal, RefreshCw, Sparkles, Trophy } from 'lucide-react';
import { getShopItem } from '../data/shopItems';
import {
  fetchMonthlyRanking,
  fetchPublicProfileByUid,
  fetchWatchedRanking,
  syncOwnRankingEntries,
} from '../lib/firestoreService';
import {
  currentMonthKey,
  formatMonthLabel,
  previousMonthKey,
} from '../lib/validators';
import type {
  Friendship,
  MonthlyRankingEntry,
  PublicProfile,
  UserAccount,
  WatchedRankingEntry,
} from '../types/anistream';
import { AvatarView } from './AvatarView';
import { PublicProfileModal } from './PublicProfileModal';
import { useToast } from './ToastProvider';

type RankingMode = 'monthly_points' | 'watched_animes';

interface UnifiedRankRow {
  uid: string;
  displayName: string;
  publicCode: string;
  color: string;
  avatarUrl: string;
  equippedFrame: string;
  equippedTitle: string;
  anonymous?: boolean;
  value: number;
}

interface RankingsViewProps {
  account: UserAccount | null;
  friendships: Friendship[];
  onSignIn: () => void;
  onGoToProfile: () => void;
  onSendRequest: (recipientUid: string) => Promise<void>;
  onAcceptRequest: (friendshipId: string) => Promise<void>;
  onRemoveFriendship: (friendshipId: string) => Promise<void>;
  onToggleBlock: (targetUid: string) => Promise<void>;
  onOpenChat: (friendshipId: string) => void;
}

function getRankStyle(index: number): {
  ring: string;
  badge: string;
  text: string;
  card: string;
} {
  if (index === 0) {
    return {
      ring: 'ring-amber-400/50',
      badge: 'bg-amber-400 text-[#090b10]',
      text: 'text-amber-400',
      card: 'bg-gradient-to-b from-amber-500/[0.12] to-surface border-amber-400/35',
    };
  }
  if (index === 1) {
    return {
      ring: 'ring-slate-300/40',
      badge: 'bg-slate-200 text-[#090b10]',
      text: 'text-slate-200',
      card: 'bg-gradient-to-b from-slate-300/[0.08] to-surface border-slate-300/25',
    };
  }
  return {
    ring: 'ring-orange-400/40',
    badge: 'bg-orange-400 text-[#090b10]',
    text: 'text-orange-400',
    card: 'bg-gradient-to-b from-orange-500/[0.08] to-surface border-orange-400/25',
  };
}

export function RankingsView({
  account,
  friendships,
  onSignIn,
  onGoToProfile,
  onSendRequest,
  onAcceptRequest,
  onRemoveFriendship,
  onToggleBlock,
  onOpenChat,
}: RankingsViewProps) {
  const { notify } = useToast();
  const thisMonth = useMemo(() => currentMonthKey(), []);
  const lastMonth = useMemo(() => previousMonthKey(thisMonth), [thisMonth]);

  const [mode, setMode] = useState<RankingMode>('monthly_points');
  const [selectedMonth, setSelectedMonth] = useState<string>(thisMonth);
  const [monthlyRows, setMonthlyRows] = useState<MonthlyRankingEntry[]>([]);
  const [watchedRows, setWatchedRows] = useState<WatchedRankingEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedProfile, setSelectedProfile] = useState<PublicProfile | null>(null);

  const accountRef = useRef<UserAccount | null>(account);
  accountRef.current = account;
  const syncAttemptedRef = useRef<Set<string>>(new Set());

  const myUid = account?.uid ?? '';
  const myHidden = Boolean(account?.hideFromRanking);
  const myAnonymous = Boolean(account?.anonymousInRanking);
  const myMonthlyMonth = account?.monthlyPointsMonth ?? '';
  const myMonthlyPts = account?.monthlyPoints ?? 0;
  const myWatchedTotal = account?.watchedCount ?? 0;

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setLoadError(null);
      try {
        const currentAcc = accountRef.current;
        if (mode === 'monthly_points') {
          let list = await fetchMonthlyRanking(selectedMonth, 50);
          if (!cancelled && currentAcc && !myHidden && selectedMonth === thisMonth) {
            const expectedPts = myMonthlyMonth === thisMonth ? myMonthlyPts : 0;
            const existing = list.find((r) => r.uid === currentAcc.uid);
            const needsSync =
              expectedPts >= 1 &&
              (existing
                ? existing.points < expectedPts || Boolean(existing.anonymous) !== myAnonymous
                : list.length < 50);
            const syncKey = `monthly:${selectedMonth}:${currentAcc.uid}:${expectedPts}:${myAnonymous}`;
            if (needsSync && !syncAttemptedRef.current.has(syncKey)) {
              syncAttemptedRef.current.add(syncKey);
              try {
                const synced = await syncOwnRankingEntries(currentAcc);
                if (synced && !cancelled) {
                  list = await fetchMonthlyRanking(selectedMonth, 50);
                }
              } catch {
                // Non-blocking safeguard so ranking list still renders
              }
            }
          }
          if (!cancelled) setMonthlyRows(list);
        } else {
          let list = await fetchWatchedRanking(50);
          if (!cancelled && currentAcc && !myHidden) {
            const existing = list.find((r) => r.uid === currentAcc.uid);
            const needsSync =
              myWatchedTotal >= 1 &&
              (existing
                ? existing.watchedCount < myWatchedTotal ||
                  Boolean(existing.anonymous) !== myAnonymous
                : list.length < 50);
            const syncKey = `watched:${currentAcc.uid}:${myWatchedTotal}:${myAnonymous}`;
            if (needsSync && !syncAttemptedRef.current.has(syncKey)) {
              syncAttemptedRef.current.add(syncKey);
              try {
                const synced = await syncOwnRankingEntries(currentAcc);
                if (synced && !cancelled) {
                  list = await fetchWatchedRanking(50);
                }
              } catch {
                // Non-blocking safeguard so ranking list still renders
              }
            }
          }
          if (!cancelled) setWatchedRows(list);
        }
      } catch {
        if (!cancelled) {
          setLoadError('Não foi possível carregar o ranking agora.');
          notify('Não foi possível carregar o ranking agora.', 'error');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [
    mode,
    selectedMonth,
    thisMonth,
    refreshKey,
    myUid,
    myHidden,
    myAnonymous,
    myMonthlyMonth,
    myMonthlyPts,
    myWatchedTotal,
    notify,
  ]);

  const handleRefresh = () => {
    syncAttemptedRef.current.clear();
    setRefreshKey((k) => k + 1);
  };

  const rows: UnifiedRankRow[] = useMemo(() => {
    if (mode === 'monthly_points') {
      return monthlyRows.map((r) => ({
        uid: r.uid,
        displayName: r.displayName,
        publicCode: r.publicCode,
        color: r.color,
        avatarUrl: r.avatarUrl,
        equippedFrame: r.equippedFrame,
        equippedTitle: r.equippedTitle,
        anonymous: Boolean(r.anonymous),
        value: r.points,
      }));
    }
    return watchedRows.map((r) => ({
      uid: r.uid,
      displayName: r.displayName,
      publicCode: r.publicCode,
      color: r.color,
      avatarUrl: r.avatarUrl,
      equippedFrame: r.equippedFrame,
      equippedTitle: r.equippedTitle,
      anonymous: Boolean(r.anonymous),
      value: r.watchedCount,
    }));
  }, [mode, monthlyRows, watchedRows]);

  const podium = rows.slice(0, 3);
  const myIndex = account ? rows.findIndex((r) => r.uid === account.uid) : -1;
  const myMonthPoints =
    account && account.monthlyPointsMonth === thisMonth ? account.monthlyPoints || 0 : 0;
  const myWatchedCount = account?.watchedCount || 0;

  const formatValue = (val: number) =>
    mode === 'monthly_points'
      ? `${val.toLocaleString('pt-BR')} pts`
      : `${val.toLocaleString('pt-BR')} ${val === 1 ? 'anime' : 'animes'}`;

  const handleOpenUserProfile = async (row: UnifiedRankRow) => {
    if (row.anonymous) return;
    try {
      const profile = await fetchPublicProfileByUid(row.uid);
      if (profile) {
        setSelectedProfile(profile);
      } else {
        notify('Perfil público indisponível no momento.', 'info');
      }
    } catch {
      notify('Não foi possível abrir este perfil agora.', 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8 animate-fade-in">
      {/* Header & Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-white/[0.08] pb-8">
        <div className="space-y-2.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
            <Trophy className="w-4 h-4" />
            <span>Comunidade TFanimes</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            Rankings
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            Acompanhe os membros mais ativos do mês e quem mais concluiu animes. O ranking mensal
            considera apenas os <strong className="text-slate-200">pontos ganhos durante o mês</strong>{' '}
            (zerando automaticamente a cada virada de mês), e cada anime conta após{' '}
            <strong className="text-slate-200">20 minutos assistidos</strong>.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-surface border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setMode('monthly_points')}
              className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'monthly_points'
                  ? 'bg-accent text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Pontos do Mês
            </button>
            <button
              type="button"
              onClick={() => setMode('watched_animes')}
              className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'watched_animes'
                  ? 'bg-accent text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              Animes Vistos
            </button>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            aria-label="Atualizar ranking"
            title="Atualizar ranking"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-surface hover:bg-white/[0.08] border border-white/[0.08] text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="sm:hidden">Atualizar</span>
          </button>
        </div>
      </div>

      {/* Period selector (monthly points) + Personal Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 rounded-2xl bg-surface border border-white/[0.08] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {mode === 'monthly_points' ? (
            <>
              <div className="space-y-1">
                <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-white">
                  <Calendar className="w-4 h-4 text-accent-soft" />
                  {formatMonthLabel(selectedMonth)}
                </p>
                <p className="text-xs text-slate-400">
                  {selectedMonth === thisMonth
                    ? 'O placar reseta automaticamente no dia 1º do próximo mês (UTC). Saldo antigo e gastos na loja não interferem.'
                    : 'Resultado salvo do mês anterior com base nos pontos ganhos naquele período.'}
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-canvas border border-white/[0.08] shrink-0 self-start sm:self-center">
                <button
                  type="button"
                  onClick={() => setSelectedMonth(thisMonth)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    selectedMonth === thisMonth
                      ? 'bg-white/[0.12] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Este mês
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMonth(lastMonth)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    selectedMonth === lastMonth
                      ? 'bg-white/[0.12] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Mês passado
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-white">
                <Clock className="w-4 h-4 text-teal-400" />
                Regra dos 20 minutos
              </p>
              <p className="text-xs text-slate-400">
                Cada anime conta apenas 1 vez após você assistir pelo menos 20 minutos somados no player direto/HLS/local.
              </p>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-surface border border-white/[0.08] p-5 flex items-center justify-between gap-4">
          {account ? (
            <>
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-medium text-slate-400">
                  {account.hideFromRanking
                    ? 'Você está oculto do ranking'
                    : account.anonymousInRanking
                    ? 'Modo anônimo ativo'
                    : 'Seu desempenho'}
                </p>
                <p className="font-mono text-lg font-bold text-white tabular-nums">
                  {mode === 'monthly_points'
                    ? selectedMonth === thisMonth
                      ? formatValue(myMonthPoints)
                      : myIndex >= 0
                      ? formatValue(rows[myIndex].value)
                      : '—'
                    : formatValue(myWatchedCount)}
                </p>
                <p className="text-xs text-slate-400 tabular-nums">
                  {account.hideFromRanking ? (
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <EyeOff className="w-3.5 h-3.5 shrink-0" />
                      Privacidade ativada no perfil
                    </span>
                  ) : account.anonymousInRanking ? (
                    <span className="inline-flex items-center gap-1 text-slate-300">
                      <EyeOff className="w-3.5 h-3.5 shrink-0 text-accent-soft" />
                      {myIndex >= 0
                        ? `Posição #${myIndex + 1} como Usuário Anônimo`
                        : 'Sua identidade fica oculta ao entrar no ranking'}
                    </span>
                  ) : myIndex >= 0 ? (
                    `Posição atual: #${myIndex + 1} no Top 50`
                  ) : mode === 'monthly_points' ? (
                    selectedMonth === thisMonth
                      ? 'Ganhe pontos no mês para entrar no ranking'
                      : 'Sem registros neste mês'
                  ) : (
                    'Assista 20 min de um anime para pontuar'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={onGoToProfile}
                className="px-3.5 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-medium text-slate-100 whitespace-nowrap shrink-0 transition-colors"
              >
                {account.hideFromRanking ? 'Ativar exibição' : 'Privacidade'}
              </button>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">Participe do ranking</p>
                <p className="text-xs text-slate-400">
                  Entre com sua conta Google para somar pontos no mês e registrar animes vistos.
                </p>
              </div>
              <button
                type="button"
                onClick={onSignIn}
                className="px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors"
              >
                Entrar
              </button>
            </>
          )}
        </div>
      </div>

      {/* Loading / Error / Empty / Content */}
      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-44 rounded-2xl bg-white/[0.04] animate-pulse" />
            ))}
          </div>
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-14 rounded-xl bg-white/[0.04] animate-pulse" />
            ))}
          </div>
        </div>
      ) : loadError && rows.length === 0 ? (
        <div className="rounded-2xl border border-rose-500/25 bg-rose-500/[0.07] py-14 px-4 text-center space-y-3">
          <p className="font-display text-lg font-bold text-white">{loadError}</p>
          <p className="text-sm text-rose-100/80 max-w-md mx-auto">
            Verifique sua conexão e clique em tentar novamente para atualizar o placar.
          </p>
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white/[0.1] hover:bg-white/[0.16] text-xs font-semibold text-white transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Tentar novamente
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-surface/60 py-16 px-4 text-center space-y-2.5">
          <Trophy className="w-9 h-9 text-slate-600 mx-auto" />
          <p className="font-display text-lg font-bold text-white">
            {mode === 'monthly_points'
              ? `Ninguém pontuou em ${formatMonthLabel(selectedMonth)} ainda`
              : 'Nenhum anime contabilizado ainda'}
          </p>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            {mode === 'monthly_points'
              ? 'Faça check-in diário, assista 15 min de anime ou resgate um anúncio premiado para inaugurar o pódio deste mês.'
              : 'Assista pelo menos 20 minutos de qualquer anime no player para aparecer na liderança.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {loadError && (
            <div className="rounded-xl border border-rose-500/25 bg-rose-500/[0.08] px-4 py-2.5 flex items-center justify-between gap-3">
              <p className="text-xs text-rose-100">{loadError}</p>
              <button
                type="button"
                onClick={handleRefresh}
                className="text-xs font-semibold text-white underline underline-offset-2 shrink-0"
              >
                Tentar novamente
              </button>
            </div>
          )}

          {/* Top 3 Podium */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {podium.map((row, idx) => {
              const style = getRankStyle(idx);
              const isAnon = Boolean(row.anonymous);
              const titleItem = isAnon ? null : getShopItem(row.equippedTitle);
              const isMe = account?.uid === row.uid;
              const inner = (
                <>
                  <div className="flex items-center justify-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold tabular-nums ${style.badge}`}
                    >
                      <Medal className="w-3 h-3" />
                      #{idx + 1}
                    </span>
                    {isMe && (
                      <span className="text-[11px] font-semibold text-accent-light">Você</span>
                    )}
                  </div>

                  <div className="flex justify-center">
                    {isAnon ? (
                      <div className="w-16 h-16 rounded-full bg-slate-700/70 border border-white/[0.1] flex items-center justify-center">
                        <EyeOff className="w-7 h-7 text-slate-300" />
                      </div>
                    ) : (
                      <AvatarView
                        name={row.displayName}
                        color={row.color}
                        avatarUrl={row.avatarUrl}
                        frameId={row.equippedFrame}
                        sizeClass="w-16 h-16 rounded-full"
                        textClass="text-2xl"
                      />
                    )}
                  </div>

                  <div className="space-y-1 min-w-0">
                    <p
                      className={`text-sm font-bold text-white truncate ${
                        isAnon ? '' : 'group-hover:text-accent-light transition-colors'
                      }`}
                    >
                      {isAnon ? 'Usuário Anônimo' : row.displayName}
                    </p>
                    {titleItem && (
                      <div className="flex justify-center">
                        <span className={`title-badge ${titleItem.css}`}>
                          {titleItem.label || titleItem.name}
                        </span>
                      </div>
                    )}
                    <p className="font-mono text-[11px] text-slate-400 truncate">
                      {isAnon ? 'Identidade oculta' : row.publicCode}
                    </p>
                  </div>

                  <p className={`font-mono text-lg font-extrabold tabular-nums ${style.text}`}>
                    {formatValue(row.value)}
                  </p>
                </>
              );

              if (isAnon) {
                return (
                  <div
                    key={row.uid}
                    className={`rounded-2xl border p-5 text-center space-y-3 ${style.card} ${
                      isMe ? 'ring-2 ring-accent/60' : ''
                    }`}
                  >
                    {inner}
                  </div>
                );
              }

              return (
                <button
                  key={row.uid}
                  type="button"
                  onClick={() => void handleOpenUserProfile(row)}
                  className={`group rounded-2xl border p-5 text-center space-y-3 transition-transform hover:-translate-y-0.5 ${style.card} ${
                    isMe ? 'ring-2 ring-accent/60' : ''
                  }`}
                >
                  {inner}
                </button>
              );
            })}
          </div>

          {/* Full Ranked List */}
          <div className="divide-y divide-white/[0.06] border-y border-white/[0.08]">
            {rows.map((row, idx) => {
              const isAnon = Boolean(row.anonymous);
              const titleItem = isAnon ? null : getShopItem(row.equippedTitle);
              const isMe = account?.uid === row.uid;
              const inner = (
                <>
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className={`w-9 text-center font-mono text-sm font-bold tabular-nums shrink-0 ${
                        idx === 0
                          ? 'text-amber-400'
                          : idx === 1
                          ? 'text-slate-200'
                          : idx === 2
                          ? 'text-orange-400'
                          : 'text-slate-500'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    {isAnon ? (
                      <div className="w-10 h-10 rounded-full bg-slate-700/70 border border-white/[0.1] flex items-center justify-center shrink-0">
                        <EyeOff className="w-4 h-4 text-slate-300" />
                      </div>
                    ) : (
                      <AvatarView
                        name={row.displayName}
                        color={row.color}
                        avatarUrl={row.avatarUrl}
                        frameId={row.equippedFrame}
                        sizeClass="w-10 h-10 rounded-full"
                        textClass="text-sm"
                      />
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span className="text-sm font-semibold text-white truncate">
                          {isAnon ? 'Usuário Anônimo' : row.displayName}
                        </span>
                        {isMe && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-accent-light">
                            Você
                          </span>
                        )}
                        {titleItem && (
                          <span className={`title-badge ${titleItem.css}`}>
                            {titleItem.label || titleItem.name}
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-[11px] text-slate-400 truncate">
                        {isAnon ? 'Identidade oculta' : row.publicCode}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                      mode === 'monthly_points' ? 'text-amber-400' : 'text-teal-300'
                    }`}
                  >
                    {formatValue(row.value)}
                  </span>
                </>
              );

              if (isAnon) {
                return (
                  <div
                    key={row.uid}
                    className={`w-full py-3.5 px-3 flex items-center justify-between gap-4 text-left ${
                      isMe ? 'bg-accent/[0.12]' : ''
                    }`}
                  >
                    {inner}
                  </div>
                );
              }

              return (
                <button
                  key={row.uid}
                  type="button"
                  onClick={() => void handleOpenUserProfile(row)}
                  className={`w-full py-3.5 px-3 flex items-center justify-between gap-4 text-left transition-colors ${
                    isMe ? 'bg-accent/[0.12] hover:bg-accent/[0.18]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  {inner}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {selectedProfile && (
        <PublicProfileModal
          profile={selectedProfile}
          currentUid={account?.uid}
          currentAccount={account}
          friendship={
            account
              ? friendships.find(
                  (f) =>
                    f.users.includes(account.uid) &&
                    f.users.includes(selectedProfile.uid)
                ) || null
              : null
          }
          onClose={() => setSelectedProfile(null)}
          onSendRequest={onSendRequest}
          onAcceptRequest={onAcceptRequest}
          onRemoveFriendship={onRemoveFriendship}
          onToggleBlock={onToggleBlock}
          onOpenChat={onOpenChat}
        />
      )}
    </div>
  );
}
