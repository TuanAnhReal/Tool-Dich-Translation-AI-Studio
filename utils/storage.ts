

const DB_NAME = 'TranslationAppDB';
const STORE_NAME = 'app_session';
const DB_VERSION = 1;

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
        // Explicitly reject with the error from the request
        reject((event.target as IDBOpenDBRequest).error);
      };

      request.onsuccess = () => resolve(request.result);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
    } catch (e) {
      // Catch synchronous errors (e.g. SecurityError from restricted context)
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
        
        // Quan trọng: Đóng kết nối ngay sau khi transaction hoàn tất để tránh block lệnh xóa sau này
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

export const clearDatabase = async (): Promise<void> => {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      resolve();
      return;
    }
    
    // Đóng mọi kết nối đang mở nếu có thể (dù initDB đã handle close, nhưng để chắc chắn)
    // Chúng ta sẽ gọi trực tiếp lệnh deleteDatabase
    
    const delReq = window.indexedDB.deleteDatabase(DB_NAME);

    delReq.onsuccess = () => {
        console.log("Database deleted successfully");
        resolve();
    };

    delReq.onerror = (e) => {
        console.error("Error deleting database:", e);
        resolve(); // Resolve anyway to continue reset process
    };

    delReq.onblocked = () => {
        console.warn("Delete Database blocked. Attempting to reload anyway.");
        resolve(); // Nếu bị block do tab khác, vẫn resolve để tiếp tục các bước reset khác
    };
  });
};
