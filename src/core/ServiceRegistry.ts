import type { Constructor } from '@/types/common';

export interface ServiceDescriptor {
  token: string | symbol;
  implementation: Constructor<any>;
  instance?: any;
  singleton: boolean;
  dependencies?: (string | symbol)[];
}

export class ServiceRegistry {
  private services = new Map<string | symbol, ServiceDescriptor>();
  private instances = new Map<string | symbol, any>();

  register<T>(
    token: string | symbol,
    implementation: Constructor<T>,
    options: {
      singleton?: boolean;
      dependencies?: (string | symbol)[];
    } = {},
  ): void {
    this.services.set(token, {
      token,
      implementation,
      singleton: options.singleton ?? true,
      dependencies: options.dependencies ?? [],
    });
  }

  resolve<T>(token: string | symbol): T {
    const descriptor = this.services.get(token);
    if (!descriptor) {
      throw new Error(`Service not found: ${String(token)}`);
    }

    if (descriptor.singleton && this.instances.has(token)) {
      return this.instances.get(token);
    }

    const dependencies = descriptor.dependencies?.map(dep => this.resolve(dep)) ?? [];
    const instance = new descriptor.implementation(...dependencies);

    if (descriptor.singleton) {
      this.instances.set(token, instance);
    }

    return instance;
  }

  clear(): void {
    this.instances.clear();
  }

  has(token: string | symbol): boolean {
    return this.services.has(token);
  }
}

export const serviceRegistry = new ServiceRegistry();