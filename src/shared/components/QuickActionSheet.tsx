import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  CalendarPlus,
  FilePlus2,
  Moon,
  Pill,
  Smile,
  X,
} from 'lucide-react';

interface QuickActionSheetProps {
  open: boolean;
  onClose: () => void;
}

interface QuickActionItem {
  label: string;
  to: string;
  icon: typeof Smile;
  iconStyle: string;
  fullWidth?: boolean;
}

const QUICK_ACTIONS: QuickActionItem[] = [
  {
    label: 'Registrar humor',
    to: '/humor/novo',
    icon: Smile,
    iconStyle: 'bg-tint-lavender text-secondary',
  },
  {
    label: 'Registrar sono',
    to: '/sono/novo',
    icon: Moon,
    iconStyle: 'bg-tint-lavender text-secondary',
  },
  {
    label: 'Novo medicamento',
    to: '/medicamentos/novo',
    icon: Pill,
    iconStyle: 'bg-tint-sage text-primary',
  },
  {
    label: 'Nova consulta',
    to: '/agenda/novo',
    icon: CalendarPlus,
    iconStyle: 'bg-tint-slate text-tertiary',
  },
  {
    label: 'Adicionar exame',
    to: '/exames/novo',
    icon: FilePlus2,
    iconStyle: 'bg-tint-slate text-tertiary',
  },
  {
    label: 'Saúde física',
    to: '/saude-fisica/novo',
    icon: Activity,
    iconStyle: 'bg-tint-coral text-coral',
  },
  {
    label: 'Sintoma ou nota no diário',
    to: '/diario/novo',
    icon: BookOpen,
    iconStyle: 'bg-tint-coral text-coral',
    fullWidth: true,
  },
];

export function QuickActionSheet({ open, onClose }: QuickActionSheetProps) {
  const navigate = useNavigate();
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const focusTimer = window.setTimeout(() => {
      panelRef.current?.focus({ preventScroll: true });
    }, 0);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  function handleSelect(to: string) {
    onClose();
    navigate(to);
  }

  return (
    <>
      {/* Backdrop discreto abaixo da navegação inferior para mantê-la sempre visível */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-[25] bg-on-background/20 backdrop-blur-[2px] print:hidden"
      />

      {/* Painel flutuante compacto acima da ilha de navegação principal */}
      <div
        role="dialog"
        aria-modal="false"
        aria-label="Ações de registro rápido"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-[28] px-3 sm:bottom-[5.5rem] sm:px-6 print:hidden"
      >
        <div
          ref={panelRef}
          tabIndex={-1}
          className="ms-glass-strong pointer-events-auto mx-auto max-h-[calc(100dvh-6.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] w-full max-w-[390px] overflow-y-auto overscroll-contain rounded-2xl p-3 text-on-surface shadow-soft-elevated outline-none"
        >
          <div className="mb-2 flex items-center justify-between gap-2 px-1">
            <h2 className="font-display text-sm text-on-surface">
              Registro rápido
            </h2>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar menu de registro rápido"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-container/80 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <ul className="grid grid-cols-2 gap-1.5">
            {QUICK_ACTIONS.map((action) => {
              const IconComponent = action.icon;
              return (
                <li
                  key={action.label}
                  className={action.fullWidth ? 'col-span-2' : ''}
                >
                  <button
                    type="button"
                    onClick={() => handleSelect(action.to)}
                    className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl bg-surface-container-low/90 px-2.5 py-2 text-left transition-colors hover:bg-surface-container active:scale-[0.99]"
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${action.iconStyle}`}
                    >
                      <IconComponent className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="truncate text-xs font-semibold text-on-surface">
                      {action.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </>
  );
}
