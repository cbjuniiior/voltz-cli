import { create } from 'zustand';
import type { Settings } from '@shared/types';
import { DEFAULT_TERMINAL_THEME_ID } from '@/lib/terminalThemes';

const DEFAULT_SETTINGS: Settings = {
  rootFolders: [],
  claudePath: null,
  claudeCommand: 'claude',
  defaultShell: 'pwsh',
  fontSize: 13,
  theme: 'dark',
  terminalTheme: DEFAULT_TERMINAL_THEME_ID,
  editorAutoSave: false,
  editorAutoSaveDelayMs: 800,
  whisperApiKey: null,
  whisperApiBase: 'https://api.groq.com/openai/v1',
  whisperModel: 'whisper-large-v3-turbo',
  notifyClaudeIdle: true,
  autoOpenBrowserOnDev: true,
  recentProjects: [],
};

interface SettingsStore {
  settings: Settings;
  loaded: boolean;
  load: () => Promise<void>;
  update: (patch: Partial<Settings>) => Promise<void>;
}

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  loaded: false,
  async load() {
    let stored: Partial<Settings> | undefined;
    try {
      const raw = await window.api.store.get<unknown>('settings');
      // Só mescla se for um objeto de verdade — array/string/null corromperiam o spread.
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        stored = raw as Partial<Settings>;
      }
    } catch {
      stored = undefined;
    }
    set({ settings: { ...DEFAULT_SETTINGS, ...(stored ?? {}) }, loaded: true });
  },
  async update(patch) {
    const next = { ...get().settings, ...patch };
    set({ settings: next });
    await window.api.store.set('settings', next);
  },
}));
