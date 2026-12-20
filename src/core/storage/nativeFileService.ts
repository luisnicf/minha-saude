import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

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

  async exportTextFile(options: {
    fileName: string;
    content: string;
    mimeType: string;
    shareTitle: string;
    shareText?: string;
  }): Promise<ExportResult> {
    const safeName = sanitizeFileName(options.fileName);

    if (Capacitor.isNativePlatform()) {
      const writeRes = await Filesystem.writeFile({
        path: `exports/${safeName}`,
        data: options.content,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
        recursive: true,
      });

      await Share.share({
        title: options.shareTitle,
        text: options.shareText,
        files: [writeRes.uri],
        dialogTitle: options.shareTitle,
      });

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
      const buffer = await options.blob.arrayBuffer();
      const base64 = arrayBufferToBase64(buffer);

      const writeRes = await Filesystem.writeFile({
        path: `exports/${safeName}`,
        data: base64,
        directory: Directory.Cache,
        recursive: true,
      });

      await Share.share({
        title: options.shareTitle,
        text: options.shareText,
        files: [writeRes.uri],
        dialogTitle: options.shareTitle,
      });

      return { mode: 'native-share', uri: writeRes.uri };
    }

    triggerWebDownload(options.blob, safeName);
    return { mode: 'web-download' };
  },
};
