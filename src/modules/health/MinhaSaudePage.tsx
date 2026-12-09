import { Link } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  Calendar,
  FileText,
  HeartPulse,
  Moon,
  Pill,
  Smile,
} from 'lucide-react';

interface ModuleCardItem {
  id: string;
  title: string;
  description: string;
  to: string;
  icon: typeof HeartPulse;
  badgeText: string;
  surfaceClass: string;
  iconContainerClass: string;
}

const CORE_MODULES: ModuleCardItem[] = [
  {
    id: 'medications',
    title: 'Medicamentos',
    description: 'Horários, doses programadas e acompanhamento diário.',
    to: '/medicamentos',
    icon: Pill,
    badgeText: 'Rotina ativa',
    surfaceClass: 'bg-surface-container-low hover:bg-surface-container',
    iconContainerClass: 'bg-tint-sage text-primary',
  },
  {
    id: 'exams',
    title: 'Exames',
    description: 'Registros, resultados e anexos em PDF ou imagem.',
    to: '/exames',
    icon: FileText,
    badgeText: 'Arquivos locais',
    surfaceClass: 'bg-surface-container-low hover:bg-surface-container',
    iconContainerClass: 'bg-tint-slate text-tertiary',
  },
  {
    id: 'physical',
    title: 'Saúde física',
    description: 'Peso, medidas, pressão arterial e frequência cardíaca.',
    to: '/saude-fisica',
    icon: Activity,
    badgeText: 'Sinais e medidas',
    surfaceClass: 'bg-surface-container-low hover:bg-surface-container',
    iconContainerClass: 'bg-tint-coral text-coral',
  },
  {
    id: 'mood',
    title: 'Humor',
    description: 'Escalas diárias, marcadores e médias recentes.',
    to: '/humor',
    icon: Smile,
    badgeText: 'Bem-estar',
    surfaceClass: 'bg-surface-container-low hover:bg-surface-container',
    iconContainerClass: 'bg-tint-lavender text-secondary',
  },
  {
    id: 'sleep',
    title: 'Sono',
    description: 'Duração, despertares, sensação ao acordar e padrões.',
    to: '/sono',
    icon: Moon,
    badgeText: 'Descanso',
    surfaceClass: 'bg-surface-container-low hover:bg-surface-container',
    iconContainerClass: 'bg-tint-lavender text-secondary',
  },
  {
    id: 'journal',
    title: 'Diário',
    description: 'Anotações livres, observações e vínculo com o humor.',
    to: '/diario',
    icon: BookOpen,
    badgeText: 'Registros pessoais',
    surfaceClass: 'bg-surface-container-low hover:bg-surface-container',
    iconContainerClass: 'bg-tint-slate text-tertiary',
  },
  {
    id: 'appointments',
    title: 'Agenda e consultas',
    description: 'Consultas, retornos, profissionais e locais.',
    to: '/agenda',
    icon: Calendar,
    badgeText: 'Compromissos',
    surfaceClass: 'bg-surface-container-low hover:bg-surface-container',
    iconContainerClass: 'bg-tint-slate text-tertiary',
  },
];

export function MinhaSaudePage() {
  return (
    <div className="space-y-6 px-5 pt-4 pb-24">
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Hub de módulos
        </p>
        <h1 className="font-display text-2xl text-on-surface">
          Minha Saúde
        </h1>
        <p className="text-sm text-on-surface-variant">
          Sua saúde, suas escolhas. Acesse cada área de acompanhamento no seu ritmo.
        </p>
      </header>

      <section aria-label="Módulos disponíveis" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {CORE_MODULES.map((mod) => {
          const IconComponent = mod.icon;
          return (
            <Link
              key={mod.id}
              to={mod.to}
              className={`flex min-h-[48px] items-start gap-3.5 rounded-xl p-4 shadow-soft transition-colors ${mod.surfaceClass}`}
            >
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${mod.iconContainerClass}`}
              >
                <IconComponent className="h-5 w-5" aria-hidden="true" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-on-surface">
                    {mod.title}
                  </h2>
                  <span className="shrink-0 rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] font-semibold text-on-surface-variant">
                    {mod.badgeText}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
                  {mod.description}
                </p>
              </div>
            </Link>
          );
        })}
      </section>

      <section
        aria-label="Aviso sobre organização pessoal"
        className="rounded-xl bg-surface-container-low p-4 shadow-soft"
      >
        <p className="text-xs leading-relaxed text-on-surface-variant">
          Os registros reunidos aqui servem para organização pessoal e apoio às suas conversas com profissionais de saúde. As informações exibidas não constituem diagnóstico ou conduta clínica.
        </p>
      </section>
    </div>
  );
}