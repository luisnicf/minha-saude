import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, UserPlus, MapPinPlus, Check, RotateCcw } from 'lucide-react';
import { appointmentsRepository } from './repository';
import type { Doctor, Location, LocationType } from './types';

const appointmentSchema = z.object({
  title: z.string().min(2, 'Informe o nome do compromisso'),
  doctor_id: z.string().optional(),
  location_id: z.string().optional(),
  date_time: z.string().min(1, 'Informe a data e o horário'),
  reason: z.string().optional(),
  preparation: z.string().optional(),
  notes: z.string().optional(),
  status: z.enum(['agendada', 'realizada', 'cancelada', 'nao_compareceu']),
  reminder_minutes: z.string().optional(),
});

type AppointmentFormValues = z.infer<typeof appointmentSchema>;

function toLocalInputDateTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export const AppointmentFormPage: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const parentId = searchParams.get('retornoDe');

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [parentTitle, setParentTitle] = useState<string | null>(null);

  // Sub-formulário rápido de médico
  const [showNewDoctor, setShowNewDoctor] = useState(false);
  const [docName, setDocName] = useState('');
  const [docSpecialty, setDocSpecialty] = useState('');
  const [docPhone, setDocPhone] = useState('');

  // Sub-formulário rápido de local
  const [showNewLocation, setShowNewLocation] = useState(false);
  const [locName, setLocName] = useState('');
  const [locType, setLocType] = useState<LocationType>('clinica');
  const [locAddress, setLocAddress] = useState('');
  const [locPhone, setLocPhone] = useState('');

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AppointmentFormValues>({
    resolver: zodResolver(appointmentSchema),
    defaultValues: {
      title: '',
      doctor_id: '',
      location_id: '',
      date_time: '',
      reason: '',
      preparation: '',
      notes: '',
      status: 'agendada',
      reminder_minutes: '60',
    },
  });

  useEffect(() => {
    async function loadData() {
      const [docsList, locsList] = await Promise.all([
        appointmentsRepository.listDoctors(),
        appointmentsRepository.listLocations(),
      ]);
      setDoctors(docsList);
      setLocations(locsList);

      if (id) {
        const existing = await appointmentsRepository.getAppointmentById(id);
        if (existing) {
          reset({
            title: existing.title,
            doctor_id: existing.doctor_id ?? '',
            location_id: existing.location_id ?? '',
            date_time: toLocalInputDateTime(existing.date_time),
            reason: existing.reason ?? '',
            preparation: existing.preparation ?? '',
            notes: existing.notes ?? '',
            status: existing.status,
            reminder_minutes:
              existing.reminder_minutes !== null && existing.reminder_minutes !== undefined
                ? String(existing.reminder_minutes)
                : '',
          });
          if (existing.parent_title) setParentTitle(existing.parent_title);
        }
      } else if (parentId) {
        const parent = await appointmentsRepository.getAppointmentById(parentId);
        if (parent) {
          setParentTitle(parent.title);
          reset({
            title: `Retorno - ${parent.title}`,
            doctor_id: parent.doctor_id ?? '',
            location_id: parent.location_id ?? '',
            date_time: '',
            reason: 'Retorno de consulta',
            preparation: '',
            notes: '',
            status: 'agendada',
            reminder_minutes: '60',
          });
        }
      }
    }

    loadData();
  }, [id, parentId, reset]);

  const handleSaveDoctor = async () => {
    if (!docName.trim()) return;
    const created = await appointmentsRepository.createDoctor({
      name: docName,
      specialty: docSpecialty,
      phone: docPhone,
    });
    setDoctors((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
    setValue('doctor_id', created.id);
    setDocName('');
    setDocSpecialty('');
    setDocPhone('');
    setShowNewDoctor(false);
  };

  const handleSaveLocation = async () => {
    if (!locName.trim()) return;
    const created = await appointmentsRepository.createLocation({
      name: locName,
      type: locType,
      address: locAddress,
      phone: locPhone,
    });
    setLocations((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
    setValue('location_id', created.id);
    setLocName('');
    setLocAddress('');
    setLocPhone('');
    setShowNewLocation(false);
  };

  const onSubmit = async (values: AppointmentFormValues) => {
    const isoDate = new Date(values.date_time).toISOString();
    const reminder = values.reminder_minutes ? Number(values.reminder_minutes) : null;

    if (id) {
      await appointmentsRepository.updateAppointment(id, {
        title: values.title,
        doctor_id: values.doctor_id || null,
        location_id: values.location_id || null,
        date_time: isoDate,
        reason: values.reason,
        preparation: values.preparation,
        notes: values.notes,
        status: values.status,
        reminder_minutes: reminder,
      });
    } else {
      await appointmentsRepository.createAppointment({
        title: values.title,
        doctor_id: values.doctor_id || null,
        location_id: values.location_id || null,
        date_time: isoDate,
        reason: values.reason,
        preparation: values.preparation,
        notes: values.notes,
        status: values.status,
        parent_appointment_id: parentId || null,
        reminder_minutes: reminder,
      });
    }

    navigate('/agenda');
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
            {id ? 'Editar consulta' : parentId ? 'Agendar retorno' : 'Nova consulta'}
          </h1>
          {parentTitle && (
            <p className="flex items-center gap-1 text-xs text-petrol-700 dark:text-petrol-100">
              <RotateCcw className="h-3 w-3" /> Vinculado a: {parentTitle}
            </p>
          )}
        </div>
      </header>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-4 rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          {/* Nome do compromisso */}
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Nome do compromisso *
            </label>
            <input
              {...register('title')}
              placeholder="Ex: Consulta Cardiologia, Exame de Sangue"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
            {errors.title && (
              <p className="mt-1 text-xs text-rose-500">{errors.title.message}</p>
            )}
          </div>

          {/* Data e Hora */}
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Data e horário *
            </label>
            <input
              type="datetime-local"
              {...register('date_time')}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
            {errors.date_time && (
              <p className="mt-1 text-xs text-rose-500">{errors.date_time.message}</p>
            )}
          </div>

          {/* Médico */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-semibold uppercase text-slate-500">
                Médico / Profissional
              </label>
              <button
                type="button"
                onClick={() => setShowNewDoctor((v) => !v)}
                className="flex items-center gap-1 text-xs font-medium text-petrol-700 dark:text-petrol-100"
              >
                <UserPlus className="h-3.5 w-3.5" /> Novo médico
              </button>
            </div>
            <select
              {...register('doctor_id')}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="">Selecione (opcional)</option>
              {doctors.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name} {doc.specialty ? `(${doc.specialty})` : ''}
                </option>
              ))}
            </select>

            {showNewDoctor && (
              <div className="mt-2.5 space-y-2 rounded-2xl border border-petrol-700/30 bg-petrol-50/40 p-3 dark:bg-petrol-900/20">
                <p className="text-xs font-semibold text-petrol-800 dark:text-petrol-100">
                  Cadastrar novo profissional
                </p>
                <input
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  placeholder="Nome do médico *"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-950"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={docSpecialty}
                    onChange={(e) => setDocSpecialty(e.target.value)}
                    placeholder="Especialidade"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-950"
                  />
                  <input
                    value={docPhone}
                    onChange={(e) => setDocPhone(e.target.value)}
                    placeholder="Telefone"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-950"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSaveDoctor}
                  className="flex items-center gap-1.5 rounded-xl bg-petrol-700 px-3 py-1.5 text-xs font-medium text-white"
                >
                  <Check className="h-3.5 w-3.5" /> Salvar médico
                </button>
              </div>
            )}
          </div>

          {/* Estabelecimento */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-semibold uppercase text-slate-500">
                Clínica, hospital ou laboratório
              </label>
              <button
                type="button"
                onClick={() => setShowNewLocation((v) => !v)}
                className="flex items-center gap-1 text-xs font-medium text-petrol-700 dark:text-petrol-100"
              >
                <MapPinPlus className="h-3.5 w-3.5" /> Novo local
              </button>
            </div>
            <select
              {...register('location_id')}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="">Selecione (opcional)</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>

            {showNewLocation && (
              <div className="mt-2.5 space-y-2 rounded-2xl border border-petrol-700/30 bg-petrol-50/40 p-3 dark:bg-petrol-900/20">
                <p className="text-xs font-semibold text-petrol-800 dark:text-petrol-100">
                  Cadastrar novo estabelecimento
                </p>
                <input
                  value={locName}
                  onChange={(e) => setLocName(e.target.value)}
                  placeholder="Nome do local *"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-950"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={locType}
                    onChange={(e) => setLocType(e.target.value as LocationType)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-950"
                  >
                    <option value="clinica">Clínica</option>
                    <option value="hospital">Hospital</option>
                    <option value="laboratorio">Laboratório</option>
                    <option value="consultorio">Consultório</option>
                  </select>
                  <input
                    value={locPhone}
                    onChange={(e) => setLocPhone(e.target.value)}
                    placeholder="Telefone"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-950"
                  />
                </div>
                <input
                  value={locAddress}
                  onChange={(e) => setLocAddress(e.target.value)}
                  placeholder="Endereço completo"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-950"
                />
                <button
                  type="button"
                  onClick={handleSaveLocation}
                  className="flex items-center gap-1.5 rounded-xl bg-petrol-700 px-3 py-1.5 text-xs font-medium text-white"
                >
                  <Check className="h-3.5 w-3.5" /> Salvar local
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Detalhes adicionais */}
        <div className="space-y-4 rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Motivo da consulta
            </label>
            <input
              {...register('reason')}
              placeholder="Ex: Avaliação de rotina, mostrar exames"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Preparação necessária
            </label>
            <input
              {...register('preparation')}
              placeholder="Ex: Jejum de 8h, levar exames anteriores"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Lembrete
              </label>
              <select
                {...register('reminder_minutes')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Sem lembrete</option>
                <option value="15">15 min antes</option>
                <option value="30">30 min antes</option>
                <option value="60">1 hora antes</option>
                <option value="120">2 horas antes</option>
                <option value="1440">1 dia antes</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Status
              </label>
              <select
                {...register('status')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="agendada">Agendada</option>
                <option value="realizada">Realizada</option>
                <option value="cancelada">Cancelada</option>
                <option value="nao_compareceu">Não compareceu</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Observações
            </label>
            <textarea
              rows={3}
              {...register('notes')}
              placeholder="Anotações livres sobre este compromisso..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-2xl bg-petrol-700 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-petrol-800 active:scale-[0.99] disabled:opacity-50"
        >
          {isSubmitting ? 'Salvando...' : id ? 'Atualizar consulta' : 'Salvar consulta'}
        </button>
      </form>
    </div>
  );
};