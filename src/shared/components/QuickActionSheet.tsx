import React from 'react';
import { X, Smile, Moon, Pill, CalendarPlus, Activity, BookOpen } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface QuickActionSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

const ACTIONS = [
  { label: 'Registrar humor', icon: Smile, path: '/humor/novo', color: 'bg-petrol-50 text-petrol-700 dark:bg-petrol-900/40 dark:text-petrol-100' },
  { label: 'Registrar sono', icon: Moon, path: '/sono/novo', color: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-200' },
  { label: 'Registrar medicamento', icon: Pill, path: '/medicamentos/registrar', color: 'bg-sage-50 text-sage-600 dark:bg-sage-600/20 dark:text-sage-100' },
  { label: 'Cadastrar consulta', icon: CalendarPlus, path: '/agenda/nova', color: 'bg-sky-50 text-sky-700 dark:bg-sky-900/40 dark:text-sky-200' },
  { label: 'Registrar sintoma', icon: Activity, path: '/saude-fisica/novo', color: 'bg-amber-50 text-amber-700 dark:bg-amber-900/40 dark:text-amber-200' },
  { label: 'Criar anotação', icon: BookOpen, path: '/diario/novo', color: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200' },
];

export const QuickActionSheet: React.FC<QuickActionSheetProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-xs" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-t-3xl bg-white p-6 pb-8 shadow-xl dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100">Registro rápido</h2>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {ACTIONS.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.label}
                onClick={() => {
                  onClose();
                  navigate(action.path);
                }}
                className="flex items-center gap-3 rounded-2xl border border-slate-100 p-3.5 text-left transition active:scale-95 dark:border-slate-800"
              >
                <span className={`rounded-xl p-2.5 ${action.color}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{action.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};