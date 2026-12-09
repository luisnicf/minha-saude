import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Edit3,
  Eye,
  FileText,
  Paperclip,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { attachmentStorage, formatFileSize } from '../../core/storage/attachmentStorage';
import { examsRepository } from './repository';
import {
  EXAM_CATEGORIES,
  EXAM_STATUS_META,
  type ExamAttachment,
  type ExamWithDetails,
} from './types';

export function ExamsPage() {
  const [exams, setExams] = useState<ExamWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [deleteTarget, setDeleteTarget] = useState<ExamWithDetails | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [previewAttachment, setPreviewAttachment] =
    useState<ExamAttachment | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const loadExams = useCallback(async () => {
    setLoading(true);
    try {
      const list = await examsRepository.listExams();
      setExams(list);
    } catch (error) {
      console.error('Erro ao carregar exames:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadExams();
  }, [loadExams]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  async function handleOpenPreview(att: ExamAttachment) {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setPreviewAttachment(att);
    const blob = await attachmentStorage.getFileBlob(att.file_path, att.mime_type);
    if (blob) {
      setPreviewUrl(URL.createObjectURL(blob));
    }
  }

  function handleClosePreview() {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setPreviewAttachment(null);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await examsRepository.delete(deleteTarget.id);
      setDeleteTarget(null);
      await loadExams();
    } catch (error) {
      console.error('Erro ao remover exame:', error);
    } finally {
      setDeleting(false);
    }
  }

  const filteredExams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exams.filter((exam) => {
      if (categoryFilter !== 'all' && exam.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        exam.name.toLowerCase().includes(q) ||
        (exam.category ?? '').toLowerCase().includes(q) ||
        (exam.location_name ?? '').toLowerCase().includes(q) ||
        (exam.doctor_name ?? '').toLowerCase().includes(q)
      );
    });
  }, [exams, search, categoryFilter]);

  return (
    <div className="space-y-5 px-5 pt-4 pb-24">
      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-tertiary">
            Registros e anexos
          </p>
          <h1 className="font-display text-2xl text-on-surface">
            Exames
          </h1>
        </div>

        <Link
          to="/exames/novo"
          className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-primary-container"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Adicionar exame</span>
        </Link>
      </header>

      {/* Busca e filtro */}
      <section className="space-y-3 rounded-xl bg-surface-container-low p-4 shadow-soft">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar exame, profissional ou local..."
            aria-label="Buscar exames"
            className="min-h-[48px] w-full rounded-full border border-outline-variant bg-surface-container-lowest pl-10 pr-4 text-sm text-on-surface placeholder:text-on-surface-variant"
          />
        </div>

        <div>
          <label htmlFor="exam-category-filter" className="sr-only">
            Filtrar por categoria
          </label>
          <select
            id="exam-category-filter"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[44px] w-full rounded-full border border-outline-variant bg-surface-container-lowest px-4 py-2 text-xs font-semibold text-on-surface"
          >
            <option value="all">Todas as categorias</option>
            {EXAM_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </section>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-28 animate-pulse rounded-xl bg-surface-container-low"
            />
          ))}
        </div>
      ) : filteredExams.length === 0 ? (
        <section className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-tint-slate text-tertiary">
            <FileText className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="font-display text-lg text-on-surface">
            Nenhum exame encontrado
          </h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            Guarde seus exames e anexos em PDF ou imagem para ter tudo à mão.
          </p>
          <Link
            to="/exames/novo"
            className="mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Adicionar exame</span>
          </Link>
        </section>
      ) : (
        <ul className="space-y-3">
          {filteredExams.map((exam) => {
            const statusMeta = EXAM_STATUS_META[exam.status];
            const dateStr = exam.performed_at || exam.requested_at || exam.created_at;

            return (
              <li
                key={exam.id}
                className="rounded-xl bg-surface-container-low p-4 shadow-soft"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-tint-slate px-2.5 py-0.5 text-xs font-semibold text-tertiary">
                        {statusMeta?.label ?? exam.status}
                      </span>
                      {exam.category && (
                        <span className="text-xs text-on-surface-variant">
                          {exam.category}
                        </span>
                      )}
                    </div>

                    <h2 className="mt-1.5 text-base font-semibold text-on-surface">
                      {exam.name}
                    </h2>
                    <p className="text-xs text-on-surface-variant font-tabular">
                      {format(parseISO(dateStr), 'dd/MM/yyyy', { locale: ptBR })}
                      {exam.location_name ? ` • ${exam.location_name}` : ''}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <Link
                      to={`/exames/${exam.id}/editar`}
                      aria-label={`Editar exame ${exam.name}`}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                    >
                      <Edit3 className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(exam)}
                      aria-label={`Excluir exame ${exam.name}`}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-tint-coral hover:text-coral"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {exam.attachments.length > 0 && (
                  <div className="mt-3 space-y-1.5 border-t border-outline-variant/40 pt-3">
                    {exam.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-surface-container px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <Paperclip className="h-3.5 w-3.5 shrink-0 text-tertiary" aria-hidden="true" />
                          <span className="truncate font-medium text-on-surface">
                            {att.file_name}
                          </span>
                          <span className="shrink-0 text-[11px] text-on-surface-variant font-tabular">
                            {formatFileSize(att.file_size)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleOpenPreview(att)}
                          className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full bg-surface-container-lowest px-3 py-1 text-xs font-semibold text-tertiary"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Abrir</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Modal de visualização de anexo */}
      {previewAttachment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewAttachment.file_name}
          className="fixed inset-0 z-50 flex flex-col bg-on-surface/70 p-4"
        >
          <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col overflow-hidden rounded-xl bg-surface-container-lowest shadow-soft-elevated">
            <div className="flex items-center justify-between gap-2 border-b border-outline-variant/40 px-4 py-3">
              <p className="truncate text-sm font-semibold text-on-surface">
                {previewAttachment.file_name}
              </p>
              <button
                type="button"
                onClick={handleClosePreview}
                aria-label="Fechar visualização de anexo"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-surface-container text-on-surface"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-1 items-center justify-center overflow-auto bg-surface-container-low p-4">
              {!previewUrl ? (
                <p className="text-sm text-on-surface-variant">
                  Carregando arquivo...
                </p>
              ) : previewAttachment.mime_type.includes('pdf') ? (
                <iframe
                  src={previewUrl}
                  title={previewAttachment.file_name}
                  className="h-full min-h-[60vh] w-full rounded-lg bg-surface-container-lowest"
                />
              ) : (
                <img
                  src={previewUrl}
                  alt={previewAttachment.file_name}
                  className="max-h-full max-w-full rounded-lg object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-exam-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-5"
        >
          <div className="w-full max-w-sm rounded-xl bg-surface-container-lowest p-5 shadow-soft-elevated">
            <h2 id="delete-exam-title" className="font-display text-lg text-on-surface">
              Remover exame?
            </h2>
            <p className="mt-1.5 text-sm text-on-surface-variant">
              &ldquo;{deleteTarget.name}&rdquo; e seus anexos locais serão removidos.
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