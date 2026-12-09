import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  Calendar,
  HeartHandshake,
  Home,
  Plus,
  TrendingUp,
  User,
} from 'lucide-react';
import { QuickActionSheet } from './QuickActionSheet';

interface NavDestination {
  to: string;
  label: string;
  end?: boolean;
  icon: typeof Home;
}

const LEFT_DESTINATIONS: NavDestination[] = [
  { to: '/', label: 'Início', end: true, icon: Home },
  { to: '/minha-saude', label: 'Minha Saúde', icon: HeartHandshake },
  { to: '/agenda', label: 'Agenda', icon: Calendar },
];

const RIGHT_DESTINATIONS: NavDestination[] = [
  { to: '/evolucao', label: 'Evolução', icon: TrendingUp },
  { to: '/perfil', label: 'Perfil', icon: User },
];

export function AppShell() {
  const [quickOpen, setQuickOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-on-background">
      <div className="mx-auto min-h-screen w-full max-w-2xl bg-background">
        <main className="min-h-screen pb-24">
          <Outlet />
        </main>
      </div>

      {/* Botão flutuante de ação rápida */}
      <button
        type="button"
        onClick={() => setQuickOpen(true)}
        aria-label="Abrir menu de registro rápido"
        className="fixed bottom-20 right-5 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-soft-elevated transition-colors hover:bg-primary-container"
      >
        <Plus className="h-6 w-6" aria-hidden="true" />
      </button>

      {/* Barra inferior fixa com 5 destinos */}
      <nav
        aria-label="Navegação principal"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-outline-variant/60 bg-surface-container-low shadow-soft"
      >
        <div className="mx-auto flex h-16 max-w-2xl items-center justify-around px-2">
          {LEFT_DESTINATIONS.map((item) => {
            const IconComponent = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex min-h-[48px] min-w-[56px] flex-col items-center justify-center rounded-xl px-2 py-1 text-[11px] font-semibold transition-colors ${
                    isActive
                      ? 'bg-tint-sage text-primary'
                      : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <IconComponent className="h-5 w-5" aria-hidden="true" />
                    <span className="mt-0.5 truncate" aria-current={isActive ? 'page' : undefined}>
                      {item.label}
                    </span>
                  </>
                )}
              </NavLink>
            );
          })}

          {RIGHT_DESTINATIONS.map((item) => {
            const IconComponent = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex min-h-[48px] min-w-[56px] flex-col items-center justify-center rounded-xl px-2 py-1 text-[11px] font-semibold transition-colors ${
                    isActive
                      ? 'bg-tint-sage text-primary'
                      : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <IconComponent className="h-5 w-5" aria-hidden="true" />
                    <span className="mt-0.5 truncate" aria-current={isActive ? 'page' : undefined}>
                      {item.label}
                    </span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>

      <QuickActionSheet open={quickOpen} onClose={() => setQuickOpen(false)} />
    </div>
  );
}