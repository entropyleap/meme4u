export const HANDOFF_DB = 'tools37-handoff';
export const HANDOFF_STORE = 'pending';
export const HANDOFF_KEY = 'latest';
const MAX_AGE_MS = 10 * 60 * 1000;

interface HandoffPayload {
  blob: Blob;
  filename: string;
  mimeType: string;
  source: string;
  createdAt: number;
}

function openHandoffDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(HANDOFF_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(HANDOFF_STORE)) {
        db.createObjectStore(HANDOFF_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

/**
 * Consume a one-shot media Blob handed off by a same-origin sibling tool (such as Xgrab),
 * deleting it immediately from IndexedDB so no local trace remains.
 */
export async function consumeHandoffMedia(): Promise<File | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  if (!params.get('from')) return null;

  // Strip the ?from=... query parameter cleanly so refreshes do not re-trigger.
  params.delete('from');
  const nextQuery = params.toString();
  const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
  window.history.replaceState(null, '', nextUrl);

  let db: IDBDatabase | null = null;
  try {
    db = await openHandoffDb();
    const record = await new Promise<HandoffPayload | undefined>((resolve, reject) => {
      const tx = db!.transaction(HANDOFF_STORE, 'readwrite');
      const store = tx.objectStore(HANDOFF_STORE);
      const getReq = store.get(HANDOFF_KEY);
      let found: HandoffPayload | undefined;
      getReq.onsuccess = () => {
        found = getReq.result as HandoffPayload | undefined;
        store.delete(HANDOFF_KEY);
      };
      tx.oncomplete = () => resolve(found);
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB read failed'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB read aborted'));
    });

    if (!record || !(record.blob instanceof Blob)) return null;
    if (Date.now() - record.createdAt > MAX_AGE_MS) return null;
    const type = record.blob.type || record.mimeType || 'image/png';
    return new File([record.blob], record.filename || 'xgrab-media', { type });
  } catch {
    return null;
  } finally {
    db?.close();
  }
}
