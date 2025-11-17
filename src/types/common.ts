export type Constructor<T = {}> = new (...args: any[]) => T;
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

export type Nullable<T> = T | null;
export type Optional<T> = T | undefined;
export type Maybe<T> = T | null | undefined;

export type Result<T, E = Error> =
  | { success: true; data: T }
  | { success: false; error: E };

export type AsyncResult<T, E = Error> = Promise<Result<T, E>>;

export interface IDisposable {
  dispose(): void | Promise<void>;
}

export interface IClonable<T> {
  clone(): T;
}

export type EventHandler<T = void> = (data: T) => void | Promise<void>;

export type UnsubscribeFunction = () => void;