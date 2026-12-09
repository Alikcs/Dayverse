import type { AvatarStore } from '../../ports/storage';

export class IndexedDbAvatarStore implements AvatarStore {
  private connection: Promise<IDBDatabase> | null = null;
  constructor(private readonly namespace: string) {}

  private open(): Promise<IDBDatabase> {
    if (!this.connection) {
      this.connection = new Promise((resolve, reject) => {
        if (!globalThis.indexedDB) {
          reject(
            new Error(
              'Браузер не поддерживает хранение изображений. Профиль можно сохранить без аватара.',
            ),
          );
          return;
        }
        const request = indexedDB.open(`${this.namespace}:assets`, 1);
        request.onupgradeneeded = () => {
          request.result.createObjectStore('avatars');
        };
        request.onerror = () =>
          reject(new Error('Не удалось открыть хранилище аватаров. Изменения не сохранены.'));
        request.onblocked = () =>
          reject(
            new Error(
              'Хранилище изображений занято. Закройте другие вкладки приложения и повторите.',
            ),
          );
        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => {
            db.close();
            this.connection = null;
          };
          resolve(db);
        };
      });
      this.connection.catch(() => {
        this.connection = null;
      });
    }
    return this.connection;
  }

  private async write(operation: (store: IDBObjectStore) => void): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('avatars', 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () =>
        reject(
          new Error('Не удалось сохранить изображение. Проверьте свободное место в браузере.'),
        );
      try {
        operation(tx.objectStore('avatars'));
      } catch {
        tx.abort();
        reject(new Error('Не удалось записать изображение. Профиль не изменён.'));
      }
    });
  }

  put(id: string, blob: Blob): Promise<void> {
    return this.write((store) => {
      store.put(blob, id);
    });
  }
  remove(id: string): Promise<void> {
    return this.write((store) => {
      store.delete(id);
    });
  }
  clear(): Promise<void> {
    return this.write((store) => {
      store.clear();
    });
  }

  async get(id: string): Promise<Blob | null> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('avatars', 'readonly');
      const request = tx.objectStore('avatars').get(id);
      request.onsuccess = () => resolve(request.result instanceof Blob ? request.result : null);
      request.onerror = () =>
        reject(new Error('Не удалось прочитать аватар. Остальные данные доступны.'));
      tx.onabort = () => reject(new Error('Чтение аватара прервано.'));
    });
  }
}
