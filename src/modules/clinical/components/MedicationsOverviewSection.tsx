import { Link } from 'react-router-dom';
import { format, isValid, parseISO } from 'date-fns';
import { Edit3, ExternalLink, Pill, Plus } from 'lucide-react';
import { useCurrentTimestamp } from '../../../shared/hooks/useCurrentTimestamp';
import {
  classifyMedicationClinicalGroup,
  getLocalTodayIsoDate,
  type Medication,
} from '../../medications/types';
import type { ClinicalRecordBundle } from '../types';

function formatSafeDate(iso?: string | null): string {
  if (!iso) return 'Não informada';
  const parsed = parseISO(iso);
  return isValid(parsed) ? format(parsed, 'dd/MM/yyyy') : iso;
}

interface Props {
  bundle: ClinicalRecordBundle;
}

export function MedicationsOverviewSection({ bundle }: Props) {
  const { nowMs } = useCurrentTimestamp();
  const todayStr = getLocalTodayIsoDate(nowMs);

  const inUse: Medication[] = [];
  const paused: Medication[] = [];
  const ended: Medication[] = [];

  for (const med of bundle.medications) {
    const group = classifyMedicationClinicalGroup(med, todayStr);
    if (group === 'em_uso') {
      inUse.push(med);
    } else if (group === 'encerrado') {
      ended.push(med);
    } else {
      paused.push(med);
    }
  }

  function renderMedicationCard(med: Medication, badge: { label: string; cls: string }) {
    return (
      <li
        key={med.id}
        className="rounded-xl bg-surface-container-low p-4 shadow-soft"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}
              >
                {badge.label}
              </span>
              <span className="text-xs text-on-surface-variant">
                {med.frequency}
              </span>
            </div>

            <h4 className="mt-1.5 text-sm font-semibold text-on-surface">
              {med.name}{' '}
              <span className="font-normal text-on-surface-variant">
                • {med.dosage}
              </span>
            </h4>

            <p className="mt-1 text-xs text-on-surface-variant font-tabular">
              Início: {formatSafeDate(med.start_date)}
              {med.end_date
                ? ` • Término: ${formatSafeDate(med.end_date)}`
                : ' • Uso contínuo'}
            </p>

            {med.schedulesList.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {med.schedulesList.map((t) => (
                  <span
                    key={t}
                    className="rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] font-semibold text-on-surface font-tabular"
                  >
                    {t}
                  </span>
                ))}
              </div>
            )}

            {med.notes && (
              <p className="mt-2 text-xs text-on-surface-variant">
                Obs.: {med.notes}
              </p>
            )}
          </div>

          <Link
            to={`/medicamentos/${med.id}/editar`}
            aria-label={`Editar medicamento ${med.name}`}
            className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
          >
            <Edit3 className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </li>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-tint-sage text-primary">
            <Pill className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-on-surface">
              Histórico de medicamentos
            </h2>
            <p className="text-xs text-on-surface-variant">
              Visão clínica consolidada diretamente do módulo de Medicamentos.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/medicamentos"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-surface-container-low px-3.5 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Abrir módulo</span>
          </Link>
          <Link
            to="/medicamentos/novo"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Novo medicamento</span>
          </Link>
        </div>
      </div>

      {bundle.medications.length === 0 ? (
        <div className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
          <p className="text-sm font-semibold text-on-surface">
            Nenhum medicamento cadastrado para este perfil
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">
            Os medicamentos adicionados na rotina aparecem automaticamente aqui
            e no Resumo Clínico em PDF.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-primary">
              Em uso atual ({inUse.length})
            </h3>
            {inUse.length === 0 ? (
              <p className="rounded-xl bg-surface-container-low p-4 text-xs text-on-surface-variant">
                Nenhum medicamento ativo em uso no momento.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {inUse.map((med) =>
                  renderMedicationCard(med, {
                    label: 'Em uso',
                    cls: 'bg-tint-sage text-primary',
                  })
                )}
              </ul>
            )}
          </section>

          {paused.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-secondary">
                Suspensos / Pausados ({paused.length})
              </h3>
              <ul className="space-y-2.5">
                {paused.map((med) =>
                  renderMedicationCard(med, {
                    label: 'Suspenso',
                    cls: 'bg-tint-lavender text-secondary',
                  })
                )}
              </ul>
            </section>
          )}

          {ended.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                Anteriores / Tratamento encerrado ({ended.length})
              </h3>
              <ul className="space-y-2.5">
                {ended.map((med) =>
                  renderMedicationCard(med, {
                    label: 'Anterior',
                    cls: 'bg-surface-container-high text-on-surface-variant',
                  })
                )}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
