import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, Clock } from 'lucide-react';
import { medicationsRepository } from './repository';
import {
  MEDICATION_FREQUENCIES,
  MEDICATION_PRESENTATIONS,
  MEDICATION_ROUTES,
} from './types';
import { appointmentsRepository } from '../appointments/repository';
import type { Doctor } from '../appointments/types';

function todayIsoDate(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const MedicationFormPage: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();

  const [name, setName] = useState('');
  const [presentation, setPresentation] = useState('Comprimido');
  const [dosage, setDosage] = useState('');
  const [route, setRoute] = useState('Oral');
  const [frequency, setFrequency] = useState('Diário (1x ao dia)');
  const [schedules, setSchedules] = useState<string[]>(['08:00']);
  const [newTime, setNewTime] = useState('20:00');
  const [startDate, setStartDate] = useState(todayIsoDate);
  const [endDate, setEndDate] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [notes, setNotes] = useState('');
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    appointmentsRepository.listDoctors().then(setDoctors);

    if (!id) return;
    medicationsRepository.getById(id).then((existing) => {
      if (!existing) return;
      setName(existing.name);
      setPresentation(existing.presentation ?? 'Comprimido');
      setDosage(existing.dosage);
      setRoute(existing.route ?? 'Oral');
      setFrequency(existing.frequency);
      setSchedules(existing.schedulesList);
      setStartDate(existing.start_date);
      setEndDate(existing.end_date ?? '');
      setDoctorId(existing.doctor_id ?? '');
      setIsActive(existing.is_active);
      setNotes(existing.notes ?? '');
    });
  }, [id]);

  const handleFrequencyChange = (value: string) => {
    setFrequency(value);
    if (id) return;
    if (value === 'Diário (1x ao dia)') setSchedules(['08:00']);
    else if (value === 'A cada 12 horas (2x ao dia)') setSchedules(['08:00', '20:00']);
    else if (value === 'A cada 8 horas (3x ao dia)') setSchedules(['08:00', '16:00', '23:00']);
    else if (value === 'A cada 6 horas (4x ao dia)')
      setSchedules(['06:00', '12:00', '18:00', '23:59']);
    else if (value === 'Se necessário (SOS)') setSchedules([]);
  };

  const handleAddSchedule = () => {
    if (!newTime || schedules.includes(newTime)) return;
    setSchedules((prev) => [...prev, newTime].sort());
  };

  const handleRemoveSchedule = (timeToRemove: string) => {
    setSchedules((prev) => prev.filter((t) => t !== timeToRemove));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !dosage.trim()) return;

    setSaving(true);
    try {
      const payload = {
        name,
        presentation,
        dosage,
        route,
        frequency,
        schedules,
        start_date: startDate,
        end_date: endDate || null,
        doctor_id: doctorId || null,
        is_active: isActive,
        notes,
      };
      if (id) {
        await medicationsRepository.update(id, payload);
      } else {
        await medicationsRepository.create(payload);
      }
      navigate('/medicamentos');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Voltar"
          className="rounded-full bg-white p-2 text-slate-600 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {id ? 'Editar medicamento' : 'Novo medicamento'}
          </h1>
          <p className="text-xs text-slate-500">
            Configure dosagem e horários para lembretes locais
          </p>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Identificação */}
        <section className="space-y-4 rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Nome do medicamento *
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="Ex: Losartana, Vitamina D, Sertralina"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Apresentação
              </label>
              <select
                value={presentation}
                onChange={(e) => setPresentation(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              >
                {MEDICATION_PRESENTATIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Dosagem / Dose *
              </label>
              <input
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                required
                placeholder="Ex: 50 mg, 1 comp."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Via de uso
              </label>
              <select
                value={route}
                onChange={(e) => setRoute(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              >
                {MEDICATION_ROUTES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Frequência
              </label>
              <select
                value={frequency}
                onChange={(e) => handleFrequencyChange(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              >
                {MEDICATION_FREQUENCIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Horários programados */}
        <section className="space-y-3 rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold uppercase text-slate-500">
              Horários de lembrete
            </label>
            <span className="text-[11px] text-slate-400">
              {schedules.length === 0 ? 'Sem horário fixo' : `${schedules.length} horário(s)`}
            </span>
          </div>

          <div className="flex gap-2">
            <input
              type="time"
              value={newTime}
              onChange={(e) => setNewTime(e.target.value)}
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={handleAddSchedule}
              className="flex items-center gap-1 rounded-xl bg-petrol-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-petrol-800"
            >
              <Plus className="h-4 w-4" /> Adicionar
            </button>
          </div>

          {schedules.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {schedules.map((time) => (
                <span
                  key={time}
                  className="inline-flex items-center gap-1.5 rounded-full bg-petrol-50 px-3 py-1.5 text-xs font-bold text-petrol-800 dark:bg-petrol-900/40 dark:text-petrol-100"
                >
                  <Clock className="h-3.5 w-3.5" />
                  {time}
                  <button
                    type="button"
                    onClick={() => handleRemoveSchedule(time)}
                    aria-label={`Remover horário ${time}`}
                    className="ml-0.5 text-petrol-600 hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </section>

        {/* Período, médico e status */}
        <section className="space-y-4 rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Data de início *
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Término (opcional)
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Médico prescritor (opcional)
            </label>
            <select
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="">Nenhum selecionado</option>
              {doctors.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name} {doc.specialty ? `(${doc.specialty})` : ''}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-3 dark:bg-slate-950">
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Uso ativo
              </p>
              <p className="text-xs text-slate-500">
                Exibir na rotina diária e ativar notificações
              </p>
            </div>
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-5 w-5 accent-petrol-700"
            />
          </label>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Observações de uso
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Tomar após o café da manhã, evitar em jejum..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </section>

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-2xl bg-petrol-700 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-petrol-800 active:scale-[0.99] disabled:opacity-50"
        >
          {saving ? 'Salvando...' : id ? 'Atualizar medicamento' : 'Salvar medicamento'}
        </button>
      </form>
    </div>
  );
};