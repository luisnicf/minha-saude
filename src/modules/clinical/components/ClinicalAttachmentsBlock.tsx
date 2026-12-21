import { useState } from 'react';
import { Download, Paperclip, Share2, Trash2 } from 'lucide-react';
import { suppressAutoLockTemporarily } from '../../../core/security/appLockProvider';
import {
  attachmentStorage,
  formatFileSize,
} from '../../../core/storage/attachmentStorage';
import {
  ALLOWED_ATTACHMENT_ACCEPT,
  validateAttachmentFile,
} from '../../../core/storage/attachmentValidation';
import { nativeFileService } from '../../../core/storage/nativeFileService';
import type { ExamAttachment } from '../../exams/types';

interface AttachmentListProps {
  attachments: ExamAttachment[];
  onRemove?: (att: ExamAttachment) => Promise<void> | void;
  compact?: boolean;
}

export function ClinicalAttachmentList({
  attachments,
  onRemove,
  compact = false,
}: AttachmentListProps) {
  const isNative = nativeFileService.isNative();
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (attachments.length === 0) return null;

  async function handleOpen(att: ExamAttachment) {
    setOpeningId(att.id);
    setFeedback(null);
    try {
      const blob = await attachmentStorage.getFileBlob(
        att.file_path,
        att.mime_type
      );
      if (!blob) {
        setFeedback('Arquivo não encontrado no armazenamento local.');
        return;
      }
      await nativeFileService.exportBinaryFile({
        fileName: att.file_name,
        blob,
        shareTitle: att.file_name,
        shareText: 'Documento clínico do aplicativo Minha Saúde.',
      });
    } catch {
      setFeedback('Não foi possível abrir este anexo.');
    } finally {
      setOpeningId(null);
    }
  }

  return (
    <div className={compact ? 'mt-2 space-y-1.5' : 'space-y-2'}>
      {feedback && (
        <p role="alert" className="text-[11px] font-semibold text-coral">
          {feedback}
        </p>
      )}
      <ul className="space-y-1.5">
        {attachments.map((att) => (
          <li
            key={att.id}
            className="flex items-center justify-between gap-2 rounded-lg bg-surface-container px-3 py-1.5 text-xs"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Paperclip
                className="h-3.5 w-3.5 shrink-0 text-tertiary"
                aria-hidden="true"
              />
              <span className="truncate font-medium text-on-surface">
                {att.file_name}
              </span>
              <span className="shrink-0 text-[11px] text-on-surface-variant font-tabular">
                ({formatFileSize(att.file_size)})
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={openingId === att.id}
                onClick={() => void handleOpen(att)}
                aria-label={
                  isNative
                    ? `Compartilhar anexo ${att.file_name}`
                    : `Baixar anexo ${att.file_name}`
                }
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-primary disabled:opacity-50"
              >
                {isNative ? (
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
              {onRemove && (
                <button
                  type="button"
                  onClick={() => void onRemove(att)}
                  aria-label={`Remover anexo ${att.file_name}`}
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-tint-coral hover:text-coral"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface FilePickerProps {
  pendingFiles: File[];
  onAddFiles: (files: File[]) => void;
  onRemovePending: (index: number) => void;
  onError?: (message: string) => void;
}

export function ClinicalAttachmentPicker({
  pendingFiles,
  onAddFiles,
  onRemovePending,
  onError,
}: FilePickerProps) {
  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (selected.length === 0) return;

    const valid: File[] = [];
    for (const file of selected) {
      const check = validateAttachmentFile(file);
      if (!check.valid) {
        onError?.(
          check.error ?? 'Formato ou tamanho de anexo não suportado.'
        );
        continue;
      }
      valid.push(file);
    }
    if (valid.length > 0) {
      onAddFiles(valid);
    }
  }

  return (
    <div className="space-y-2">
      <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high">
        <Paperclip className="h-3.5 w-3.5 text-tertiary" aria-hidden="true" />
        <span>Anexar documento (PDF ou imagem)</span>
        <input
          type="file"
          multiple
          accept={ALLOWED_ATTACHMENT_ACCEPT}
          onClick={() => suppressAutoLockTemporarily(90_000)}
          onChange={handleChange}
          className="hidden"
        />
      </label>

      {pendingFiles.length > 0 && (
        <ul className="space-y-1.5">
          {pendingFiles.map((file, idx) => (
            <li
              key={`${file.name}-${idx}`}
              className="flex items-center justify-between gap-2 rounded-lg bg-tint-sage/60 px-3 py-1.5 text-xs"
            >
              <span className="truncate font-medium text-on-surface">
                {file.name} ({formatFileSize(file.size)})
              </span>
              <button
                type="button"
                onClick={() => onRemovePending(idx)}
                aria-label={`Remover arquivo pendente ${file.name}`}
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full text-on-surface-variant hover:bg-tint-coral hover:text-coral"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
