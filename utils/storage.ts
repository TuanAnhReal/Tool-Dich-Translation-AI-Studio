import { ProjectItem } from '../types';

const DB_NAME = 'TranslationAppDB';
const STORE_NAME = 'app_session';
const PROJECTS_STORE = 'app_projects';
const CACHE_STORE = 'translation_cache';
const DB_VERSION = 2;

export const initDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    // Check if indexedDB is available
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error("IndexedDB not supported"));
      return;
    }

    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = (event) => {
        reject((event.target as IDBOpenDBRequest).error);
      };

      request.onsuccess = () => resolve(request.result);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
        if (!db.objectStoreNames.contains(PROJECTS_STORE)) {
          db.createObjectStore(PROJECTS_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(CACHE_STORE)) {
          db.createObjectStore(CACHE_STORE);
        }
      };
    } catch (e) {
      reject(e);
    }
  });
};

export const saveToStorage = async (key: string, data: any): Promise<void> => {
  try {
    const db = await initDB();
    return new Promise((resolve, reject) => {
      try {
        const transaction = db.transaction(STORE_NAME, 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.put(data, key);

        request.onerror = () => {
            reject(request.error);
            db.close();
        };
        request.onsuccess = () => {
            resolve();
        };
        
        transaction.oncomplete = () => {
            db.close();
        };
      } catch (e) {
        db.close();
        reject(e);
      }
    });
  } catch (error) {
    console.warn('Lỗi lưu trữ (Có thể do chế độ ẩn danh/Private Mode):', error);
  }
};

export const loadFromStorage = async (key: string): Promise<any> => {
  try {
    const db = await initDB();
    return new Promise((resolve, reject) => {
      try {
        const transaction = db.transaction(STORE_NAME, 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.get(key);

        request.onerror = () => {
            reject(request.error);
            db.close();
        };
        request.onsuccess = () => resolve(request.result);
        
        transaction.oncomplete = () => {
            db.close();
        };
      } catch (e) {
        db.close();
        reject(e);
      }
    });
  } catch (error) {
    console.warn('Lỗi đọc lưu trữ (Có thể do chế độ ẩn danh/Private Mode):', error);
    return null;
  }
};

// =============================================================================
// SPRINT 3 — B6: TRANSLATION CACHE (Content Hash Caching)
// =============================================================================

/**
 * Tính mã SHA-256 nhanh cho content + prompt + dictionary
 */
export const generateContentHash = async (content: string, prompt: string, dictionary: string): Promise<string> => {
  try {
    const msgBuffer = new TextEncoder().encode(`${content.trim()}::${prompt.trim()}::${dictionary.trim()}`);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  } catch (e) {
    // Fallback simple hash if SubtleCrypto fails
    let hash = 0;
    const str = `${content}::${prompt}::${dictionary}`;
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) - hash) + str.charCodeAt(i);
      hash |= 0;
    }
    return `simple_${Math.abs(hash)}`;
  }
};

export const getCachedTranslation = async (hash: string): Promise<{ text: string; model: string } | null> => {
  try {
    const db = await initDB();
    return new Promise((resolve) => {
      try {
        if (!db.objectStoreNames.contains(CACHE_STORE)) {
          db.close();
          resolve(null);
          return;
        }
        const transaction = db.transaction(CACHE_STORE, 'readonly');
        const store = transaction.objectStore(CACHE_STORE);
        const request = store.get(hash);

        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => resolve(null);
        transaction.oncomplete = () => db.close();
      } catch {
        db.close();
        resolve(null);
      }
    });
  } catch {
    return null;
  }
};

export const setCachedTranslation = async (hash: string, text: string, model: string): Promise<void> => {
  try {
    const db = await initDB();
    return new Promise((resolve) => {
      try {
        if (!db.objectStoreNames.contains(CACHE_STORE)) {
          db.close();
          resolve();
          return;
        }
        const transaction = db.transaction(CACHE_STORE, 'readwrite');
        const store = transaction.objectStore(CACHE_STORE);
        store.put({ text, model, timestamp: Date.now() }, hash);
        transaction.oncomplete = () => {
          db.close();
          resolve();
        };
        transaction.onerror = () => {
          db.close();
          resolve();
        };
      } catch {
        db.close();
        resolve();
      }
    });
  } catch {
    // Ignore cache write errors
  }
};

export const clearTranslationCache = async (): Promise<void> => {
  try {
    const db = await initDB();
    return new Promise((resolve) => {
      try {
        if (!db.objectStoreNames.contains(CACHE_STORE)) {
          db.close();
          resolve();
          return;
        }
        const transaction = db.transaction(CACHE_STORE, 'readwrite');
        const store = transaction.objectStore(CACHE_STORE);
        store.clear();
        transaction.oncomplete = () => {
          db.close();
          resolve();
        };
      } catch {
        db.close();
        resolve();
      }
    });
  } catch {
    // Ignore
  }
};

// =============================================================================
// SPRINT 3 — C3: MULTI-PROJECT MANAGEMENT
// =============================================================================

export const getProjectsList = async (): Promise<ProjectItem[]> => {
  try {
    const db = await initDB();
    return new Promise((resolve) => {
      try {
        if (!db.objectStoreNames.contains(PROJECTS_STORE)) {
          db.close();
          resolve([]);
          return;
        }
        const transaction = db.transaction(PROJECTS_STORE, 'readonly');
        const store = transaction.objectStore(PROJECTS_STORE);
        const request = store.getAll();

        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => resolve([]);
        transaction.oncomplete = () => db.close();
      } catch {
        db.close();
        resolve([]);
      }
    });
  } catch {
    return [];
  }
};

export const saveProjectItem = async (project: ProjectItem): Promise<void> => {
  try {
    const db = await initDB();
    return new Promise((resolve, reject) => {
      try {
        const transaction = db.transaction(PROJECTS_STORE, 'readwrite');
        const store = transaction.objectStore(PROJECTS_STORE);
        store.put(project);
        transaction.oncomplete = () => {
          db.close();
          resolve();
        };
        transaction.onerror = () => {
          db.close();
          reject(transaction.error);
        };
      } catch (e) {
        db.close();
        reject(e);
      }
    });
  } catch (e) {
    console.warn("Lỗi lưu dự án:", e);
  }
};

export const deleteProjectItem = async (projectId: string, storageKey: string): Promise<void> => {
  try {
    const db = await initDB();
    return new Promise((resolve) => {
      try {
        const transaction = db.transaction([PROJECTS_STORE, STORE_NAME], 'readwrite');
        const projectsStore = transaction.objectStore(PROJECTS_STORE);
        const sessionStore = transaction.objectStore(STORE_NAME);

        projectsStore.delete(projectId);
        sessionStore.delete(storageKey);

        transaction.oncomplete = () => {
          db.close();
          resolve();
        };
        transaction.onerror = () => {
          db.close();
          resolve();
        };
      } catch {
        db.close();
        resolve();
      }
    });
  } catch {
    // Ignore
  }
};

export const clearDatabase = async (): Promise<void> => {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      resolve();
      return;
    }
    
    const delReq = window.indexedDB.deleteDatabase(DB_NAME);

    delReq.onsuccess = () => {
        console.log("Database deleted successfully");
        resolve();
    };

    delReq.onerror = (e) => {
        console.error("Error deleting database:", e);
        resolve();
    };

    delReq.onblocked = () => {
        console.warn("Delete Database blocked.");
        resolve();
    };
  });
};

