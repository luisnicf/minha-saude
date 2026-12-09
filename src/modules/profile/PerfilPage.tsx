import { Link } from 'react-router-dom';
import {
  Bell,
  Database,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  UserCircle2,
} from 'lucide-react';
import { useTheme } from '../../shared/theme/ThemeProvider';

export function PerfilPage() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <div className="space-y-6 px-5 pt-4 pb-24">
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Conta e preferências
        </p>
        <h1 className="font-display text-2xl text-on-surface">
          Perfil
        </h1>
        <p className="text-sm text-on-surface-variant">
          Ajuste aparência, lembretes locais e gerenciamento de dados no aparelho.
        </p>
      </header>

      {/* Cartão do perfil local */}
      <section
        aria-label="Perfil local"
        className="flex items-center gap-4 rounded-xl bg-surface-container-low p-4 shadow-soft"
      >
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-tint-sage text-primary">
          <UserCircle2 className="h-8 w-8" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-on-surface">
            Meu perfil local
          </h2>
          <p className="text-xs text-on-surface-variant">
            Dados armazenados localmente no dispositivo • Modo offline-first
          </p>
        </div>
      </section>

      {/* Preferência de tema */}
      <section
        aria-label="Aparência"
        className="flex items-center justify-between gap-3 rounded-xl bg-surface-container-low p-4 shadow-soft"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-tint-lavender text-secondary">
            {isDark ? (
              <Moon className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Sun className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div>
            <p className="text-sm font-semibold text-on-surface">
              Tema da interface
            </p>
            <p className="text-xs text-on-surface-variant">
              Atual: {isDark ? 'Escuro (grafite quente)' : 'Claro (creme Soft Wellness)'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Alternar tema claro ou escuro"
          className="min-h-[48px] rounded-full bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
        >
          {isDark ? 'Usar tema claro' : 'Usar tema escuro'}
        </button>
      </section>

      {/* Acesso direto às configurações completas */}
      <section aria-label="Configurações e dados" className="space-y-2.5">
        <Link
          to="/configuracoes"
          className="flex min-h-[48px] items-center justify-between gap-3 rounded-xl bg-surface-container-low p-4 shadow-soft transition-colors hover:bg-surface-container"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-tint-slate text-tertiary">
              <Settings className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold text-on-surface">
                Configurações gerais
              </p>
              <p className="text-xs text-on-surface-variant">
                Notificações, backup JSON, restauração e limpeza de dados
              </p>
            </div>
          </div>
        </Link>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Link
            to="/configuracoes"
            className="flex min-h-[48px] items-center gap-3 rounded-xl bg-surface-container-low p-3.5 shadow-soft transition-colors hover:bg-surface-container"
          >
            <Bell className="h-4 w-4 shrink-0 text-tertiary" aria-hidden="true" />
            <span className="text-xs font-semibold text-on-surface">
              Lembretes diários
            </span>
          </Link>

          <Link
            to="/configuracoes"
            className="flex min-h-[48px] items-center gap-3 rounded-xl bg-surface-container-low p-3.5 shadow-soft transition-colors hover:bg-surface-container"
          >
            <Database className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="text-xs font-semibold text-on-surface">
              Backup e restauração
            </span>
          </Link>
        </div>
      </section>

      <section
        aria-label="Privacidade"
        className="flex items-start gap-3 rounded-xl bg-surface-container-low p-4 shadow-soft"
      >
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <p className="text-xs leading-relaxed text-on-surface-variant">
          Suas preferências de exibição e módulos ficam sob seu controle local. Nenhuma informação de sexo, gênero ou anatomia é exigida para navegar pelo aplicativo.
        </p>
      </section>
    </div>
  );
}