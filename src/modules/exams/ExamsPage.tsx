import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import {
  Plus,
  FileText,
  Image,
  Search,
  Edit3,
  Trash2,
  MapPin,
  Stethoscope,
  X,
  Download,
} from 'lucide-react';
import { examsRepository } from './repository';
import {
  EXAM_STATUS_META,
  type ExamAttachment,
  type ExamStatus,
  type ExamWithDetails,
} from './types';
import {
  attachmentStorage,
  formatFileSize,
} from '../../core/storage/attachmentStorage';

function formatIsoDateOnly(iso?: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return format(new Date(iso), 'dd/MM/yyyy');
  return `${d}/${m}/${y}`;
}

export const ExamsPage: React.FC = () => {
  const [exams, setExams] = useState<ExamWithDetails[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | ExamStatus>('todos');
  const [deleteTarget, setDeleteTarget] = useState<ExamWithDetails | null>(null);

  // Estado do visualizador de anexo
  const [previewAttachment, setPreviewAttachment] = useState<{
    attachment: ExamAttachment;
    objectUrl: string;
  } | null>(null);

  const loadExams = async () => {
    const data = await examsRepository.listExams();
    setExams(data);
  };

  useEffect(() => {
    loadExams();
  }, []);

  useEffect(() => {
    return () => {
      if (previewAttachment) {
        URL.revokeObjectURL(previewAttachment.objectUrl);
      }
    };
  }, [previewAttachment]);

  const handleOpenAttachment = async (att: ExamAttachment) => {
    const blob = await attachmentStorage.getFileBlob(att.file_path, att.mime_type);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    setPreviewAttachment({ attachment: att, objectUrl: url });
  };

  const handleClosePreview = () => {
    if (previewAttachment) {
      URL.revokeObjectURL(previewAttachment.objectUrl);
    }
    setPreviewAttachment(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await examsRepository.delete(deleteTarget.id);
    setDeleteTarget(null);
    loadExams();
  };

  const term = searchQuery.trim().toLowerCase();
  const filtered = exams.filter((exam) => {
    if (statusFilter !== 'todos' && exam.status !== statusFilter) return false;
    if (!term) return true;
    return (
      exam.name.toLowerCase().includes(term) ||
      (exam.category ?? '').toLowerCase().includes(term) ||
      (exam.doctor_name ?? '').toLowerCase().includes(term) ||
      (exam.location_name ?? '').toLowerCase().includes(term) ||
      (exam.notes ?? '').toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Exames</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Pedidos, resultados e laudos em PDF ou imagem
          </p>
        </div>
        <Link
          to="/exames/novo"
          className="flex items-center gap-1.5 rounded-2xl bg-petrol-700 px-3.5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-petrol-800 active:scale-95"
        >
          <Plus className="h-4 w-4" /> Novo exame
        </Link>
      </header>

      {/* Busca */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Buscar por exame, categoria, médico ou local..."
          className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
        />
      </div>

      {/* Filtro por Status */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {[
          { key: 'todos', label: 'Todos' },
          { key: 'solicitado', label: 'Solicitados' },
          { key: 'agendado', label: 'Agendados' },
          { key: 'realizado', label: 'Realizados' },
          { key: 'resultado_disponivel', label: 'Com resultado' },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setStatusFilter(tab.key as 'todos' | ExamStatus)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              statusFilter === tab.key
                ? 'bg-petrol-700 text-white'
                : 'bg-white text-slate-600 ring-1 ring-slate-200/70 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Lista de Exames */}
      {filtered.length === 0 ? (
        <div className="rounded-card bg-white p-8 text-center shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <FileText className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-700" />
          <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
            {searchQuery ? 'Nenhum exame encontrado' : 'Nenhum exame cadastrado ainda'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Guarde seus pedidos médicos e laudos para consultar mesmo sem internet.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((exam) => {
            const badge = EXAM_STATUS_META[exam.status];
            return (
              <article
                key={exam.id}
                className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.badgeClass}`}
                      >
                        {badge.label}
                      </span>
                      {exam.category && (
                        <span className="text-[11px] font-medium text-slate-400">
                          {exam.category}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-1.5 text-base font-bold text-slate-900 dark:text-white">
                      {exam.name}
                    </h2>
                  </div>
                </div>

                {/* Datas */}
                <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-500">
                  {exam.requested_at && (
                    <span>Pedido: {formatIsoDateOnly(exam.requested_at)}</span>
                  )}
                  {exam.performed_at && (
                    <span>• Realizado: {formatIsoDateOnly(exam.performed_at)}</span>
                  )}
                </div>

                {/* Médico e Local */}
                <div className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {exam.location_name && (
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-petrol-600" />
                      {exam.location_name}
                    </p>
                  )}
                  {exam.doctor_name && (
                    <p className="flex items-center gap-1.5">
                      <Stethoscope className="h-3.5 w-3.5 shrink-0 text-petrol-600" />
                      {exam.doctor_name}
                    </p>
                  )}
                </div>

                {exam.notes && (
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    {exam.notes}
                  </p>
                )}

                {/* Arquivos Anexados */}
                {exam.attachments.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {exam.attachments.map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => handleOpenAttachment(att)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-petrol-50 hover:text-petrol-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {att.mime_type.startsWith('image/') ? (
                          <Image className="h-3.5 w-3.5 text-petrol-600" />
                        ) : (
                          <FileText className="h-3.5 w-3.5 text-rose-500" />
                        )}
                        <span className="max-w-[160px] truncate">{att.file_name}</span>
                        <span className="text-[10px] text-slate-400">
                          {formatFileSize(att.file_size)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="mt-3 flex justify-end gap-3 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                  <Link
                    to={`/exames/editar/${exam.id}`}
                    aria-label="Editar exame"
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <Edit3 className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(exam)}
                    aria-label="Excluir exame"
                    className="text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal de Visualização de Anexo (Imagem ou PDF) */}
      {previewAttachment && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/85 p-3 backdrop-blur-xs">
          <div className="flex items-center justify-between rounded-2xl bg-slate-900 px-4 py-3 text-white">
            <p className="truncate text-xs font-semibold">
              {previewAttachment.attachment.file_name}
            </p>
            <div className="flex items-center gap-2">
              <a
                href={previewAttachment.objectUrl}
                download={previewAttachment.attachment.file_name}
                className="flex items-center gap-1 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-medium hover:bg-white/25"
              >
                <Download className="h-3.5 w-3.5" /> Baixar
              </a>
              <button
                type="button"
                onClick={handleClosePreview}
                aria-label="Fechar visualização"
                className="rounded-xl bg-white/15 p-1.5 hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-1 items-center justify-center overflow-auto rounded-2xl bg-slate-900/60 p-2">
            {previewAttachment.attachment.mime_type.startsWith('image/') ? (
              <img
                src={previewAttachment.objectUrl}
                alt={previewAttachment.attachment.file_name}
                className="max-h-full max-w-full rounded-xl object-contain"
              />
            ) : (
              <iframe
                src={previewAttachment.objectUrl}
                title={previewAttachment.attachment.file_name}
                className="h-full w-full rounded-xl bg-white"
              />
            )}
          </div>
        </div>
      )}

      {/* Modal de Exclusão */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Excluir exame?
            </h3>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Tem certeza que deseja remover <strong>{deleteTarget.name}</strong> e seus anexos?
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