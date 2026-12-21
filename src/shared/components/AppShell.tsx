import { useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ClipboardList,
  Clock,
  Compass,
  HeartHandshake,
  Home,
  Lock,
  Plus,
  TrendingUp,
  User,
} from 'lucide-react';
import { useAppLock } from '../../core/security/appLockProvider';
import { QuickActionSheet } from './QuickActionSheet';

interface NavDestination {
  id: string;
  label: string;
  to: string;
  icon: typeof Home;
  matches: (pathname: string) => boolean;
}

const LEFT_DESTINATIONS: NavDestination[] = [
  {
    id: 'home',
    label: 'Início',
    to: '/',
    icon: Home,
    matches: (p) => p === '/',
  },
  {
    id: 'my-health',
    label: 'Minha Saúde',
    to: '/minha-saude',
    icon: HeartHandshake,
    matches: (p) =>
      p.startsWith('/minha-saude') ||
      p.startsWith('/ficha-clinica') ||
      p.startsWith('/medicamentos') ||
      p.startsWith('/exames') ||
      p.startsWith('/saude-fisica') ||
      p.startsWith('/humor') ||
      p.startsWith('/sono') ||
      p.startsWith('/diario') ||
      p.startsWith('/agenda'),
  },
];

const RIGHT_DESTINATIONS: NavDestination[] = [
  {
    id: 'evolution',
    label: 'Evolução',
    to: '/evolucao',
    icon: TrendingUp,
    matches: (p) => p.startsWith('/evolucao') || p.startsWith('/historico'),
  },
  {
    id: 'profile',
    label: 'Perfil',
    to: '/perfil',
    icon: User,
    matches: (p) =>
      p.startsWith('/perfil') ||
      p.startsWith('/configuracoes') ||
      p.startsWith('/cadastros'),
  },
];

export function AppShell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { settings: lockSettings, lockNow } = useAppLock();
  const [sheetOpen, setSheetOpen] = useState(false);

  const isHistoryRoute = pathname.startsWith('/historico');
  const isClinicalRoute = pathname.startsWith('/ficha-clinica');

  function renderNavButton(dest: NavDestination) {
    const IconComp = dest.icon;
    const active = dest.matches(pathname);

    return (
      <button
        key={dest.id}
        type="button"
        onClick={() => navigate(dest.to)}
        aria-current={active ? 'page' : undefined}
        className={`flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-semibold transition-colors ${
          active
            ? 'bg-tint-sage text-primary'
            : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
        }`}
      >
        <IconComp className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="truncate">{dest.label}</span>
      </button>
    );
  }

  return (
    <div className="min-h-screen bg-background text-on-background">
      <div className="mx-auto flex min-h-screen max-w-2xl flex-col">
        <div className="sticky top-0 z-topbar flex items-center justify-between border-b border-outline-variant/40 bg-surface-container-low/90 px-5 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-2 backdrop-blur-md print:hidden">
          <div className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant">
            <Compass className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Minha Saúde</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => navigate('/ficha-clinica')}
              aria-current={isClinicalRoute ? 'page' : undefined}
              aria-label="Abrir Ficha Clínica"
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                isClinicalRoute
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-tint-sage text-primary hover:bg-surface-container-high'
              }`}
            >
              <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ficha Clínica</span>
            </button>

            <button
              type="button"
              onClick={() => navigate(isHistoryRoute ? '/' : '/historico')}
              aria-label={
                isHistoryRoute ? 'Voltar ao início' : 'Abrir linha do tempo'
              }
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                isHistoryRoute
                  ? 'bg-tertiary text-tertiary-foreground'
                  : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
              }`}
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Linha do tempo</span>
            </button>

            {lockSettings.hasPin && (
              <button
                type="button"
                onClick={lockNow}
                aria-label="Bloquear aplicativo"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full bg-surface-container text-on-surface-variant transition-colors hover:bg-tint-coral hover:text-coral"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <main className="flex-1">
          <Outlet />
        </main>

        <nav
          aria-label="Navegação principal"
          className="fixed inset-x-0 bottom-0 z-bottom-nav border-t border-outline-variant/50 bg-surface-container-lowest/95 px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] backdrop-blur-md print:hidden"
        >
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-1">
            {LEFT_DESTINATIONS.map(renderNavButton)}

            <div className="px-1">
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                aria-label="Novo registro rápido"
                className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full bg-primary text-primary-foreground shadow-soft-elevated transition-transform hover:bg-primary-container active:scale-95"
              >
                <Plus className="h-6 w-6" aria-hidden="true" />
              </button>
            </div>

            {RIGHT_DESTINATIONS.map(renderNavButton)}
          </div>
        </nav>

        <QuickActionSheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
        />
      </div>
    </div>
  );
}