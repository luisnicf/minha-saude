import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  ClipboardList,
  Edit3,
  Layers,
  Plus,
  Trash2,
  UserCircle2,
  Users,
} from 'lucide-react';
import { Modal } from '../../shared/components/Modal';
import { PatientAvatar } from '../../shared/components/PatientAvatar';
import { clinicalRepository } from '../clinical/repository';
import { calculateAgeYears, type ClinicalProfile } from '../clinical/types';
import { useProfile } from './ProfileProvider';
import {
  PROFILE_ACCENT_STYLES,
  type Profile,
  type ProfileAvatarAccent,
} from './types';

const OPTIONAL_MODULES = [
  {
    key: 'saude_mulher',
    label: 'Saúde da Mulher',
    description:
      'Calendário menstrual, histórico do ciclo, sintomas e estimativas informativas.',
    to: '/minha-saude/saude-mulher',
  },
  {
    key: 'saude_homem',
    label: 'Saúde do Homem',
    description:
      'Acompanhamento preventivo, exames, indicadores físicos e hábitos.',
    to: '/minha-saude/saude-homem',
  },
  {
    key: 'saude_infantil',
    label: 'Saúde da Criança',
    description:
      'Crescimento, carteira de vacinação vinculada, desenvolvimento e rotina.',
    to: '/minha-saude/saude-infantil',
  },
  {
    key: 'saude_idoso',
    label: 'Saúde do Idoso',
    description:
      'Condições clínicas, medicamentos, mobilidade, quedas e cuidadores.',
    to: '/minha-saude/saude-idoso',
  },
] as const;

