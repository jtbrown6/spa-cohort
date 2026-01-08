import { UserProgress } from '../types';

const STORAGE_KEY = 'spanish_notes_progress';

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
