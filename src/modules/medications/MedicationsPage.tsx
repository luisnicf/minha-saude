import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Plus,
  Pill,
  Check,
  Clock,
  XCircle,
  Edit3,
  Trash2,
  Power,
  Info,
  Stethoscope,
} from 'lucide-react';
import { medicationsRepository } from './repository';
import type {
  Medication,
  MedicationLog,
  MedicationLogStatus,
  TodayDoseItem,
} from './types';

const LOG_STATUS_META: Record<
  MedicationLogStatus,
  { label: string; badgeClass: string }
> = {
  tomado: {
    label: 'Tomado',
    badgeClass: 'bg-sage-50 text-sage-600 dark:bg-sage-600/20 dark:text-sage-100',
  },
  adiado: {
    label: 'Adiado (15m)',
    badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-200',
  },
  ignorado: {
    label: 'Ignorado',
    badgeClass: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
  },
};

export const MedicationsPage: React.FC = () => {
  const [tab, setTab] = useState<'hoje' | 'lista' | 'historico'>('hoje');
  const [todayDoses, setTodayDoses] = useState<TodayDoseItem[]>([]);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [logs, setLogs] = useState<MedicationLog[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<Medication | null>(null);

  const loadAll = async () => {
    const [dosesData, medsData, logsData] = await Promise.all([
      medicationsRepository.getTodayDoses(),
      medicationsRepository.listMedications(),
      medicationsRepository.listLogs(60),
    ]);
    setTodayDoses(dosesData);
    setMedications(medsData);
    setLogs(logsData);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleDoseAction = async (
    dose: TodayDoseItem,
    status: MedicationLogStatus
  ) => {
    await medicationsRepository.logDose({
      medication: dose.medication,
      scheduled_for: dose.scheduledForIso,
      status,
    });
    loadAll();
  };

  const handleToggleActive = async (med: Medication) => {
    await medicationsRepository.toggleActive(med.id, !med.is_active);
    loadAll();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await medicationsRepository.delete(deleteTarget.id);
    setDeleteTarget(null);
    loadAll();
  };

  const takenCount = todayDoses.filter((d) => d.log?.status === 'tomado').length;

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Medicamentos
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Horários, doses e histórico de uso
          </p>
        </div>
        <Link
          to="/medicamentos/novo"
          className="flex items-center gap-1.5 rounded-2xl bg-petrol-700 px-3.5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-petrol-800 active:scale-95"
        >
          <Plus className="h-4 w-4" /> Adicionar
        </Link>
      </header>

      {/* Abas */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-900">
        {[
          { key: 'hoje', label: `Hoje (${takenCount}/${todayDoses.length})` },
          { key: 'lista', label: `Cadastrados (${medications.length})` },
          { key: 'historico', label: 'Histórico' },
        ].map((item) => (
          <button
            key={item.key}
            onClick={() => setTab(item.key as 'hoje' | 'lista' | 'historico')}
            className={`rounded-xl py-2 text-xs font-semibold transition ${
              tab === item.key
                ? 'bg-white text-petrol-700 shadow-xs dark:bg-slate-800 dark:text-petrol-100'
                : 'text-slate-500'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* ABA 1: DOSES DE HOJE */}
      {tab === 'hoje' && (
        <>
          {todayDoses.length === 0 ? (
            <div className="rounded-card bg-white p-8 text-center shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
              <Pill className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-700" />
              <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                Nenhuma dose programada para hoje
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Cadastre seus medicamentos e horários para acompanhar cada tomada.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {todayDoses.map((dose) => {
                const status = dose.log?.status;
                const badge = status ? LOG_STATUS_META[status] : null;

                return (
                  <article
                    key={dose.slotKey}
                    className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg bg-petrol-50 px-2.5 py-0.5 text-xs font-bold text-petrol-700 dark:bg-petrol-900/50 dark:text-petrol-100">
                            {dose.time}
                          </span>
                          {badge && (
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.badgeClass}`}
                            >
                              {badge.label}
                            </span>
                          )}
                        </div>
                        <h2 className="mt-1.5 text-base font-bold text-slate-900 dark:text-white">
                          {dose.medication.name}
                        </h2>
                        <p className="text-xs text-slate-500">
                          {dose.medication.dosage}
                          {dose.medication.presentation
                            ? ` • ${dose.medication.presentation}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    {dose.medication.notes && (
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        {dose.medication.notes}
                      </p>
                    )}

                    {/* Botões rápidos de ação */}
                    <div className="mt-3.5 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => handleDoseAction(dose, 'tomado')}
                        className={`flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold transition ${
                          status === 'tomado'
                            ? 'bg-sage-600 text-white'
                            : 'bg-sage-50 text-sage-600 hover:bg-sage-100 dark:bg-sage-600/20 dark:text-sage-100'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" /> Tomar
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDoseAction(dose, 'adiado')}
                        className={`flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold transition ${
                          status === 'adiado'
                            ? 'bg-amber-500 text-white'
                            : 'bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-200'
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" /> Adiar 15m
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDoseAction(dose, 'ignorado')}
                        className={`flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold transition ${
                          status === 'ignorado'
                            ? 'bg-slate-600 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        <XCircle className="h-3.5 w-3.5" /> Ignorar
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ABA 2: LISTA DE MEDICAMENTOS CADASTRADOS */}
      {tab === 'lista' && (
        <>
          {medications.length === 0 ? (
            <div className="rounded-card bg-white p-8 text-center shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
              <Pill className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-700" />
              <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                Nenhum medicamento cadastrado
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Toque em "Adicionar" para registrar seu primeiro medicamento.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {medications.map((med) => (
                <article
                  key={med.id}
                  className={`rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800 ${
                    !med.is_active ? 'opacity-70' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          med.is_active
                            ? 'bg-sage-50 text-sage-600 dark:bg-sage-600/20 dark:text-sage-100'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {med.is_active ? 'Ativo' : 'Pausado / Finalizado'}
                      </span>
                      <h2 className="mt-1.5 text-base font-bold text-slate-900 dark:text-white">
                        {med.name}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {med.dosage}
                        {med.presentation ? ` • ${med.presentation}` : ''}
                        {med.route ? ` • ${med.route}` : ''}
                      </p>
                    </div>
                  </div>

                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                    <strong>Frequência:</strong> {med.frequency}
                  </p>

                  {med.schedulesList.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {med.schedulesList.map((time) => (
                        <span
                          key={time}
                          className="rounded-lg bg-petrol-50 px-2.5 py-1 text-xs font-semibold text-petrol-700 dark:bg-petrol-900/40 dark:text-petrol-100"
                        >
                          {time}
                        </span>
                      ))}
                    </div>
                  )}

                  {med.doctor_name && (
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                      <Stethoscope className="h-3.5 w-3.5 text-petrol-600" />
                      Prescrito por: {med.doctor_name}
                    </p>
                  )}

                  <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(med)}
                      className="flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-petrol-700 dark:text-slate-300"
                    >
                      <Power className="h-3.5 w-3.5" />
                      {med.is_active ? 'Pausar uso' : 'Reativar'}
                    </button>

                    <div className="flex items-center gap-3">
                      <Link
                        to={`/medicamentos/editar/${med.id}`}
                        aria-label="Editar medicamento"
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <Edit3 className="h-4 w-4" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(med)}
                        aria-label="Excluir medicamento"
                        className="text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {/* ABA 3: HISTÓRICO DE TOMADAS */}
      {tab === 'historico' && (
        <>
          {logs.length === 0 ? (
            <div className="rounded-card bg-white p-8 text-center shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
              <Clock className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-700" />
              <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                Nenhum registro de dose ainda
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Ao marcar uma dose como tomada, adiada ou ignorada, ela ficará registrada aqui.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {logs.map((log) => {
                const meta = LOG_STATUS_META[log.status];
                const displayDate = new Date(log.taken_at || log.scheduled_for);
                return (
                  <div
                    key={log.id}
                    className="flex items-center justify-between rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {log.medication_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {log.medication_dosage} •{' '}
                        {format(displayDate, "dd/MM 'às' HH:mm", { locale: ptBR })}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Nota informativa */}
      <p className="flex items-start gap-2 rounded-2xl bg-slate-100/80 p-3 text-[11px] text-slate-500 dark:bg-slate-900/70 dark:text-slate-400">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-petrol-700" />
        <span>
          Siga sempre a prescrição do seu médico ou farmacêutico. Não altere doses por conta
          própria.
        </span>
      </p>

      {/* Modal de exclusão */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Excluir medicamento?
            </h3>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Tem certeza que deseja remover <strong>{deleteTarget.name}</strong> e cancelar seus
              lembretes?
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