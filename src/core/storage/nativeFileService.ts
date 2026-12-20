import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { withAutoLockSuppressed } from '../security/appLockProvider';

const EXPORTS_CACHE_DIR = 'exports';
const EXPORT_CLEANUP_DELAY_MS = 60_000;

function scheduleTempFileCleanup(relativePath: string): void {
  if (!Capacitor.isNativePlatform()) return;
  const runCleanup = () => {
    void Filesystem.deleteFile({
      path: relativePath,
      directory: Directory.Cache,
    }).catch(() => undefined);
  };
  if (typeof window !== 'undefined') {
    window.setTimeout(runCleanup, EXPORT_CLEANUP_DELAY_MS);
  } else {
    setTimeout(runCleanup, EXPORT_CLEANUP_DELAY_MS);
  }
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_');
  return cleaned || 'arquivo';
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 8192;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function triggerWebDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface ExportResult {
  mode: 'native-share' | 'web-download';
  uri?: string;
}

export const nativeFileService = {
  isNative(): boolean {
    return Capacitor.isNativePlatform();
  },

  /**
   * Remove arquivos sensíveis temporários (backups, PDFs de exames e resumos)
   * que possam ter permanecido em Directory.Cache/exports após compartilhamentos.
   */
  async cleanupExportCache(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
      await Filesystem.rmdir({
        path: EXPORTS_CACHE_DIR,
        directory: Directory.Cache,
        recursive: true,
      });
    } catch {
      // Diretório ainda não existe ou já foi removido
    }
  },

  async exportTextFile(options: {
    fileName: string;
    content: string;
    mimeType: string;
    shareTitle: string;
    shareText?: string;
  }): Promise<ExportResult> {
    const safeName = sanitizeFileName(options.fileName);

    if (Capacitor.isNativePlatform()) {
      await this.cleanupExportCache();
      const relativePath = `${EXPORTS_CACHE_DIR}/${safeName}`;
      const writeRes = await Filesystem.writeFile({
        path: relativePath,
        data: options.content,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
        recursive: true,
      });

      try {
        await withAutoLockSuppressed(() =>
          Share.share({
            title: options.shareTitle,
            text: options.shareText,
            files: [writeRes.uri],
            dialogTitle: options.shareTitle,
          })
        );
      } finally {
        scheduleTempFileCleanup(relativePath);
      }

      return { mode: 'native-share', uri: writeRes.uri };
    }

    const blob = new Blob([options.content], { type: options.mimeType });
    triggerWebDownload(blob, safeName);
    return { mode: 'web-download' };
  },

  async exportBinaryFile(options: {
    fileName: string;
    blob: Blob;
    shareTitle: string;
    shareText?: string;
  }): Promise<ExportResult> {
    const safeName = sanitizeFileName(options.fileName);

    if (Capacitor.isNativePlatform()) {
      await this.cleanupExportCache();
      const buffer = await options.blob.arrayBuffer();
      const base64 = arrayBufferToBase64(buffer);
      const relativePath = `${EXPORTS_CACHE_DIR}/${safeName}`;

      const writeRes = await Filesystem.writeFile({
        path: relativePath,
        data: base64,
        directory: Directory.Cache,
        recursive: true,
      });

      try {
        await withAutoLockSuppressed(() =>
          Share.share({
            title: options.shareTitle,
            text: options.shareText,
            files: [writeRes.uri],
            dialogTitle: options.shareTitle,
          })
        );
      } finally {
        scheduleTempFileCleanup(relativePath);
      }

      return { mode: 'native-share', uri: writeRes.uri };
    }

    triggerWebDownload(options.blob, safeName);
    return { mode: 'web-download' };
  },
};
