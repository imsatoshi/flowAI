import { Platform } from 'obsidian';

export interface ISecureStorage {
  store(key: string, value: string): Promise<void>;
  retrieve(key: string): Promise<string | null>;
  remove(key: string): Promise<void>;
  clear(): Promise<void>;
  isAvailable(): boolean;
}

export class SecureStorage implements ISecureStorage {
  private storage: Record<string, string> = {};
  private isSecure: boolean;

  constructor() {
    this.isSecure = this.checkSecureStorageAvailability();
  }

  async store(key: string, value: string): Promise<void> {
    try {
      if (this.isSecure && Platform.isDesktop) {
        // Use Electron's safeStorage if available
        const { safeStorage } = require('electron');
        if (safeStorage?.isEncryptionAvailable()) {
          const encrypted = safeStorage.encryptString(value);
          this.storage[key] = encrypted.toString('base64');
          return;
        }
      }

      // Fallback to simple obfuscation (not truly secure)
      this.storage[key] = btoa(value);
    } catch (error) {
      console.error('Failed to store value securely:', error);
      // Fallback to base64 encoding
      this.storage[key] = btoa(value);
    }
  }

  async retrieve(key: string): Promise<string | null> {
    try {
      const encrypted = this.storage[key];
      if (!encrypted) return null;

      if (this.isSecure && Platform.isDesktop) {
        // Use Electron's safeStorage if available
        const { safeStorage } = require('electron');
        if (safeStorage?.isEncryptionAvailable()) {
          const decrypted = safeStorage.decryptString(Buffer.from(encrypted, 'base64'));
          return decrypted;
        }
      }

      // Fallback to base64 decoding
      return atob(encrypted);
    } catch (error) {
      console.error('Failed to retrieve value securely:', error);
      return null;
    }
  }

  async remove(key: string): Promise<void> {
    delete this.storage[key];
  }

  async clear(): Promise<void> {
    this.storage = {};
  }

  isAvailable(): boolean {
    return true; // Always available, but security level varies
  }

  private checkSecureStorageAvailability(): boolean {
    try {
      if (!Platform.isDesktop) return false;

      const { safeStorage } = require('electron');
      return safeStorage?.isEncryptionAvailable() ?? false;
    } catch {
      return false;
    }
  }

  getSecurityLevel(): 'secure' | 'obfuscated' | 'none' {
    if (this.isSecure && Platform.isDesktop) return 'secure';
    return 'obfuscated';
  }
}

export class InMemoryStorage implements ISecureStorage {
  private storage = new Map<string, string>();

  async store(key: string, value: string): Promise<void> {
    this.storage.set(key, value);
  }

  async retrieve(key: string): Promise<string | null> {
    return this.storage.get(key) ?? null;
  }

  async remove(key: string): Promise<void> {
    this.storage.delete(key);
  }

  async clear(): Promise<void> {
    this.storage.clear();
  }

  isAvailable(): boolean {
    return true;
  }
}

// Factory function to create appropriate storage based on environment
export const createSecureStorage = (): ISecureStorage => {
  return new SecureStorage();
};