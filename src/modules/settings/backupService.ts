import { db } from '../../core/database/connection';
import { DEFAULT_PROFILE_ID } from '../../core/database/migrations';
import { attachmentStorage } from '../../core/storage/attachmentStorage';

const PROFILE_TABLES = ['profiles', 'profile_modules'] as const;

const DOMAIN_TABLES = [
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
] as const;

const SYSTEM_TABLES = ['notification_preferences', 'app_settings'] as const;

const BACKUP_TABLES_V2 = [
  ...PROFILE_TABLES,
  ...DOMAIN_TABLES,
  ...SYSTEM_TABLES,
] as const;

const BACKUP_TABLES_V1 = [...DOMAIN_TABLES, ...SYSTEM_TABLES] as const;

type TableNameV2 = (typeof BACKUP_TABLES_V2)[number];

interface AttachmentBlobBackup {
  mimeType: string;
  base64: string;
}

export interface BackupPayload {
  app: 'Minha Saude';
  schemaVersion: number;
  exportedAt: string;
  tables: Record<string, Record<string, unknown>[]>;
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
    const tables = {} as Record<TableNameV2, Record<string, unknown>[]>;

    for (const table of BACKUP_TABLES_V2) {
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
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      tables,
      attachmentBlobs,
    };

    return JSON.stringify(payload, null, 2);
  },

  async importAllData(
    rawJson: string
  ): Promise<{ recordsCount: number; filesCount: number }> {
    let parsed: Partial<BackupPayload>;
    try {
      parsed = JSON.parse(rawJson) as Partial<BackupPayload>;
    } catch {
      throw new Error('O arquivo não contém JSON válido.');
    }

    const version = parsed.schemaVersion;
    if (
      parsed.app !== 'Minha Saude' ||
      (version !== 1 && version !== 2) ||
      !parsed.tables ||
      typeof parsed.tables !== 'object' ||
      Array.isArray(parsed.tables)
    ) {
      throw new Error('Arquivo de backup inválido ou incompatível.');
    }

    const expectedTables =
      version === 2 ? BACKUP_TABLES_V2 : BACKUP_TABLES_V1;

    const normalizedTables = {} as Record<
      TableNameV2,
      Record<string, unknown>[]
    >;

    for (const table of expectedTables) {
      const rows = parsed.tables[table];
      if (!Array.isArray(rows)) {
        throw new Error(`Backup incompleto: tabela ${table} ausente.`);
      }
      normalizedTables[table] = rows.map((row) => {
        if (!row || typeof row !== 'object' || Array.isArray(row)) {
          throw new Error(`Registro inválido na tabela ${table}.`);
        }
        return { ...(row as Record<string, unknown>) };
      });
    }

    // Retrocompatibilidade com backups schemaVersion 1:
    // cria o perfil titular padrão e vincula todos os registros importados a ele.
    if (version === 1) {
      const now = new Date().toISOString();
      normalizedTables.profiles = [
        {
          id: DEFAULT_PROFILE_ID,
          name: 'Meu perfil',
          relationship_label: 'Titular',
          avatar_accent: 'sage',
          is_primary: 1,
          created_at: now,
          updated_at: now,
          deleted_at: null,
        },
      ];
      normalizedTables.profile_modules = [];
    } else if (normalizedTables.profiles.length === 0) {
      const now = new Date().toISOString();
      normalizedTables.profiles = [
        {
          id: DEFAULT_PROFILE_ID,
          name: 'Meu perfil',
          relationship_label: 'Titular',
          avatar_accent: 'sage',
          is_primary: 1,
          created_at: now,
          updated_at: now,
          deleted_at: null,
        },
      ];
    }

    const fallbackProfileId = String(
      normalizedTables.profiles[0]?.id ?? DEFAULT_PROFILE_ID
    );

    for (const domainTable of DOMAIN_TABLES) {
      normalizedTables[domainTable] = normalizedTables[domainTable].map(
        (row) => ({
          ...row,
          profile_id: row.profile_id ?? fallbackProfileId,
        })
      );
    }

    const blobs = parsed.attachmentBlobs ?? {};
    if (typeof blobs !== 'object' || Array.isArray(blobs)) {
      throw new Error('Lista de anexos inválida.');
    }

    const validBlobs: Record<string, AttachmentBlobBackup> = {};
    for (const [storageKey, value] of Object.entries(blobs)) {
      if (
        !storageKey ||
        !value ||
        typeof value.base64 !== 'string' ||
        typeof value.mimeType !== 'string' ||
        !/^[A-Za-z0-9+/]*={0,2}$/.test(value.base64) ||
        value.base64.length % 4 !== 0
      ) {
        throw new Error('Um dos anexos do backup está inválido.');
      }
      validBlobs[storageKey] = value;
    }

    // Confere nomes de colunas contra o esquema instalado.
    const tableColumns = new Map<string, Set<string>>();
    for (const table of BACKUP_TABLES_V2) {
      const columns = await db.query<{ name: string }>(
        `PRAGMA table_info(${table});`
      );
      tableColumns.set(table, new Set(columns.map((column) => column.name)));
      if (columns.length === 0) {
        throw new Error(`Tabela local não encontrada: ${table}.`);
      }
      for (const row of normalizedTables[table]) {
        const allowed = tableColumns.get(table)!;
        const keys = Object.keys(row);
        if (keys.length === 0 || keys.some((key) => !allowed.has(key))) {
          throw new Error(`Estrutura incompatível na tabela ${table}.`);
        }
      }
    }

    const attachmentMeta = new Map<string, string>();
    for (const row of normalizedTables.attachments) {
      if (row.file_path) {
        attachmentMeta.set(
          String(row.file_path),
          String(row.file_name ?? 'anexo')
        );
      }
    }
    for (const storageKey of Object.keys(validBlobs)) {
      if (!attachmentMeta.has(storageKey)) {
        throw new Error('O backup contém um anexo sem registro correspondente.');
      }
    }

    const currentAttachments = await db.query<{
      file_path: string;
      mime_type?: string;
    }>('SELECT file_path, mime_type FROM attachments;');
    const previousFiles = new Map<string, File>();
    for (const attachment of currentAttachments) {
      if (!attachment.file_path) continue;
      const blob = await attachmentStorage.getFileBlob(
        attachment.file_path,
        attachment.mime_type ?? 'application/octet-stream'
      );
      if (blob) {
        previousFiles.set(
          attachment.file_path,
          new File([blob], 'backup-restore-safety-copy', { type: blob.type })
        );
      }
    }

    const nextFiles = new Map<string, File>();
    for (const [storageKey, fileData] of Object.entries(validBlobs)) {
      nextFiles.set(
        storageKey,
        base64ToFile(
          fileData.base64,
          attachmentMeta.get(storageKey) ?? 'anexo',
          fileData.mimeType || 'application/octet-stream'
        )
      );
    }

    const touchedKeys = new Set([
      ...previousFiles.keys(),
      ...nextFiles.keys(),
    ]);

    try {
      for (const [storageKey, file] of nextFiles) {
        await attachmentStorage.saveFile(storageKey, file);
      }

      let recordsCount = 0;
      await db.transaction(async () => {
        for (const table of [...BACKUP_TABLES_V2].reverse()) {
          await db.run(`DELETE FROM ${table};`);
        }

        for (const table of BACKUP_TABLES_V2) {
          for (const row of normalizedTables[table]) {
            const columns = Object.keys(row);
            const placeholders = columns.map(() => '?').join(', ');
            const values = columns.map((column) => row[column]);
            await db.run(
              `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders});`,
              values
            );
            recordsCount += 1;
          }
        }
      });

      for (const attachment of currentAttachments) {
        if (
          attachment.file_path &&
          !attachmentMeta.has(attachment.file_path)
        ) {
          await attachmentStorage.deleteFile(attachment.file_path);
        }
      }

      return { recordsCount, filesCount: nextFiles.size };
    } catch (error) {
      for (const storageKey of touchedKeys) {
        const previous = previousFiles.get(storageKey);
        if (previous) {
          await attachmentStorage.saveFile(storageKey, previous);
        } else {
          await attachmentStorage.deleteFile(storageKey);
        }
      }
      throw error;
    }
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

    const reverseOrder = [...BACKUP_TABLES_V2].reverse();
    await db.transaction(async () => {
      for (const table of reverseOrder) {
        await db.run(`DELETE FROM ${table};`);
      }

      const now = new Date().toISOString();
      await db.run(
        `INSERT OR IGNORE INTO profiles (
          id, name, relationship_label, avatar_accent, is_primary, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, 1, ?, ?, NULL);`,
        [DEFAULT_PROFILE_ID, 'Meu perfil', 'Titular', 'sage', now, now]
      );
    });
  },
};