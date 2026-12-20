import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Activity,
  ArrowLeft,
  Baby,
  BookOpen,
  Calendar,
  HeartHandshake,
  Pill,
  Plus,
  ShieldCheck,
  Smile,
  Sparkles,
} from 'lucide-react';
import { useProfile } from '../profile/ProfileProvider';
import { physicalRepository } from '../physical/repository';
import type {
  BloodPressureEntry,
  WeightEntry,
} from '../physical/types';
import { appointmentsRepository } from '../appointments/repository';
import type { AppointmentWithDetails } from '../appointments/types';
import { medicationsRepository } from '../medications/repository';
import type { Medication } from '../medications/types';
import { moodRepository } from '../mood/repository';
import { getMoodMeta, type MoodEntry } from '../mood/types';
import { journalRepository } from '../journal/repository';
import type { JournalEntry } from '../journal/types';

export type SpecializedModuleSlug =
  | 'saude-infantil'
  | 'saude-idoso'
  | 'saude-feminina-masculina';

interface SpecializedModuleViewProps {
  moduleSlug: SpecializedModuleSlug;
}

const MODULE_META: Record<
  SpecializedModuleSlug,
  {
    key: string;
    title: string;
    eyebrow: string;
    description: string;
    accentBadgeClass: string;
    accentIconClass: string;
    icon: typeof Baby;
  }
> = {
  'saude-infantil': {
    key: 'saude_infantil',
    title: 'Saúde Infantil',
    eyebrow: 'Módulo opcional • Crescimento e rotina',
    description:
      'Acompanhe medidas corporais, consultas de acompanhamento e anotações de rotina do perfil ativo.',
    accentBadgeClass: 'bg-tint-sage text-primary',
    accentIconClass: 'bg-tint-sage text-primary',
    icon: Baby,
  },
  'saude-idoso': {
    key: 'saude_idoso',
    title: 'Saúde do Idoso',
    eyebrow: 'Módulo opcional • Cuidado contínuo',
    description:
      'Organize medicamentos em uso, aferições de pressão arterial, peso e consultas agendadas.',
    accentBadgeClass: 'bg-tint-slate text-tertiary',
    accentIconClass: 'bg-tint-slate text-tertiary',
    icon: HeartHandshake,
  },
  'saude-feminina-masculina': {
    key: 'saude_feminina_masculina',
    title: 'Saúde Feminina e Masculina',
    eyebrow: 'Módulo opcional • Bem-estar e preventivos',
    description:
      'Acompanhamento voluntário de sinais físicos, bem-estar emocional, anotações e consultas preventivas.',
    accentBadgeClass: 'bg-tint-lavender text-secondary',
    accentIconClass: 'bg-tint-lavender text-secondary',
    icon: Sparkles,
  },
};

