import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, isValid, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  CheckCircle2,
  Clock,
  Edit3,
  History,
  PauseCircle,
  Pill,
  PlayCircle,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ActiveProfileBadge } from '../../shared/components/ActiveProfileBadge';
import { useCurrentTimestamp } from '../../shared/hooks/useCurrentTimestamp';
import { useProfile } from '../profile/ProfileProvider';
import { medicationsRepository } from './repository';
import {
  isSosFrequency,
  type Medication,
  type MedicationLog,
  type MedicationLogStatus,
  type TodayDoseItem,
} from './types';

function nowLocalDateTimeInput(): string {
  return format(new Date(), "yyyy-MM-dd'T'HH:mm");
}

function formatSafeIsoDate(iso?: string | null): string {
  if (!iso) return '--/--/----';
  const parsed = parseISO(iso);
  return isValid(parsed) ? format(parsed, 'dd/MM/yyyy') : '--/--/----';
}

export function MedicationsPage() {
  const { activeProfileId } = useProfile();
  const { nowMs, refreshNow } = useCurrentTimestamp();
  const [medications, setMedications] = useState<Medication[]>([]);
  const [todayDoses, setTodayDoses] = useState<TodayDoseItem[]>([]);
  const [logs, setLogs] = useState<MedicationLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'today' | 'list' | 'history'>(
    'today'
  );
  const [deleteTarget, setDeleteTarget] = useState<Medication | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Modal para registro de dose avulsa (SOS)
  const [sosTarget, setSosTarget] = useState<Medication | null>(null);
  const [sosDateTime, setSosDateTime] = useState<string>(() =>
    nowLocalDateTimeInput()
  );
  const [sosNotes, setSosNotes] = useState<string>('');
  const [savingSos, setSavingSos] = useState(false);
  const [sosError, setSosError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [medList, doses, logList] = await Promise.all([
        medicationsRepository.listMedications(activeProfileId),
        medicationsRepository.getTodayDoses(activeProfileId),
        medicationsRepository.listLogs(120, activeProfileId),
      ]);
      setMedications(medList);
      setTodayDoses(doses);
      setLogs(logList);
      refreshNow();
    } catch (error) {
      console.error('Erro ao carregar medicamentos:', error);
    } finally {
      setLoading(false);
    }
  }, [activeProfileId, refreshNow]);

  useEffect(() => {
    void Promise.resolve().then(() => loadAll());
  }, [loadAll]);

  async function handleLogDose(
    dose: TodayDoseItem,
    status: MedicationLogStatus
  ) {
    try {
      await medicationsRepository.logDose({
        medication: dose.medication,
        scheduled_for: dose.scheduledForIso,
        status,
      });
      await loadAll();
    } catch (error) {
      console.error('Erro ao registrar dose:', error);
    }
  }

  function openSosModal(med: Medication) {
    setSosTarget(med);
    setSosDateTime(nowLocalDateTimeInput());
    setSosNotes('');
    setSosError(null);
  }

  async function handleSubmitSosDose(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sosTarget) return;
    setSosError(null);

    const parsed = new Date(sosDateTime);
    if (!sosDateTime || Number.isNaN(parsed.getTime())) {
      setSosError('Informe uma data e hora válidas.');
      return;
    }

    setSavingSos(true);
    try {
      await medicationsRepository.logSosDose({
        medication: sosTarget,
        taken_at: parsed.toISOString(),
        notes: sosNotes.trim() || undefined,
      });
      setSosTarget(null);
      setSosNotes('');
      await loadAll();
    } catch (error) {
      console.error('Erro ao registrar dose SOS:', error);
      setSosError('Não foi possível registrar a dose avulsa.');
    } finally {
      setSavingSos(false);
    }
  }

  async function handleToggleActive(med: Medication) {
    setTogglingId(med.id);
    try {
      await medicationsRepository.toggleActive(med.id, !med.is_active);
      await loadAll();
    } catch (error) {
      console.error('Erro ao alterar status do medicamento:', error);
    } finally {
      setTogglingId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await medicationsRepository.delete(deleteTarget.id);
      setDeleteTarget(null);
      await loadAll();
    } catch (error) {
      console.error('Erro ao remover medicamento:', error);
    } finally {
      setDeleting(false);
    }
  }

  const todayStr = useMemo(
    () => format(new Date(nowMs), 'yyyy-MM-dd'),
    [nowMs]
  );

  const activeSosMeds = useMemo(
    () =>
      medications.filter((med) => {
        if (!med.is_active || !isSosFrequency(med.frequency)) return false;
        if (med.start_date && med.start_date > todayStr) return false;
        if (med.end_date && med.end_date < todayStr) return false;
        return true;
      }),
    [medications, todayStr]
  );

  const takenCount = useMemo(
    () => todayDoses.filter((d) => d.log?.status === 'tomado').length,
    [todayDoses]
  );

  return (
    <div className="space-y-5 px-5 pt-4 pb-24">
      <header className="flex items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Rotina terapêutica
            </p>
            <ActiveProfileBadge />
          </div>
          <h1 className="font-display text-2xl text-on-surface">
            Medicamentos
          </h1>
        </div>

        <Link
          to="/medicamentos/novo"
          className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-primary-container"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Novo item</span>
        </Link>
      </header>

      <div
        role="tablist"
        aria-label="Seções de medicamentos"
        className="flex gap-2 overflow-x-auto pb-1"
      >
        {(
          [
            { id: 'today', label: 'Doses de hoje', icon: Clock },
            { id: 'list', label: 'Cadastrados', icon: Pill },
            { id: 'history', label: 'Histórico', icon: History },
          ] as const
        ).map((tab) => {
          const IconComp = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              <IconComp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-24 animate-pulse rounded-xl bg-surface-container-low"
            />
          ))}
        </div>
      ) : activeTab === 'today' ? (
        <div className="space-y-5">
          <section
            aria-label="Doses programadas para hoje"
            className="space-y-3"
          >
            <div className="rounded-xl bg-surface-container-low p-4 shadow-soft">
              <p className="text-xs font-semibold text-on-surface-variant">
                Progresso das doses programadas
              </p>
              <p className="mt-1 font-display text-xl text-on-surface font-tabular">
                {todayDoses.length === 0
                  ? 'Nenhuma dose programada'
                  : `${takenCount} de ${todayDoses.length} doses registradas`}
              </p>
            </div>

            {todayDoses.length === 0 ? (
              <div className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
                <p className="text-sm text-on-surface-variant">
                  Nenhuma dose programada para hoje.
                </p>
                <Link
                  to="/medicamentos/novo"
                  className="mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Cadastrar medicamento</span>
                </Link>
              </div>
            ) : (
              <ul className="space-y-3">
                {todayDoses.map((dose) => {
                  const status = dose.log?.status ?? null;
                  return (
                    <li
                      key={dose.slotKey}
                      className="rounded-xl bg-surface-container-low p-4 shadow-soft"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-tint-sage px-2.5 py-0.5 text-xs font-semibold text-primary font-tabular">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {dose.time}
                          </span>
                          <h2 className="mt-1.5 text-base font-semibold text-on-surface">
                            {dose.medication.name}
                          </h2>
                          <p className="text-xs text-on-surface-variant">
                            {dose.medication.dosage}
                            {dose.medication.presentation
                              ? ` • ${dose.medication.presentation}`
                              : ''}
                          </p>
                        </div>

                        {status && (
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              status === 'tomado'
                                ? 'bg-tint-sage text-success'
                                : status === 'adiado'
                                  ? 'bg-tint-lavender text-secondary'
                                  : 'bg-tint-coral text-coral'
                            }`}
                          >
                            {status === 'tomado'
                              ? 'Tomado'
                              : status === 'adiado'
                                ? 'Adiado'
                                : 'Ignorado'}
                          </span>
                        )}
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleLogDose(dose, 'tomado')}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-container"
                        >
                          <CheckCircle2
                            className="h-4 w-4"
                            aria-hidden="true"
                          />
                          <span>Registrar dose</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleLogDose(dose, 'adiado')}
                          className="inline-flex min-h-[44px] items-center rounded-full bg-surface-container px-3.5 py-2 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
                        >
                          Adiar
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleLogDose(dose, 'ignorado')}
                          className="inline-flex min-h-[44px] items-center rounded-full bg-surface-container px-3.5 py-2 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-high"
                        >
                          Ignorar
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Seção separada para medicamentos SOS (uso sob demanda) */}
          {activeSosMeds.length > 0 && (
            <section
              aria-label="Medicamentos se necessário (SOS)"
              className="space-y-3"
            >
              <div className="flex items-center gap-2">
                <Sparkles
                  className="h-4 w-4 text-secondary"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-semibold text-on-surface">
                  Se necessário (SOS) — dose avulsa
                </h2>
              </div>

              <ul className="space-y-2.5">
                {activeSosMeds.map((med) => (
                  <li
                    key={med.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-container-low p-4 shadow-soft"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="inline-flex items-center rounded-full bg-tint-lavender px-2.5 py-0.5 text-[11px] font-semibold text-secondary">
                        SOS • Sem alarme diário
                      </span>
                      <p className="mt-1 text-base font-semibold text-on-surface">
                        {med.name}
                      </p>
                      <p className="text-xs text-on-surface-variant">
                        {med.dosage}
                        {med.presentation ? ` • ${med.presentation}` : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => openSosModal(med)}
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-secondary px-4 py-2 text-xs font-semibold text-secondary-foreground transition-colors hover:opacity-90"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Registrar dose avulsa</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      ) : activeTab === 'list' ? (
        medications.length === 0 ? (
          <section className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
            <p className="text-sm text-on-surface-variant">
              Nenhum medicamento cadastrado até o momento.
            </p>
          </section>
        ) : (
          <ul className="space-y-3">
            {medications.map((med) => {
              const medIsSos = isSosFrequency(med.frequency);
              const isEnded = Boolean(med.end_date && med.end_date < todayStr);
              return (
                <li
                  key={med.id}
                  className="rounded-xl bg-surface-container-low p-4 shadow-soft"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            med.is_active
                              ? 'bg-tint-sage text-primary'
                              : 'bg-surface-container text-on-surface-variant'
                          }`}
                        >
                          {med.is_active ? (
                            'Ativo'
                          ) : (
                            <>
                              <PauseCircle
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                              Pausado
                            </>
                          )}
                        </span>
                        {isEnded && (
                          <span className="rounded-full bg-surface-container-high px-2.5 py-0.5 text-xs font-semibold text-on-surface-variant">
                            Encerrado
                          </span>
                        )}
                        <span className="text-xs text-on-surface-variant">
                          {med.frequency}
                        </span>
                      </div>

                      <h2 className="mt-1.5 text-base font-semibold text-on-surface">
                        {med.name}
                      </h2>
                      <p className="text-xs text-on-surface-variant">
                        {med.dosage}
                        {med.route ? ` • Via ${med.route}` : ''}
                      </p>
                      {(med.start_date || med.end_date) && (
                        <p className="mt-1 text-[11px] text-on-surface-variant font-tabular">
                          Início: {formatSafeIsoDate(med.start_date)}
                          {med.end_date
                            ? ` • Término: ${formatSafeIsoDate(med.end_date)}`
                            : ' • Uso contínuo'}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Link
                        to={`/medicamentos/${med.id}/editar`}
                        aria-label={`Editar medicamento ${med.name}`}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                      >
                        <Edit3 className="h-4 w-4" aria-hidden="true" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(med)}
                        aria-label={`Excluir medicamento ${med.name}`}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-tint-coral hover:text-coral"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {!medIsSos && med.schedulesList.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {med.schedulesList.map((time) => (
                        <span
                          key={time}
                          className="rounded-full bg-surface-container px-2.5 py-0.5 text-xs font-semibold text-on-surface font-tabular"
                        >
                          {time}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap gap-2 border-t border-outline-variant/40 pt-3">
                    <button
                      type="button"
                      disabled={togglingId === med.id}
                      onClick={() => void handleToggleActive(med)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-surface-container px-3.5 py-1.5 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high disabled:opacity-60"
                    >
                      {med.is_active ? (
                        <>
                          <PauseCircle
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Pausar</span>
                        </>
                      ) : (
                        <>
                          <PlayCircle
                            className="h-3.5 w-3.5 text-primary"
                            aria-hidden="true"
                          />
                          <span>Reativar</span>
                        </>
                      )}
                    </button>

                    {medIsSos && med.is_active && !isEnded && (
                      <button
                        type="button"
                        onClick={() => openSosModal(med)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-tint-lavender px-3.5 py-1.5 text-xs font-semibold text-secondary transition-colors hover:bg-surface-container"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Registrar dose avulsa</span>
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )
      ) : logs.length === 0 ? (
        <section className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
          <p className="text-sm text-on-surface-variant">
            Nenhum registro de dose no histórico ainda.
          </p>
        </section>
      ) : (
        <ul className="space-y-2.5">
          {logs.map((log) => {
            const isSosLog =
              Boolean(log.notes?.startsWith('[SOS]')) ||
              isSosFrequency(log.medication_frequency);
            return (
              <li
                key={log.id}
                className="rounded-xl bg-surface-container-low p-3.5 shadow-soft"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-on-surface">
                        {log.medication_name ?? 'Medicamento'}
                      </p>
                      {isSosLog && (
                        <span className="rounded-full bg-tint-lavender px-2 py-0.5 text-[10px] font-semibold text-secondary">
                          SOS
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-on-surface-variant font-tabular">
                      {format(
                        parseISO(log.taken_at || log.scheduled_for),
                        "dd/MM/yyyy 'às' HH:mm",
                        { locale: ptBR }
                      )}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                      log.status === 'tomado'
                        ? 'bg-tint-sage text-success'
                        : log.status === 'adiado'
                          ? 'bg-tint-lavender text-secondary'
                          : 'bg-tint-coral text-coral'
                    }`}
                  >
                    {log.status === 'tomado'
                      ? 'Tomado'
                      : log.status === 'adiado'
                        ? 'Adiado'
                        : 'Ignorado'}
                  </span>
                </div>
                {log.notes && (
                  <p className="mt-1.5 text-xs text-on-surface-variant">
                    {log.notes}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Modal de dose avulsa SOS */}
      {sosTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sos-dose-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-5"
        >
          <form
            onSubmit={(e) => void handleSubmitSosDose(e)}
            className="w-full max-w-sm space-y-4 rounded-xl bg-surface-container-lowest p-5 shadow-soft-elevated"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-secondary">
                Dose avulsa (SOS)
              </p>
              <h2
                id="sos-dose-title"
                className="mt-0.5 font-display text-lg text-on-surface"
              >
                {sosTarget.name}
              </h2>
              <p className="text-xs text-on-surface-variant">
                {sosTarget.dosage}
              </p>
            </div>

            {sosError && (
              <p
                role="alert"
                className="rounded-lg bg-tint-coral p-2.5 text-xs font-semibold text-coral"
              >
                {sosError}
              </p>
            )}

            <div>
              <label
                htmlFor="sos-datetime"
                className="block text-xs font-semibold text-on-surface"
              >
                Data e hora da administração
              </label>
              <input
                id="sos-datetime"
                type="datetime-local"
                value={sosDateTime}
                onChange={(e) => setSosDateTime(e.target.value)}
                required
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-low px-3.5 text-sm font-tabular text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="sos-notes"
                className="block text-xs font-semibold text-on-surface"
              >
                Motivo ou observações (opcional)
              </label>
              <textarea
                id="sos-notes"
                rows={2}
                value={sosNotes}
                onChange={(e) => setSosNotes(e.target.value)}
                placeholder="Ex.: dor de cabeça, febre, crise de ansiedade..."
                className="mt-1.5 w-full rounded-xl border border-outline-variant bg-surface-container-low p-3 text-sm text-on-surface placeholder:text-on-surface-variant"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={savingSos}
                onClick={() => setSosTarget(null)}
                className="min-h-[44px] rounded-full bg-surface-container px-4 py-2 text-sm font-semibold text-on-surface"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingSos}
                className="min-h-[44px] rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
              >
                {savingSos ? 'Registrando...' : 'Registrar dose'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-med-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-5"
        >
          <div className="w-full max-w-sm rounded-xl bg-surface-container-lowest p-5 shadow-soft-elevated">
            <h2
              id="delete-med-title"
              className="font-display text-lg text-on-surface"
            >
              Remover medicamento?
            </h2>
            <p className="mt-1.5 text-sm text-on-surface-variant">
              &ldquo;{deleteTarget.name}&rdquo; será removido e os lembretes
              locais serão cancelados.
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
        </div>
      )}
    </div>
  );
}