export function PerfilPage() {
  const navigate = useNavigate();

  const {
    profiles,
    activeProfile,
    activeProfileId,
    modules,
    loading,
    switchProfile,
    createProfile,
    updateProfile,
    deleteProfile,
    setModuleEnabled,
  } = useProfile();

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRelation, setNewRelation] = useState('');
  const [newAccent, setNewAccent] = useState<ProfileAvatarAccent>('lavender');
  const [creating, setCreating] = useState(false);

  const [editingProfile, setEditingProfile] = useState<Profile | null>(null);
  const [editName, setEditName] = useState('');
  const [editRelation, setEditRelation] = useState('');
  const [editAccent, setEditAccent] = useState<ProfileAvatarAccent>('sage');
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Profile | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [modulesExpanded, setModulesExpanded] = useState(false);
  const [clinicalId, setClinicalId] = useState<ClinicalProfile | null>(null);

  useEffect(() => {
    let active = true;
    void clinicalRepository
      .getIdentification(activeProfileId)
      .then((res) => {
        if (active) setClinicalId(res);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [activeProfileId]);

  const activeAgeYears = calculateAgeYears(clinicalId?.birth_date);

  function isModuleSuggested(moduleKey: string): boolean {
    if (moduleKey === 'saude_infantil') {
      return activeAgeYears !== null && activeAgeYears <= 12;
    }
    if (moduleKey === 'saude_idoso') {
      return activeAgeYears !== null && activeAgeYears >= 60;
    }
    if (moduleKey === 'saude_mulher') {
      return clinicalId?.biological_sex === 'feminino';
    }
    if (moduleKey === 'saude_homem') {
      return clinicalId?.biological_sex === 'masculino';
    }
    return false;
  }

  async function handleCreateProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    setErrorMsg(null);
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
      setErrorMsg('Não foi possível criar o perfil.');
    } finally {
      setCreating(false);
    }
  }

  function startEditing(profile: Profile) {
    setEditingProfile(profile);
    setEditName(profile.name);
    setEditRelation(profile.relationship_label ?? '');
    setEditAccent(profile.avatar_accent);
    setShowCreateForm(false);
    setErrorMsg(null);
  }

  async function handleSaveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingProfile || !editName.trim()) return;
    setSavingEdit(true);
    setErrorMsg(null);
    try {
      await updateProfile(editingProfile.id, {
        name: editName.trim(),
        relationship_label: editRelation.trim() || null,
        avatar_accent: editAccent,
      });
      setEditingProfile(null);
    } catch (error) {
      console.error('Erro ao atualizar perfil:', error);
      setErrorMsg('Não foi possível salvar as alterações do perfil.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteProfile(deleteTarget.id);
      setDeleteTarget(null);
    } catch (error) {
      console.error('Erro ao remover perfil:', error);
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível excluir o perfil.'
      );
    } finally {
      setDeleting(false);
    }
  }

  function isModuleOn(moduleKey: string): boolean {
    const found = modules.find((m) => m.module_key === moduleKey);
    return found ? found.enabled : false;
  }

  const enabledModulesCount = OPTIONAL_MODULES.filter((m) =>
    isModuleOn(m.key)
  ).length;

  return (
    <div className="space-y-5 px-4 pt-4 pb-8 sm:px-5">
      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl bg-tint-coral p-3.5 text-xs font-semibold text-coral shadow-soft"
        >
          {errorMsg}
        </div>
      )}

      {/* Foto e Identificação do Paciente Ativo */}
      <section
        aria-label="Foto e identificação do perfil ativo"
        className="ms-glass-card flex items-center justify-between gap-4 rounded-2xl p-5"
      >
        <div className="flex min-w-0 items-center gap-3.5">
          <PatientAvatar
            profileId={activeProfileId}
            name={activeProfile?.name}
            accent={activeProfile?.avatar_accent ?? 'sage'}
            size="lg"
            editable
          />
          <h1 className="truncate font-display text-xl text-on-surface">
            {activeProfile?.name ?? 'Meu perfil'}
          </h1>
        </div>

        {activeProfile && (
          <button
            type="button"
            onClick={() => startEditing(activeProfile)}
            aria-label="Editar perfil ativo"
            className="flex min-h-[42px] min-w-[42px] shrink-0 items-center justify-center rounded-full bg-surface-container text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
          >
            <Edit3 className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </section>

      {/* Seletor, criação, edição e exclusão de perfis */}
      <section
        aria-label="Perfis locais"
        className="ms-glass-card space-y-3 rounded-2xl p-4"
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
            onClick={() => {
              setEditingProfile(null);
              setShowCreateForm((v) => !v);
            }}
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

        {editingProfile && (
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="space-y-3 rounded-xl bg-surface-container p-3.5"
          >
            <p className="text-xs font-semibold text-primary">
              Editando perfil: {editingProfile.name}
            </p>
            <div>
              <label
                htmlFor="edit-profile-name"
                className="block text-xs font-semibold text-on-surface"
              >
                Nome do perfil
              </label>
              <input
                id="edit-profile-name"
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="edit-profile-relation"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Identificação / vínculo (opcional)
                </label>
                <input
                  id="edit-profile-relation"
                  type="text"
                  value={editRelation}
                  onChange={(e) => setEditRelation(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-profile-accent"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Cor de identificação
                </label>
                <select
                  id="edit-profile-accent"
                  value={editAccent}
                  onChange={(e) =>
                    setEditAccent(e.target.value as ProfileAvatarAccent)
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
                onClick={() => setEditingProfile(null)}
                className="min-h-[44px] rounded-full bg-surface-container-low px-4 py-2 text-xs font-semibold text-on-surface"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="min-h-[44px] rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-60"
              >
                {savingEdit ? 'Salvando...' : 'Salvar alterações'}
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
              const accentClass = PROFILE_ACCENT_STYLES[p.avatar_accent].badge;
              return (
                <li
                  key={p.id}
                  className={`flex items-center gap-2 rounded-xl px-2.5 py-2 transition-colors ${
                    selected ? 'bg-tint-sage/60' : 'bg-surface-container'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void switchProfile(p.id)}
                    aria-pressed={selected}
                    className="flex min-h-[44px] min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${accentClass}`}
                    >
                      <UserCircle2 className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-on-surface">
                        {p.name}
                      </p>
                      {p.relationship_label && (
                        <p className="truncate text-xs text-on-surface-variant">
                          {p.relationship_label}
                        </p>
                      )}
                    </div>
                    {selected && (
                      <Check
                        className="h-4 w-4 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                    )}
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!selected) {
                          await switchProfile(p.id);
                        }
                        navigate('/ficha-clinica');
                      }}
                      aria-label={`Abrir Ficha Clínica de ${p.name}`}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-primary hover:bg-tint-sage"
                    >
                      <ClipboardList className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditing(p)}
                      aria-label={`Editar perfil ${p.name}`}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                    >
                      <Edit3 className="h-4 w-4" aria-hidden="true" />
                    </button>
                    {!p.is_primary && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(p)}
                        aria-label={`Excluir perfil ${p.name}`}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-on-surface-variant hover:bg-tint-coral hover:text-coral"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Módulos opcionais (expansível sob demanda, sem apagar histórico ao alternar) */}
      <section
        aria-label="Módulos opcionais do perfil"
        className="ms-glass-card overflow-hidden rounded-2xl"
      >
        <button
          type="button"
          onClick={() => setModulesExpanded((prev) => !prev)}
          aria-expanded={modulesExpanded}
          className="flex min-h-[60px] w-full items-center justify-between gap-3 p-4 text-left"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tint-lavender text-secondary">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-on-surface">
                Módulos opcionais
              </h2>
              <p className="text-xs text-on-surface-variant">
                {enabledModulesCount === 0
                  ? 'Nenhum módulo especializado ativo'
                  : `${enabledModulesCount} de ${OPTIONAL_MODULES.length} ativo(s)`}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-on-surface-variant transition-transform duration-150 ${
              modulesExpanded ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {modulesExpanded && (
          <div className="space-y-2 border-t border-outline-variant/30 px-4 pt-3 pb-4">
            <p className="text-[11px] text-on-surface-variant">
              Ative ou desative quando quiser. Seus registros históricos nunca
              são apagados.
            </p>
            {OPTIONAL_MODULES.map((mod) => {
              const enabled = isModuleOn(mod.key);
              const suggested = isModuleSuggested(mod.key);
              return (
                <div
                  key={mod.key}
                  className="flex items-center justify-between gap-3 rounded-xl bg-surface-container p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs font-semibold text-on-surface">
                        {mod.label}
                      </p>
                      {suggested && (
                        <span className="rounded-full bg-tint-sage px-2 py-0.5 text-[10px] font-semibold text-primary">
                          Sugerido
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-on-surface-variant">
                      {mod.description}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {enabled && (
                      <Link
                        to={mod.to}
                        aria-label={`Abrir ${mod.label}`}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-full bg-tint-sage px-3 py-1.5 text-xs font-semibold text-primary hover:bg-tint-sage/80"
                      >
                        <span>Abrir</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    )}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      onClick={() => void setModuleEnabled(mod.key, !enabled)}
                      className={`min-h-[40px] shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        enabled
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-surface-container-lowest text-on-surface-variant'
                      }`}
                    >
                      {enabled ? 'Ativado' : 'Inativo'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Profissionais e locais */}
      <section aria-label="Profissionais e locais">
        <Link
          to="/cadastros"
          className="ms-glass-card flex min-h-[48px] items-center justify-between gap-3 rounded-2xl p-4 transition-colors hover:bg-surface-container-lowest/90"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-tint-sage text-primary">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold text-on-surface">
                Profissionais e locais
              </p>
              <p className="text-xs text-on-surface-variant">
                Cadastre, edite ou remova médicos, clínicas, hospitais e
                laboratórios
              </p>
            </div>
          </div>
        </Link>
      </section>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        preventClose={deleting}
        panelClassName="max-w-sm"
        ariaLabelledBy="delete-profile-title"
      >
        {deleteTarget && (
          <div>
            <h2
              id="delete-profile-title"
              className="font-display text-lg text-on-surface"
            >
              Remover perfil?
            </h2>
            <p className="mt-1.5 text-sm text-on-surface-variant">
              O perfil &ldquo;{deleteTarget.name}&rdquo; será removido da lista
              ativa deste dispositivo.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[44px] rounded-full bg-surface-container px-4 py-2 text-sm font-semibold text-on-surface"
              >
                Manter
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="min-h-[44px] rounded-full bg-coral px-4 py-2 text-sm font-semibold text-coral-foreground disabled:opacity-60"
              >
                {deleting ? 'Removendo...' : 'Remover'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
