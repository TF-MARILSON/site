import { useState } from 'react';
import { GENRES, TOP100_REQUEST_COST } from '../data/shopItems';
import { boostTop100Request, createTop100Request } from '../lib/firestoreService';
import type { Genre, Top100Request, Top100Status, UserAccount } from '../types/anistream';
import { useToast } from './ToastProvider';

interface Top100ViewProps {
  requests: Top100Request[];
  account: UserAccount | null;
  isAdmin: boolean;
  onSignIn: () => void;
  onRefresh: () => Promise<void>;
}

const STATUS_LABELS: Record<Top100Status, { label: string; className: string }> = {
  pendente: { label: 'Em votação', className: 'text-slate-400' },
  em_breve: { label: 'Em breve', className: 'text-amber-400' },
  adicionado: { label: 'Adicionado', className: 'text-emerald-400' },
};

export function Top100View({
  requests,
  account,
  isAdmin,
  onSignIn,
  onRefresh,
}: Top100ViewProps) {
  const { notify } = useToast();
  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState<Genre>('Ação');
  const [submitting, setSubmitting] = useState(false);
  const [boostAmounts, setBoostAmounts] = useState<Record<string, string>>({});
  const [boostingId, setBoostingId] = useState<string | null>(null);

  const sorted = [...requests].sort((a, b) => b.points - a.points).slice(0, 100);

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) {
      notify('Entre na sua conta para pedir um anime.', 'info');
      onSignIn();
      return;
    }
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    setSubmitting(true);
    try {
      await createTop100Request(account, cleanTitle, genre, isAdmin);
      setTitle('');
      await onRefresh();
      notify(`Pedido "${cleanTitle}" enviado ao Top 100.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Falha ao enviar pedido.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBoost = async (req: Top100Request) => {
    if (!account) {
      notify('Entre na sua conta para impulsionar um anime.', 'info');
      onSignIn();
      return;
    }
    const raw = boostAmounts[req.id] ?? '10';
    const amount = Number(raw);
    if (!Number.isFinite(amount) || amount < 1) {
      notify('Informe uma quantidade válida de pontos.', 'error');
      return;
    }

    setBoostingId(req.id);
    try {
      await boostTop100Request(account, req, amount);
      await onRefresh();
      notify(`Você impulsionou "${req.title}" com +${Math.floor(amount)} pts.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Falha ao impulsionar pedido.', 'error');
    } finally {
      setBoostingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8 animate-fade-in">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start border-b border-white/[0.08] pb-8">
        <div className="lg:col-span-7 space-y-3">
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            Top 100 da Comunidade
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed max-w-2xl">
            Vote nos próximos animes que deseja ver no TFanimes. Cada 15 minutos assistidos rendem +10 pontos, e com {TOP100_REQUEST_COST} pontos você adiciona um novo título à fila de votação. Outros membros podem investir pontos para subir a posição do anime.
          </p>
        </div>

        <form
          onSubmit={(e) => void handleRequestSubmit(e)}
          className="lg:col-span-5 rounded-2xl bg-surface border border-white/[0.08] p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Pedir um anime</h2>
            <span className="font-mono text-xs text-amber-400 tabular-nums">
              {isAdmin ? 'Isento (ADM)' : `${TOP100_REQUEST_COST} pts`}
            </span>
          </div>
          <input
            type="text"
            required
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Nome do anime desejado"
            className="w-full rounded-lg bg-canvas border border-white/[0.08] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-accent"
          />
          <div className="flex gap-2">
            <select
              value={genre}
              onChange={(e) => setGenre(e.target.value as Genre)}
              className="flex-1 rounded-lg bg-canvas border border-white/[0.08] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-accent"
            >
              {GENRES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#090b10] text-sm font-semibold transition-colors whitespace-nowrap"
            >
              {submitting ? 'Enviando...' : 'Enviar'}
            </button>
          </div>
        </form>
      </div>

      {/* Ranking table/list */}
      <div className="divide-y divide-white/[0.06] border-y border-white/[0.08]">
        {sorted.length === 0 ? (
          <p className="py-16 text-center text-sm text-slate-400">
            Nenhum pedido no ranking ainda. Envie o primeiro anime acima.
          </p>
        ) : (
          sorted.map((req, idx) => {
            const st = STATUS_LABELS[req.status] || STATUS_LABELS.pendente;
            const busy = boostingId === req.id;
            return (
              <div
                key={req.id}
                className="py-4 px-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span
                    className={`w-10 text-center font-mono text-sm font-bold tabular-nums shrink-0 ${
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
                  <div className="min-w-0 space-y-0.5">
                    <h3 className="text-sm sm:text-base font-semibold text-white truncate">
                      {req.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                      <span>{req.genre}</span>
                      <span aria-hidden="true">·</span>
                      <span>Pedido por {req.requestedByName}</span>
                      <span aria-hidden="true">·</span>
                      <span className={st.className}>{st.label}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 pl-14 sm:pl-0">
                  <span className="font-mono text-sm font-semibold text-amber-400 tabular-nums min-w-[74px] text-right">
                    {req.points} pts
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    aria-label={`Pontos para impulsionar ${req.title}`}
                    value={boostAmounts[req.id] ?? '10'}
                    onChange={(e) =>
                      setBoostAmounts((prev) => ({ ...prev, [req.id]: e.target.value }))
                    }
                    className="w-16 rounded-lg bg-surface border border-white/[0.08] px-2 py-2 text-xs text-center font-mono text-white tabular-nums focus:outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleBoost(req)}
                    className="px-3.5 py-2 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-50 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    {busy ? '...' : 'Impulsionar'}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
