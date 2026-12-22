import { beginCriticalServiceWorkerOperation } from '../pwa/registerServiceWorker';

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
    const releaseCriticalOperation = await beginCriticalServiceWorkerOperation();
    try {
      const buffer = await file.arrayBuffer();
      const db = await openAttachmentsDb();
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const fail = (error: unknown) => {
          if (settled) return;
          settled = true;
          db.close();
          reject(error ?? new Error('Operação de salvamento do anexo falhou.'));
        };

        try {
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
            if (settled) return;
            settled = true;
            db.close();
            resolve();
          };
          tx.onerror = () => fail(tx.error);
          tx.onabort = () =>
            fail(tx.error ?? new Error('Operação de salvamento abortada.'));
        } catch (error) {
          fail(error);
        }
      });
    } finally {
      releaseCriticalOperation();
    }
  },

  async getFileBlob(
    storageKey: string,
    fallbackMime = 'application/octet-stream'
  ): Promise<Blob | null> {
    const db = await openAttachmentsDb();
    return new Promise((resolve, reject) => {
      let settled = false;
      const fail = (error: unknown) => {
        if (settled) return;
        settled = true;
        db.close();
        reject(error ?? new Error('Falha ao ler o anexo do armazenamento local.'));
      };

      try {
        const tx = db.transaction(IDB_ATTACHMENTS_STORE, 'readonly');
        const req = tx.objectStore(IDB_ATTACHMENTS_STORE).get(storageKey);
        req.onsuccess = () => {
          if (settled) return;
          settled = true;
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
        req.onerror = () => fail(req.error);
        tx.onerror = () => fail(tx.error);
        tx.onabort = () =>
          fail(tx.error ?? new Error('Leitura do anexo foi interrompida.'));
      } catch (error) {
        fail(error);
      }
    });
  },

  async deleteFile(storageKey: string): Promise<void> {
    const releaseCriticalOperation = await beginCriticalServiceWorkerOperation();
    try {
      const db = await openAttachmentsDb();
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const fail = (error: unknown) => {
          if (settled) return;
          settled = true;
          db.close();
          reject(error ?? new Error('Falha ao excluir o anexo do armazenamento local.'));
        };

        try {
          const tx = db.transaction(IDB_ATTACHMENTS_STORE, 'readwrite');
          tx.objectStore(IDB_ATTACHMENTS_STORE).delete(storageKey);
          tx.oncomplete = () => {
            if (settled) return;
            settled = true;
            db.close();
            resolve();
          };
          tx.onerror = () => fail(tx.error);
          tx.onabort = () =>
            fail(tx.error ?? new Error('Exclusão do anexo foi interrompida.'));
        } catch (error) {
          fail(error);
        }
      });
    } finally {
      releaseCriticalOperation();
    }
  },
};

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
