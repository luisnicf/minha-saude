import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  CalendarPlus,
  ClipboardList,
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
  subtitle: string;
  to: string;
  icon: typeof Smile;
  iconStyle: string;
}

const QUICK_ACTIONS: QuickActionItem[] = [
  {
    label: 'Ficha Clínica',
    subtitle: 'Diagnósticos, alergias, histórico médico e PDF',
    to: '/ficha-clinica',
    icon: ClipboardList,
    iconStyle: 'bg-tint-sage text-primary',
  },
  {
    label: 'Registrar humor',
    subtitle: 'Como você está se sentindo agora',
    to: '/humor/novo',
    icon: Smile,
    iconStyle: 'bg-tint-lavender text-secondary',
  },
  {
    label: 'Registrar sono',
    subtitle: 'Duração e descanso da última noite',
    to: '/sono/novo',
    icon: Moon,
    iconStyle: 'bg-tint-lavender text-secondary',
  },
  {
    label: 'Novo medicamento',
    subtitle: 'Adicionar dose ou horário recorrente',
    to: '/medicamentos/novo',
    icon: Pill,
    iconStyle: 'bg-tint-sage text-primary',
  },
  {
    label: 'Nova consulta',
    subtitle: 'Agendar retorno ou atendimento',
    to: '/agenda/novo',
    icon: CalendarPlus,
    iconStyle: 'bg-tint-slate text-tertiary',
  },
  {
    label: 'Adicionar exame',
    subtitle: 'Registrar resultado ou anexar arquivo',
    to: '/exames/novo',
    icon: FilePlus2,
    iconStyle: 'bg-tint-slate text-tertiary',
  },
  {
    label: 'Saúde física',
    subtitle: 'Peso, pressão arterial ou frequência',
    to: '/saude-fisica/novo',
    icon: Activity,
    iconStyle: 'bg-tint-coral text-coral',
  },
  {
    label: 'Registrar sintoma ou nota',
    subtitle: 'Anotação no diário com marcadores',
    to: '/diario/novo',
    icon: BookOpen,
    iconStyle: 'bg-tint-coral text-coral',
  },
];

export function QuickActionSheet({ open, onClose }: QuickActionSheetProps) {
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function handleSelect(to: string) {
    onClose();
    navigate(to);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ações de registro rápido"
      className="fixed inset-0 z-40 flex items-end justify-center bg-on-surface/40 sm:items-center sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-t-2xl bg-surface-container-lowest p-5 shadow-soft-elevated sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg text-on-surface">
              Registro rápido
            </h2>
            <p className="text-xs text-on-surface-variant">
              Escolha o que você deseja adicionar agora
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar menu de registro rápido"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-surface-container text-on-surface transition-colors hover:bg-surface-container-high"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <ul className="max-h-[65vh] space-y-2 overflow-y-auto pr-0.5">
          {QUICK_ACTIONS.map((action) => {
            const IconComponent = action.icon;
            return (
              <li key={action.label}>
                <button
                  type="button"
                  onClick={() => handleSelect(action.to)}
                  className="flex min-h-[48px] w-full items-center gap-3.5 rounded-xl bg-surface-container-low p-3 text-left transition-colors hover:bg-surface-container"
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${action.iconStyle}`}
                  >
                    <IconComponent className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-on-surface">
                      {action.label}
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      {action.subtitle}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}