import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import NoteView from './components/NoteView';
import { notesData } from './data';
import { getProgress, saveProgress } from './utils/storage';
import { UserProgress } from './types';

const App: React.FC = () => {
  const [selectedNoteId, setSelectedNoteId] = useState<string>(notesData[0].id);
  const [progress, setProgress] = useState<UserProgress>({ read: [], favorites: [] });
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    const savedProgress = getProgress();
    setProgress(savedProgress);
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
        onClose={() => setIsMobileMenuOpen(false)}
      />
      
      <NoteView 
        note={selectedNote}
        isFavorite={progress.favorites.includes(selectedNoteId)}
        isRead={progress.read.includes(selectedNoteId)}
        onToggleFavorite={handleToggleFavorite}
        onToggleRead={handleToggleRead}
        onMenuClick={() => setIsMobileMenuOpen(true)}
      />
    </div>
  );
};

export default App;
