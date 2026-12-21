export const MAX_ATTACHMENT_SIZE_BYTES = 15 * 1024 * 1024;

export const ALLOWED_ATTACHMENT_ACCEPT =
  '.pdf,.jpg,.jpeg,.png,.webp,.gif,.heic,.heif,.avif,application/pdf,image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,image/avif';

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'image/avif',
]);

const ALLOWED_IMAGE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.heic',
  '.heif',
  '.avif',
]);

const ALLOWED_PDF_MIMES = new Set(['application/pdf']);

export type AttachmentPreviewKind = 'pdf' | 'image' | 'unsupported';

export interface AttachmentValidationResult {
  valid: boolean;
  error?: string;
  kind: AttachmentPreviewKind;
}

function getFileExtension(fileName: string): string {
  const trimmed = fileName.trim().toLowerCase();
  const lastDot = trimmed.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === trimmed.length - 1) return '';
  return trimmed.slice(lastDot);
}

export function classifyAttachmentPreviewKind(
  mimeType?: string | null,
  fileName?: string | null
): AttachmentPreviewKind {
  const mime = (mimeType ?? '').trim().toLowerCase();
  const ext = getFileExtension(fileName ?? '');

  if (ALLOWED_PDF_MIMES.has(mime) || ext === '.pdf') {
    return 'pdf';
  }
  if (ALLOWED_IMAGE_MIMES.has(mime) || ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
    return 'image';
  }
  return 'unsupported';
}

export function validateAttachmentFile(
  file: Pick<File, 'name' | 'type' | 'size'>
): AttachmentValidationResult {
  if (file.size <= 0) {
    return {
      valid: false,
      kind: 'unsupported',
      error: `O arquivo "${file.name}" está vazio e não pode ser anexado.`,
    };
  }

  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    return {
      valid: false,
      kind: 'unsupported',
      error: `O arquivo "${file.name}" excede o limite de 15 MB por anexo.`,
    };
  }

  const mime = (file.type ?? '').trim().toLowerCase();
  const ext = getFileExtension(file.name);

  // Rejeita explicitamente tipos inseguros ou incompatíveis (ex.: .txt, .html, .svg)
  if (mime === 'image/svg+xml' || ext === '.svg') {
    return {
      valid: false,
      kind: 'unsupported',
      error: `Formato não suportado para "${file.name}". Envie apenas PDF ou imagens (JPG, PNG, WebP, GIF ou HEIC).`,
    };
  }

  const isPdfByMime = ALLOWED_PDF_MIMES.has(mime);
  const isPdfByExt = ext === '.pdf';
  const isImageByMime = ALLOWED_IMAGE_MIMES.has(mime);
  const isImageByExt = ALLOWED_IMAGE_EXTENSIONS.has(ext);

  // Se o navegador informou MIME explícito (diferente de vazio/octet-stream), exige compatibilidade
  const hasExplicitMime = Boolean(mime && mime !== 'application/octet-stream');

  if (hasExplicitMime) {
    if (isPdfByMime && (!ext || isPdfByExt)) {
      return { valid: true, kind: 'pdf' };
    }
    if (isImageByMime && (!ext || isImageByExt)) {
      return { valid: true, kind: 'image' };
    }
    return {
      valid: false,
      kind: 'unsupported',
      error: `Formato não suportado para "${file.name}". Envie apenas PDF ou imagens (JPG, PNG, WebP, GIF ou HEIC).`,
    };
  }

  if (isPdfByExt) {
    return { valid: true, kind: 'pdf' };
  }
  if (isImageByExt) {
    return { valid: true, kind: 'image' };
  }

  return {
    valid: false,
    kind: 'unsupported',
    error: `Formato não suportado para "${file.name}". Envie apenas PDF ou imagens (JPG, PNG, WebP, GIF ou HEIC).`,
  };
}
