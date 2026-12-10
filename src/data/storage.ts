/**
 * Camada de persistência. A aplicação só conhece a interface StorageAdapter;
 * para trocar o LocalStorage por uma API/banco de dados com autenticação,
 * basta implementar outro adaptador (os métodos já são assíncronos).
 */
import type { AppData } from '../domain/types';

export interface StorageAdapter {
  load(): Promise<Partial<AppData> | null>;
  save(data: AppData): Promise<void>;
  clear(): Promise<void>;
}

const KEY = 'racha-facil:v1';

export class LocalStorageAdapter implements StorageAdapter {
  async load(): Promise<Partial<AppData> | null> {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      return data && typeof data === 'object' ? (data as Partial<AppData>) : null;
    } catch {
      return null;
    }
  }

  async save(data: AppData): Promise<void> {
    localStorage.setItem(KEY, JSON.stringify(data));
  }

  async clear(): Promise<void> {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* armazenamento indisponível */
    }
  }
}

export const storage: StorageAdapter = new LocalStorageAdapter();
