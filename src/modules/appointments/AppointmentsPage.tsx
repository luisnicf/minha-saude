import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  CalendarPlus,
  Clock,
  MapPin,
  Stethoscope,
  Trash2,
  Edit3,
  RotateCcw,
  AlertCircle,
  Calendar,
} from 'lucide-react';
import { appointmentsRepository } from './repository';
import type { AppointmentStatus, AppointmentWithDetails } from './types';

const STATUS_BADGES: Record<
  AppointmentStatus,
  { label: string; classes: string }
> = {
  agendada: {
    label: 'Agendada',
    classes: 'bg-petrol-50 text-petrol-700 dark:bg-petrol-900/50 dark:text-petrol-100',
  },
  realizada: {
    label: 'Realizada',
    classes: 'bg-sage-50 text-sage-600 dark:bg-sage-600/20 dark:text-sage-100',
  },
  cancelada: {
    label: 'Cancelada',
    classes: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
  },
  nao_compareceu: {
    label: 'Não compareceu',
    classes: 'bg-amber-50 text-amber-700 dark:bg-amber-900/40 dark:text-amber-200',
  },
};

export const AppointmentsPage: React.FC = () => {
  const [items, setItems] = useState<AppointmentWithDetails[]>([]);
  const [filter, setFilter] = useState<'proximas' | 'historico'>('proximas');
  const [deleteTarget, setDeleteTarget] = useState<AppointmentWithDetails | null>(null);

  const loadAppointments = async () => {
    const data = await appointmentsRepository.listAppointments();
    setItems(data);
  };

  useEffect(() => {
    loadAppointments();
  }, []);

  const now = new Date();
  const filtered = items
    .filter((item) => {
      if (filter === 'proximas') {
        return item.status === 'agendada' && new Date(item.date_time) >= now;
      }
      return item.status !== 'agendada' || new Date(item.date_time) < now;
    })
    .sort((a, b) =>
      filter === 'proximas'
        ? a.date_time.localeCompare(b.date_time)
        : b.date_time.localeCompare(a.date_time)
    );

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await appointmentsRepository.deleteAppointment(deleteTarget.id);
    setDeleteTarget(null);
    loadAppointments();
  };

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Agenda</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Consultas, exames e retornos
          </p>
        </div>
        <Link
          to="/agenda/nova"
          className="flex items-center gap-1.5 rounded-2xl bg-petrol-700 px-3.5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-petrol-800 active:scale-95"
        >
          <CalendarPlus className="h-4 w-4" /> Nova consulta
        </Link>
      </header>

      {/* Abas de filtro */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-900">
        <button
          onClick={() => setFilter('proximas')}
          className={`rounded-xl py-2 text-xs font-semibold transition ${
            filter === 'proximas'
              ? 'bg-white text-petrol-700 shadow-xs dark:bg-slate-800 dark:text-petrol-100'
              : 'text-slate-500'
          }`}
        >
          Próximas
        </button>
        <button
          onClick={() => setFilter('historico')}
          className={`rounded-xl py-2 text-xs font-semibold transition ${
            filter === 'historico'
              ? 'bg-white text-petrol-700 shadow-xs dark:bg-slate-800 dark:text-petrol-100'
              : 'text-slate-500'
          }`}
        >
          Histórico
        </button>
      </div>

      {/* Lista cronológica */}
      {filtered.length === 0 ? (
        <div className="rounded-card bg-white p-8 text-center shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <Calendar className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-700" />
          <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
            {filter === 'proximas'
              ? 'Nenhuma consulta futura agendada'
              : 'Nenhum registro no histórico'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Toque em "Nova consulta" para organizar seus próximos atendimentos.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const badge = STATUS_BADGES[item.status];
            const dateObj = new Date(item.date_time);
            return (
              <article
                key={item.id}
                className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.classes}`}
                    >
                      {badge.label}
                    </span>
                    <h2 className="mt-1.5 text-base font-bold text-slate-900 dark:text-white">
                      {item.title}
                    </h2>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold capitalize text-petrol-700 dark:text-petrol-100">
                      {format(dateObj, "dd 'de' MMM", { locale: ptBR })}
                    </p>
                    <p className="flex items-center justify-end gap-1 text-xs text-slate-500">
                      <Clock className="h-3 w-3" /> {format(dateObj, 'HH:mm')}
                    </p>
                  </div>
                </div>

                {item.parent_title && (
                  <p className="mt-1.5 flex items-center gap-1 text-xs text-slate-500">
                    <RotateCcw className="h-3 w-3 text-petrol-600" /> Retorno de:{' '}
                    <span className="font-medium">{item.parent_title}</span>
                  </p>
                )}

                <div className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {item.doctor_name && (
                    <p className="flex items-center gap-2">
                      <Stethoscope className="h-3.5 w-3.5 shrink-0 text-petrol-600" />
                      <span>
                        {item.doctor_name}
                        {item.doctor_specialty ? ` • ${item.doctor_specialty}` : ''}
                      </span>
                    </p>
                  )}
                  {item.location_name && (
                    <p className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-petrol-600" />
                      <span>
                        {item.location_name}
                        {item.location_address ? ` — ${item.location_address}` : ''}
                      </span>
                    </p>
                  )}
                </div>

                {item.preparation && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50/80 p-2.5 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      <strong>Preparo:</strong> {item.preparation}
                    </span>
                  </div>
                )}

                {/* Ações do cartão */}
                <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                  <Link
                    to={`/agenda/nova?retornoDe=${item.id}`}
                    className="flex items-center gap-1 text-xs font-medium text-petrol-700 dark:text-petrol-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Agendar retorno
                  </Link>

                  <div className="flex items-center gap-3">
                    <Link
                      to={`/agenda/editar/${item.id}`}
                      aria-label="Editar consulta"
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <Edit3 className="h-4 w-4" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      aria-label="Excluir consulta"
                      className="text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal de confirmação de exclusão */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Excluir consulta?
            </h3>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Tem certeza que deseja remover <strong>{deleteTarget.title}</strong>?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};