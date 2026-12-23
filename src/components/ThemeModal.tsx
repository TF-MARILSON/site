import { useEffect, useState } from 'react';
import { Check, Palette, RotateCcw, X } from 'lucide-react';
import {
  DEFAULT_THEME_ID,
  THEME_PRESETS,
  loadSavedTheme,
  resetTheme,
  resolveThemePreset,
  saveTheme,
  type SavedTheme,
} from '../lib/theme';

interface ThemePickerPanelProps {
  compact?: boolean;
  onThemeApplied?: (name: string) => void;
}

export function ThemePickerPanel({ compact = false, onThemeApplied }: ThemePickerPanelProps) {
  const [saved, setSaved] = useState<SavedTheme>(() => loadSavedTheme());
  const activePreset = resolveThemePreset(saved);
  const customValue = saved.presetId === 'custom' && saved.customHex ? saved.customHex : activePreset.accent;

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<SavedTheme>).detail;
      if (detail) setSaved(detail);
    };
    window.addEventListener('tfanimes-theme-change', handler);
    return () => window.removeEventListener('tfanimes-theme-change', handler);
  }, []);

  const handleSelectPreset = (presetId: string) => {
    const next: SavedTheme = { presetId };
    setSaved(next);
    const preset = saveTheme(next);
    onThemeApplied?.(preset.name);
  };

  const handleCustomColor = (hex: string) => {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
    const next: SavedTheme = { presetId: 'custom', customHex: hex.toLowerCase() };
    setSaved(next);
    saveTheme(next);
  };

  const handleReset = () => {
    const preset = resetTheme();
    setSaved({ presetId: DEFAULT_THEME_ID });
    onThemeApplied?.(preset.name);
  };

  return (
    <div className="space-y-5">
      {/* Preset Swatches */}
      <div className={`grid gap-2.5 ${compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'}`}>
        {THEME_PRESETS.map((preset) => {
          const isActive = saved.presetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleSelectPreset(preset.id)}
              className={`group flex items-center gap-3 p-3 rounded-xl border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                isActive
                  ? 'border-accent bg-accent/15'
                  : 'border-white/[0.08] bg-canvas/60 hover:border-white/20 hover:bg-elevated'
              }`}
            >
              <span
                className="relative w-9 h-9 rounded-lg shrink-0 flex items-center justify-center border border-white/15"
                style={{
                  background: `linear-gradient(135deg, ${preset.accent} 0%, ${preset.accentSoft} 100%)`,
                }}
              >
                {isActive && <Check className="w-4 h-4 text-white drop-shadow" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-white truncate">
                  {preset.name}
                </span>
                <span className="block text-[11px] text-slate-400 truncate">
                  {preset.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Custom Color Picker */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-canvas/60 border border-white/[0.08]">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white">Cor personalizada</p>
          <p className="text-xs text-slate-400">
            Ajusta botões, destaques e fundo escuro automaticamente.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-elevated border border-white/[0.1] hover:border-accent/60 cursor-pointer transition-colors">
            <input
              type="color"
              value={customValue}
              onChange={(e) => handleCustomColor(e.target.value)}
              aria-label="Escolher cor personalizada do tema"
              className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer p-0"
            />
            <span className="font-mono text-xs text-slate-200 uppercase">
              {customValue}
            </span>
          </label>
        </div>
      </div>

      {/* Live Preview & Reset */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            tabIndex={-1}
            className="pointer-events-none px-3.5 py-2 rounded-lg bg-accent text-white text-xs font-semibold"
          >
            Botão principal
          </button>
          <span className="text-xs font-semibold text-accent-soft">
            Destaque ativo
          </span>
        </div>

        <button
          type="button"
          onClick={handleReset}
          disabled={saved.presetId === DEFAULT_THEME_ID}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/[0.1] text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.06] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Restaurar padrão
        </button>
      </div>
    </div>
  );
}

interface ThemeModalProps {
  onClose: () => void;
}

export function ThemeModal({ onClose }: ThemeModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="theme-modal-title"
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-surface border border-white/[0.1] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-accent/15 text-accent-soft flex items-center justify-center shrink-0">
              <Palette className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 id="theme-modal-title" className="font-display text-lg font-bold text-white leading-tight">
                Cores do Tema
              </h2>
              <p className="text-xs text-slate-400">
                Salvo automaticamente neste navegador
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar seletor de tema"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          <ThemePickerPanel />
        </div>
      </div>
    </div>
  );
}
