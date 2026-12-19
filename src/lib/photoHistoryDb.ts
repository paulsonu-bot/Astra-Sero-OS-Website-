export interface StoredPhotoDesignSpec {
  title: string;
  subtitle: string;
  badge: string;
  accentHex: string;
  secondaryHex: string;
}

export interface StoredPhotoItem {
  id: string;
  createdAt: number;
  seed: number;
  rawPrompt: string;
  style: string;
  aspectRatio: string;
  source:
    | 'cloudflare-flux'
    | 'cloudflare-lucid'
    | 'huggingface-flux'
    | 'huggingface-sdxl'
    | 'flux-backup-crop'
    | 'study-board';
  imageDataUrl: string;
  enhancedPrompt: string;
  width: number;
  height: number;
  elapsedMs: number;
  designSpec: StoredPhotoDesignSpec;
}

const DB_NAME = 'astra_photo_studio_db';
const DB_VERSION = 1;
const STORE_NAME = 'all_photos';
const MAX_STORED_PHOTOS = 30;
const FALLBACK_LS_KEY = 'astra_photo_thumbnails_v2';
const MAX_FALLBACK_TOTAL_CHARS = 110 * 1024;

function openPhotoDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
            store.createIndex('createdAt', 'createdAt', { unique: false });
          }
        } catch {
          // ignore upgrade failures
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function compressThumbnailForFallback(dataUrl: string): Promise<string> {
  if (typeof window === 'undefined' || !dataUrl.startsWith('data:image/')) {
    return '';
  }
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width || 512;
          const h = img.naturalHeight || img.height || 512;
          const maxDim = 480;
          const scale = Math.min(1, maxDim / Math.max(w, h));
          const cw = Math.max(64, Math.round(w * scale));
          const ch = Math.max(64, Math.round(h * scale));
          const canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve('');
            return;
          }
          ctx.drawImage(img, 0, 0, cw, ch);
          const jpg = canvas.toDataURL('image/jpeg', 0.72);
          resolve(jpg.length <= MAX_FALLBACK_TOTAL_CHARS ? jpg : '');
        } catch {
          resolve('');
        }
      };
      img.onerror = () => resolve('');
      img.src = dataUrl;
    } catch {
      resolve('');
    }
  });
}

function readFallbackLocalThumbnails(): StoredPhotoItem[] {
  try {
    const raw = window.localStorage.getItem(FALLBACK_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredPhotoItem[]) : [];
  } catch {
    return [];
  }
}

function writeFallbackLocalThumbnails(items: StoredPhotoItem[]): void {
  try {
    const trimmed: StoredPhotoItem[] = [];
    let runningBytes = 2;
    for (const item of items.slice(0, 8)) {
      if (!item.imageDataUrl || item.imageDataUrl.length > 90 * 1024) continue;
      const serialized = JSON.stringify(item);
      if (runningBytes + serialized.length > MAX_FALLBACK_TOTAL_CHARS) break;
      trimmed.push(item);
      runningBytes += serialized.length + 1;
    }
    window.localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(trimmed));
  } catch {
    // Never crash generation on QuotaExceededError
  }
}

export async function loadAllPhotoHistory(): Promise<StoredPhotoItem[]> {
  try {
    const db = await openPhotoDb();
    if (db) {
      const rows = await new Promise<StoredPhotoItem[]>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const req = store.getAll();
          req.onsuccess = () => {
            const list = Array.isArray(req.result) ? (req.result as StoredPhotoItem[]) : [];
            list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
            resolve(list.slice(0, MAX_STORED_PHOTOS));
          };
          req.onerror = () => resolve([]);
        } catch {
          resolve([]);
        }
      });
      try {
        db.close();
      } catch {
        // ignore close errors
      }
      if (rows.length > 0) return rows;
    }
  } catch {
    // fallback safely below
  }
  return readFallbackLocalThumbnails();
}

export async function savePhotoToHistoryDb(item: StoredPhotoItem): Promise<void> {
  try {
    const db = await openPhotoDb();
    if (db) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          store.put(item);
          const allReq = store.getAll();
          allReq.onsuccess = () => {
            const list = Array.isArray(allReq.result) ? (allReq.result as StoredPhotoItem[]) : [];
            if (list.length > MAX_STORED_PHOTOS) {
              list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
              for (const stale of list.slice(MAX_STORED_PHOTOS)) {
                store.delete(stale.id);
              }
            }
          };
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
          tx.onabort = () => resolve();
        } catch {
          resolve();
        }
      });
      try {
        db.close();
      } catch {
        // ignore
      }
      return;
    }
  } catch {
    // fallback safely below
  }

  try {
    const compactImg = await compressThumbnailForFallback(item.imageDataUrl);
    if (compactImg) {
      const existing = readFallbackLocalThumbnails();
      writeFallbackLocalThumbnails([{ ...item, imageDataUrl: compactImg }, ...existing]);
    }
  } catch {
    // never throw from storage
  }
}

export async function deletePhotoFromHistoryDb(id: string): Promise<void> {
  try {
    const db = await openPhotoDb();
    if (db) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
      try {
        db.close();
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }
  try {
    const remaining = readFallbackLocalThumbnails().filter((item) => item.id !== id);
    writeFallbackLocalThumbnails(remaining);
  } catch {
    // ignore
  }
}

export async function clearAllPhotoHistoryDb(): Promise<void> {
  try {
    const db = await openPhotoDb();
    if (db) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
      try {
        db.close();
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }
  try {
    window.localStorage.removeItem(FALLBACK_LS_KEY);
  } catch {
    // ignore
  }
}
