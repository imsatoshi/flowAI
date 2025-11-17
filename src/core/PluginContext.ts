import type { App, Plugin } from 'obsidian';
import type { FlowAIPluginSettings } from '@/types';

export interface PluginContext {
  plugin: Plugin;
  app: App;
  settings: FlowAIPluginSettings;
}

export class PluginContextImpl implements PluginContext {
  constructor(
    public plugin: Plugin,
    public app: App,
    public settings: FlowAIPluginSettings,
  ) {}

  updateSettings(settings: FlowAIPluginSettings): void {
    this.settings = settings;
  }
}