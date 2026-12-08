import { db } from '../../core/database/connection';
import { attachmentStorage } from '../../core/storage/attachmentStorage';

const BACKUP_TABLES = [
  'doctors',
  'locations',
  'appointments',
  'mood_entries',
  'sleep_entries',
  'medications',
  'medication_logs',
  'journal_entries',
  'weight_entries',
  'blood_pressure_entries',
  'heart_rate_entries',
  'exams',
  'attachments',
  'notification_preferences',
  'app_settings',
] as const;

type TableName = (typeof BACKUP_TABLES)[number];

interface AttachmentBlobBackup {
  mimeType: string;
  base64: string;
}

export interface BackupPayload {
  app: 'Minha Saude';
  schemaVersion: number;
  exportedAt: string;
  tables: Record<TableName, Record<string, unknown>[]>;
  attachmentBlobs: Record<string, AttachmentBlobBackup>;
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

function base64ToFile(base64: string, fileName: string, mimeType: string): File {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], fileName, { type: mimeType });
}

export const backupService = {
  async exportAllData(): Promise<string> {
    const tables = {} as Record<TableName, Record<string, unknown>[]>;

    for (const table of BACKUP_TABLES) {
      tables[table] = await db.query<Record<string, unknown>>(
        `SELECT * FROM ${table};`
      );
    }

    const attachmentBlobs: Record<string, AttachmentBlobBackup> = {};
    const attachmentRows = tables.attachments ?? [];

    for (const row of attachmentRows) {
      if (row.deleted_at) continue;
      const storageKey = String(row.file_path ?? '');
      const mimeType = String(row.mime_type ?? 'application/octet-stream');
      if (!storageKey) continue;

      const blob = await attachmentStorage.getFileBlob(storageKey, mimeType);
      if (blob) {
        const buffer = await blob.arrayBuffer();
        attachmentBlobs[storageKey] = {
          mimeType,
          base64: arrayBufferToBase64(buffer),
        };
      }
    }

    const payload: BackupPayload = {
      app: 'Minha Saude',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      tables,
      attachmentBlobs,
    };

    return JSON.stringify(payload, null, 2);
  },

  async importAllData(
    rawJson: string
  ): Promise<{ recordsCount: number; filesCount: number }> {
    const parsed = JSON.parse(rawJson) as Partial<BackupPayload>;
    if (
      parsed.app !== 'Minha Saude' ||
      !parsed.tables ||
      typeof parsed.tables !== 'object'
    ) {
      throw new Error('Arquivo de backup inválido ou incompatível.');
    }

    // Limpa os arquivos anexos atuais antes de restaurar
    const currentAttachments = await db.query<{ file_path: string }>(
      'SELECT file_path FROM attachments;'
    );
    for (const att of currentAttachments) {
      if (att.file_path) {
        await attachmentStorage.deleteFile(att.file_path);
      }
    }

    let recordsCount = 0;
    const reverseOrder = [...BACKUP_TABLES].reverse();

    await db.transaction(async () => {
      for (const table of reverseOrder) {
        await db.run(`DELETE FROM ${table};`);
      }

      for (const table of BACKUP_TABLES) {
        const rows = parsed.tables?.[table];
        if (!Array.isArray(rows) || rows.length === 0) continue;

        for (const row of rows) {
          const columns = Object.keys(row).filter((col) =>
            /^[a-zA-Z0-9_]+$/.test(col)
          );
          if (columns.length === 0) continue;

          const placeholders = columns.map(() => '?').join(', ');
          const values = columns.map((col) => row[col]);
          await db.run(
            `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders});`,
            values
          );
          recordsCount += 1;
        }
      }
    });

    let filesCount = 0;
    const blobs = parsed.attachmentBlobs ?? {};
    const attachmentMeta = new Map<string, string>();
    for (const row of parsed.tables.attachments ?? []) {
      if (row.file_path && row.file_name) {
        attachmentMeta.set(String(row.file_path), String(row.file_name));
      }
    }

    for (const [storageKey, fileData] of Object.entries(blobs)) {
      if (!fileData?.base64) continue;
      const fileName = attachmentMeta.get(storageKey) ?? 'anexo';
      const file = base64ToFile(
        fileData.base64,
        fileName,
        fileData.mimeType || 'application/octet-stream'
      );
      await attachmentStorage.saveFile(storageKey, file);
      filesCount += 1;
    }

    return { recordsCount, filesCount };
  },

  async clearAllData(): Promise<void> {
    const currentAttachments = await db.query<{ file_path: string }>(
      'SELECT file_path FROM attachments;'
    );
    for (const att of currentAttachments) {
      if (att.file_path) {
        await attachmentStorage.deleteFile(att.file_path);
      }
    }

    const reverseOrder = [...BACKUP_TABLES].reverse();
    await db.transaction(async () => {
      for (const table of reverseOrder) {
        await db.run(`DELETE FROM ${table};`);
      }
    });
  },
};