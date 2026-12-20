import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, isAfter, isBefore, isValid, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Calendar as CalendarIcon,
  Clock,
  Edit3,
  MapPin,
  Plus,
  Repeat,
  Stethoscope,
  Trash2,
} from 'lucide-react';
import { ActiveProfileBadge } from '../../shared/components/ActiveProfileBadge';
import { useCurrentTimestamp } from '../../shared/hooks/useCurrentTimestamp';
import { useProfile } from '../profile/ProfileProvider';
import { appointmentsRepository } from './repository';
import type { AppointmentStatus, AppointmentWithDetails } from './types';

type FilterTab = 'upcoming' | 'past' | 'all';

const STATUS_BADGE: Record<
  AppointmentStatus,
  { label: string; className: string }
> = {
  agendada: {
    label: 'Agendada',
    className:
      'bg-tint-slate text-tertiary border border-tertiary/20',
  },
  realizada: {
    label: 'Realizada',
    className:
      'bg-tint-sage text-success border border-success/20',
  },
  cancelada: {
    label: 'Cancelada',
    className:
      'bg-tint-coral text-coral border border-coral/20',
  },
  nao_compareceu: {
    label: 'Não compareceu',
    className:
      'bg-surface-container-high text-on-surface-variant border border-outline-variant/60',
  },
};

