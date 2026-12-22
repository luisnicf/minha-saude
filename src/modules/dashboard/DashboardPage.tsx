import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, isValid, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  AlertTriangle,
  Calendar,
  ClipboardList,
  Droplets,
  FileText,
  Pill,
  ShieldAlert,
  Sparkles,
  Syringe,
  Users,
} from 'lucide-react';
import { PatientAvatar } from '../../shared/components/PatientAvatar';
import {
  ClinicalIndicatorCard,
  GlassCard,
  GlassListItem,
  SectionHeader,
} from '../../shared/components/ui/GlassUI';
import { useCurrentTimestamp } from '../../shared/hooks/useCurrentTimestamp';
import { appointmentsRepository } from '../appointments/repository';
import type { AppointmentWithDetails } from '../appointments/types';
import {
  getLocalTodayIsoDate,
  getNextScheduledAppointment,
  getNextScheduledVaccineDose,
  isMedicationCurrentlyInUse,
} from '../clinical/helpers';
import {
  documentsRepository,
  type VaccineRecord,
} from '../clinical/documentsRepository';
import { clinicalRepository } from '../clinical/repository';
import {
  calculateAgeYears,
  type ClinicalAllergy,
  type ClinicalProfile,
} from '../clinical/types';
import { examsRepository } from '../exams/repository';
import type { ExamWithDetails } from '../exams/types';
import { medicationsRepository } from '../medications/repository';
import {
  isSosFrequency,
  type Medication,
  type TodayDoseItem,
} from '../medications/types';
import { onboardingService } from '../onboarding/onboardingService';
import { useProfile } from '../profile/ProfileProvider';

interface NextMedicationEvent {
  medication: Medication;
  time: string;
  isTomorrow: boolean;
}

interface HomeSummaryData {
  profileId: string;
  identification: ClinicalProfile | null;
  allergies: ClinicalAllergy[];
  medications: Medication[];
  todayDoses: TodayDoseItem[];
  appointments: AppointmentWithDetails[];
  exams: ExamWithDetails[];
  vaccines: VaccineRecord[];
}

function formatDateBr(iso?: string | null, pattern = 'dd/MM/yyyy'): string {
  if (!iso) return '';
  const parsed = parseISO(iso);
  return isValid(parsed) ? format(parsed, pattern, { locale: ptBR }) : '';
}

function getNextScheduledExam(
  exams: ExamWithDetails[],
  todayStr: string
): ExamWithDetails | null {
  const candidates = exams
    .filter((exam) => {
      if (exam.deleted_at) return false;
      if (exam.status !== 'agendado') return false;
      const datePart = (exam.performed_at || exam.requested_at || '').slice(
        0,
        10
      );
      if (datePart && datePart < todayStr) return false;
      return true;
    })
    .sort((a, b) => {
      const dateA = (a.performed_at || a.requested_at || '').slice(0, 10);
      const dateB = (b.performed_at || b.requested_at || '').slice(0, 10);
      if (dateA && dateB) return dateA.localeCompare(dateB);
      if (dateA) return -1;
      if (dateB) return 1;
      return a.name.localeCompare(b.name);
    });

  return candidates[0] ?? null;
}

function getNextScheduledMedication(
  medications: Medication[],
  todayDoses: TodayDoseItem[],
  todayStr: string,
  nowMs: number
): NextMedicationEvent | null {
  const pendingToday = todayDoses
    .filter(
      (dose) =>
        !dose.log &&
        isMedicationCurrentlyInUse(dose.medication, todayStr) &&
        !isSosFrequency(dose.medication.frequency) &&
        dose.medication.schedulesList.length > 0
    )
    .sort((a, b) => a.time.localeCompare(b.time));

  if (pendingToday.length > 0) {
    const upcomingToday = pendingToday.find((dose) => {
      const ms = new Date(dose.scheduledForIso).getTime();
      return !Number.isNaN(ms) && ms >= nowMs;
    });
    const chosen = upcomingToday ?? pendingToday[0];
    return {
      medication: chosen.medication,
      time: chosen.time,
      isTomorrow: false,
    };
  }

  const tomorrowStr = getLocalTodayIsoDate(nowMs + 24 * 60 * 60 * 1000);
  const tomorrowCandidates: { medication: Medication; time: string }[] = [];

  for (const med of medications) {
    if (!isMedicationCurrentlyInUse(med, tomorrowStr)) continue;
    if (isSosFrequency(med.frequency)) continue;
    if (med.schedulesList.length === 0) continue;
    if (med.start_date && med.start_date.slice(0, 10) > tomorrowStr) continue;

    for (const time of med.schedulesList) {
      if (time.trim()) {
        tomorrowCandidates.push({ medication: med, time: time.trim() });
      }
    }
  }

  if (tomorrowCandidates.length === 0) return null;

  tomorrowCandidates.sort((a, b) => a.time.localeCompare(b.time));
  return {
    medication: tomorrowCandidates[0].medication,
    time: tomorrowCandidates[0].time,
    isTomorrow: true,
  };
}

