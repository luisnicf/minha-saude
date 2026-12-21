import { useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ClipboardList,
  Clock,
  Home,
  LayoutGrid,
  Lock,
  Plus,
  Settings,
  ShieldCheck,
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
    id: 'record',
    label: 'Prontuário',
    to: '/ficha-clinica',
    icon: ClipboardList,
    matches: (p) =>
      p.startsWith('/ficha-clinica') ||
      p.startsWith('/prontuario') ||
      p.startsWith('/medicamentos') ||
      p.startsWith('/agenda') ||
      p.startsWith('/minha-saude'),
  },
];

const RIGHT_DESTINATIONS: NavDestination[] = [
  {
    id: 'evolution',
    label: 'Evolução',
    to: '/evolucao',
    icon: TrendingUp,
    matches: (p) =>
      p.startsWith('/evolucao') ||
      p.startsWith('/historico') ||
      p.startsWith('/saude-fisica') ||
      p.startsWith('/exames') ||
      p.startsWith('/humor') ||
      p.startsWith('/sono') ||
      p.startsWith('/diario'),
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

const DESKTOP_DESTINATIONS: NavDestination[] = [
  {
    id: 'home',
    label: 'Início',
    to: '/',
    icon: Home,
    matches: (p) => p === '/',
  },
  {
    id: 'record',
    label: 'Prontuário',
    to: '/ficha-clinica',
    icon: ClipboardList,
    matches: (p) =>
      p.startsWith('/ficha-clinica') || p.startsWith('/prontuario'),
  },
  {
    id: 'modules',
    label: 'Módulos',
    to: '/minha-saude',
    icon: LayoutGrid,
    matches: (p) =>
      p.startsWith('/minha-saude') ||
      p.startsWith('/medicamentos') ||
      p.startsWith('/agenda') ||
      p.startsWith('/exames') ||
      p.startsWith('/saude-fisica') ||
      p.startsWith('/humor') ||
      p.startsWith('/sono') ||
      p.startsWith('/diario'),
  },
  {
    id: 'evolution',
    label: 'Evolução',
    to: '/evolucao',
    icon: TrendingUp,
    matches: (p) => p.startsWith('/evolucao'),
  },
  {
    id: 'timeline',
    label: 'Linha do tempo',
    to: '/historico',
    icon: Clock,
    matches: (p) => p.startsWith('/historico'),
  },
  {
    id: 'profile',
    label: 'Perfil',
    to: '/perfil',
    icon: User,
    matches: (p) => p.startsWith('/perfil') || p.startsWith('/cadastros'),
  },
  {
    id: 'settings',
    label: 'Configurações',
    to: '/configuracoes',
    icon: Settings,
    matches: (p) => p.startsWith('/configuracoes'),
  },
];

const BRAND_ICON_URL = `${import.meta.env.BASE_URL}icon-192.png`;

export function AppShell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { settings: lockSettings, lockNow } = useAppLock();
  const [sheetOpen, setSheetOpen] = useState(false);

  const isHistoryRoute = pathname.startsWith('/historico');
  const isModulesRoute = pathname === '/minha-saude';

  function renderNavButton(dest: NavDestination) {
    const IconComp = dest.icon;
    const active = dest.matches(pathname);

    return (
      <button
        key={dest.id}
        type="button"
        onClick={() => navigate(dest.to)}
        aria-current={active ? 'page' : undefined}
        className={`flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1.5 py-1.5 text-[11px] font-semibold transition-all duration-150 ${
          active
            ? 'bg-tint-sage text-primary shadow-soft'
            : 'text-on-surface-variant hover:bg-surface-container/60 hover:text-on-surface'
        }`}
      >
        <IconComp
          className={`h-5 w-5 shrink-0 transition-transform duration-150 ${
            active ? 'scale-105' : ''
          }`}
          aria-hidden="true"
        />
        <span className="truncate">{dest.label}</span>
      </button>
    );
  }

  return (
    <div className="ms-app-canvas min-h-screen text-on-background">
      <div className="mx-auto flex min-h-screen max-w-2xl flex-col lg:max-w-6xl lg:flex-row lg:items-start lg:gap-6 lg:px-6 lg:py-6">
        {/* Navegação Lateral Desktop (Modern Glass) */}
        <aside
          aria-label="Navegação lateral"
          className="hidden lg:sticky lg:top-6 lg:flex lg:max-h-[calc(100vh-3rem)] lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between lg:gap-5 lg:overflow-y-auto lg:rounded-2xl lg:p-4 ms-glass-card print:hidden"
        >
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition-opacity hover:opacity-90"
            >
              <img
                src={BRAND_ICON_URL}
                alt=""
                aria-hidden="true"
                className="h-9 w-9 shrink-0 rounded-xl border border-outline-variant/40 bg-white object-contain p-0.5 shadow-soft"
              />
              <div className="min-w-0">
                <p className="truncate font-display text-base leading-tight text-on-surface">
                  Minha Saúde
                </p>
                <p className="truncate text-[11px] text-on-surface-variant">
                  Prontuário offline
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-primary-container"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Novo registro</span>
            </button>

            <nav aria-label="Menu principal" className="space-y-1">
              {DESKTOP_DESTINATIONS.map((dest) => {
                const IconComp = dest.icon;
                const active = dest.matches(pathname);
                return (
                  <button
                    key={dest.id}
                    type="button"
                    onClick={() => navigate(dest.to)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-semibold transition-all duration-150 ${
                      active
                        ? 'bg-tint-sage text-primary shadow-soft'
                        : 'text-on-surface-variant hover:bg-surface-container/70 hover:text-on-surface'
                    }`}
                  >
                    <IconComp className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{dest.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2.5 border-t border-outline-variant/35 pt-3">
            {lockSettings.hasPin && (
              <button
                type="button"
                onClick={lockNow}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-surface-container/75 px-3 py-2 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-tint-coral hover:text-coral"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>Bloquear prontuário</span>
              </button>
            )}
            <div className="flex items-center justify-center gap-1.5 px-1 text-[11px] text-on-surface-variant">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span>100% local e offline</span>
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Barra superior minimalista Modern Glass (Mobile / Tablet) */}
          <header className="sticky top-0 z-topbar flex items-center justify-between border-b border-outline-variant/35 bg-surface-container-lowest/75 px-4 pt-[calc(0.55rem+env(safe-area-inset-top))] pb-2.5 backdrop-blur-xl print:hidden sm:px-5 lg:hidden">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-full px-1.5 text-left transition-opacity hover:opacity-85"
            >
              <img
                src={BRAND_ICON_URL}
                alt=""
                aria-hidden="true"
                className="h-7 w-7 shrink-0 rounded-xl border border-outline-variant/40 bg-white object-contain p-0.5"
              />
              <span className="font-display text-sm tracking-tight text-on-surface">
                Minha Saúde
              </span>
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => navigate('/minha-saude')}
                aria-current={isModulesRoute ? 'page' : undefined}
                aria-label="Abrir central de módulos"
                title="Módulos"
                className={`flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full transition-colors ${
                  isModulesRoute
                    ? 'bg-tint-sage text-primary'
                    : 'bg-surface-container/75 text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                }`}
              >
                <LayoutGrid className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => navigate(isHistoryRoute ? '/' : '/historico')}
                aria-label={
                  isHistoryRoute ? 'Voltar ao início' : 'Abrir linha do tempo'
                }
                title="Linha do tempo"
                className={`flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full transition-colors ${
                  isHistoryRoute
                    ? 'bg-tint-slate text-tertiary'
                    : 'bg-surface-container/75 text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                }`}
              >
                <Clock className="h-4 w-4" aria-hidden="true" />
              </button>

              {lockSettings.hasPin && (
                <button
                  type="button"
                  onClick={lockNow}
                  aria-label="Bloquear prontuário"
                  title="Bloquear agora"
                  className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full bg-surface-container/75 text-on-surface-variant transition-colors hover:bg-tint-coral hover:text-coral"
                >
                  <Lock className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </header>

          <main className="mx-auto w-full max-w-4xl flex-1 pb-32 lg:pb-10">
            <Outlet />
          </main>
        </div>

        {/* Ilha de Vidro Flutuante — Navegação Principal (Mobile / Tablet) */}
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-bottom-nav px-3 pb-[calc(0.65rem+env(safe-area-inset-bottom))] print:hidden lg:hidden">
          <nav
            aria-label="Navegação principal"
            className="pointer-events-auto mx-auto flex max-w-md items-center justify-between gap-1 rounded-[28px] ms-glass-strong px-2 py-1.5"
          >
            {LEFT_DESTINATIONS.map(renderNavButton)}

            <div className="px-0.5">
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                aria-label="Novo registro rápido"
                className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-soft-elevated transition-transform duration-150 hover:bg-primary-container active:scale-95"
              >
                <Plus className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {RIGHT_DESTINATIONS.map(renderNavButton)}
          </nav>
        </div>

        <QuickActionSheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
        />
      </div>
    </div>
  );
}
