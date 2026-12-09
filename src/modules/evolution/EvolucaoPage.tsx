import { Link } from 'react-router-dom';
import {
  Activity,
  CalendarClock,
  FileSpreadsheet,
  Moon,
  Smile,
  TrendingUp,
} from 'lucide-react';

interface EvolutionShortcut {
  id: string;
  title: string;
  description: string;
  to: string;
  ctaLabel: string;
  icon: typeof TrendingUp;
  badgeClass: string;
}

const EVOLUTION_ACTIONS: EvolutionShortcut[] = [
  {
    id: 'timeline',
    title: 'Linha do tempo completa',
    description:
      'Veja registros reunidos por categoria, período ou data específica em ordem cronológica.',
    to: '/historico',
    ctaLabel: 'Abrir linha do tempo',
    icon: CalendarClock,
    badgeClass: 'bg-tint-slate text-tertiary',
  },
  {
    id: 'summary',
    title: 'Resumo para consulta',
    description:
      'Prepare um panorama organizado para levar às suas consultas e compartilhar quando desejar.',
    to: '/configuracoes/resumo-consulta',
    ctaLabel: 'Ver resumo e PDF',
    icon: FileSpreadsheet,
    badgeClass: 'bg-tint-sage text-primary',
  },
];

const TRACKING_AREAS = [
  {
    title: 'Humor e bem-estar',
    detail: 'Médias recentes e variações diárias.',
    to: '/humor',
    icon: Smile,
    iconStyle: 'bg-tint-lavender text-secondary',
  },
  {
    title: 'Sono e descanso',
    detail: 'Duração, qualidade e relação com o humor.',
    to: '/sono',
    icon: Moon,
    iconStyle: 'bg-tint-lavender text-secondary',
  },
  {
    title: 'Medidas e sinais físicos',
    detail: 'Peso, pressão arterial e frequência cardíaca.',
    to: '/saude-fisica',
    icon: Activity,
    iconStyle: 'bg-tint-coral text-coral',
  },
];

export function EvolucaoPage() {
  return (
    <div className="space-y-6 px-5 pt-4 pb-24">
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-secondary">
          Acompanhamento contínuo
        </p>
        <h1 className="font-display text-2xl text-on-surface">
          Evolução
        </h1>
        <p className="text-sm text-on-surface-variant">
          Acompanhe seus padrões ao longo do tempo e acesse o histórico consolidado.
        </p>
      </header>

      <section aria-label="Ações principais de evolução" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {EVOLUTION_ACTIONS.map((item) => {
          const IconComponent = item.icon;
          return (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-xl bg-surface-container-low p-4 shadow-soft"
            >
              <div>
                <div
                  className={`inline-flex h-11 w-11 items-center justify-center rounded-full ${item.badgeClass}`}
                >
                  <IconComponent className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="mt-3 text-base font-semibold text-on-surface">
                  {item.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
                  {item.description}
                </p>
              </div>

              <Link
                to={item.to}
                className="mt-4 inline-flex min-h-[48px] items-center justify-center rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-container"
              >
                {item.ctaLabel}
              </Link>
            </div>
          );
        })}
      </section>

      <section aria-label="Áreas de acompanhamento" className="space-y-3">
        <h2 className="text-sm font-semibold text-on-surface">
          Explorar registros por área
        </h2>

        <div className="space-y-2.5">
          {TRACKING_AREAS.map((area) => {
            const IconComponent = area.icon;
            return (
              <Link
                key={area.title}
                to={area.to}
                className="flex min-h-[48px] items-center gap-3.5 rounded-xl bg-surface-container-low p-4 shadow-soft transition-colors hover:bg-surface-container"
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${area.iconStyle}`}
                >
                  <IconComponent className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-on-surface">
                    {area.title}
                  </p>
                  <p className="text-xs text-on-surface-variant">{area.detail}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}