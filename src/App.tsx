import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import NoteView from './components/NoteView';
import BottomNav from './components/BottomNav';
import TtsSettingsSheet from './components/TtsSettingsSheet';
import { notesData } from './data';
import { getProgress, saveProgress, getTtsSettings, saveTtsSettings } from './utils/storage';
import { loadVoices } from './utils/tts';
import { SidebarFilter, TtsSettings, UserProgress } from './types';

const App: React.FC = () => {
  const [selectedNoteId, setSelectedNoteId] = useState<string>(notesData[0].id);
  const [progress, setProgress] = useState<UserProgress>({ read: [], favorites: [] });
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [sidebarFilter, setSidebarFilter] = useState<SidebarFilter>('all');
  const [autoFocusSearch, setAutoFocusSearch] = useState(false);
  const [tts, setTts] = useState<TtsSettings>({ enabled: true, rate: 0.9, voiceURI: null });
  const [isTtsSheetOpen, setIsTtsSheetOpen] = useState(false);

  useEffect(() => {
    setProgress(getProgress());
    setTts(getTtsSettings());
    // Warm up the voice list so the first tap speaks immediately.
    loadVoices();
  }, []);

  const handleToggleFavorite = () => {
    const newFavorites = progress.favorites.includes(selectedNoteId)
      ? progress.favorites.filter(id => id !== selectedNoteId)
      : [...progress.favorites, selectedNoteId];

    const newProgress = { ...progress, favorites: newFavorites };
    setProgress(newProgress);
    saveProgress(newProgress);
  };

  const handleToggleRead = () => {
    const newRead = progress.read.includes(selectedNoteId)
      ? progress.read.filter(id => id !== selectedNoteId)
      : [...progress.read, selectedNoteId];

    const newProgress = { ...progress, read: newRead };
    setProgress(newProgress);
    saveProgress(newProgress);
  };

  const handleTtsChange = (next: TtsSettings) => {
    setTts(next);
    saveTtsSettings(next);
  };

  const openSidebar = (filter: SidebarFilter, focusSearch = false) => {
    setSidebarFilter(filter);
    setAutoFocusSearch(focusSearch);
    setIsMobileMenuOpen(true);
  };

  const closeSidebar = () => {
    setIsMobileMenuOpen(false);
    setAutoFocusSearch(false);
  };

  const selectedNote = notesData.find(n => n.id === selectedNoteId) || notesData[0];

  return (
    <div className="flex h-screen w-full bg-gray-50">
      <Sidebar
        notes={notesData}
        selectedId={selectedNoteId}
        onSelect={setSelectedNoteId}
        favorites={progress.favorites}
        read={progress.read}
        isOpen={isMobileMenuOpen}
        onClose={closeSidebar}
        filter={sidebarFilter}
        onFilterChange={setSidebarFilter}
        autoFocusSearch={autoFocusSearch}
      />

      <NoteView
        note={selectedNote}
        isFavorite={progress.favorites.includes(selectedNoteId)}
        isRead={progress.read.includes(selectedNoteId)}
        onToggleFavorite={handleToggleFavorite}
        onToggleRead={handleToggleRead}
        onMenuClick={() => openSidebar('all')}
        tts={tts}
        onOpenTtsSettings={() => setIsTtsSheetOpen(true)}
      />

      <BottomNav
        onBrowse={() => openSidebar('all')}
        onSearch={() => openSidebar('all', true)}
        onFavorites={() => openSidebar('favorites')}
        onListen={() => setIsTtsSheetOpen(true)}
      />

      <TtsSettingsSheet
        isOpen={isTtsSheetOpen}
        onClose={() => setIsTtsSheetOpen(false)}
        settings={tts}
        onChange={handleTtsChange}
      />
    </div>
  );
};

export default App;
