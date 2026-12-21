import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { format, isValid, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  AlertTriangle,
  Building2,
  Calendar,
  ChevronDown,
  ChevronRight,
  FileDown,
  FileText,
  HeartPulse,
  Phone,
  Pill,
  ShieldAlert,
  UserRound,
  Users,
} from 'lucide-react';
import { useCurrentTimestamp } from '../../../shared/hooks/useCurrentTimestamp';
import {
  getActiveClinicalConditions,
  getLastCompletedAppointment,
  getLocalTodayIsoDate,
  isMedicationCurrentlyInUse,
} from '../helpers';
import {
  ALLERGY_CATEGORY_META,
  ALLERGY_SEVERITY_META,
  CONDITION_STATUS_META,
  MEDICAL_HISTORY_TYPE_LABELS,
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

type AccordionKey =
  | 'alergias'
  | 'diagnosticos'
  | 'historico'
  | 'familiar'
  | 'emergencia';

interface AccordionItemProps {
  title: string;
  count?: number;
  summary: string;
  icon: ReactNode;
  iconBg: string;
  expanded: boolean;
  alert?: boolean;
  onToggle: () => void;
  actionLabel: string;
  onAction: () => void;
  children: ReactNode;
}

function ClinicalAccordionCard({
  title,
  count,
  summary,
  icon,
  iconBg,
  expanded,
  alert = false,
  onToggle,
  actionLabel,
  onAction,
  children,
}: AccordionItemProps) {
  return (
    <section
      className={`ms-glass-card overflow-hidden rounded-2xl transition-all ${
        alert ? 'ring-1 ring-coral/35' : ''
      }`}
    >
      <div className="flex items-center gap-2 p-3.5">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className="flex min-h-[44px] min-w-0 flex-1 items-center gap-3 text-left"
        >
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconBg}`}
          >
            {icon}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h3 className="truncate text-sm font-semibold text-on-surface">
                {title}
              </h3>
              {typeof count === 'number' && (
                <span className="rounded-full bg-surface-container px-2 py-0.5 text-[10px] font-semibold font-tabular text-on-surface-variant">
                  {count}
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs text-on-surface-variant">
              {summary}
            </p>
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-on-surface-variant transition-transform duration-150 ${
              expanded ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          onClick={onAction}
          className="min-h-[36px] shrink-0 rounded-full bg-surface-container/85 px-3 py-1.5 text-[11px] font-semibold text-primary hover:bg-surface-container-high"
        >
          {actionLabel}
        </button>
      </div>

      {expanded && (
        <div className="border-t border-outline-variant/30 bg-surface-container-low/45 px-4 py-3 text-xs">
          {children}
        </div>
      )}
    </section>
  );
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
  const [openKey, setOpenKey] = useState<AccordionKey | null>(null);

  const id = bundle.identification;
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
  const lastCompletedAppointment = getLastCompletedAppointment(
    bundle.appointments,
    nowMs
  );

  function toggleKey(key: AccordionKey) {
    setOpenKey((prev) => (prev === key ? null : key));
  }

  const allergiesSummary =
    activeAllergies.length === 0
      ? 'Nenhuma alergia ou reação registrada'
      : activeAllergies
          .slice(0, 3)
          .map((a) => a.substance)
          .join(', ') +
        (activeAllergies.length > 3
          ? ` (+${activeAllergies.length - 3})`
          : '');

  const conditionsSummary =
    activeConditions.length === 0
      ? 'Nenhum diagnóstico ou condição ativa'
      : activeConditions
          .slice(0, 3)
          .map((c) => c.name)
          .join(', ') +
        (activeConditions.length > 3
          ? ` (+${activeConditions.length - 3})`
          : '');

  const historySummary =
    bundle.medicalHistory.length === 0
      ? 'Nenhuma cirurgia ou internação registrada'
      : `${bundle.medicalHistory[0].title}${
          bundle.medicalHistory[0].start_date
            ? ` (${formatSafeDate(bundle.medicalHistory[0].start_date)})`
            : ''
        }`;

  const familySummary =
    bundle.familyHistory.length === 0
      ? 'Nenhum antecedente familiar registrado'
      : bundle.familyHistory
          .slice(0, 2)
          .map((f) => `${f.relationship}: ${f.condition_name}`)
          .join(' • ');

  const emergencySummary = id?.emergency_contact_name
    ? `${id.emergency_contact_name}${
        id.emergency_contact_relation
          ? ` (${id.emergency_contact_relation})`
          : ''
      }${id.emergency_contact_phone ? ` • ${id.emergency_contact_phone}` : ''}`
    : 'Contato de emergência não informado';

  return (
    <div className="space-y-3.5">
      {/* Faixa compacta de Identificação Clínica + PDF (evita repetir o cabeçalho da Tela Inicial) */}
      <section
        aria-label="Dados clínicos rápidos"
        className="ms-glass-card rounded-2xl p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-on-surface-variant">
            <span className="font-semibold text-on-surface">
              Identificação e medidas
            </span>
            {bundle.lastUpdatedAt && (
              <span className="ml-2 font-tabular text-[11px]">
                • Atualizado em {formatSafeDate(bundle.lastUpdatedAt)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onNavigateSection('identificacao')}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-surface-container px-3 py-1 text-xs font-semibold text-on-surface hover:bg-surface-container-high"
            >
              <span>Editar</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onOpenPdfModal}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-primary px-3.5 py-1 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container"
            >
              <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>PDF</span>
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 font-tabular">
          <div className="rounded-xl bg-surface-container/75 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-on-surface-variant">
              Idade
            </p>
            <p className="mt-0.5 text-xs font-semibold text-on-surface">
              {ageYears !== null ? `${ageYears} anos` : 'Não informada'}
            </p>
          </div>
          <div className="rounded-xl bg-surface-container/75 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-on-surface-variant">
              Tipo sanguíneo
            </p>
            <p className="mt-0.5 text-xs font-semibold text-on-surface">
              {id?.blood_type && id.blood_type !== 'desconhecido'
                ? id.blood_type
                : 'Não informado'}
            </p>
          </div>
          <div className="rounded-xl bg-surface-container/75 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-on-surface-variant">
              Altura
            </p>
            <p className="mt-0.5 text-xs font-semibold text-on-surface">
              {id?.height_cm
                ? `${String(id.height_cm).replace('.', ',')} cm`
                : 'Não informada'}
            </p>
          </div>
          <div className="rounded-xl bg-surface-container/75 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-on-surface-variant">
              Peso
            </p>
            <p className="mt-0.5 text-xs font-semibold text-on-surface">
              {bundle.latestWeight
                ? `${String(bundle.latestWeight.weight_kg).replace('.', ',')} kg${bmi ? ` • IMC ${bmi}` : ''}`
                : 'Não informado'}
            </p>
          </div>
        </div>
      </section>

      {/* Destaque compacto para Alergias Graves */}
      {severeAllergies.length > 0 && (
        <section
          aria-label="Alerta de alergias graves"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-coral/35 bg-tint-coral/90 px-4 py-3 shadow-soft"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <ShieldAlert
              className="h-4 w-4 shrink-0 text-coral"
              aria-hidden="true"
            />
            <p className="truncate text-xs font-semibold text-coral">
              Alergias graves:{' '}
              {severeAllergies.map((a) => a.substance).join(', ')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('alergias')}
            className="shrink-0 rounded-full bg-surface-container-lowest/90 px-3 py-1 text-[11px] font-semibold text-coral"
          >
            Ver todas
          </button>
        </section>
      )}

      {/* Categorias Clínicas Compactas e Expansíveis */}
      <div className="space-y-2.5">
        <ClinicalAccordionCard
          title="Alergias e reações"
          count={activeAllergies.length}
          summary={allergiesSummary}
          icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
          iconBg={
            severeAllergies.length > 0
              ? 'bg-tint-coral text-coral'
              : 'bg-tint-lavender text-secondary'
          }
          alert={severeAllergies.length > 0}
          expanded={openKey === 'alergias'}
          onToggle={() => toggleKey('alergias')}
          actionLabel="Ver todas"
          onAction={() => onNavigateSection('alergias')}
        >
          {activeAllergies.length === 0 ? (
            <p className="text-on-surface-variant">
              Nenhuma alergia ou reação adversa cadastrada.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {activeAllergies.map((allergy) => (
                <li
                  key={allergy.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-surface-container/75 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-on-surface">
                      {allergy.substance}
                    </p>
                    <p className="truncate text-[11px] text-on-surface-variant">
                      {ALLERGY_CATEGORY_META[allergy.category].label}
                      {allergy.symptoms ? ` • ${allergy.symptoms}` : ''}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${ALLERGY_SEVERITY_META[allergy.severity].badgeClass}`}
                  >
                    {ALLERGY_SEVERITY_META[allergy.severity].label}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </ClinicalAccordionCard>

        <ClinicalAccordionCard
          title="Diagnósticos e condições"
          count={activeConditions.length}
          summary={conditionsSummary}
          icon={<HeartPulse className="h-4 w-4" aria-hidden="true" />}
          iconBg="bg-tint-coral text-coral"
          expanded={openKey === 'diagnosticos'}
          onToggle={() => toggleKey('diagnosticos')}
          actionLabel="Ver todos"
          onAction={() => onNavigateSection('diagnosticos')}
        >
          {activeConditions.length === 0 ? (
            <p className="text-on-surface-variant">
              Nenhum diagnóstico ou condição clínica ativa registrada.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {activeConditions.map((cond) => (
                <li
                  key={cond.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-surface-container/75 px-3 py-2"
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
            </ul>
          )}
        </ClinicalAccordionCard>

        <ClinicalAccordionCard
          title="Cirurgias e internações"
          count={bundle.medicalHistory.length}
          summary={historySummary}
          icon={<Building2 className="h-4 w-4" aria-hidden="true" />}
          iconBg="bg-tint-slate text-tertiary"
          expanded={openKey === 'historico'}
          onToggle={() => toggleKey('historico')}
          actionLabel="Ver histórico"
          onAction={() => onNavigateSection('historico')}
        >
          {bundle.medicalHistory.length === 0 ? (
            <p className="text-on-surface-variant">
              Nenhuma cirurgia, internação ou ocorrência médica registrada.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {bundle.medicalHistory.slice(0, 5).map((ev) => (
                <li
                  key={ev.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-surface-container/75 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-on-surface">
                      {ev.title}
                    </p>
                    <p className="truncate text-[11px] text-on-surface-variant">
                      {MEDICAL_HISTORY_TYPE_LABELS[ev.event_type]}
                      {ev.facility_name ? ` • ${ev.facility_name}` : ''}
                    </p>
                  </div>
                  <span className="shrink-0 font-tabular text-[11px] text-on-surface-variant">
                    {ev.start_date ? formatSafeDate(ev.start_date) : 'Sem data'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </ClinicalAccordionCard>

        <ClinicalAccordionCard
          title="Histórico familiar"
          count={bundle.familyHistory.length}
          summary={familySummary}
          icon={<Users className="h-4 w-4" aria-hidden="true" />}
          iconBg="bg-tint-lavender text-secondary"
          expanded={openKey === 'familiar'}
          onToggle={() => toggleKey('familiar')}
          actionLabel="Gerenciar"
          onAction={() => onNavigateSection('familiar')}
        >
          {bundle.familyHistory.length === 0 ? (
            <p className="text-on-surface-variant">
              Nenhum antecedente familiar registrado.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {bundle.familyHistory.map((fam) => (
                <li
                  key={fam.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-surface-container/75 px-3 py-2"
                >
                  <span className="truncate font-semibold text-on-surface">
                    {fam.relationship}: {fam.condition_name}
                  </span>
                  {fam.onset_age !== null && fam.onset_age !== undefined && (
                    <span className="shrink-0 font-tabular text-[11px] text-on-surface-variant">
                      ~{fam.onset_age} anos
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </ClinicalAccordionCard>

        <ClinicalAccordionCard
          title="Contato de emergência e dados"
          summary={emergencySummary}
          icon={<Phone className="h-4 w-4" aria-hidden="true" />}
          iconBg="bg-tint-sage text-primary"
          expanded={openKey === 'emergencia'}
          onToggle={() => toggleKey('emergencia')}
          actionLabel="Editar"
          onAction={() => onNavigateSection('identificacao')}
        >
          <div className="space-y-1.5 text-on-surface-variant">
            <p>
              <strong className="text-on-surface">Emergência:</strong>{' '}
              {emergencySummary}
            </p>
            {id?.occupation && (
              <p>
                <strong className="text-on-surface">Ocupação:</strong>{' '}
                {id.occupation}
              </p>
            )}
            {id?.general_notes && (
              <p>
                <strong className="text-on-surface">Observações:</strong>{' '}
                {id.general_notes}
              </p>
            )}
            {lastCompletedAppointment && (
              <p>
                <strong className="text-on-surface">
                  Última consulta realizada:
                </strong>{' '}
                {lastCompletedAppointment.title} em{' '}
                {formatSafeDate(lastCompletedAppointment.date_time)}
              </p>
            )}
          </div>
        </ClinicalAccordionCard>
      </div>

      {/* Atalhos integrados compactos (sem duplicar grandes blocos) */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onNavigateSection('medicamentos')}
          className="ms-glass-subtle flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2.5 text-center transition-colors hover:bg-surface-container-lowest/85"
        >
          <Pill className="h-4 w-4 text-primary" aria-hidden="true" />
          <span className="text-[11px] font-semibold text-on-surface">
            Medicamentos ({activeMedications.length})
          </span>
        </button>

        <Link
          to="/exames"
          className="ms-glass-subtle flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2.5 text-center transition-colors hover:bg-surface-container-lowest/85"
        >
          <FileText className="h-4 w-4 text-tertiary" aria-hidden="true" />
          <span className="text-[11px] font-semibold text-on-surface">
            Exames ({bundle.exams.length})
          </span>
        </Link>

        <Link
          to="/agenda"
          className="ms-glass-subtle flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2.5 text-center transition-colors hover:bg-surface-container-lowest/85"
        >
          <Calendar className="h-4 w-4 text-secondary" aria-hidden="true" />
          <span className="text-[11px] font-semibold text-on-surface">
            Consultas ({bundle.appointments.length})
          </span>
        </Link>
      </div>

      {bundle.clinicalNotes.length > 0 && (
        <button
          type="button"
          onClick={() => onNavigateSection('observacoes')}
          className="ms-glass-subtle flex min-h-[46px] w-full items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-left text-xs font-semibold text-on-surface hover:bg-surface-container-lowest/85"
        >
          <span className="flex items-center gap-2">
            <UserRound className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>
              Observações clínicas ({bundle.clinicalNotes.length})
            </span>
          </span>
          <ChevronRight
            className="h-4 w-4 text-on-surface-variant"
            aria-hidden="true"
          />
        </button>
      )}
    </div>
  );
}
