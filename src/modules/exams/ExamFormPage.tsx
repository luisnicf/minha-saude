import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Paperclip, FileText, Image, Trash2 } from 'lucide-react';
import { examsRepository } from './repository';
import {
  EXAM_CATEGORIES,
  type ExamAttachment,
  type ExamStatus,
} from './types';
import { appointmentsRepository } from '../appointments/repository';
import type {
  AppointmentWithDetails,
  Doctor,
  Location,
} from '../appointments/types';
import { formatFileSize } from '../../core/storage/attachmentStorage';

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB por arquivo

export const ExamFormPage: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState(EXAM_CATEGORIES[0]);
  const [status, setStatus] = useState<ExamStatus>('solicitado');
  const [requestedAt, setRequestedAt] = useState('');
  const [performedAt, setPerformedAt] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [appointmentId, setAppointmentId] = useState('');
  const [notes, setNotes] = useState('');

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [appointments, setAppointments] = useState<AppointmentWithDetails[]>([]);

  const [existingAttachments, setExistingAttachments] = useState<ExamAttachment[]>([]);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      appointmentsRepository.listDoctors(),
      appointmentsRepository.listLocations(),
      appointmentsRepository.listAppointments(),
    ]).then(([docs, locs, apps]) => {
      setDoctors(docs);
      setLocations(locs);
      setAppointments(apps);
    });

    if (!id) return;
    examsRepository.getById(id).then((existing) => {
      if (!existing) return;
      setName(existing.name);
      setCategory(existing.category ?? EXAM_CATEGORIES[0]);
      setStatus(existing.status);
      setRequestedAt(existing.requested_at ?? '');
      setPerformedAt(existing.performed_at ?? '');
      setDoctorId(existing.doctor_id ?? '');
      setLocationId(existing.location_id ?? '');
      setAppointmentId(existing.appointment_id ?? '');
      setNotes(existing.notes ?? '');
      setExistingAttachments(existing.attachments);
    });
  }, [id]);

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    setFileError(null);

    const valid: File[] = [];
    for (const file of selected) {
      if (file.size > MAX_FILE_BYTES) {
        setFileError(`"${file.name}" excede o limite de 15 MB por arquivo.`);
        continue;
      }
      valid.push(file);
    }

    if (valid.length > 0) {
      setPendingFiles((prev) => [...prev, ...valid]);
      if (status === 'solicitado' || status === 'agendado') {
        setStatus('resultado_disponivel');
      }
    }
    e.target.value = '';
  };

  const handleRemovePending = (index: number) => {
    setPendingFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleRemoveExisting = async (att: ExamAttachment) => {
    await examsRepository.removeAttachment(att);
    setExistingAttachments((prev) => prev.filter((item) => item.id !== att.id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSaving(true);
    try {
      const payload = {
        name,
        category,
        requested_at: requestedAt || null,
        performed_at: performedAt || null,
        location_id: locationId || null,
        doctor_id: doctorId || null,
        appointment_id: appointmentId || null,
        status,
        notes,
      };

      if (id) {
        await examsRepository.update(id, payload, pendingFiles);
      } else {
        await examsRepository.create(payload, pendingFiles);
      }
      navigate('/exames');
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
            {id ? 'Editar exame' : 'Novo exame'}
          </h1>
          <p className="text-xs text-slate-500">
            Organize pedidos, datas e resultados em PDF ou foto
          </p>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="space-y-4">
        <section className="space-y-4 rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Nome do exame *
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="Ex: Hemograma completo, Ultrassom abdominal"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Categoria
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              >
                {EXAM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ExamStatus)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="solicitado">Solicitado</option>
                <option value="agendado">Agendado</option>
                <option value="realizado">Realizado</option>
                <option value="resultado_disponivel">Resultado disponível</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Data do pedido
              </label>
              <input
                type="date"
                value={requestedAt}
                onChange={(e) => setRequestedAt(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Data de realização
              </label>
              <input
                type="date"
                value={performedAt}
                onChange={(e) => setPerformedAt(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>
        </section>

        {/* Vínculos opcionais */}
        <section className="space-y-4 rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Laboratório / Clínica (opcional)
            </label>
            <select
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="">Nenhum selecionado</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Médico solicitante
              </label>
              <select
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Opcional</option>
                {doctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Consulta vinculada
              </label>
              <select
                value={appointmentId}
                onChange={(e) => setAppointmentId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Opcional</option>
                {appointments.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Observações / Resumo pessoal
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Protocolo do laboratório, pontos para comentar com o médico..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </section>

        {/* Anexos Offline (PDFs e Fotos) */}
        <section className="space-y-3 rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xs font-semibold uppercase text-slate-500">
                Anexos (PDF ou Imagem)
              </h2>
              <p className="text-[11px] text-slate-400">
                Salvos offline no seu aparelho (máx. 15 MB/arquivo)
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,image/*"
              multiple
              onChange={handleFilesSelected}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-xl bg-petrol-50 px-3 py-2 text-xs font-semibold text-petrol-700 hover:bg-petrol-100 dark:bg-petrol-900/40 dark:text-petrol-100"
            >
              <Paperclip className="h-3.5 w-3.5" /> Anexar
            </button>
          </div>

          {fileError && <p className="text-xs text-rose-500">{fileError}</p>}

          {existingAttachments.length === 0 && pendingFiles.length === 0 ? (
            <p className="rounded-xl bg-slate-50 py-4 text-center text-xs text-slate-400 dark:bg-slate-950">
              Nenhum laudo ou pedido anexado ainda.
            </p>
          ) : (
            <div className="space-y-2">
              {existingAttachments.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-950"
                >
                  <div className="flex items-center gap-2 truncate">
                    {att.mime_type.startsWith('image/') ? (
                      <Image className="h-4 w-4 shrink-0 text-petrol-600" />
                    ) : (
                      <FileText className="h-4 w-4 shrink-0 text-rose-500" />
                    )}
                    <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                      {att.file_name}
                    </span>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      ({formatFileSize(att.file_size)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveExisting(att)}
                    aria-label="Remover anexo"
                    className="ml-2 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}

              {pendingFiles.map((file, idx) => (
                <div
                  key={`${file.name}-${idx}`}
                  className="flex items-center justify-between rounded-xl border border-petrol-700/25 bg-petrol-50/40 px-3 py-2 text-xs dark:bg-petrol-900/20"
                >
                  <div className="flex items-center gap-2 truncate">
                    {file.type.startsWith('image/') ? (
                      <Image className="h-4 w-4 shrink-0 text-petrol-600" />
                    ) : (
                      <FileText className="h-4 w-4 shrink-0 text-rose-500" />
                    )}
                    <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                      {file.name}
                    </span>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      ({formatFileSize(file.size)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemovePending(idx)}
                    aria-label="Remover arquivo pendente"
                    className="ml-2 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-2xl bg-petrol-700 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-petrol-800 active:scale-[0.99] disabled:opacity-50"
        >
          {saving ? 'Salvando...' : id ? 'Atualizar exame' : 'Salvar exame'}
        </button>
      </form>
    </div>
  );
};