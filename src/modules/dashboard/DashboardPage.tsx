import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, isValid, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Calendar,
  ClipboardList,
  Droplets,
  FileText,
  HeartPulse,
  LayoutGrid,
  Pill,
  Plus,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import { PatientAvatar } from '../../shared/components/PatientAvatar';
import {
  ClinicalIndicatorCard,
  GlassCard,
  GlassEmptyState,
  GlassListItem,
  SectionHeader,
} from '../../shared/components/ui/GlassUI';
import { useCurrentTimestamp } from '../../shared/hooks/useCurrentTimestamp';
import { appointmentsRepository } from '../appointments/repository';
import type { AppointmentWithDetails } from '../appointments/types';
import {
  getActiveClinicalConditions,
  getLocalTodayIsoDate,
  getNextScheduledAppointment,
  isMedicationCurrentlyInUse,
} from '../clinical/helpers';
import { clinicalRepository } from '../clinical/repository';
import {
  calculateAgeYears,
  type ClinicalAllergy,
  type ClinicalCondition,
  type ClinicalProfile,
} from '../clinical/types';
import { examsRepository } from '../exams/repository';
import type { ExamWithDetails } from '../exams/types';
import { journalRepository } from '../journal/repository';
import { medicationsRepository } from '../medications/repository';
import type { Medication, TodayDoseItem } from '../medications/types';
import { moodRepository } from '../mood/repository';
import { getMoodMeta } from '../mood/types';
import { onboardingService } from '../onboarding/onboardingService';
import { physicalRepository } from '../physical/repository';
import type { BloodPressureEntry } from '../physical/types';
import { useProfile } from '../profile/ProfileProvider';
import { sleepRepository } from '../sleep/repository';
import { formatDuration } from '../sleep/types';

interface RecentUpdateItem {
  id: string;
  label: string;
  value: string;
  dateIso: string;
  to: string;
}

interface HomeSummaryData {
  profileId: string;
  identification: ClinicalProfile | null;
  allergies: ClinicalAllergy[];
  conditions: ClinicalCondition[];
  latestBp: BloodPressureEntry | null;
  medications: Medication[];
  todayDoses: TodayDoseItem[];
  nextAppointment: AppointmentWithDetails | null;
  recentExams: ExamWithDetails[];
  recentUpdates: RecentUpdateItem[];
}

function formatDateBr(iso?: string | null, pattern = 'dd/MM/yyyy'): string {
  if (!iso) return '';
  const parsed = parseISO(iso);
  return isValid(parsed) ? format(parsed, pattern, { locale: ptBR }) : '';
}

