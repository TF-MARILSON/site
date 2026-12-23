import { useState } from 'react';
import { Flag, X } from 'lucide-react';
import { submitReport } from '../lib/firestoreService';
import type { ReportTargetType, UserAccount } from '../types/anistream';
import { useToast } from './ToastProvider';

interface ReportModalProps {
  reporter: UserAccount;
  targetType: ReportTargetType;
  targetId: string;
  targetUid: string;
  targetLabel: string;
  contextId?: string;
  excerpt?: string;
  onClose: () => void;
}

const REASONS = [
  'Spam ou propaganda',
  'Ofensa, assédio ou discurso de ódio',
  'Spoiler sem marcação',
  'Conteúdo impróprio ou ilegal',
  'Outro motivo',
];

export function ReportModal({
  reporter,
  targetType,
  targetId,
  targetUid,
  targetLabel,
  contextId = '',
  excerpt = '',
  onClose,
}: ReportModalProps) {
  const { notify } = useToast();
  const [reason, setReason] = useState(REASONS[0]);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await submitReport({
        reporterUid: reporter.uid,
        reporterName: reporter.displayName,
        targetType,
        targetId,
        targetUid,
        contextId,
        reason,
        details: details.trim(),
        ...(excerpt.trim() ? { excerpt: excerpt.trim() } : {}),
      });
      notify('Denúncia enviada para análise da moderação.', 'success');
      onClose();
    } catch {
      notify('Não foi possível enviar a denúncia agora.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Enviar denúncia"
      onClick={onClose}
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-surface border border-white/[0.08] p-6 space-y-4 shadow-2xl animate-fade-in"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Flag className="w-4 h-4 text-rose-400 shrink-0" />
            <h3 className="font-display text-lg font-bold text-white truncate">Denunciar</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-400 break-words">
          Alvo: <span className="text-slate-200 font-medium">{targetLabel}</span>
        </p>

        {excerpt.trim() && (
          <div className="rounded-lg bg-canvas border border-white/[0.08] px-3 py-2 text-xs text-slate-300 italic break-words max-h-24 overflow-y-auto custom-scroll">
            “{excerpt.trim()}”
          </div>
        )}

        <div className="space-y-1.5">
          <span className="text-xs font-medium text-slate-300">Motivo</span>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-lg bg-canvas border border-white/[0.08] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-accent"
          >
            {REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-300">Detalhes adicionais (opcional)</span>
          <textarea
            rows={3}
            maxLength={300}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Explique brevemente o que aconteceu..."
            className="w-full rounded-lg bg-canvas border border-white/[0.08] px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-accent"
          />
        </label>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-slate-200"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-xs font-semibold text-white"
          >
            {submitting ? 'Enviando...' : 'Enviar denúncia'}
          </button>
        </div>
      </form>
    </div>
  );
}
