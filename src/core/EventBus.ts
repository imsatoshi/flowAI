import { EventEmitter } from 'eventemitter3';
import type { FlowAIEventMap } from '@/types';

export type EventKey = keyof FlowAIEventMap;
export type EventCallback<T extends EventKey> = (data: FlowAIEventMap[T]) => void;

export interface IEventBus {
  on<T extends EventKey>(event: T, callback: EventCallback<T>): () => void;
  off<T extends EventKey>(event: T, callback: EventCallback<T>): void;
  emit<T extends EventKey>(event: T, data: FlowAIEventMap[T]): void;
  once<T extends EventKey>(event: T, callback: EventCallback<T>): () => void;
}

export class EventBus implements IEventBus {
  private emitter = new EventEmitter();

  on<T extends EventKey>(event: T, callback: EventCallback<T>): () => void {
    this.emitter.on(event, callback);
    return () => this.off(event, callback);
  }

  off<T extends EventKey>(event: T, callback: EventCallback<T>): void {
    this.emitter.off(event, callback);
  }

  emit<T extends EventKey>(event: T, data: FlowAIEventMap[T]): void {
    this.emitter.emit(event, data);
  }

  once<T extends EventKey>(event: T, callback: EventCallback<T>): () => void {
    const unsubscribe = this.on(event, (data) => {
      callback(data);
      unsubscribe();
    });
    return unsubscribe;
  }

  removeAllListeners(event?: EventKey): void {
    if (event) {
      this.emitter.removeAllListeners(event);
    } else {
      this.emitter.removeAllListeners();
    }
  }

  listenerCount(event: EventKey): number {
    return this.emitter.listenerCount(event);
  }
}

export const eventBus = new EventBus();