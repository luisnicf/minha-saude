import { db } from '../../core/database/connection';
import { safeDeletePhysicalAttachments } from '../../core/storage/attachmentCleanupQueue';
import { attachmentStorage } from '../../core/storage/attachmentStorage';
import { generateId, nowIso } from '../../shared/utils/id';

const PROFILE_AVATAR_ENTITY_TYPE = 'profile_avatar';
const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // 10 MB antes da compressão
const MAX_DIMENSION_PX = 512;

export const PROFILE_PHOTO_UPDATED_EVENT = 'minha-saude:profile-photo-updated';

function emitPhotoUpdated(profileId: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(PROFILE_PHOTO_UPDATED_EVENT, { detail: { profileId } })
    );
  }
}

async function compressAvatarFile(file: File): Promise<File> {
  if (
    typeof document === 'undefined' ||
    typeof createImageBitmap !== 'function'
  ) {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(
      1,
      MAX_DIMENSION_PX / Math.max(bitmap.width, bitmap.height)
    );
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return file;
    }

    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', 0.86);
    });
    if (!blob) return file;

    return new File([blob], 'avatar.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

interface RawAvatarRow {
  id: string;
  file_path: string;
  mime_type: string;
}

export const profilePhotoService = {
  /**
   * Recupera o Blob da foto local do perfil informado (isolado por profile_id).
   */
  async getPhotoBlob(profileId: string): Promise<Blob | null> {
    if (!profileId) return null;
    const rows = await db.query<RawAvatarRow>(
      `SELECT id, file_path, mime_type
       FROM attachments
       WHERE entity_type = ? AND entity_id = ? AND profile_id = ? AND deleted_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1;`,
      [PROFILE_AVATAR_ENTITY_TYPE, profileId, profileId]
    );
    const row = rows[0];
    if (!row?.file_path) return null;
    return attachmentStorage.getFileBlob(row.file_path, row.mime_type);
  },

  /**
   * Salva ou substitui a foto de perfil localmente (offline) com isolamento por profile_id.
   * Mantém atomicidade: grava novo binário -> atualiza SQLite em transação -> limpa foto antiga.
   */
  async savePhoto(profileId: string, rawFile: File): Promise<void> {
    if (!profileId) {
      throw new Error('Perfil inválido para salvar a foto.');
    }
    if (!rawFile.type.startsWith('image/')) {
      throw new Error('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).');
    }
    if (rawFile.size > MAX_PHOTO_BYTES) {
      throw new Error('A imagem selecionada excede o limite de 10 MB.');
    }

    const processed = await compressAvatarFile(rawFile);
    const attId = generateId();
    const ext = processed.type === 'image/png' ? 'png' : 'jpg';
    const storageKey = `${PROFILE_AVATAR_ENTITY_TYPE}/${profileId}/${attId}.${ext}`;

    await attachmentStorage.saveFile(storageKey, processed);

    const now = nowIso();
    let oldFilePaths: string[] = [];

    try {
      await db.transaction(async (tx) => {
        const existing = await tx.query<{ file_path: string }>(
          `SELECT file_path FROM attachments
           WHERE entity_type = ? AND entity_id = ? AND profile_id = ? AND deleted_at IS NULL;`,
          [PROFILE_AVATAR_ENTITY_TYPE, profileId, profileId]
        );
        oldFilePaths = existing.map((r) => r.file_path).filter(Boolean);

        if (oldFilePaths.length > 0) {
          await tx.run(
            `UPDATE attachments
             SET deleted_at = ?, updated_at = ?
             WHERE entity_type = ? AND entity_id = ? AND profile_id = ? AND deleted_at IS NULL;`,
            [now, now, PROFILE_AVATAR_ENTITY_TYPE, profileId, profileId]
          );
        }

        await tx.run(
          `INSERT INTO attachments (
            id, profile_id, entity_type, entity_id, file_name, mime_type,
            file_path, file_size, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            attId,
            profileId,
            PROFILE_AVATAR_ENTITY_TYPE,
            profileId,
            processed.name || `avatar.${ext}`,
            processed.type || 'image/jpeg',
            storageKey,
            processed.size,
            now,
            now,
          ]
        );
      });
    } catch (error) {
      await safeDeletePhysicalAttachments([storageKey]);
      throw error;
    }

    if (oldFilePaths.length > 0) {
      await safeDeletePhysicalAttachments(oldFilePaths);
    }

    emitPhotoUpdated(profileId);
  },

  /**
   * Remove a foto do perfil informado sem afetar outros perfis.
   */
  async removePhoto(profileId: string): Promise<void> {
    if (!profileId) return;
    const now = nowIso();
    let oldFilePaths: string[] = [];

    await db.transaction(async (tx) => {
      const existing = await tx.query<{ file_path: string }>(
        `SELECT file_path FROM attachments
         WHERE entity_type = ? AND entity_id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [PROFILE_AVATAR_ENTITY_TYPE, profileId, profileId]
      );
      oldFilePaths = existing.map((r) => r.file_path).filter(Boolean);

      if (oldFilePaths.length > 0) {
        await tx.run(
          `UPDATE attachments
           SET deleted_at = ?, updated_at = ?
           WHERE entity_type = ? AND entity_id = ? AND profile_id = ? AND deleted_at IS NULL;`,
          [now, now, PROFILE_AVATAR_ENTITY_TYPE, profileId, profileId]
        );
      }
    });

    if (oldFilePaths.length > 0) {
      await safeDeletePhysicalAttachments(oldFilePaths);
    }

    emitPhotoUpdated(profileId);
  },
};