export function AppointmentsPage() {
  const { activeProfileId } = useProfile();
  const { nowMs, refreshNow } = useCurrentTimestamp();
  const [items, setItems] = useState<AppointmentWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterTab>('upcoming');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [deleteTarget, setDeleteTarget] =
    useState<AppointmentWithDetails | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    try {
      const list = await appointmentsRepository.listAppointments(activeProfileId);
      setItems(list);
      refreshNow();
    } catch (error) {
      console.error('Erro ao carregar consultas:', error);
    } finally {
      setLoading(false);
    }
  }, [activeProfileId, refreshNow]);

  useEffect(() => {
    void Promise.resolve().then(() => loadAppointments());
  }, [loadAppointments]);

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await appointmentsRepository.softDeleteAppointment(deleteTarget.id);
      setDeleteTarget(null);
      await loadAppointments();
    } catch (error) {
      console.error('Erro ao excluir consulta:', error);
    } finally {
      setDeleting(false);
    }
  }

  const nowDate = new Date(nowMs);
  const filtered = items
    .filter((item) => {
      const dt = parseISO(item.date_time);
      if (!isValid(dt)) return filter === 'all';
      if (filter === 'upcoming') {
        return isAfter(dt, nowDate) || format(dt, 'yyyy-MM-dd') === format(nowDate, 'yyyy-MM-dd');
      }
      if (filter === 'past') {
        return isBefore(dt, nowDate) && format(dt, 'yyyy-MM-dd') !== format(nowDate, 'yyyy-MM-dd');
      }
      return true;
    })
    .filter((item) =>
      statusFilter === 'all' ? true : item.status === statusFilter
    )
    .sort((a, b) => {
      const timeA = new Date(a.date_time).getTime();
      const timeB = new Date(b.date_time).getTime();
      return filter === 'upcoming' ? timeA - timeB : timeB - timeA;
    });

  return (
    <div className="space-y-5 px-5 pt-4 pb-24">
      <header className="flex items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-tertiary">
              Agenda e consultas
            </p>
            <ActiveProfileBadge />
          </div>
          <h1 className="font-display text-2xl text-on-surface">
            Consultas
          </h1>
        </div>

        <Link
          to="/agenda/novo"
          className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-primary-container"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Nova consulta</span>
        </Link>
      </header>

      <div
        role="tablist"
        aria-label="Filtrar consultas por período"
        className="flex gap-2 overflow-x-auto pb-1"
      >
        {(
          [
            { id: 'upcoming', label: 'Próximas' },
            { id: 'past', label: 'Anteriores' },
            { id: 'all', label: 'Todas' },
          ] as const
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab.id)}
              className={`min-h-[44px] rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                active
                  ? 'bg-tertiary text-tertiary-foreground'
                  : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <label
            htmlFor="appointment-status-filter"
            className="text-xs font-medium text-on-surface-variant"
          >
            Status:
          </label>
          <select
            id="appointment-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[44px] rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 py-1.5 text-xs font-semibold text-on-surface"
          >
            <option value="all">Todos os status</option>
            <option value="agendada">Agendada</option>
            <option value="realizada">Realizada</option>
            <option value="cancelada">Cancelada</option>
            <option value="nao_compareceu">Não compareceu</option>
          </select>
        </div>

        <Link
          to="/cadastros"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-surface-container-low px-3.5 py-1.5 text-xs font-semibold text-tertiary shadow-soft hover:bg-surface-container"
        >
          <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Profissionais e locais</span>
        </Link>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-28 animate-pulse rounded-xl bg-surface-container-low"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <section className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-tint-slate text-tertiary">
            <CalendarIcon className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="font-display text-lg text-on-surface">
            Nenhuma consulta por aqui
          </h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            Cadastre seus retornos, exames ou consultas para manter lembretes organizados.
          </p>
          <Link
            to="/agenda/novo"
            className="mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Agendar consulta</span>
          </Link>
        </section>
      ) : (
        <ul className="space-y-3">
          {filtered.map((item) => {
            const dt = parseISO(item.date_time);
            const badge = STATUS_BADGE[item.status] ?? STATUS_BADGE.agendada;

            return (
              <li
                key={item.id}
                className="rounded-xl bg-surface-container-low p-4 shadow-soft"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>

                      {item.parent_title && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-surface-container px-2.5 py-0.5 text-xs font-medium text-on-surface-variant">
                          <Repeat className="h-3 w-3" aria-hidden="true" />
                          Retorno de {item.parent_title}
                        </span>
                      )}
                    </div>

                    <h2 className="mt-1.5 text-base font-semibold text-on-surface">
                      {item.title}
                    </h2>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <Link
                      to={`/agenda/${item.id}/editar`}
                      aria-label={`Editar consulta ${item.title}`}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                    >
                      <Edit3 className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      aria-label={`Excluir consulta ${item.title}`}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-tint-coral hover:text-coral"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-on-surface-variant">
                  <span className="inline-flex items-center gap-1.5 font-tabular">
                    <CalendarIcon className="h-3.5 w-3.5 text-tertiary" aria-hidden="true" />
                    {format(dt, "dd/MM/yyyy", { locale: ptBR })}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-tabular">
                    <Clock className="h-3.5 w-3.5 text-tertiary" aria-hidden="true" />
                    {format(dt, "HH:mm", { locale: ptBR })}
                  </span>
                  {item.reminder_minutes !== null &&
                    item.reminder_minutes !== undefined && (
                      <span className="inline-flex items-center gap-1 font-tabular text-tertiary">
                        Lembrete: {item.reminder_minutes} min antes
                      </span>
                    )}
                </div>

                {(item.doctor_name || item.location_name) && (
                  <div className="mt-2.5 space-y-1 border-t border-outline-variant/40 pt-2.5 text-xs text-on-surface-variant">
                    {item.doctor_name && (
                      <p className="flex items-center gap-1.5">
                        <Stethoscope className="h-3.5 w-3.5 shrink-0 text-tertiary" aria-hidden="true" />
                        <span>
                          {item.doctor_name}
                          {item.doctor_specialty ? ` • ${item.doctor_specialty}` : ''}
                        </span>
                      </p>
                    )}
                    {item.location_name && (
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-tertiary" aria-hidden="true" />
                        <span>
                          {item.location_name}
                          {item.location_address ? ` — ${item.location_address}` : ''}
                        </span>
                      </p>
                    )}
                  </div>
                )}

                {item.preparation && (
                  <p className="mt-2 rounded-lg bg-surface-container px-3 py-2 text-xs text-on-surface-variant">
                    <span className="font-semibold text-on-surface">Preparo: </span>
                    {item.preparation}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-appointment-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-5"
        >
          <div className="w-full max-w-sm rounded-xl bg-surface-container-lowest p-5 shadow-soft-elevated">
            <h2
              id="delete-appointment-title"
              className="font-display text-lg text-on-surface"
            >
              Remover consulta?
            </h2>
            <p className="mt-1.5 text-sm text-on-surface-variant">
              A consulta &ldquo;{deleteTarget.title}&rdquo; será removida da sua agenda ativa e o lembrete local será cancelado.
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