export function SpecializedModuleView({
  moduleSlug,
}: SpecializedModuleViewProps) {
  const { activeProfile, activeProfileId, modules, setModuleEnabled } =
    useProfile();
  const meta = MODULE_META[moduleSlug];
  const IconComp = meta.icon;

  const isEnabled = modules.some(
    (m) => m.module_key === meta.key && m.enabled
  );

  const [loading, setLoading] = useState(true);
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [bloodPressures, setBloodPressures] = useState<BloodPressureEntry[]>(
    []
  );
  const [medications, setMedications] = useState<Medication[]>([]);
  const [totalMedicationsCount, setTotalMedicationsCount] = useState(0);
  const [appointments, setAppointments] = useState<AppointmentWithDetails[]>(
    []
  );
  const [totalAppointmentsCount, setTotalAppointmentsCount] = useState(0);
  const [moods, setMoods] = useState<MoodEntry[]>([]);
  const [journals, setJournals] = useState<JournalEntry[]>([]);

  const loadModuleData = useCallback(async () => {
    setLoading(true);
    try {
      const [wList, bpList, medList, apptList, moodList, journalList] =
        await Promise.all([
          physicalRepository.listWeights(activeProfileId),
          physicalRepository.listBloodPressures(activeProfileId),
          medicationsRepository.listMedications(activeProfileId),
          appointmentsRepository.listAppointments(activeProfileId),
          moodRepository.listEntries(30, activeProfileId),
          journalRepository.listEntries(activeProfileId),
        ]);

      const activeMeds = medList.filter((m) => m.is_active);
      const scheduledAppts = apptList.filter((a) => a.status === 'agendada');

      setWeights(wList.slice(0, 3));
      setBloodPressures(bpList.slice(0, 3));
      setTotalMedicationsCount(activeMeds.length);
      setMedications(activeMeds.slice(0, 4));
      setTotalAppointmentsCount(scheduledAppts.length);
      setAppointments(scheduledAppts.slice(0, 3));
      setMoods(moodList.slice(0, 3));
      setJournals(journalList.slice(0, 3));
    } catch (error) {
      console.error('Erro ao carregar dados do módulo especializado:', error);
    } finally {
      setLoading(false);
    }
  }, [activeProfileId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadModuleData());
  }, [loadModuleData]);

  return (
    <div className="space-y-5 px-5 pt-4 pb-24">
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/minha-saude"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-surface-container-low px-3.5 py-2 text-xs font-semibold text-on-surface shadow-soft transition-colors hover:bg-surface-container"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Minha Saúde</span>
          </Link>

          <span className="rounded-full bg-surface-container-low px-3 py-1 text-xs font-semibold text-on-surface-variant">
            {activeProfile?.name ?? 'Meu perfil'}
          </span>
        </div>

        <div className="flex items-start gap-3.5">
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${meta.accentIconClass}`}
          >
            <IconComp className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              {meta.eyebrow}
            </p>
            <h1 className="font-display text-2xl text-on-surface">
              {meta.title}
            </h1>
            <p className="mt-1 text-sm text-on-surface-variant">
              {meta.description}
            </p>
          </div>
        </div>
      </header>

      {!isEnabled && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-container-low p-4 shadow-soft">
          <p className="text-xs text-on-surface-variant">
            Este módulo está desativado para o perfil atual. Seus registros históricos continuam preservados.
          </p>
          <button
            type="button"
            onClick={() => void setModuleEnabled(meta.key, true)}
            className="min-h-[44px] rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
          >
            Reativar módulo
          </button>
        </section>
      )}

      {/* Ações rápidas contextuais */}
      <section
        aria-label="Atalhos rápidos do módulo"
        className="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
      >
        {moduleSlug === 'saude-infantil' && (
          <>
            <Link
              to="/saude-fisica/novo?tipo=peso"
              className="flex min-h-[48px] items-center gap-2 rounded-xl bg-surface-container-low p-3 text-xs font-semibold text-on-surface shadow-soft hover:bg-surface-container"
            >
              <Plus className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Peso e medidas</span>
            </Link>
            <Link
              to="/agenda/novo"
              className="flex min-h-[48px] items-center gap-2 rounded-xl bg-surface-container-low p-3 text-xs font-semibold text-on-surface shadow-soft hover:bg-surface-container"
            >
              <Plus className="h-4 w-4 text-tertiary" aria-hidden="true" />
              <span>Agendar consulta</span>
            </Link>
            <Link
              to="/diario/novo"
              className="flex min-h-[48px] items-center gap-2 rounded-xl bg-surface-container-low p-3 text-xs font-semibold text-on-surface shadow-soft hover:bg-surface-container"
            >
              <Plus className="h-4 w-4 text-secondary" aria-hidden="true" />
              <span>Anotar rotina</span>
            </Link>
          </>
        )}

        {moduleSlug === 'saude-idoso' && (
          <>
            <Link
              to="/saude-fisica/novo?tipo=pressao"
              className="flex min-h-[48px] items-center gap-2 rounded-xl bg-surface-container-low p-3 text-xs font-semibold text-on-surface shadow-soft hover:bg-surface-container"
            >
              <Plus className="h-4 w-4 text-coral" aria-hidden="true" />
              <span>Registrar pressão</span>
            </Link>
            <Link
              to="/medicamentos/novo"
              className="flex min-h-[48px] items-center gap-2 rounded-xl bg-surface-container-low p-3 text-xs font-semibold text-on-surface shadow-soft hover:bg-surface-container"
            >
              <Plus className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Novo medicamento</span>
            </Link>
            <Link
              to="/agenda/novo"
              className="flex min-h-[48px] items-center gap-2 rounded-xl bg-surface-container-low p-3 text-xs font-semibold text-on-surface shadow-soft hover:bg-surface-container"
            >
              <Plus className="h-4 w-4 text-tertiary" aria-hidden="true" />
              <span>Agendar consulta</span>
            </Link>
          </>
        )}

        {moduleSlug === 'saude-feminina-masculina' && (
          <>
            <Link
              to="/humor/novo"
              className="flex min-h-[48px] items-center gap-2 rounded-xl bg-surface-container-low p-3 text-xs font-semibold text-on-surface shadow-soft hover:bg-surface-container"
            >
              <Plus className="h-4 w-4 text-secondary" aria-hidden="true" />
              <span>Registrar humor</span>
            </Link>
            <Link
              to="/diario/novo"
              className="flex min-h-[48px] items-center gap-2 rounded-xl bg-surface-container-low p-3 text-xs font-semibold text-on-surface shadow-soft hover:bg-surface-container"
            >
              <Plus className="h-4 w-4 text-tertiary" aria-hidden="true" />
              <span>Anotação pessoal</span>
            </Link>
            <Link
              to="/exames/novo"
              className="flex min-h-[48px] items-center gap-2 rounded-xl bg-surface-container-low p-3 text-xs font-semibold text-on-surface shadow-soft hover:bg-surface-container"
            >
              <Plus className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Registrar exame</span>
            </Link>
          </>
        )}
      </section>

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-28 animate-pulse rounded-xl bg-surface-container-low"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Bloco 1: Medidas / Sinais relevantes */}
          {(moduleSlug === 'saude-infantil' ||
            moduleSlug === 'saude-idoso') && (
            <section className="rounded-xl bg-surface-container-low p-4 shadow-soft">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-coral" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-on-surface">
                    {moduleSlug === 'saude-infantil'
                      ? 'Peso e medidas recentes'
                      : 'Pressão arterial e peso recentes'}
                  </h2>
                </div>
                <Link
                  to="/saude-fisica"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Ver histórico
                </Link>
              </div>

              {moduleSlug === 'saude-idoso' && bloodPressures.length > 0 && (
                <ul className="mt-3 space-y-1.5 text-xs">
                  {bloodPressures.map((bp) => (
                    <li
                      key={bp.id}
                      className="flex items-center justify-between rounded-lg bg-surface-container px-3 py-2 font-tabular"
                    >
                      <span className="font-semibold text-on-surface">
                        PA: {bp.systolic}/{bp.diastolic} mmHg
                      </span>
                      <span className="text-on-surface-variant">
                        {format(parseISO(bp.recorded_at), 'dd/MM/yyyy', {
                          locale: ptBR,
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {weights.length === 0 ? (
                <p className="mt-2.5 text-xs text-on-surface-variant">
                  Nenhum registro de peso cadastrado para este perfil.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-1.5 text-xs">
                  {weights.map((w) => (
                    <li
                      key={w.id}
                      className="flex items-center justify-between rounded-lg bg-surface-container px-3 py-2 font-tabular"
                    >
                      <span className="font-semibold text-on-surface">
                        Peso: {String(w.weight_kg).replace('.', ',')} kg
                        {w.waist_cm
                          ? ` • Cintura ${String(w.waist_cm).replace('.', ',')} cm`
                          : ''}
                      </span>
                      <span className="text-on-surface-variant">
                        {format(parseISO(w.recorded_at), 'dd/MM/yyyy', {
                          locale: ptBR,
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* Bloco 2: Medicamentos ativos (Saúde do Idoso) */}
          {moduleSlug === 'saude-idoso' && (
            <section className="rounded-xl bg-surface-container-low p-4 shadow-soft">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Pill className="h-4 w-4 text-primary" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-on-surface">
                    Medicamentos em uso ({totalMedicationsCount})
                  </h2>
                </div>
                <Link
                  to="/medicamentos"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Abrir rotina
                </Link>
              </div>

              {medications.length === 0 ? (
                <p className="mt-2.5 text-xs text-on-surface-variant">
                  Nenhum medicamento ativo cadastrado.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-1.5 text-xs">
                  {medications.map((m) => (
                    <li
                      key={m.id}
                      className="rounded-lg bg-surface-container px-3 py-2"
                    >
                      <span className="font-semibold text-on-surface">
                        {m.name}
                      </span>{' '}
                      <span className="text-on-surface-variant">
                        • {m.dosage}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* Bloco 3: Bem-estar e anotações (Saúde Feminina e Masculina) */}
          {moduleSlug === 'saude-feminina-masculina' && (
            <section className="rounded-xl bg-surface-container-low p-4 shadow-soft">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Smile className="h-4 w-4 text-secondary" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-on-surface">
                    Registros recentes de bem-estar
                  </h2>
                </div>
                <Link
                  to="/humor"
                  className="text-xs font-semibold text-secondary hover:underline"
                >
                  Ver humor
                </Link>
              </div>

              {moods.length === 0 ? (
                <p className="mt-2.5 text-xs text-on-surface-variant">
                  Sem registros de humor nos últimos 30 dias.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-1.5 text-xs">
                  {moods.map((m) => (
                    <li
                      key={m.id}
                      className="flex items-center justify-between rounded-lg bg-surface-container px-3 py-2"
                    >
                      <span className="font-semibold text-on-surface">
                        {getMoodMeta(m.mood).label}
                      </span>
                      <span className="font-tabular text-on-surface-variant">
                        {format(parseISO(m.recorded_at), 'dd/MM/yyyy', {
                          locale: ptBR,
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* Bloco 4: Próximas consultas */}
          <section className="rounded-xl bg-surface-container-low p-4 shadow-soft">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-tertiary" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-on-surface">
                  Consultas agendadas ({totalAppointmentsCount})
                </h2>
              </div>
              <Link
                to="/agenda"
                className="text-xs font-semibold text-tertiary hover:underline"
              >
                Ver agenda
              </Link>
            </div>

            {appointments.length === 0 ? (
              <p className="mt-2.5 text-xs text-on-surface-variant">
                Nenhuma consulta agendada no momento.
              </p>
            ) : (
              <ul className="mt-2.5 space-y-1.5 text-xs">
                {appointments.map((a) => (
                  <li
                    key={a.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-surface-container px-3 py-2"
                  >
                    <span className="truncate font-semibold text-on-surface">
                      {a.title}
                    </span>
                    <span className="shrink-0 font-tabular text-on-surface-variant">
                      {format(parseISO(a.date_time), 'dd/MM/yyyy HH:mm', {
                        locale: ptBR,
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Bloco 5: Anotações recentes */}
          <section className="rounded-xl bg-surface-container-low p-4 shadow-soft">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-tertiary" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-on-surface">
                  Anotações no diário
                </h2>
              </div>
              <Link
                to="/diario"
                className="text-xs font-semibold text-tertiary hover:underline"
              >
                Abrir diário
              </Link>
            </div>

            {journals.length === 0 ? (
              <p className="mt-2.5 text-xs text-on-surface-variant">
                Nenhuma anotação recente.
              </p>
            ) : (
              <ul className="mt-2.5 space-y-1.5 text-xs">
                {journals.map((j) => (
                  <li
                    key={j.id}
                    className="rounded-lg bg-surface-container px-3 py-2"
                  >
                    <p className="font-semibold text-on-surface">{j.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-on-surface-variant">
                      {j.content}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <section
        aria-label="Privacidade e caráter informativo"
        className="flex items-start gap-3 rounded-xl bg-surface-container-low p-4 shadow-soft"
      >
        <ShieldCheck
          className="mt-0.5 h-5 w-5 shrink-0 text-primary"
          aria-hidden="true"
        />
        <p className="text-xs leading-relaxed text-on-surface-variant">
          Módulo opcional de organização pessoal. Você pode desativá-lo a qualquer momento em Perfil sem perder nenhum registro já salvo.
        </p>
      </section>
    </div>
  );
}