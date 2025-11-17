import { EventBus } from '@/core/EventBus';

describe('EventBus', () => {
  let eventBus: EventBus;

  beforeEach(() => {
    eventBus = new EventBus();
  });

  afterEach(() => {
    eventBus.removeAllListeners();
  });

  describe('on and emit', () => {
    it('should register event listener and emit events', () => {
      const mockCallback = jest.fn();
      const testData = { symbol: '@', position: { line: 1, ch: 5 } };

      eventBus.on('symbol-detected', mockCallback);
      eventBus.emit('symbol-detected', testData);

      expect(mockCallback).toHaveBeenCalledWith(testData);
      expect(mockCallback).toHaveBeenCalledTimes(1);
    });

    it('should handle multiple listeners for same event', () => {
      const mockCallback1 = jest.fn();
      const mockCallback2 = jest.fn();
      const testData = { symbol: '#', position: { line: 2, ch: 10 } };

      eventBus.on('symbol-detected', mockCallback1);
      eventBus.on('symbol-detected', mockCallback2);
      eventBus.emit('symbol-detected', testData);

      expect(mockCallback1).toHaveBeenCalledWith(testData);
      expect(mockCallback2).toHaveBeenCalledWith(testData);
      expect(mockCallback1).toHaveBeenCalledTimes(1);
      expect(mockCallback2).toHaveBeenCalledTimes(1);
    });

    it('should return unsubscribe function', () => {
      const mockCallback = jest.fn();
      const testData = { symbol: '@', position: { line: 1, ch: 5 } };

      const unsubscribe = eventBus.on('symbol-detected', mockCallback);
      eventBus.emit('symbol-detected', testData);
      expect(mockCallback).toHaveBeenCalledTimes(1);

      unsubscribe();
      eventBus.emit('symbol-detected', testData);
      expect(mockCallback).toHaveBeenCalledTimes(1); // Should not be called again
    });
  });

  describe('off', () => {
    it('should remove specific event listener', () => {
      const mockCallback = jest.fn();
      const testData = { symbol: '@', position: { line: 1, ch: 5 } };

      eventBus.on('symbol-detected', mockCallback);
      eventBus.emit('symbol-detected', testData);
      expect(mockCallback).toHaveBeenCalledTimes(1);

      eventBus.off('symbol-detected', mockCallback);
      eventBus.emit('symbol-detected', testData);
      expect(mockCallback).toHaveBeenCalledTimes(1); // Should not be called again
    });
  });

  describe('once', () => {
    it('should execute listener only once', () => {
      const mockCallback = jest.fn();
      const testData = { symbol: '@', position: { line: 1, ch: 5 } };

      eventBus.once('symbol-detected', mockCallback);

      eventBus.emit('symbol-detected', testData);
      eventBus.emit('symbol-detected', testData);
      eventBus.emit('symbol-detected', testData);

      expect(mockCallback).toHaveBeenCalledTimes(1);
      expect(mockCallback).toHaveBeenCalledWith(testData);
    });

    it('should return unsubscribe function that works', () => {
      const mockCallback = jest.fn();
      const testData = { symbol: '@', position: { line: 1, ch: 5 } };

      const unsubscribe = eventBus.once('symbol-detected', mockCallback);

      unsubscribe(); // Unsubscribe before emitting
      eventBus.emit('symbol-detected', testData);

      expect(mockCallback).not.toHaveBeenCalled();
    });
  });

  describe('removeAllListeners', () => {
    it('should remove all listeners for specific event', () => {
      const mockCallback1 = jest.fn();
      const mockCallback2 = jest.fn();
      const testData = { symbol: '@', position: { line: 1, ch: 5 } };

      eventBus.on('symbol-detected', mockCallback1);
      eventBus.on('symbol-detected', mockCallback2);

      eventBus.removeAllListeners('symbol-detected');
      eventBus.emit('symbol-detected', testData);

      expect(mockCallback1).not.toHaveBeenCalled();
      expect(mockCallback2).not.toHaveBeenCalled();
    });

    it('should remove all listeners for all events when no event specified', () => {
      const mockCallback1 = jest.fn();
      const mockCallback2 = jest.fn();
      const testData1 = { symbol: '@', position: { line: 1, ch: 5 } };
      const testData2 = { request: {} as any };

      eventBus.on('symbol-detected', mockCallback1);
      eventBus.on('stream-started', mockCallback2);

      eventBus.removeAllListeners();
      eventBus.emit('symbol-detected', testData1);
      eventBus.emit('stream-started', testData2);

      expect(mockCallback1).not.toHaveBeenCalled();
      expect(mockCallback2).not.toHaveBeenCalled();
    });
  });

  describe('listenerCount', () => {
    it('should return correct listener count', () => {
      const mockCallback1 = jest.fn();
      const mockCallback2 = jest.fn();

      expect(eventBus.listenerCount('symbol-detected')).toBe(0);

      eventBus.on('symbol-detected', mockCallback1);
      expect(eventBus.listenerCount('symbol-detected')).toBe(1);

      eventBus.on('symbol-detected', mockCallback2);
      expect(eventBus.listenerCount('symbol-detected')).toBe(2);

      eventBus.off('symbol-detected', mockCallback1);
      expect(eventBus.listenerCount('symbol-detected')).toBe(1);
    });
  });

  describe('error handling', () => {
    it('should handle errors in event listeners gracefully', () => {
      const errorCallback = jest.fn(() => {
        throw new Error('Test error');
      });
      const normalCallback = jest.fn();

      eventBus.on('symbol-detected', errorCallback);
      eventBus.on('symbol-detected', normalCallback);

      // Should not throw, but second listener should still be called
      expect(() => {
        eventBus.emit('symbol-detected', { symbol: '@', position: { line: 1, ch: 5 } });
      }).not.toThrow();

      expect(normalCallback).toHaveBeenCalled();
    });
  });
});