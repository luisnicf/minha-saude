import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Check,
  Database,
  Layers,
  Lock,
  Moon,
  Plus,
  Settings,
  ShieldCheck,
  Sun,
  UserCircle2,
  Users,
} from 'lucide-react';
import { useAppLock } from '../../core/security/appLockProvider';
import { useTheme } from '../../shared/theme/ThemeProvider';
import { useProfile } from './ProfileProvider';
import type { ProfileAvatarAccent } from './types';

const OPTIONAL_MODULES = [
  {
    key: 'saude_infantil',
    label: 'Saúde infantil',
    description: 'Acompanhamento de crescimento e rotina infantil.',
  },
  {
    key: 'saude_idoso',
    label: 'Saúde do idoso',
    description: 'Apoio à organização de rotina e cuidados.',
  },
  {
    key: 'saude_feminina_masculina',
    label: 'Saúde feminina e masculina',
    description: 'Preferências específicas de acompanhamento, opcionais.',
  },
] as const;

export function PerfilPage() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  const { settings: lockSettings, lockNow } = useAppLock();

  const {
    profiles,
    activeProfile,
    activeProfileId,
    modules,
    loading,
    switchProfile,
    createProfile,
    setModuleEnabled,
  } = useProfile();

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRelation, setNewRelation] = useState('');
  const [newAccent, setNewAccent] = useState<ProfileAvatarAccent>('lavender');
  const [creating, setCreating] = useState(false);

  async function handleCreateProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const created = await createProfile({
        name: newName.trim(),
        relationship_label: newRelation.trim() || undefined,
        avatar_accent: newAccent,
      });
      await switchProfile(created.id);
      setNewName('');
      setNewRelation('');
      setShowCreateForm(false);
    } catch (error) {
      console.error('Erro ao criar perfil:', error);
    } finally {
      setCreating(false);
    }
  }

  function isModuleOn(moduleKey: string): boolean {
    const found = modules.find((m) => m.module_key === moduleKey);
    return found ? found.enabled : false;
  }

  return (
    <div className="space-y-6 px-5 pt-4 pb-24">
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Perfis e preferências
        </p>
        <h1 className="font-display text-2xl text-on-surface">
          Perfil
        </h1>
        <p className="text-sm text-on-surface-variant">
          Gerencie perfis locais, bloqueio por PIN, módulos opcionais e preferências do aparelho.
        </p>
      </header>

      {/* Perfil ativo */}
      <section
        aria-label="Perfil ativo"
        className="flex items-center gap-4 rounded-xl bg-surface-container-low p-4 shadow-soft"
      >
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-tint-sage text-primary">
          <UserCircle2 className="h-8 w-8" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
            Perfil em uso
          </p>
          <h2 className="truncate text-base font-semibold text-on-surface">
            {activeProfile?.name ?? 'Meu perfil'}
          </h2>
          <p className="text-xs text-on-surface-variant">
            {activeProfile?.relationship_label
              ? `${activeProfile.relationship_label} • `
              : ''}
            Armazenamento local offline-first
          </p>
        </div>
      </section>

      {/* Bloqueio por PIN */}
      <section
        aria-label="Bloqueio por PIN"
        className="flex items-center justify-between gap-3 rounded-xl bg-surface-container-low p-4 shadow-soft"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-tint-sage text-primary">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-on-surface">
              Bloqueio local por PIN
            </h2>
            <p className="text-xs text-on-surface-variant">
              {lockSettings.hasPin
                ? 'PIN de 6 dígitos ativo'
                : 'Configure em Configurações gerais'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {lockSettings.hasPin && (
            <button
              type="button"
              onClick={lockNow}
              className="min-h-[44px] rounded-full bg-surface-container px-3.5 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container-high"
            >
              Bloquear
            </button>
          )}
          <Link
            to="/configuracoes"
            className="inline-flex min-h-[44px] items-center rounded-full bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground"
          >
            {lockSettings.hasPin ? 'Ajustar' : 'Ativar'}
          </Link>
        </div>
      </section>

      {/* Seletor e criação de perfis */}
      <section
        aria-label="Perfis locais"
        className="space-y-3 rounded-xl bg-surface-container-low p-4 shadow-soft"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-tertiary" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-on-surface">
              Perfis cadastrados
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-surface-container px-3.5 py-2 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Novo perfil</span>
          </button>
        </div>

        {showCreateForm && (
          <form
            onSubmit={(e) => void handleCreateProfile(e)}
            className="space-y-3 rounded-xl bg-surface-container p-3.5"
          >
            <div>
              <label
                htmlFor="profile-name"
                className="block text-xs font-semibold text-on-surface"
              >
                Nome do perfil
              </label>
              <input
                id="profile-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex.: Familiar, Cuidado pessoal..."
                required
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-relation"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Identificação / vínculo (opcional)
                </label>
                <input
                  id="profile-relation"
                  type="text"
                  value={newRelation}
                  onChange={(e) => setNewRelation(e.target.value)}
                  placeholder="Ex.: Acompanhamento, Casa..."
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-accent"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Cor de identificação
                </label>
                <select
                  id="profile-accent"
                  value={newAccent}
                  onChange={(e) =>
                    setNewAccent(e.target.value as ProfileAvatarAccent)
                  }
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
                >
                  <option value="sage">Sálvia</option>
                  <option value="lavender">Lavanda</option>
                  <option value="slate">Ardósia</option>
                  <option value="coral">Coral</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="min-h-[44px] rounded-full bg-surface-container-low px-4 py-2 text-xs font-semibold text-on-surface"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={creating}
                className="min-h-[44px] rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-60"
              >
                {creating ? 'Criando...' : 'Salvar e usar'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="h-16 animate-pulse rounded-xl bg-surface-container" />
        ) : (
          <ul className="space-y-2">
            {profiles.map((p) => {
              const selected = p.id === activeProfileId;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => void switchProfile(p.id)}
                    aria-pressed={selected}
                    className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                      selected
                        ? 'bg-tint-sage text-primary'
                        : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{p.name}</p>
                      {p.relationship_label && (
                        <p className="text-xs opacity-80">
                          {p.relationship_label}
                        </p>
                      )}
                    </div>
                    {selected && (
                      <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Módulos opcionais (sem apagar histórico ao alternar) */}
      <section
        aria-label="Módulos opcionais do perfil"
        className="space-y-3 rounded-xl bg-surface-container-low p-4 shadow-soft"
      >
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-secondary" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-on-surface">
              Módulos opcionais
            </h2>
            <p className="text-xs text-on-surface-variant">
              Ative ou desative quando quiser. Seus registros históricos nunca são apagados ao alternar.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {OPTIONAL_MODULES.map((mod) => {
            const enabled = isModuleOn(mod.key);
            return (
              <div
                key={mod.key}
                className="flex items-center justify-between gap-3 rounded-xl bg-surface-container p-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-on-surface">
                    {mod.label}
                  </p>
                  <p className="text-[11px] text-on-surface-variant">
                    {mod.description}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => void setModuleEnabled(mod.key, !enabled)}
                  className={`min-h-[44px] shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    enabled
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-surface-container-lowest text-on-surface-variant'
                  }`}
                >
                  {enabled ? 'Ativado' : 'Inativo'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Preferência de tema */}
      <section
        aria-label="Aparência"
        className="flex items-center justify-between gap-3 rounded-xl bg-surface-container-low p-4 shadow-soft"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-tint-lavender text-secondary">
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
              Atual: {isDark ? 'Escuro' : 'Claro'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Alternar tema claro ou escuro"
          className="min-h-[48px] rounded-full bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
        >
          Alternar tema
        </button>
      </section>

      {/* Acesso direto às configurações completas */}
      <section aria-label="Configurações e dados" className="space-y-2.5">
        <Link
          to="/configuracoes"
          className="flex min-h-[48px] items-center justify-between gap-3 rounded-xl bg-surface-container-low p-4 shadow-soft transition-colors hover:bg-surface-container"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-tint-slate text-tertiary">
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
          Seus dados permanecem no dispositivo. Campos de sexo, gênero ou anatomia não são obrigatórios para criar ou usar perfis.
        </p>
      </section>
    </div>
  );
}