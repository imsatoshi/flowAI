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
    this.emitter.on(event as string, callback as any);
    return () => this.off(event, callback);
  }

  off<T extends EventKey>(event: T, callback: EventCallback<T>): void {
    this.emitter.off(event as string, callback as any);
  }

  emit<T extends EventKey>(event: T, data: FlowAIEventMap[T]): void {
    this.emitter.emit(event as string, data);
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
      this.emitter.removeAllListeners(event as string);
    } else {
      this.emitter.removeAllListeners();
    }
  }

  listenerCount(event: EventKey): number {
    return this.emitter.listenerCount(event as string);
  }
}

export const eventBus = new EventBus();