function formatExamStatusLabel(status: string): string {
  switch (status) {
    case 'resultado_disponivel':
      return 'Resultado disponível';
    case 'realizado':
      return 'Realizado';
    case 'agendado':
      return 'Agendado';
    default:
      return 'Solicitado';
  }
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
          conditions,
          bps,
          weights,
          hrs,
          medications,
          todayDoses,
          appointments,
          exams,
          latestMood,
          latestSleep,
          journalList,
        ] = await Promise.all([
          clinicalRepository.getIdentification(targetProfileId),
          clinicalRepository.listAllergies(targetProfileId),
          clinicalRepository.listConditions(targetProfileId),
          physicalRepository.listBloodPressures(targetProfileId),
          physicalRepository.listWeights(targetProfileId),
          physicalRepository.listHeartRates(targetProfileId),
          medicationsRepository.listMedications(targetProfileId),
          medicationsRepository.getTodayDoses(targetProfileId),
          appointmentsRepository.listAppointments(targetProfileId, {
            order: 'desc',
          }),
          examsRepository.listExams(targetProfileId),
          moodRepository.getLatestEntry(targetProfileId),
          sleepRepository.getLatestEntry(targetProfileId),
          journalRepository.listEntries(targetProfileId),
        ]);

        if (!active) return;

        const updates: RecentUpdateItem[] = [];
        if (weights[0]) {
          updates.push({
            id: `weight-${weights[0].id}`,
            label: 'Peso corporal',
            value: `${String(weights[0].weight_kg).replace('.', ',')} kg`,
            dateIso: weights[0].recorded_at,
            to: '/saude-fisica',
          });
        }
        if (bps[0]) {
          updates.push({
            id: `bp-${bps[0].id}`,
            label: 'Pressão arterial',
            value: `${bps[0].systolic}/${bps[0].diastolic} mmHg`,
            dateIso: bps[0].recorded_at,
            to: '/saude-fisica',
          });
        }
        if (hrs[0]) {
          updates.push({
            id: `hr-${hrs[0].id}`,
            label: 'Frequência cardíaca',
            value: `${hrs[0].bpm} bpm`,
            dateIso: hrs[0].recorded_at,
            to: '/saude-fisica',
          });
        }
        if (latestMood) {
          updates.push({
            id: `mood-${latestMood.id}`,
            label: 'Registro de humor',
            value: getMoodMeta(latestMood.mood).label,
            dateIso: latestMood.recorded_at,
            to: '/humor',
          });
        }
        if (latestSleep) {
          updates.push({
            id: `sleep-${latestSleep.id}`,
            label: 'Registro de sono',
            value: `${formatDuration(latestSleep.duration_minutes)} • Qualidade ${latestSleep.quality}/5`,
            dateIso: latestSleep.sleep_end,
            to: '/sono',
          });
        }
        if (journalList[0]) {
          updates.push({
            id: `journal-${journalList[0].id}`,
            label: 'Diário de saúde',
            value: journalList[0].title,
            dateIso: journalList[0].recorded_at,
            to: '/diario',
          });
        }

        updates.sort(
          (a, b) =>
            new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime()
        );

        setData({
          profileId: targetProfileId,
          identification,
          allergies,
          conditions,
          latestBp: bps[0] ?? null,
          medications,
          todayDoses,
          nextAppointment: getNextScheduledAppointment(appointments, Date.now()),
          recentExams: exams.slice(0, 2),
          recentUpdates: updates.slice(0, 3),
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

  const activeConditions = getActiveClinicalConditions(
    readyData?.conditions ?? []
  );

  const activeMedications = (readyData?.medications ?? []).filter((m) =>
    isMedicationCurrentlyInUse(m, todayStr)
  );
  const todayDoses = readyData?.todayDoses ?? [];
  const takenDosesCount = todayDoses.filter(
    (d) => d.log?.status === 'tomado'
  ).length;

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

  const conditionsSummaryValue =
    activeConditions.length === 0
      ? 'Não informado'
      : activeConditions.length === 1
        ? activeConditions[0].name
        : `${activeConditions[0].name} (+${activeConditions.length - 1})`;

  const conditionsSummaryMeta =
    activeConditions.length > 0
      ? `${activeConditions.length} em acompanhamento`
      : 'Toque para informar';

  const bpDisplayValue = readyData?.latestBp
    ? `${readyData.latestBp.systolic}/${readyData.latestBp.diastolic} mmHg`
    : 'Não informado';

  const bpDisplayMeta = readyData?.latestBp
    ? `Medida em ${formatDateBr(readyData.latestBp.recorded_at, "dd/MM/yyyy 'às' HH:mm")}`
    : 'Sem medição recente';

  return (
    <div className="space-y-6 px-4 pt-5 pb-8 sm:px-5">
      {/* =================================================================
          CABEÇALHO CENTRALIZADO — CAPA DO PRONTUÁRIO PESSOAL
         ================================================================= */}
      <header className="flex flex-col items-center px-2 pt-2 pb-1 text-center">
        <PatientAvatar
          profileId={activeProfileId}
          name={displayName}
          accent={activeProfile?.avatar_accent ?? 'sage'}
          size="hero"
          editable
        />

        <div className="mt-4 max-w-md space-y-1">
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
        </div>

        {/* Indicador discreto de perfil ativo */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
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
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="ms-glass-card h-28 animate-pulse rounded-2xl"
              />
            ))}
          </div>
          <div className="ms-glass-card h-36 animate-pulse rounded-2xl" />
        </div>
      ) : (
        <>
          {/* ===============================================================
              RESUMO CLÍNICO (DENSIDADE EQUILIBRADA)
             =============================================================== */}
          <section aria-label="Resumo clínico" className="space-y-3">
            <SectionHeader
              title="Resumo clínico"
              subtitle="Informações essenciais do prontuário"
              icon={<ClipboardList className="h-4 w-4" aria-hidden="true" />}
              action={
                <Link
                  to="/ficha-clinica"
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-tint-sage/80 px-3 py-1 text-xs font-semibold text-primary hover:bg-tint-sage"
                >
                  <span>Abrir</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              }
            />

            <div className="grid grid-cols-2 gap-3">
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

              <ClinicalIndicatorCard
                label="Condições"
                value={conditionsSummaryValue}
                meta={conditionsSummaryMeta}
                icon={<HeartPulse className="h-4 w-4" aria-hidden="true" />}
                tone="lavender"
                to="/ficha-clinica?secao=diagnosticos"
              />

              <ClinicalIndicatorCard
                label="Pressão arterial"
                value={bpDisplayValue}
                meta={bpDisplayMeta}
                icon={<Activity className="h-4 w-4" aria-hidden="true" />}
                tone="slate"
                to="/saude-fisica"
              />
            </div>

            {/* Medicamentos em uso */}
            <GlassCard as="article" ariaLabel="Medicamentos em uso">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-tint-sage text-primary">
                    <Pill className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="text-left">
                    <h3 className="text-sm font-semibold text-on-surface">
                      Medicamentos em uso ({activeMedications.length})
                    </h3>
                    <p className="text-xs text-on-surface-variant font-tabular">
                      {todayDoses.length > 0
                        ? `Hoje: ${takenDosesCount} de ${todayDoses.length} dose(s) registrada(s)`
                        : activeMedications.length > 0
                          ? 'Sem doses programadas para hoje'
                          : 'Nenhum medicamento ativo cadastrado'}
                    </p>
                  </div>
                </div>

                <Link
                  to="/medicamentos"
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-surface-container/80 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-surface-container-high"
                >
                  <span>Gerenciar</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              {activeMedications.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {activeMedications.slice(0, 3).map((med) => (
                    <li key={med.id}>
                      <GlassListItem
                        title={med.name}
                        subtitle={`${med.dosage} • ${med.frequency}`}
                        to="/medicamentos"
                        trailing={
                          med.schedulesList.length > 0 ? (
                            <span className="rounded-full bg-tint-sage/85 px-2.5 py-1 text-[11px] font-semibold text-primary font-tabular">
                              {med.schedulesList[0]}
                              {med.schedulesList.length > 1
                                ? ` +${med.schedulesList.length - 1}`
                                : ''}
                            </span>
                          ) : (
                            <span className="rounded-full bg-surface-container px-2.5 py-1 text-[11px] font-medium text-on-surface-variant">
                              SOS
                            </span>
                          )
                        }
                      />
                    </li>
                  ))}
                  {activeMedications.length > 3 && (
                    <li className="pt-0.5 text-right">
                      <Link
                        to="/medicamentos"
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        Ver todos os {activeMedications.length} medicamentos
                      </Link>
                    </li>
                  )}
                </ul>
              ) : (
                <p className="mt-3 text-xs text-on-surface-variant">
                  Não informado. Cadastre seus tratamentos atuais para
                  acompanhar horários e gerar o resumo clínico completo.
                </p>
              )}
            </GlassCard>
          </section>

          {/* ===============================================================
              ACOMPANHAMENTO (CONSULTAS, EXAMES, ATUALIZAÇÕES E ATALHOS)
             =============================================================== */}
          <section aria-label="Acompanhamento" className="space-y-4">
            <SectionHeader
              title="Acompanhamento"
              subtitle="Agenda, exames recentes e últimas medições"
              icon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
            />

            {/* Próxima consulta */}
            <GlassCard as="article" ariaLabel="Próxima consulta">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-tint-slate text-tertiary">
                    <Calendar className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="text-left">
                    <h3 className="text-sm font-semibold text-on-surface">
                      Próxima consulta
                    </h3>
                    <p className="text-xs text-on-surface-variant">
                      Compromissos futuros agendados
                    </p>
                  </div>
                </div>
                <Link
                  to="/agenda"
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-surface-container/80 px-3 py-1.5 text-xs font-semibold text-tertiary hover:bg-surface-container-high"
                >
                  <span>Agenda</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="mt-3">
                {readyData?.nextAppointment ? (
                  <GlassListItem
                    title={readyData.nextAppointment.title}
                    subtitle={[
                      formatDateBr(
                        readyData.nextAppointment.date_time,
                        "dd/MM/yyyy 'às' HH:mm"
                      ),
                      readyData.nextAppointment.doctor_name,
                      readyData.nextAppointment.location_name,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                    to="/agenda"
                    trailing={
                      <span className="rounded-full bg-tint-slate px-2.5 py-1 text-[11px] font-semibold text-tertiary">
                        Agendada
                      </span>
                    }
                  />
                ) : (
                  <GlassEmptyState
                    title="Nenhuma consulta futura agendada"
                    description="Agende consultas e retornos para receber lembretes locais."
                    action={
                      <Link
                        to="/agenda/novo"
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Agendar consulta</span>
                      </Link>
                    }
                  />
                )}
              </div>
            </GlassCard>

            {/* Exames recentes */}
            <GlassCard as="article" ariaLabel="Exames recentes">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-tint-slate text-tertiary">
                    <FileText className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="text-left">
                    <h3 className="text-sm font-semibold text-on-surface">
                      Exames recentes
                    </h3>
                    <p className="text-xs text-on-surface-variant">
                      Resultados e documentos locais
                    </p>
                  </div>
                </div>
                <Link
                  to="/exames"
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-surface-container/80 px-3 py-1.5 text-xs font-semibold text-tertiary hover:bg-surface-container-high"
                >
                  <span>Exames</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="mt-3">
                {readyData && readyData.recentExams.length > 0 ? (
                  <ul className="space-y-2">
                    {readyData.recentExams.map((exam) => {
                      const examDate = exam.performed_at || exam.requested_at;
                      return (
                        <li key={exam.id}>
                          <GlassListItem
                            title={exam.name}
                            subtitle={[
                              examDate ? formatDateBr(examDate) : 'Sem data',
                              exam.category,
                            ]
                              .filter(Boolean)
                              .join(' • ')}
                            to="/exames"
                            trailing={
                              <span className="rounded-full bg-tint-slate/85 px-2.5 py-1 text-[11px] font-semibold text-tertiary">
                                {formatExamStatusLabel(exam.status)}
                              </span>
                            }
                          />
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-xs text-on-surface-variant">
                    Nenhum exame registrado até o momento.
                  </p>
                )}
              </div>
            </GlassCard>

            {/* Últimas atualizações (com data exata de cada medição) */}
            <GlassCard as="article" ariaLabel="Últimas atualizações">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-tint-lavender text-secondary">
                    <Activity className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="text-left">
                    <h3 className="text-sm font-semibold text-on-surface">
                      Últimas atualizações
                    </h3>
                    <p className="text-xs text-on-surface-variant">
                      Medições e registros mais recentes com data
                    </p>
                  </div>
                </div>
                <Link
                  to="/evolucao"
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-surface-container/80 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-surface-container-high"
                >
                  <span>Evolução</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="mt-3">
                {readyData && readyData.recentUpdates.length > 0 ? (
                  <ul className="space-y-2">
                    {readyData.recentUpdates.map((item) => (
                      <li key={item.id}>
                        <GlassListItem
                          title={item.label}
                          subtitle={`Atualizado em ${formatDateBr(item.dateIso, "dd/MM/yyyy 'às' HH:mm")}`}
                          to={item.to}
                          trailing={
                            <span className="text-xs font-semibold text-on-surface font-tabular">
                              {item.value}
                            </span>
                          }
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-on-surface-variant">
                    Nenhuma medição ou registro recente encontrado.
                  </p>
                )}
              </div>
            </GlassCard>

            {/* Atalhos frequentes (enxutos e equilibrados) */}
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <Link
                  to="/saude-fisica/novo"
                  className="ms-glass-card flex min-h-[48px] items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-on-surface transition-transform hover:-translate-y-0.5"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-tint-coral text-coral">
                    <Activity className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="truncate">Nova medição</span>
                </Link>

                <Link
                  to="/exames/novo"
                  className="ms-glass-card flex min-h-[48px] items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-on-surface transition-transform hover:-translate-y-0.5"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-tint-slate text-tertiary">
                    <FileText className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="truncate">Novo exame</span>
                </Link>

                <Link
                  to="/agenda/novo"
                  className="ms-glass-card flex min-h-[48px] items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-on-surface transition-transform hover:-translate-y-0.5"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-tint-sage text-primary">
                    <Calendar className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="truncate">Nova consulta</span>
                </Link>

                <Link
                  to="/minha-saude"
                  className="ms-glass-card flex min-h-[48px] items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-on-surface transition-transform hover:-translate-y-0.5"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-tint-lavender text-secondary">
                    <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="truncate">Todos módulos</span>
                </Link>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