export function DashboardPage() {
  const { activeProfile, activeProfileId, profiles, refreshProfiles } =
    useProfile();
  const { nowMs } = useCurrentTimestamp();
  const todayStr = getLocalTodayIsoDate(nowMs);

  const [data, setData] = useState<HomeSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [dismissingPartial, setDismissingPartial] = useState(false);

  useEffect(() => {
    let active = true;
    const targetProfileId = activeProfileId;

    async function load() {
      setLoading(true);
      try {
        const [
          identification,
          allergies,
          medications,
          todayDoses,
          appointments,
          exams,
          vaccines,
        ] = await Promise.all([
          clinicalRepository.getIdentification(targetProfileId),
          clinicalRepository.listAllergies(targetProfileId),
          medicationsRepository.listMedications(targetProfileId),
          medicationsRepository.getTodayDoses(targetProfileId),
          appointmentsRepository.listAppointments(targetProfileId, {
            order: 'desc',
          }),
          examsRepository.listExams(targetProfileId),
          documentsRepository.listVaccines(targetProfileId),
        ]);

        if (!active) return;

        setData({
          profileId: targetProfileId,
          identification,
          allergies,
          medications,
          todayDoses,
          appointments,
          exams,
          vaccines,
        });
      } catch (error) {
        console.error('Erro ao carregar capa do prontuário:', error);
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [activeProfileId]);

  const readyData = data?.profileId === activeProfileId ? data : null;
  const id = readyData?.identification ?? null;

  const displayName =
    id?.social_name ||
    id?.full_name ||
    activeProfile?.name ||
    'Meu prontuário';
  const ageYears = calculateAgeYears(id?.birth_date);

  const bloodTypeDisplay =
    id?.blood_type && id.blood_type !== 'desconhecido'
      ? id.blood_type
      : 'Não informado';

  const activeAllergies = (readyData?.allergies ?? []).filter(
    (a) => a.status !== 'resolvida'
  );
  const severeAllergies = activeAllergies.filter((a) => a.severity === 'grave');

  const allergiesSummaryValue =
    activeAllergies.length === 0
      ? 'Não informado'
      : activeAllergies.length === 1
        ? activeAllergies[0].substance
        : `${activeAllergies[0].substance} (+${activeAllergies.length - 1})`;

  const allergiesSummaryMeta =
    severeAllergies.length > 0
      ? `${severeAllergies.length} alergia(s) grave(s)`
      : activeAllergies.length > 0
        ? `${activeAllergies.length} registrada(s)`
        : 'Toque para registrar';

  const nextAppointment = readyData
    ? getNextScheduledAppointment(readyData.appointments, nowMs)
    : null;
  const nextScheduledExam = readyData
    ? getNextScheduledExam(readyData.exams, todayStr)
    : null;
  const nextScheduledMed = readyData
    ? getNextScheduledMedication(
        readyData.medications,
        readyData.todayDoses,
        todayStr,
        nowMs
      )
    : null;
  const nextVaccineDose = readyData
    ? getNextScheduledVaccineDose(readyData.vaccines, todayStr)
    : null;

  const hasUpcomingEvents = Boolean(
    nextAppointment ||
      nextScheduledExam ||
      nextScheduledMed ||
      nextVaccineDose
  );

  return (
    <div className="space-y-6 px-4 pt-5 pb-6 sm:px-6 lg:pt-7">
      {/* =================================================================
          CABEÇALHO — CAPA DO PRONTUÁRIO PESSOAL (Mobile centrado / Desktop equilibrado)
         ================================================================= */}
      <header className="flex flex-col items-center px-2 pt-2 pb-1 text-center md:ms-glass-card md:flex-row md:items-center md:justify-between md:gap-5 md:rounded-2xl md:px-6 md:py-5 md:text-left">
        <div className="flex flex-col items-center md:flex-row md:items-center md:gap-5">
          <PatientAvatar
            profileId={activeProfileId}
            name={displayName}
            accent={activeProfile?.avatar_accent ?? 'sage'}
            size="hero"
            editable
          />

          <div className="mt-4 max-w-md space-y-1 md:mt-0">
            <h1 className="font-display text-2xl leading-tight text-on-surface sm:text-3xl">
              {displayName}
            </h1>

            <p className="text-sm font-medium text-on-surface-variant">
              {ageYears !== null
                ? `${ageYears} ${ageYears === 1 ? 'ano' : 'anos'}`
                : 'Idade não informada'}
              {id?.full_name &&
              id?.social_name &&
              id.full_name.toLowerCase() !== id.social_name.toLowerCase()
                ? ` • ${id.full_name}`
                : ''}
            </p>

            {/* Indicador discreto de perfil ativo */}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 md:mt-2 md:justify-start">
              <Link
                to="/perfil"
                aria-label="Gerenciar ou trocar perfil ativo"
                className="ms-glass-subtle inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-lowest/90 hover:text-on-surface"
              >
                <Users className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>
                  {activeProfile?.relationship_label || 'Titular'}
                  {profiles.length > 1 ? ` • ${profiles.length} perfis` : ''}
                </span>
              </Link>
            </div>
          </div>
        </div>

        <div className="hidden items-center gap-2 md:flex">
          <Link
            to="/ficha-clinica"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-primary-container"
          >
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
            <span>Abrir prontuário</span>
          </Link>
        </div>
      </header>

      {/* Aviso discreto quando cadastro foi salvo parcialmente */}
      {activeProfile?.onboarding_status === 'partial' && (
        <GlassCard
          as="section"
          ariaLabel="Completar cadastro do prontuário"
          className="border-primary/20 bg-tint-sage/45"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-0.5 text-left">
              <p className="text-xs font-semibold text-primary">
                Prontuário salvo parcialmente
              </p>
              <p className="text-xs text-on-surface-variant">
                Complete alergias, diagnósticos, cirurgias ou contato de
                emergência quando quiser.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to="/ficha-clinica"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container"
              >
                <span>Completar</span>
              </Link>
              <button
                type="button"
                disabled={dismissingPartial}
                onClick={async () => {
                  setDismissingPartial(true);
                  try {
                    await onboardingService.markProfileCompleted(
                      activeProfile.id
                    );
                    await refreshProfiles();
                  } finally {
                    setDismissingPartial(false);
                  }
                }}
                className="min-h-[38px] rounded-full bg-surface-container-lowest/80 px-3 py-1.5 text-xs font-medium text-on-surface-variant hover:bg-surface-container-lowest disabled:opacity-50"
              >
                Dispensar
              </button>
            </div>
          </div>
        </GlassCard>
      )}

      {loading && !readyData ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {[1, 2].map((idx) => (
              <div
                key={idx}
                className="ms-glass-card h-28 animate-pulse rounded-2xl"
              />
            ))}
          </div>
          <div className="ms-glass-card h-28 animate-pulse rounded-2xl" />
        </div>
      ) : (
        <>
          {/* Somente dois cartões essenciais: Tipo sanguíneo e Alergias */}
          <section
            aria-label="Tipo sanguíneo e alergias"
            className="grid grid-cols-2 gap-3"
          >
            <ClinicalIndicatorCard
              label="Tipo sanguíneo"
              value={bloodTypeDisplay}
              meta={
                bloodTypeDisplay === 'Não informado'
                  ? 'Definir na identificação'
                  : 'Identificação clínica'
              }
              icon={<Droplets className="h-4 w-4" aria-hidden="true" />}
              tone="coral"
              to="/ficha-clinica?secao=identificacao"
            />

            <ClinicalIndicatorCard
              label="Alergias"
              value={allergiesSummaryValue}
              meta={allergiesSummaryMeta}
              icon={
                severeAllergies.length > 0 ? (
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                )
              }
              tone={severeAllergies.length > 0 ? 'coral' : 'sage'}
              alert={severeAllergies.length > 0}
              to="/ficha-clinica?secao=alergias"
            />
          </section>

          {/* ===============================================================
              ACOMPANHAMENTO (SOMENTE PRÓXIMOS EVENTOS RELEVANTES)
             =============================================================== */}
          {hasUpcomingEvents && (
            <section aria-label="Acompanhamento" className="space-y-3">
              <SectionHeader
                title="Acompanhamento"
                icon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
              />

              <GlassCard
                as="article"
                ariaLabel="Próximos eventos de acompanhamento"
                className="space-y-2.5"
              >
                {nextAppointment && (
                  <GlassListItem
                    icon={
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-tint-slate text-tertiary">
                        <Calendar className="h-4 w-4" aria-hidden="true" />
                      </span>
                    }
                    title={nextAppointment.title}
                    subtitle={[
                      formatDateBr(
                        nextAppointment.date_time,
                        "dd/MM/yyyy 'às' HH:mm"
                      ),
                      nextAppointment.doctor_name,
                      nextAppointment.location_name,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                    to="/agenda"
                    trailing={
                      <span className="rounded-full bg-tint-slate px-2.5 py-1 text-[11px] font-semibold text-tertiary">
                        Consulta
                      </span>
                    }
                  />
                )}

                {nextScheduledExam && (
                  <GlassListItem
                    icon={
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-tint-slate text-tertiary">
                        <FileText className="h-4 w-4" aria-hidden="true" />
                      </span>
                    }
                    title={nextScheduledExam.name}
                    subtitle={[
                      formatDateBr(
                        nextScheduledExam.performed_at ||
                          nextScheduledExam.requested_at
                      ),
                      nextScheduledExam.location_name,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                    to="/exames"
                    trailing={
                      <span className="rounded-full bg-tint-slate px-2.5 py-1 text-[11px] font-semibold text-tertiary">
                        Exame
                      </span>
                    }
                  />
                )}

                {nextScheduledMed && (
                  <GlassListItem
                    icon={
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-tint-sage text-primary">
                        <Pill className="h-4 w-4" aria-hidden="true" />
                      </span>
                    }
                    title={nextScheduledMed.medication.name}
                    subtitle={[
                      nextScheduledMed.isTomorrow
                        ? `Amanhã às ${nextScheduledMed.time}`
                        : `Hoje às ${nextScheduledMed.time}`,
                      nextScheduledMed.medication.end_date
                        ? `Término previsto: ${formatDateBr(nextScheduledMed.medication.end_date)}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                    to="/medicamentos"
                    trailing={
                      <span className="rounded-full bg-tint-sage px-2.5 py-1 text-[11px] font-semibold text-primary font-tabular">
                        {nextScheduledMed.time}
                      </span>
                    }
                  />
                )}

                {nextVaccineDose && (
                  <GlassListItem
                    icon={
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-tint-sage text-primary">
                        <Syringe className="h-4 w-4" aria-hidden="true" />
                      </span>
                    }
                    title={nextVaccineDose.name}
                    subtitle={[
                      nextVaccineDose.dose_number && nextVaccineDose.total_doses
                        ? `Dose ${nextVaccineDose.dose_number + 1} de ${nextVaccineDose.total_doses}`
                        : 'Próxima dose prevista',
                      formatDateBr(nextVaccineDose.next_dose_date),
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                    to="/ficha-clinica?secao=vacinas"
                    trailing={
                      <span className="rounded-full bg-tint-sage px-2.5 py-1 text-[11px] font-semibold text-primary">
                        Vacina
                      </span>
                    }
                  />
                )}
              </GlassCard>
            </section>
          )}
        </>
      )}
    </div>
  );
}
