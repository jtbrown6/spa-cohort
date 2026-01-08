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
