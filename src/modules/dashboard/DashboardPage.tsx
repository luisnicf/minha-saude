import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  Moon,
  Pill,
  Plus,
  Smile,
  Sparkles,
  UserCircle2,
} from 'lucide-react';
import { useCurrentTimestamp } from '../../shared/hooks/useCurrentTimestamp';
import { useProfile } from '../profile/ProfileProvider';
import { PROFILE_ACCENT_STYLES } from '../profile/types';
import { onboardingService } from '../onboarding/onboardingService';
import { appointmentsRepository } from '../appointments/repository';
import type { AppointmentWithDetails } from '../appointments/types';
import { moodRepository } from '../mood/repository';
import { getMoodMeta, type MoodEntry } from '../mood/types';
import { sleepRepository } from '../sleep/repository';
import { formatDuration, type SleepEntry } from '../sleep/types';
import { medicationsRepository } from '../medications/repository';
import type { TodayDoseItem } from '../medications/types';
import { journalRepository } from '../journal/repository';
import type { JournalEntry } from '../journal/types';

export function DashboardPage() {
  const { activeProfile, activeProfileId, refreshProfiles } = useProfile();
  const [dismissingPartial, setDismissingPartial] = useState(false);

  const [loading, setLoading] = useState(true);
  const [nextAppointment, setNextAppointment] =
    useState<AppointmentWithDetails | null>(null);
  const [latestMood, setLatestMood] = useState<MoodEntry | null>(null);
  const [latestSleep, setLatestSleep] = useState<SleepEntry | null>(null);
  const [todayDoses, setTodayDoses] = useState<TodayDoseItem[]>([]);
  const [recentJournal, setRecentJournal] = useState<JournalEntry[]>([]);

  const { nowMs } = useCurrentTimestamp();
  const todayLabel = format(new Date(nowMs), "EEEE, d 'de' MMMM", {
    locale: ptBR,
  });

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [appt, mood, sleep, doses, journal] = await Promise.all([
          appointmentsRepository.getNextAppointment(activeProfileId),
          moodRepository.getLatestEntry(activeProfileId),
          sleepRepository.getLatestEntry(activeProfileId),
          medicationsRepository.getTodayDoses(activeProfileId),
          journalRepository.listEntries(activeProfileId),
        ]);
        if (!active) return;
        setNextAppointment(appt);
        setLatestMood(mood);
        setLatestSleep(sleep);
        setTodayDoses(doses);
        setRecentJournal(journal.slice(0, 2));
      } catch (error) {
        console.error('Erro ao carregar painel inicial:', error);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [activeProfileId]);
  const pendingDosesCount = todayDoses.filter(
    (d) => !d.log || d.log.status === 'adiado'
  ).length;
  const takenDosesCount = todayDoses.filter(
    (d) => d.log?.status === 'tomado'
  ).length;

  return (
    <div className="space-y-6 px-5 pt-4 pb-24">
      <header className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold capitalize text-primary">
            {todayLabel}
          </p>

          <Link
            to="/perfil"
            aria-label="Trocar ou gerenciar perfil"
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors hover:opacity-90 ${PROFILE_ACCENT_STYLES[activeProfile?.avatar_accent ?? 'sage'].badge}`}
          >
            <UserCircle2 className="h-4 w-4" aria-hidden="true" />
            <span className="max-w-[140px] truncate">
              {activeProfile?.name ?? 'Meu perfil'}
            </span>
          </Link>
        </div>

        <h1 className="font-display text-2xl text-on-surface">
          Olá, como está sua rotina hoje?
        </h1>
        <p className="text-sm text-on-surface-variant">
          Tudo em ordem por aqui. Acompanhe seus registros no seu ritmo.
        </p>
      </header>

      {activeProfile?.onboarding_status === 'partial' && (
        <section
          aria-label="Completar cadastro do prontuário"
          className="rounded-2xl bg-tint-sage/70 p-4 shadow-soft"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs font-semibold text-primary">
                Cadastro do prontuário salvo parcialmente
              </p>
              <p className="text-xs text-on-surface-variant">
                Você pode completar alergias, diagnósticos, cirurgias e contato
                de emergência de <strong>{activeProfile.name}</strong> na Ficha
                Clínica quando quiser.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to="/ficha-clinica"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container"
              >
                <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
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
                className="min-h-[38px] rounded-full bg-background/80 px-3 py-1.5 text-xs font-medium text-on-surface-variant hover:bg-background disabled:opacity-50"
              >
                Concluir
              </button>
            </div>
          </div>
        </section>
      )}

      <section
        aria-label="Atalhos de registro"
        className="grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        <Link
          to="/humor/novo"
          className="flex min-h-[48px] items-center gap-2.5 rounded-xl bg-surface-container-low p-3 text-xs font-semibold text-on-surface shadow-soft transition-colors hover:bg-surface-container"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-tint-lavender text-secondary">
            <Smile className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>Registrar humor</span>
        </Link>

        <Link
          to="/sono/novo"
          className="flex min-h-[48px] items-center gap-2.5 rounded-xl bg-surface-container-low p-3 text-xs font-semibold text-on-surface shadow-soft transition-colors hover:bg-surface-container"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-tint-lavender text-secondary">
            <Moon className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>Registrar sono</span>
        </Link>

        <Link
          to="/medicamentos"
          className="flex min-h-[48px] items-center gap-2.5 rounded-xl bg-surface-container-low p-3 text-xs font-semibold text-on-surface shadow-soft transition-colors hover:bg-surface-container"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-tint-sage text-primary">
            <Pill className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>Medicamentos</span>
        </Link>

        <Link
          to="/exames/novo"
          className="flex min-h-[48px] items-center gap-2.5 rounded-xl bg-surface-container-low p-3 text-xs font-semibold text-on-surface shadow-soft transition-colors hover:bg-surface-container"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-tint-slate text-tertiary">
            <FileText className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>Novo exame</span>
        </Link>
      </section>

      <Link
        to="/ficha-clinica"
        className="flex items-center justify-between gap-3 rounded-xl bg-surface-container-low p-4 shadow-soft transition-colors hover:bg-surface-container"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-tint-sage text-primary">
            <ClipboardList className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-on-surface">
              Ficha Clínica completa
            </p>
            <p className="text-xs text-on-surface-variant">
              Diagnósticos, alergias, histórico médico e resumo em PDF.
            </p>
          </div>
        </div>
        <ArrowRight className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
      </Link>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-xl bg-surface-container-low"
            />
          ))}
        </div>
      ) : (
        <>
          <section
            aria-label="Medicamentos de hoje"
            className="rounded-xl bg-surface-container-low p-4 shadow-soft"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-tint-sage text-primary">
                  <Pill className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-on-surface">
                    Doses de hoje
                  </h2>
                  <p className="text-xs text-on-surface-variant font-tabular">
                    {todayDoses.length === 0
                      ? 'Nenhuma dose programada para hoje'
                      : `${takenDosesCount} de ${todayDoses.length} registradas • ${pendingDosesCount} pendentes`}
                  </p>
                </div>
              </div>

              <Link
                to="/medicamentos"
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-surface-container px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:bg-surface-container-high"
              >
                <span>Ver tudo</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {todayDoses.length > 0 && (
              <ul className="mt-3 space-y-2">
                {todayDoses.slice(0, 3).map((dose) => {
                  const isTaken = dose.log?.status === 'tomado';
                  return (
                    <li
                      key={dose.slotKey}
                      className="flex items-center justify-between gap-3 rounded-lg bg-surface-container px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-on-surface">
                          {dose.medication.name}
                        </p>
                        <p className="text-on-surface-variant">
                          {dose.medication.dosage}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-tabular font-semibold text-on-surface">
                          {dose.time}
                        </span>
                        {isTaken ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-tint-sage px-2.5 py-0.5 text-[11px] font-semibold text-success">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Tomado
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-surface-container-high px-2.5 py-0.5 text-[11px] font-semibold text-on-surface-variant">
                            Pendente
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section
            aria-label="Próxima consulta"
            className="rounded-xl bg-surface-container-low p-4 shadow-soft"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-tint-slate text-tertiary">
                  <Calendar className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-on-surface">
                    Próxima consulta
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    Compromissos e retornos agendados
                  </p>
                </div>
              </div>

              <Link
                to="/agenda"
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-surface-container px-3.5 py-2 text-xs font-semibold text-tertiary transition-colors hover:bg-surface-container-high"
              >
                <span>Agenda</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {nextAppointment ? (
              <div className="mt-3 rounded-lg bg-surface-container p-3">
                <p className="text-sm font-semibold text-on-surface">
                  {nextAppointment.title}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-on-surface-variant font-tabular">
                  <span>
                    {format(parseISO(nextAppointment.date_time), 'dd/MM/yyyy', {
                      locale: ptBR,
                    })}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {format(parseISO(nextAppointment.date_time), 'HH:mm', {
                      locale: ptBR,
                    })}
                  </span>
                </div>
                {(nextAppointment.doctor_name || nextAppointment.location_name) && (
                  <p className="mt-1.5 text-xs text-on-surface-variant">
                    {[nextAppointment.doctor_name, nextAppointment.location_name]
                      .filter(Boolean)
                      .join(' • ')}
                  </p>
                )}
              </div>
            ) : (
              <div className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-surface-container p-3">
                <p className="text-xs text-on-surface-variant">
                  Nenhuma consulta futura agendada no momento.
                </p>
                <Link
                  to="/agenda/novo"
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full bg-tertiary px-3.5 py-2 text-xs font-semibold text-tertiary-foreground"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Agendar</span>
                </Link>
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <section
              aria-label="Último registro de humor"
              className="rounded-xl bg-surface-container-low p-4 shadow-soft"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-on-surface">
                  <Sparkles className="h-4 w-4 text-secondary" aria-hidden="true" />
                  Humor recente
                </span>
                <Link
                  to="/humor"
                  className="text-xs font-semibold text-secondary hover:underline"
                >
                  Detalhes
                </Link>
              </div>

              {latestMood ? (
                <div className="mt-3">
                  <p className="font-display text-lg text-on-surface">
                    {getMoodMeta(latestMood.mood).label}
                  </p>
                  <p className="mt-0.5 text-xs text-on-surface-variant font-tabular">
                    Energia {latestMood.energy}/5 • Ansiedade {latestMood.anxiety}/5
                  </p>
                  <p className="mt-1 text-[11px] text-on-surface-variant font-tabular">
                    {format(parseISO(latestMood.recorded_at), "dd/MM/yyyy 'às' HH:mm", {
                      locale: ptBR,
                    })}
                  </p>
                </div>
              ) : (
                <p className="mt-3 text-xs text-on-surface-variant">
                  Sem registro de humor ainda. Que tal anotar como você está?
                </p>
              )}
            </section>

            <section
              aria-label="Último registro de sono"
              className="rounded-xl bg-surface-container-low p-4 shadow-soft"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-on-surface">
                  <Moon className="h-4 w-4 text-secondary" aria-hidden="true" />
                  Última noite de sono
                </span>
                <Link
                  to="/sono"
                  className="text-xs font-semibold text-secondary hover:underline"
                >
                  Detalhes
                </Link>
              </div>

              {latestSleep ? (
                <div className="mt-3">
                  <p className="font-display text-lg text-on-surface font-tabular">
                    {formatDuration(latestSleep.duration_minutes)}
                  </p>
                  <p className="mt-0.5 text-xs text-on-surface-variant font-tabular">
                    Qualidade {latestSleep.quality}/5 • {latestSleep.awakenings_count}{' '}
                    {latestSleep.awakenings_count === 1 ? 'despertar' : 'despertares'}
                  </p>
                  <p className="mt-1 text-[11px] text-on-surface-variant font-tabular">
                    {format(parseISO(latestSleep.sleep_end), "dd/MM/yyyy 'às' HH:mm", {
                      locale: ptBR,
                    })}
                  </p>
                </div>
              ) : (
                <p className="mt-3 text-xs text-on-surface-variant">
                  Nenhum registro de sono ainda.
                </p>
              )}
            </section>
          </div>

          <section
            aria-label="Anotações recentes do diário"
            className="rounded-xl bg-surface-container-low p-4 shadow-soft"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-tertiary" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-on-surface">
                  Diário recente
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <Link
                  to="/saude-fisica"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-coral hover:underline"
                >
                  <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Saúde física</span>
                </Link>
                <Link
                  to="/diario"
                  className="text-xs font-semibold text-tertiary hover:underline"
                >
                  Ver diário
                </Link>
              </div>
            </div>

            {recentJournal.length === 0 ? (
              <p className="mt-3 text-xs text-on-surface-variant">
                Nenhuma anotação no diário ainda.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {recentJournal.map((entry) => (
                  <li
                    key={entry.id}
                    className="rounded-lg bg-surface-container p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-semibold text-on-surface">
                        {entry.title}
                      </p>
                      <span className="shrink-0 text-[11px] text-on-surface-variant font-tabular">
                        {format(parseISO(entry.recorded_at), 'dd/MM/yyyy', {
                          locale: ptBR,
                        })}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-on-surface-variant">
                      {entry.content}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}