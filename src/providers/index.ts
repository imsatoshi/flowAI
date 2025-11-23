export * from './AIStreamProvider';
export * from './OpenAIProvider';
export * from './DoubaoProvider';
export * from './KimiProvider';
export * from './GeminiProvider';
export * from './QwenProvider';
export * from './CustomProvider';

import type { ProviderConfig } from '@/types';
import { OpenAIProvider } from './OpenAIProvider';
import { DoubaoProvider } from './DoubaoProvider';
import { KimiProvider } from './KimiProvider';
import { GeminiProvider } from './GeminiProvider';
import { QwenProvider } from './QwenProvider';
import { CustomProvider } from './CustomProvider';
import type { BaseAIProvider } from './AIStreamProvider';

export class ProviderFactory {
  static createProvider(config: ProviderConfig): BaseAIProvider {
    switch (config.type) {
      case 'openai':
        return new OpenAIProvider(config);
      case 'doubao':
        return new DoubaoProvider(config);
      case 'kimi':
        return new KimiProvider(config);
      case 'gemini':
        return new GeminiProvider(config);
      case 'qwen':
        return new QwenProvider(config);
      case 'custom':
        return new CustomProvider(config);
      default:
        throw new Error(`Unsupported provider type: ${config.type}`);
    }
  }

  static getAvailableProviderTypes(): string[] {
    return ['openai', 'doubao', 'kimi', 'gemini', 'qwen', 'custom'];
  }
}
