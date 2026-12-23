import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Coins, Copy, Pause, Play, Sparkles, Tv, X } from 'lucide-react';
import { AD_DAILY_LIMIT, AD_DURATION_SECONDS, AD_REWARD_POINTS } from '../data/shopItems';
import { claimAdReward, getAdWindowStatus } from '../lib/firestoreService';
import type { UserAccount } from '../types/anistream';
import { useToast } from './ToastProvider';

interface RewardAdModalProps {
  account: UserAccount;
  onClose: () => void;
  onAccountUpdated: (account: UserAccount) => void;
}

const AD_SLIDES = [
  {
    eyebrow: 'Espaço patrocinado',
    title: 'Desbloqueie molduras e banners animados',
    subtitle: 'Acumule pontos assistindo anúncios curtos para personalizar seu perfil na loja.',
    accent: 'from-sky-500/30 via-indigo-500/25 to-purple-600/30',
  },
  {
    eyebrow: 'Espaço patrocinado',
    title: 'Impulsione seu anime favorito no Top 100',
    subtitle: 'Cada anúncio completo adiciona mais pontos para pedir ou votar em novos títulos.',
    accent: 'from-amber-500/25 via-rose-500/20 to-purple-600/25',
  },
  {
    eyebrow: 'Espaço patrocinado',
    title: 'Apoie o catálogo TFanimes',
    subtitle: 'Obrigado por assistir até o final! Sua recompensa é liberada automaticamente.',
    accent: 'from-emerald-500/20 via-cyan-500/20 to-indigo-600/25',
  },
];

const EXTERNAL_AD_URL = (() => {
  const raw = (import.meta.env.VITE_REWARD_AD_URL as string | undefined)?.trim() || '';
  try {
    if (!raw) return '';
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return '';
    if (parsed.username || parsed.password) return '';
    if (typeof window !== 'undefined' && parsed.origin === window.location.origin) return '';
    return parsed.toString();
  } catch {
    return '';
  }
})();

function formatClaimError(err: unknown): string {
  const raw = err instanceof Error ? err.message : '';
  if (!raw) return 'Não foi possível resgatar a recompensa agora.';
  if (raw.startsWith('CLAIM_DENIED|')) {
    const [, diag = '', detail = ''] = raw.split('|');
    return `O servidor recusou o resgate (${detail || 'permissão negada'}). Detalhe: ${diag}`;
  }
  try {
    const parsed = JSON.parse(raw) as {
      error?: string;
      authInfo?: { emailVerified?: boolean | null; userId?: string | null };
    };
    if (parsed && typeof parsed === 'object' && typeof parsed.error === 'string') {
      if (parsed.authInfo?.emailVerified === false) {
        return 'Seu e-mail precisa estar verificado para receber pontos.';
      }
      if (parsed.error.toLowerCase().includes('permission')) {
        return 'O servidor recusou o resgate agora (permissão negada). Recarregue a página e tente novamente.';
      }
      if (parsed.error.toLowerCase().includes('quota')) {
        return 'Limite diário gratuito do banco de dados atingido. Tente novamente amanhã.';
      }
      return `Não foi possível resgatar: ${parsed.error}`;
    }
  } catch {
    // Plain user-facing error message
  }
  return raw;
}

