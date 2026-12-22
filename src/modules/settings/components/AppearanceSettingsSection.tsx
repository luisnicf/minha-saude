import { useState } from 'react';
import {
  Check,
  ChevronDown,
  Monitor,
  Moon,
  Palette,
  Sun,
} from 'lucide-react';
import { useTheme } from '../../../shared/theme/ThemeProvider';
import {
  PALETTE_OPTIONS,
  type ColorPalette,
  type ThemeMode,
} from '../../../shared/theme/themeStorage';

interface Props {
  open: boolean;
  onToggle: () => void;
  onFeedback?: (msg: string) => void;
}

const THEME_MODES: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Escuro', icon: Moon },
  { value: 'system', label: 'Sistema', icon: Monitor },
];

export function AppearanceSettingsSection({ open, onToggle, onFeedback }: Props) {
  const { theme, themeMode, palette, setThemeMode, setPalette } = useTheme();
  const [previewPalette, setPreviewPalette] = useState<ColorPalette>(palette);

  const selectedPreviewMeta =
    PALETTE_OPTIONS.find((p) => p.id === previewPalette) ?? PALETTE_OPTIONS[0];
  const currentPaletteMeta =
    PALETTE_OPTIONS.find((p) => p.id === palette) ?? PALETTE_OPTIONS[0];

  const hasPendingPaletteChange = previewPalette !== palette;
  const previewPrimary =
    theme === 'dark'
      ? selectedPreviewMeta.darkPrimaryHex
      : selectedPreviewMeta.primaryHex;

  function handleApplyPalette() {
    setPalette(previewPalette);
    onFeedback?.(`Paleta "${selectedPreviewMeta.name}" aplicada com sucesso.`);
  }

  return (
    <section
      aria-label="Aparência e personalização"
      className="ms-glass-card overflow-hidden rounded-2xl"
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex min-h-[60px] w-full items-center justify-between gap-3 p-4 text-left"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tint-lavender text-secondary">
            <Palette className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-on-surface">
              Aparência e personalização
            </h2>
            <p className="truncate text-xs text-on-surface-variant">
              Tema{' '}
              {themeMode === 'system'
                ? 'do sistema'
                : themeMode === 'dark'
                  ? 'escuro'
                  : 'claro'}{' '}
              • {currentPaletteMeta.name}
            </p>
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-on-surface-variant transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="space-y-4 border-t border-outline-variant/30 p-4">
          {/* Modo de tema */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-on-surface">
              Modo do tema
            </p>
            <div
              role="radiogroup"
              aria-label="Modo de tema"
              className="grid grid-cols-3 gap-2"
            >
              {THEME_MODES.map((mode) => {
                const IconComp = mode.icon;
                const active = themeMode === mode.value;
                return (
                  <button
                    key={mode.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setThemeMode(mode.value)}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
                      active
                        ? 'bg-primary text-primary-foreground shadow-soft'
                        : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                    }`}
                  >
                    <IconComp className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Seleção de paleta */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-on-surface">
              Paleta de cores
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {PALETTE_OPTIONS.map((opt) => {
                const selected = previewPalette === opt.id;
                const isApplied = palette === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPreviewPalette(opt.id)}
                    aria-pressed={selected}
                    className={`flex min-h-[54px] items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all ${
                      selected
                        ? 'border-primary bg-surface-container ring-1 ring-primary/40'
                        : 'border-outline-variant/40 bg-surface-container-low hover:bg-surface-container'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full shadow-sm"
                        style={{ backgroundColor: opt.primaryHex }}
                      >
                        {isApplied && (
                          <Check
                            className="h-4 w-4 text-white"
                            aria-hidden="true"
                          />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-on-surface">
                          {opt.name}
                        </p>
                        <p className="truncate text-[11px] text-on-surface-variant">
                          {opt.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-black/10"
                        style={{ backgroundColor: opt.secondaryHex }}
                      />
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-black/10"
                        style={{ backgroundColor: opt.tintHex }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pré-visualização antes de aplicar */}
          <div className="space-y-2.5 rounded-xl border border-outline-variant/40 bg-surface-container/60 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                Pré-visualização — {selectedPreviewMeta.name}
              </span>
              {palette === previewPalette && (
                <span className="rounded-full bg-tint-sage px-2 py-0.5 text-[10px] font-semibold text-primary">
                  Ativa
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-container-lowest p-3 shadow-soft">
              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold"
                  style={{
                    backgroundColor: selectedPreviewMeta.tintHex,
                    color: selectedPreviewMeta.primaryHex,
                  }}
                >
                  MS
                </span>
                <div>
                  <p className="text-xs font-semibold text-on-surface">
                    Cartão de exemplo
                  </p>
                  <p className="text-[11px] text-on-surface-variant">
                    Contraste e destaque aplicados em todas as telas
                  </p>
                </div>
              </div>
              <span
                className="rounded-full px-3 py-1 text-[11px] font-semibold"
                style={{
                  backgroundColor: previewPrimary,
                  color: theme === 'dark' ? '#111614' : '#FFFFFF',
                }}
              >
                Botão principal
              </span>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={!hasPendingPaletteChange}
                onClick={handleApplyPalette}
                className="min-h-[40px] rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-45"
              >
                {hasPendingPaletteChange
                  ? 'Aplicar paleta selecionada'
                  : 'Paleta já aplicada'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
