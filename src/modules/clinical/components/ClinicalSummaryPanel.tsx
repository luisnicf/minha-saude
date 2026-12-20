import { Link } from 'react-router-dom';
import { format, isValid, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Activity,
  AlertTriangle,
  Building2,
  Calendar,
  ChevronRight,
  FileDown,
  FileText,
  HeartPulse,
  Pill,
  ShieldAlert,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import { useCurrentTimestamp } from '../../../shared/hooks/useCurrentTimestamp';
import {
  getActiveClinicalConditions,
  getLastCompletedAppointment,
  getLocalTodayIsoDate,
  getNextScheduledAppointment,
  isMedicationCurrentlyInUse,
} from '../helpers';
import {
  ALLERGY_SEVERITY_META,
  CONDITION_STATUS_META,
  calculateAgeYears,
  calculateBmi,
  type ClinicalRecordBundle,
  type ClinicalSectionKey,
} from '../types';

function formatSafeDate(iso?: string | null, pattern = 'dd/MM/yyyy'): string {
  if (!iso) return 'Não informada';
  const parsed = parseISO(iso);
  return isValid(parsed) ? format(parsed, pattern, { locale: ptBR }) : 'Não informada';
}

interface Props {
  bundle: ClinicalRecordBundle;
  onNavigateSection: (section: ClinicalSectionKey) => void;
  onOpenPdfModal: () => void;
}

export function ClinicalSummaryPanel({
  bundle,
  onNavigateSection,
  onOpenPdfModal,
}: Props) {
  const { nowMs } = useCurrentTimestamp();
  const id = bundle.identification;
  const displayName =
    id?.social_name || id?.full_name || bundle.profileName || 'Meu perfil';
  const ageYears = calculateAgeYears(id?.birth_date);
  const bmi = calculateBmi(bundle.latestWeight?.weight_kg, id?.height_cm);

  const todayStr = getLocalTodayIsoDate(nowMs);
  const activeConditions = getActiveClinicalConditions(bundle.conditions);
  const activeAllergies = bundle.allergies.filter(
    (a) => a.status !== 'resolvida'
  );
  const severeAllergies = activeAllergies.filter((a) => a.severity === 'grave');
  const activeMedications = bundle.medications.filter((m) =>
    isMedicationCurrentlyInUse(m, todayStr)
  );

  const lastHospitalization =
    bundle.medicalHistory.find((e) => e.event_type === 'internacao') ?? null;

  const lastCompletedAppointment = getLastCompletedAppointment(
    bundle.appointments,
    nowMs
  );
  const nextScheduledAppointment = getNextScheduledAppointment(
    bundle.appointments,
    nowMs
  );

  return (
    <div className="space-y-4">
      {/* Cartão de Identificação do Paciente */}
      <section
        aria-label="Resumo de identificação do paciente"
        className="rounded-2xl bg-primary p-5 text-primary-foreground shadow-soft"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider opacity-85">
              Ficha clínica • {bundle.relationshipLabel ?? 'Perfil local'}
            </p>
            <h2 className="mt-1 truncate font-display text-2xl">
              {displayName}
            </h2>
            {id?.full_name &&
              id?.social_name &&
              id.full_name.toLowerCase() !== id.social_name.toLowerCase() && (
                <p className="text-xs opacity-85">Registro civil: {id.full_name}</p>
              )}
          </div>

          <button
            type="button"
            onClick={onOpenPdfModal}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full bg-surface-container-lowest/95 px-4 py-2 text-xs font-semibold text-primary shadow-soft transition-opacity hover:opacity-95"
          >
            <FileDown className="h-4 w-4" aria-hidden="true" />
            <span>Gerar PDF</span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 font-tabular">
          <div className="rounded-xl bg-surface-container-lowest/15 px-3 py-2 backdrop-blur-sm">
            <p className="text-[10px] uppercase tracking-wider opacity-80">
              Idade
            </p>
            <p className="mt-0.5 text-sm font-semibold">
              {ageYears !== null ? `${ageYears} anos` : 'Não informada'}
            </p>
          </div>
          <div className="rounded-xl bg-surface-container-lowest/15 px-3 py-2 backdrop-blur-sm">
            <p className="text-[10px] uppercase tracking-wider opacity-80">
              Tipo sanguíneo
            </p>
            <p className="mt-0.5 text-sm font-semibold">
              {id?.blood_type && id.blood_type !== 'desconhecido'
                ? id.blood_type
                : 'Não informado'}
            </p>
          </div>
          <div className="rounded-xl bg-surface-container-lowest/15 px-3 py-2 backdrop-blur-sm">
            <p className="text-[10px] uppercase tracking-wider opacity-80">
              Altura
            </p>
            <p className="mt-0.5 text-sm font-semibold">
              {id?.height_cm
                ? `${String(id.height_cm).replace('.', ',')} cm`
                : 'Não informada'}
            </p>
          </div>
          <div className="rounded-xl bg-surface-container-lowest/15 px-3 py-2 backdrop-blur-sm">
            <p className="text-[10px] uppercase tracking-wider opacity-80">
              Peso atual
            </p>
            <p className="mt-0.5 text-sm font-semibold">
              {bundle.latestWeight
                ? `${String(bundle.latestWeight.weight_kg).replace('.', ',')} kg${bmi ? ` • IMC ${bmi}` : ''}`
                : 'Não registrado'}
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-85">
          <span>
            Última atualização da ficha:{' '}
            <strong className="font-tabular">
              {bundle.lastUpdatedAt
                ? formatSafeDate(bundle.lastUpdatedAt, "dd/MM/yyyy 'às' HH:mm")
                : 'Ainda não preenchida'}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => onNavigateSection('identificacao')}
            className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
          >
            <span>Editar identificação</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Destaque discreto de Alergias Graves */}
      {severeAllergies.length > 0 && (
        <section
          aria-label="Alerta de alergias graves"
          className="rounded-xl border border-coral/35 bg-tint-coral p-4 shadow-soft"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldAlert
                className="mt-0.5 h-5 w-5 shrink-0 text-coral"
                aria-hidden="true"
              />
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-coral">
                  Alergias graves registradas ({severeAllergies.length})
                </h3>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {severeAllergies.map((a) => (
                    <span
                      key={a.id}
                      className="rounded-full bg-coral px-2.5 py-0.5 text-xs font-semibold text-coral-foreground"
                    >
                      {a.substance}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('alergias')}
              className="shrink-0 rounded-full bg-surface-container-lowest/80 px-3 py-1.5 text-xs font-semibold text-coral"
            >
              Ver todas
            </button>
          </div>
        </section>
      )}

      {/* Grade de Cartões Clínicos Resumidos */}
      <div className="grid gap-3 sm:grid-cols-2">
        {/* Diagnósticos ativos */}
        <article className="rounded-xl bg-surface-container-low p-4 shadow-soft">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-tint-coral text-coral">
                <HeartPulse className="h-4 w-4" aria-hidden="true" />
              </span>
              <h3 className="text-sm font-semibold text-on-surface">
                Diagnósticos ativos ({activeConditions.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('diagnosticos')}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Gerenciar
            </button>
          </div>

          {activeConditions.length === 0 ? (
            <p className="mt-3 text-xs text-on-surface-variant">
              Nenhum diagnóstico ou condição clínica ativa registrada.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {activeConditions.slice(0, 4).map((cond) => (
                <li
                  key={cond.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-surface-container px-3 py-2 text-xs"
                >
                  <span className="truncate font-semibold text-on-surface">
                    {cond.name}
                    {cond.cid_code ? (
                      <span className="ml-1.5 font-tabular font-normal text-on-surface-variant">
                        ({cond.cid_code})
                      </span>
                    ) : null}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${CONDITION_STATUS_META[cond.status].badgeClass}`}
                  >
                    {CONDITION_STATUS_META[cond.status].label}
                  </span>
                </li>
              ))}
              {activeConditions.length > 4 && (
                <li className="text-[11px] font-semibold text-on-surface-variant">
                  + {activeConditions.length - 4} condição(ões) ativa(s)
                </li>
              )}
            </ul>
          )}
        </article>

        {/* Alergias importantes */}
        <article className="rounded-xl bg-surface-container-low p-4 shadow-soft">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-tint-lavender text-secondary">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              </span>
              <h3 className="text-sm font-semibold text-on-surface">
                Alergias e reações ({activeAllergies.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('alergias')}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Gerenciar
            </button>
          </div>

          {activeAllergies.length === 0 ? (
            <p className="mt-3 text-xs text-on-surface-variant">
              Nenhuma alergia ou reação adversa registrada até o momento.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {activeAllergies.slice(0, 4).map((allergy) => (
                <li
                  key={allergy.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-surface-container px-3 py-2 text-xs"
                >
                  <span className="truncate font-semibold text-on-surface">
                    {allergy.substance}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${ALLERGY_SEVERITY_META[allergy.severity].badgeClass}`}
                  >
                    {ALLERGY_SEVERITY_META[allergy.severity].label}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </article>

        {/* Medicamentos em uso */}
        <article className="rounded-xl bg-surface-container-low p-4 shadow-soft">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-tint-sage text-primary">
                <Pill className="h-4 w-4" aria-hidden="true" />
              </span>
              <h3 className="text-sm font-semibold text-on-surface">
                Medicamentos em uso ({activeMedications.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('medicamentos')}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Ver lista
            </button>
          </div>

          {activeMedications.length === 0 ? (
            <p className="mt-3 text-xs text-on-surface-variant">
              Nenhum medicamento ativo cadastrado para este perfil.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {activeMedications.slice(0, 4).map((med) => (
                <li
                  key={med.id}
                  className="rounded-lg bg-surface-container px-3 py-2 text-xs"
                >
                  <p className="truncate font-semibold text-on-surface">
                    {med.name} • {med.dosage}
                  </p>
                  <p className="text-[11px] text-on-surface-variant">
                    {med.frequency}
                  </p>
                </li>
              ))}
              {activeMedications.length > 4 && (
                <li className="text-[11px] font-semibold text-on-surface-variant">
                  + {activeMedications.length - 4} medicamento(s) ativo(s)
                </li>
              )}
            </ul>
          )}
        </article>

        {/* Última internação e Última consulta */}
        <article className="space-y-3 rounded-xl bg-surface-container-low p-4 shadow-soft">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-tint-slate text-tertiary">
                <Building2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <h3 className="text-sm font-semibold text-on-surface">
                Marcos recentes
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('historico')}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Histórico
            </button>
          </div>

          <div className="rounded-lg bg-surface-container p-3 text-xs">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Última internação registrada
            </p>
            {lastHospitalization ? (
              <div className="mt-1">
                <p className="font-semibold text-on-surface">
                  {lastHospitalization.title}
                </p>
                <p className="text-[11px] text-on-surface-variant font-tabular">
                  {formatSafeDate(lastHospitalization.start_date)}
                  {lastHospitalization.location_name ||
                  lastHospitalization.facility_name
                    ? ` • ${lastHospitalization.location_name || lastHospitalization.facility_name}`
                    : ''}
                </p>
              </div>
            ) : (
              <p className="mt-1 text-on-surface-variant">
                Nenhuma internação registrada.
              </p>
            )}
          </div>

          <div className="rounded-lg bg-surface-container p-3 text-xs">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Última consulta realizada
            </p>
            {lastCompletedAppointment ? (
              <div className="mt-1">
                <p className="font-semibold text-on-surface">
                  {lastCompletedAppointment.title}
                </p>
                <p className="text-[11px] text-on-surface-variant font-tabular">
                  {formatSafeDate(
                    lastCompletedAppointment.date_time,
                    'dd/MM/yyyy HH:mm'
                  )}
                  {lastCompletedAppointment.doctor_name
                    ? ` • ${lastCompletedAppointment.doctor_name}`
                    : ''}
                </p>
              </div>
            ) : (
              <p className="mt-1 text-on-surface-variant">
                Nenhuma consulta realizada registrada.
              </p>
            )}
            {nextScheduledAppointment && (
              <p className="mt-1.5 border-t border-outline-variant/40 pt-1.5 text-[11px] text-tertiary font-tabular">
                Próxima agendada: {nextScheduledAppointment.title} (
                {formatSafeDate(
                  nextScheduledAppointment.date_time,
                  'dd/MM/yyyy HH:mm'
                )}
                )
              </p>
            )}
          </div>
        </article>
      </div>

      {/* Integração rápida com módulos do aplicativo */}
      <section
        aria-label="Acesso direto aos módulos relacionados"
        className="rounded-xl bg-surface-container-low p-4 shadow-soft"
      >
        <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
          Módulos integrados deste perfil
        </h3>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Link
            to="/exames"
            className="flex min-h-[48px] items-center gap-2 rounded-xl bg-surface-container px-3 py-2.5 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
          >
            <FileText className="h-4 w-4 text-tertiary" aria-hidden="true" />
            <span>Exames ({bundle.exams.length})</span>
          </Link>
          <Link
            to="/agenda"
            className="flex min-h-[48px] items-center gap-2 rounded-xl bg-surface-container px-3 py-2.5 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
          >
            <Calendar className="h-4 w-4 text-tertiary" aria-hidden="true" />
            <span>Consultas ({bundle.appointments.length})</span>
          </Link>
          <Link
            to="/medicamentos"
            className="flex min-h-[48px] items-center gap-2 rounded-xl bg-surface-container px-3 py-2.5 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
          >
            <Pill className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Remédios ({bundle.medications.length})</span>
          </Link>
          <Link
            to="/saude-fisica"
            className="flex min-h-[48px] items-center gap-2 rounded-xl bg-surface-container px-3 py-2.5 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
          >
            <Activity className="h-4 w-4 text-coral" aria-hidden="true" />
            <span>Saúde física</span>
          </Link>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigateSection('profissionais')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-surface-container px-3.5 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container-high"
          >
            <Stethoscope className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>
              Profissionais e locais ({bundle.doctors.length + bundle.locations.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('observacoes')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-surface-container px-3.5 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container-high"
          >
            <UserRound className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
            <span>Observações clínicas ({bundle.clinicalNotes.length})</span>
          </button>
        </div>
      </section>
    </div>
  );
}