export function RewardAdModal({ account, onClose, onAccountUpdated }: RewardAdModalProps) {
  const { notify } = useToast();
  const [phase, setPhase] = useState<'playing' | 'ready' | 'claimed'>('playing');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isTabHidden, setIsTabHidden] = useState(
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false
  );
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [cycleKey, setCycleKey] = useState(0);

  const totalMs = AD_DURATION_SECONDS * 1000;
  const windowStatus = getAdWindowStatus(account);
  const usedToday = windowStatus.used;
  const limitReached = windowStatus.isLimitReached && phase !== 'claimed';
  const resetLabel = (() => {
    if (!windowStatus.resetAtMs) return '';
    const waitMs = Math.max(0, windowStatus.resetAtMs - Date.now());
    const h = Math.floor(waitMs / (60 * 60 * 1000));
    const m = Math.max(1, Math.ceil((waitMs % (60 * 60 * 1000)) / (60 * 1000)));
    return h > 0 ? `${h}h ${m}min` : `${m}min`;
  })();

  useEffect(() => {
    const onVisibilityChange = () => {
      setIsTabHidden(document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  useEffect(() => {
    if (phase !== 'playing' || isTabHidden || limitReached) return;
    let lastTick = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const delta = Math.min(now - lastTick, 500);
      lastTick = now;
      setElapsedMs((prev) => Math.min(totalMs, prev + delta));
    }, 100);
    return () => window.clearInterval(timer);
  }, [phase, isTabHidden, totalMs, limitReached, cycleKey]);

  useEffect(() => {
    if (phase === 'playing' && elapsedMs >= totalMs && !limitReached) {
      setPhase('ready');
    }
  }, [phase, elapsedMs, totalMs, limitReached]);

  const progressPct = Math.min(100, (elapsedMs / totalMs) * 100);
  const secondsLeft = Math.max(0, Math.ceil((totalMs - elapsedMs) / 1000));
  const slideIndex = Math.min(
    AD_SLIDES.length - 1,
    Math.floor((elapsedMs / totalMs) * AD_SLIDES.length)
  );
  const activeSlide = AD_SLIDES[(slideIndex + cycleKey) % AD_SLIDES.length];

  const handleCloseAttempt = () => {
    if (phase === 'playing' && !limitReached) {
      setConfirmExit(true);
      return;
    }
    onClose();
  };

  const handleClaim = async () => {
    if (phase !== 'ready' || claiming) return;
    setClaiming(true);
    setClaimError(null);
    try {
      const updated = await claimAdReward(account);
      onAccountUpdated(updated);
      setPhase('claimed');
      notify(`+${AD_REWARD_POINTS} pontos adicionados à sua conta.`, 'success');
    } catch (err) {
      const message = formatClaimError(err);
      setClaimError(message);
      notify(message, 'error');
    } finally {
      setClaiming(false);
    }
  };

  const handleWatchNext = () => {
    setConfirmExit(false);
    setClaimError(null);
    setElapsedMs(0);
    setCycleKey((k) => k + 1);
    setPhase('playing');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      onClick={handleCloseAttempt}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-lg rounded-2xl overflow-hidden bg-surface border border-white/[0.08] shadow-2xl animate-fade-in"
      >
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/[0.08]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-amber-500/15 text-amber-400 shrink-0">
              <Tv className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">Anúncio premiado</p>
              <p className="text-[11px] text-slate-400 tabular-nums">
                {usedToday}/{AD_DAILY_LIMIT} assistido(s) hoje · +{AD_REWARD_POINTS} pts por vídeo
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseAttempt}
            aria-label="Fechar anúncio"
            className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-slate-300 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Media area */}
        {limitReached ? (
          <div className="p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-lg font-bold text-white">
                Limite da janela concluído
              </h3>
              <p className="text-sm text-slate-400">
                Você já resgatou os {AD_DAILY_LIMIT} anúncios desta janela de 20h (+{AD_DAILY_LIMIT * AD_REWARD_POINTS} pts).
                {resetLabel ? ` Libera novamente em ${resetLabel}.` : ' Volte mais tarde para ganhar mais pontos.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-sm font-semibold text-white transition-colors"
            >
              Entendi
            </button>
          </div>
        ) : phase === 'claimed' ? (
          <div className="p-8 text-center space-y-5">
            <div className="w-14 h-14 rounded-full bg-amber-500/15 text-amber-400 flex items-center justify-center mx-auto">
              <Coins className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-2xl font-extrabold text-white tabular-nums">
                +{AD_REWARD_POINTS} pts recebidos!
              </h3>
              <p className="text-sm text-slate-400 tabular-nums">
                Saldo atual: <span className="text-amber-400 font-semibold">{account.points} pts</span>
                {' · '}
                Restam {Math.max(0, AD_DAILY_LIMIT - usedToday)} anúncio(s) hoje.
              </p>
              {!account.hideFromRanking && (
                <p className="text-xs text-emerald-400">
                  {account.anonymousInRanking
                    ? 'Contabilizado no Ranking do Mês (como Usuário Anônimo).'
                    : 'Contabilizado no Ranking do Mês!'}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {usedToday < AD_DAILY_LIMIT && (
                <button
                  type="button"
                  onClick={handleWatchNext}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#090b10] text-sm font-bold transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Ver próximo anúncio
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-sm font-semibold text-white transition-colors"
              >
                Concluir
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-0">
            <div className="relative h-64 sm:h-72 bg-[#07090e] overflow-hidden">
              {EXTERNAL_AD_URL ? (
                <iframe
                  key={cycleKey}
                  src={EXTERNAL_AD_URL}
                  title="Anúncio patrocinado"
                  sandbox="allow-scripts allow-same-origin allow-popups"
                  referrerPolicy="no-referrer"
                  className="w-full h-full border-0"
                />
              ) : (
                <div
                  className={`relative w-full h-full flex flex-col items-center justify-center text-center px-8 bg-gradient-to-br ${activeSlide.accent} transition-all duration-700`}
                >
                  <div className="pointer-events-none absolute -top-16 -right-16 w-48 h-48 rounded-full bg-white/[0.06] blur-2xl" />
                  <div className="pointer-events-none absolute -bottom-16 -left-16 w-48 h-48 rounded-full bg-amber-400/10 blur-2xl" />

                  <div className="relative space-y-3 max-w-sm">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      {activeSlide.eyebrow}
                    </span>
                    <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white leading-tight">
                      {activeSlide.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {activeSlide.subtitle}
                    </p>
                  </div>
                </div>
              )}

              {/* Countdown overlay chip */}
              <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/70 border border-white/[0.1] text-[11px] font-semibold text-white tabular-nums">
                {phase === 'ready' ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    Recompensa liberada
                  </>
                ) : isTabHidden ? (
                  <>
                    <Pause className="w-3.5 h-3.5 text-amber-400" />
                    Pausado
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3 text-amber-400 fill-current" />
                    Restam {secondsLeft}s
                  </>
                )}
              </div>

              {/* Reward preview badge */}
              <div className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/35 text-[11px] font-bold text-amber-300 tabular-nums">
                +{AD_REWARD_POINTS} pts
              </div>

              {/* Progress bar */}
              <div className="absolute bottom-0 inset-x-0 h-1.5 bg-white/10">
                <div
                  className="h-full bg-gradient-to-r from-accent via-sky-400 to-amber-400 transition-[width] duration-100 ease-linear"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Inline exit confirmation */}
            {confirmExit && phase === 'playing' && (
              <div className="px-5 py-3 bg-rose-500/10 border-t border-rose-500/25 flex items-center justify-between gap-3">
                <p className="text-xs text-rose-200">
                  Sair agora cancela os +{AD_REWARD_POINTS} pts deste anúncio.
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmExit(false)}
                    className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white"
                  >
                    Continuar
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white"
                  >
                    Sair
                  </button>
                </div>
              </div>
            )}

            {/* Inline error feedback */}
            {claimError && (
              <div className="px-5 py-3 bg-rose-500/10 border-t border-rose-500/25 flex flex-col gap-2">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-rose-200 leading-relaxed break-words select-text flex-1 min-w-0">
                    {claimError}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(claimError).then(
                      () => notify('Detalhe do erro copiado.', 'success'),
                      () => notify('Selecione e copie o texto acima.', 'info')
                    );
                  }}
                  className="self-start inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/[0.08] hover:bg-white/[0.14] text-[11px] font-semibold text-white transition-colors"
                >
                  <Copy className="w-3 h-3" />
                  Copiar detalhe
                </button>
              </div>
            )}

            {/* Footer action */}
            <div className="p-5 flex items-center justify-between gap-4 border-t border-white/[0.08]">
              <p className="text-xs text-slate-400">
                {phase === 'ready'
                  ? 'Tudo pronto! Clique para adicionar os pontos ao seu saldo.'
                  : isTabHidden
                  ? 'Volte para esta aba para continuar a contagem.'
                  : 'Mantenha esta tela aberta até o contador chegar a zero.'}
              </p>

              <button
                type="button"
                disabled={phase !== 'ready' || claiming}
                onClick={() => void handleClaim()}
                className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 tabular-nums disabled:opacity-45 disabled:cursor-not-allowed ${
                  phase === 'ready'
                    ? 'bg-amber-500 hover:bg-amber-400 text-[#090b10]'
                    : 'bg-white/[0.08] text-slate-300'
                }`}
              >
                <Coins className="w-4 h-4" />
                {claiming
                  ? 'Resgatando...'
                  : phase === 'ready'
                  ? `Resgatar +${AD_REWARD_POINTS} pts`
                  : `Aguarde ${secondsLeft}s`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
