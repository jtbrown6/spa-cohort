export interface NoteData {
  id: string;
  title: string;
  subtitle: string;
  content: string; // HTML content
}

export interface UserProgress {
  read: string[]; // Array of IDs
  favorites: string[]; // Array of IDs
}

export interface TtsSettings {
  enabled: boolean; // tap-to-hear on/off
  rate: number; // 0.5 - 1.0 typical
  voiceURI: string | null; // preferred voice, null = auto
}

export type SidebarFilter = 'all' | 'favorites' | 'unread';
