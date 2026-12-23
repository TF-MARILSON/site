import type { LocalVideoRecord } from '../types/anistream';

const DB_NAME = 'AniStreamDB';
const STORE_NAME = 'videos';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const database = req.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbSaveVideo(id: string, file: File): Promise<string> {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({
      id,
      name: file.name,
      size: file.size,
      type: file.type || 'video/mp4',
      blob: file,
      createdAt: Date.now(),
    } satisfies LocalVideoRecord);
    tx.oncomplete = () => resolve(`idb://${id}`);
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbGetVideo(id: string): Promise<LocalVideoRecord | null> {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => resolve((req.result as LocalVideoRecord) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function idbListVideos(): Promise<LocalVideoRecord[]> {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as LocalVideoRecord[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function idbDeleteVideo(id: string): Promise<void> {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
