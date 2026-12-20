const IDB_ATTACHMENTS_DB = 'minha_saude_attachments_db';
const IDB_ATTACHMENTS_STORE = 'files';

function openAttachmentsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_ATTACHMENTS_DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_ATTACHMENTS_STORE)) {
        req.result.createObjectStore(IDB_ATTACHMENTS_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const attachmentStorage = {
  async saveFile(storageKey: string, file: File): Promise<void> {
    const buffer = await file.arrayBuffer();
    const db = await openAttachmentsDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_ATTACHMENTS_STORE, 'readwrite');
      tx.objectStore(IDB_ATTACHMENTS_STORE).put(
        {
          buffer,
          type: file.type || 'application/octet-stream',
          name: file.name,
        },
        storageKey
      );
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error ?? new Error('Operação de salvamento abortada.'));
      };
    });
  },

  async getFileBlob(
    storageKey: string,
    fallbackMime = 'application/octet-stream'
  ): Promise<Blob | null> {
    try {
      const db = await openAttachmentsDb();
      return new Promise((resolve) => {
        const tx = db.transaction(IDB_ATTACHMENTS_STORE, 'readonly');
        const req = tx.objectStore(IDB_ATTACHMENTS_STORE).get(storageKey);
        req.onsuccess = () => {
          const record = req.result as
            | { buffer: ArrayBuffer; type: string; name: string }
            | undefined;
          db.close();
          if (!record || !record.buffer) {
            resolve(null);
            return;
          }
          resolve(
            new Blob([record.buffer], { type: record.type || fallbackMime })
          );
        };
        req.onerror = () => {
          db.close();
          resolve(null);
        };
      });
    } catch {
      return null;
    }
  },

  async deleteFile(storageKey: string): Promise<void> {
    try {
      const db = await openAttachmentsDb();
      return new Promise((resolve) => {
        const tx = db.transaction(IDB_ATTACHMENTS_STORE, 'readwrite');
        tx.objectStore(IDB_ATTACHMENTS_STORE).delete(storageKey);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
        tx.onabort = () => {
          db.close();
          resolve();
        };
      });
    } catch {
      // ignora falha silenciosa na limpeza
    }
  },
};

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
