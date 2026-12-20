import { Link } from 'react-router-dom';
import {
  Activity,
  Baby,
  BookOpen,
  Calendar,
  ClipboardList,
  FileText,
  HeartHandshake,
  HeartPulse,
  Moon,
  Pill,
  Smile,
  Sparkles,
  UserCircle2,
} from 'lucide-react';
import { useProfile } from '../profile/ProfileProvider';
import { PROFILE_ACCENT_STYLES } from '../profile/types';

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
    id: 'clinical-record',
    title: 'Ficha Clínica',
    description:
      'Diagnósticos, alergias, histórico médico, antecedentes familiares e resumo em PDF.',
    to: '/ficha-clinica',
    icon: ClipboardList,
    badgeText: 'Prontuário completo',
    surfaceClass: 'bg-surface-container-low hover:bg-surface-container',
    iconContainerClass: 'bg-tint-sage text-primary',
  },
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

const SPECIALIZED_MODULES: (ModuleCardItem & { moduleKey: string })[] = [
  {
    id: 'saude-infantil',
    moduleKey: 'saude_infantil',
    title: 'Saúde Infantil',
    description: 'Crescimento, medidas corporais, consultas e anotações de rotina.',
    to: '/minha-saude/saude-infantil',
    icon: Baby,
    badgeText: 'Opcional ativo',
    surfaceClass: 'bg-surface-container-low hover:bg-surface-container',
    iconContainerClass: 'bg-tint-sage text-primary',
  },
  {
    id: 'saude-idoso',
    moduleKey: 'saude_idoso',
    title: 'Saúde do Idoso',
    description: 'Medicamentos em uso, pressão arterial, peso e consultas.',
    to: '/minha-saude/saude-idoso',
    icon: HeartHandshake,
    badgeText: 'Opcional ativo',
    surfaceClass: 'bg-surface-container-low hover:bg-surface-container',
    iconContainerClass: 'bg-tint-slate text-tertiary',
  },
  {
    id: 'saude-feminina-masculina',
    moduleKey: 'saude_feminina_masculina',
    title: 'Saúde Feminina e Masculina',
    description: 'Acompanhamento opcional de bem-estar, anotações e preventivos.',
    to: '/minha-saude/saude-feminina-masculina',
    icon: Sparkles,
    badgeText: 'Opcional ativo',
    surfaceClass: 'bg-surface-container-low hover:bg-surface-container',
    iconContainerClass: 'bg-tint-lavender text-secondary',
  },
];

export function MinhaSaudePage() {
  const { activeProfile, modules } = useProfile();

  const activeSpecialized = SPECIALIZED_MODULES.filter((spec) =>
    modules.some((m) => m.module_key === spec.moduleKey && m.enabled)
  );

  return (
    <div className="space-y-6 px-5 pt-4 pb-24">
      <header className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Hub de módulos
          </p>

          <Link
            to="/perfil"
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${PROFILE_ACCENT_STYLES[activeProfile?.avatar_accent ?? 'sage'].badge}`}
          >
            <UserCircle2 className="h-4 w-4" aria-hidden="true" />
            <span className="max-w-[140px] truncate">
              {activeProfile?.name ?? 'Meu perfil'}
            </span>
          </Link>
        </div>

        <h1 className="font-display text-2xl text-on-surface">
          Minha Saúde
        </h1>
        <p className="text-sm text-on-surface-variant">
          Sua saúde, suas escolhas. Acesse cada área de acompanhamento no seu ritmo.
        </p>
      </header>

      {activeSpecialized.length > 0 && (
        <section
          aria-label="Módulos especializados ativos"
          className="space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-secondary">
              Módulos especializados ativos
            </h2>
            <Link
              to="/perfil"
              className="text-xs font-semibold text-secondary hover:underline"
            >
              Gerenciar em Perfil
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {activeSpecialized.map((mod) => {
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
                      <h3 className="text-base font-semibold text-on-surface">
                        {mod.title}
                      </h3>
                      <span className="shrink-0 rounded-full bg-tint-lavender px-2.5 py-0.5 text-[11px] font-semibold text-secondary">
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
          </div>
        </section>
      )}

      <section
        aria-label="Módulos principais"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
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