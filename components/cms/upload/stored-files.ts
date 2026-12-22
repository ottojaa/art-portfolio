// Picked photos wait in the browser's own storage (IndexedDB) until the server has them, so that a dropped
// connection, a reload or a phone that closes the tab in the background loses nothing.

export interface StoredUpload {
  key: string;
  artworkId: string;
  name: string;
  type: string;
  file: Blob;
  createdAt: number;
}

const DB = "hallinta-kuvat";
const STORE = "odottaa";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "key" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Keeping a file is best effort: a private window may refuse storage, and the upload then just runs from memory. */
export const keepUpload = (upload: StoredUpload) => run("readwrite", (store) => store.put(upload)).catch(() => undefined);
export const forgetUpload = (key: string) => run("readwrite", (store) => store.delete(key)).catch(() => undefined);
export const storedUploads = () =>
  run<StoredUpload[]>("readonly", (store) => store.getAll() as IDBRequest<StoredUpload[]>).catch(() => [] as StoredUpload[]);
