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

const BRAND_LOGO_URL = `${import.meta.env.BASE_URL}brand-logo.png`;

export function AppShell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { settings: lockSettings, lockNow } = useAppLock();
  const [sheetOpen, setSheetOpen] = useState(false);

  const isHistoryRoute = pathname.startsWith('/historico');
  const isModulesRoute = pathname === '/minha-saude';
  const isSettingsRoute = pathname.startsWith('/configuracoes');

  function renderDockButton(dest: NavDestination) {
    const IconComp = dest.icon;
    const active = dest.matches(pathname);

    return (
      <button
        key={dest.id}
        type="button"
        onClick={() => navigate(dest.to)}
        aria-current={active ? 'page' : undefined}
        className={`flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1.5 py-1.5 text-[11px] font-semibold transition-all duration-200 sm:min-h-[44px] sm:flex-none sm:flex-row sm:gap-2 sm:rounded-full sm:px-4 sm:py-2 sm:text-xs ${
          active
            ? 'bg-tint-sage text-primary shadow-soft'
            : 'text-on-surface-variant hover:bg-surface-container/70 hover:text-on-surface'
        }`}
      >
        <IconComp
          className={`h-5 w-5 shrink-0 transition-transform duration-200 sm:h-4 sm:w-4 ${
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
      {/* Cabeçalho superior unificado Modern Glass (Mobile, Tablet e Desktop) */}
      <header className="sticky top-0 z-topbar border-b border-outline-variant/35 bg-surface-container-lowest/75 pt-[env(safe-area-inset-top)] backdrop-blur-xl print:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={() => navigate('/')}
            aria-label="Ir para o início do Minha Saúde"
            className="inline-flex min-h-[40px] items-center rounded-2xl px-1 transition-opacity hover:opacity-90"
          >
            <span className="inline-flex items-center rounded-xl transition-colors dark:bg-white/95 dark:px-2.5 dark:py-1">
              <img
                src={BRAND_LOGO_URL}
                alt="Minha Saúde"
                className="h-8 w-auto object-contain sm:h-9"
              />
            </span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => navigate('/minha-saude')}
              aria-current={isModulesRoute ? 'page' : undefined}
              aria-label="Abrir central de módulos"
              title="Módulos"
              className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition-colors sm:px-3.5 ${
                isModulesRoute
                  ? 'bg-tint-sage text-primary shadow-soft'
                  : 'bg-surface-container/75 text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
              }`}
            >
              <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Módulos</span>
            </button>

            <button
              type="button"
              onClick={() => navigate(isHistoryRoute ? '/' : '/historico')}
              aria-current={isHistoryRoute ? 'page' : undefined}
              aria-label={
                isHistoryRoute ? 'Voltar ao início' : 'Abrir linha do tempo'
              }
              title="Linha do tempo"
              className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition-colors sm:px-3.5 ${
                isHistoryRoute
                  ? 'bg-tint-slate text-tertiary shadow-soft'
                  : 'bg-surface-container/75 text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
              }`}
            >
              <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Linha do tempo</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/configuracoes')}
              aria-current={isSettingsRoute ? 'page' : undefined}
              aria-label="Abrir configurações"
              title="Configurações"
              className={`hidden min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors md:inline-flex ${
                isSettingsRoute
                  ? 'bg-tint-sage text-primary shadow-soft'
                  : 'bg-surface-container/75 text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
              }`}
            >
              <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">Configurações</span>
            </button>

            {lockSettings.hasPin && (
              <button
                type="button"
                onClick={lockNow}
                aria-label="Bloquear prontuário"
                title="Bloquear agora"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full bg-surface-container/75 text-on-surface-variant transition-colors hover:bg-tint-coral hover:text-coral"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Conteúdo principal responsivo com respiro inferior garantido para a ilha flutuante */}
      <main className="mx-auto w-full max-w-5xl pb-32 sm:pb-36">
        <Outlet />
      </main>

      {/* Ilha de Vidro Flutuante Central — Navegação Principal (Mobile, Tablet e Desktop) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-bottom-nav px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-5 print:hidden">
        <nav
          aria-label="Navegação principal"
          className="pointer-events-auto mx-auto flex w-full max-w-[430px] items-center justify-between gap-1 rounded-[28px] ms-glass-dock px-2 py-1.5 transition-all duration-200 sm:w-fit sm:max-w-none sm:gap-1.5 sm:rounded-full sm:px-2.5 sm:py-2"
        >
          {LEFT_DESTINATIONS.map(renderDockButton)}

          <div className="px-0.5 sm:px-1">
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              aria-label="Novo registro rápido"
              title="Novo registro rápido"
              className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-soft-elevated transition-all duration-200 hover:scale-105 hover:bg-primary-container active:scale-95 sm:h-11 sm:w-11 sm:rounded-full"
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {RIGHT_DESTINATIONS.map(renderDockButton)}
        </nav>
      </div>

      <QuickActionSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
      />
    </div>
  );
}
