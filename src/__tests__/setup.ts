// Jest setup file
import 'jest';

// Mock Obsidian API
global.window = window;
global.document = document;

// Ensure FormData/File are available in the Node test runtime
if (typeof global.FormData === 'undefined' && typeof window.FormData !== 'undefined') {
  global.FormData = window.FormData;
}

if (typeof global.File === 'undefined' && typeof window.File !== 'undefined') {
  global.File = window.File;
}

// Mock Electron APIs
Object.defineProperty(window, 'require', {
  value: jest.fn(() => ({
    safeStorage: {
      isEncryptionAvailable: () => true,
      encryptString: (str: string) => Buffer.from(str),
      decryptString: (buffer: Buffer) => buffer.toString(),
    },
  })),
  writable: true,
});

// Mock fetch API
global.fetch = jest.fn();

// Mock console methods to reduce noise in tests
global.console = {
  ...console,
  log: jest.fn(),
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};
