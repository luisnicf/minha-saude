import { db } from '../database/connection';
import { nowIso } from '../../shared/utils/id';
import { attachmentStorage } from './attachmentStorage';

const PENDING_DELETIONS_KEY = 'pending_attachment_deletions';

async function readPendingKeys(): Promise<string[]> {
  try {
    const rows = await db.query<{ value: string }>(
      'SELECT value FROM app_settings WHERE key = ?;',
      [PENDING_DELETIONS_KEY]
    );
    const raw = rows[0]?.value;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === 'string' && v.length > 0)
      : [];
  } catch {
    return [];
  }
}

async function writePendingKeys(keys: string[]): Promise<void> {
  const unique = Array.from(new Set(keys.filter(Boolean)));
  if (unique.length === 0) {
    await db.run('DELETE FROM app_settings WHERE key = ?;', [
      PENDING_DELETIONS_KEY,
    ]);
    return;
  }
  await db.run(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;`,
    [PENDING_DELETIONS_KEY, JSON.stringify(unique), nowIso()]
  );
}

async function isFileStillReferenced(filePath: string): Promise<boolean> {
  const rows = await db.query<{ total: number }>(
    `SELECT COUNT(*) AS total FROM attachments
     WHERE file_path = ? AND deleted_at IS NULL;`,
    [filePath]
  );
  return Number(rows[0]?.total ?? 0) > 0;
}

export async function enqueuePendingAttachmentDeletions(
  filePaths: string[]
): Promise<void> {
  if (filePaths.length === 0) return;
  const existing = await readPendingKeys();
  await writePendingKeys([...existing, ...filePaths]);
}

export async function getPendingAttachmentDeletions(): Promise<string[]> {
  return readPendingKeys();
}

/**
 * Remove arquivos físicos somente se não estiverem mais referenciados por
 * nenhum registro ativo na tabela `attachments`. Caso a remoção física falhe,
 * registra uma pendência recuperável em `app_settings` sem reverter a transação SQLite.
 */
export async function safeDeletePhysicalAttachments(
  filePaths: string[]
): Promise<{ deleted: string[]; failed: string[] }> {
  const uniquePaths = Array.from(new Set(filePaths.filter(Boolean)));
  const deleted: string[] = [];
  const failed: string[] = [];

  for (const filePath of uniquePaths) {
    try {
      const referenced = await isFileStillReferenced(filePath);
      if (referenced) continue;
      await attachmentStorage.deleteFile(filePath);
      deleted.push(filePath);
    } catch {
      failed.push(filePath);
    }
  }

  if (failed.length > 0) {
    await enqueuePendingAttachmentDeletions(failed);
  }

  return { deleted, failed };
}

/**
 * Reexecuta com segurança exclusões físicas pendentes de tentativas anteriores,
 * sempre revalidando se nenhum registro ativo referencia o caminho.
 */
export async function flushPendingAttachmentDeletions(): Promise<{
  deleted: string[];
  remaining: string[];
}> {
  const pending = await readPendingKeys();
  if (pending.length === 0) {
    return { deleted: [], remaining: [] };
  }

  const deleted: string[] = [];
  const remaining: string[] = [];

  for (const filePath of pending) {
    try {
      const referenced = await isFileStillReferenced(filePath);
      if (referenced) {
        // Arquivo voltou a ser referenciado (ex.: restauração de backup) — não excluir
        continue;
      }
      await attachmentStorage.deleteFile(filePath);
      deleted.push(filePath);
    } catch {
      remaining.push(filePath);
    }
  }

  await writePendingKeys(remaining);
  return { deleted, remaining };
}
