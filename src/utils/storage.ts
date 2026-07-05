import { TtsSettings, UserProgress } from '../types';

const STORAGE_KEY = 'spanish_notes_progress';
const TTS_KEY = 'spanish_notes_tts';

export const getProgress = (): UserProgress => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : { read: [], favorites: [] };
  } catch {
    return { read: [], favorites: [] };
  }
};

export const saveProgress = (progress: UserProgress) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
};

export const DEFAULT_TTS: TtsSettings = {
  enabled: true,
  rate: 0.9,
  voiceURI: null,
};

export const getTtsSettings = (): TtsSettings => {
  try {
    const saved = localStorage.getItem(TTS_KEY);
    return saved ? { ...DEFAULT_TTS, ...JSON.parse(saved) } : DEFAULT_TTS;
  } catch {
    return DEFAULT_TTS;
  }
};

export const saveTtsSettings = (settings: TtsSettings) => {
  localStorage.setItem(TTS_KEY, JSON.stringify(settings));
};
