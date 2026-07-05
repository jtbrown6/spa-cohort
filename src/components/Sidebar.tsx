import React, { useEffect, useRef, useState } from 'react';
import { NoteData, SidebarFilter } from '../types';
import { SearchIcon, ChevronRightIcon, BookmarkIcon, CheckCircleIcon, XIcon } from './Icons';

interface SidebarProps {
  notes: NoteData[];
  selectedId: string;
  onSelect: (id: string) => void;
  favorites: string[];
  read: string[];
  isOpen: boolean;
  onClose: () => void;
  filter: SidebarFilter;
  onFilterChange: (filter: SidebarFilter) => void;
  autoFocusSearch: boolean;
}

const FILTERS: { id: SidebarFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'unread', label: 'Unread' },
];

const Sidebar: React.FC<SidebarProps> = ({ 
  notes, 
  selectedId, 
  onSelect, 
  favorites, 
  read,
  isOpen,
  onClose,
  filter,
  onFilterChange,
  autoFocusSearch
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen && autoFocusSearch) {
      // Delay so the sidebar transition finishes before focusing.
      const t = window.setTimeout(() => searchRef.current?.focus(), 150);
      return () => window.clearTimeout(t);
    }
  }, [isOpen, autoFocusSearch]);

  const term = searchTerm.toLowerCase();
  const filteredNotes = notes.filter(note => {
    const matchesSearch =
      note.title.toLowerCase().includes(term) ||
      note.subtitle.toLowerCase().includes(term) ||
      note.content.toLowerCase().includes(term);
    if (!matchesSearch) return false;
    if (filter === 'favorites') return favorites.includes(note.id);
    if (filter === 'unread') return !read.includes(note.id);
    return true;
  });

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-50 z-20 md:hidden"
          onClick={onClose}
        />
      )}

      {/* Sidebar Container */}
      <aside className={`
        fixed inset-y-0 left-0 z-30 w-72 max-w-[85vw] bg-white border-r border-gray-200 flex flex-col transition-transform duration-300 ease-in-out
        ${isOpen ? 'translate-x-0' : '-translate-x-full'}
        md:relative md:translate-x-0 md:max-w-none
      `}>
        {/* Header */}
        <div className="p-4 border-b border-gray-200 flex justify-between items-center bg-brand-50 safe-top">
          <div>
            <h1 className="text-xl font-bold text-brand-900">Spanish Notes</h1>
            <p className="text-xs text-brand-600 font-medium">Reimagined v2</p>
          </div>
          <button onClick={onClose} className="md:hidden text-gray-500" aria-label="Close menu">
            <XIcon className="w-6 h-6" />
          </button>
        </div>

        {/* Search */}
        <div className="px-4 pt-4">
          <div className="relative">
            <input
              ref={searchRef}
              type="text"
              placeholder="Search notes..."
              className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent transition-all"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <SearchIcon className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
          </div>
        </div>

        {/* Filter chips */}
        <div className="px-4 py-3 flex gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => onFilterChange(f.id)}
              className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                filter === f.id
                  ? 'bg-brand-600 border-brand-600 text-white'
                  : 'border-gray-200 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Navigation List */}
        <nav className="flex-1 overflow-y-auto px-3 pb-4 space-y-1">
          {filteredNotes.length === 0 ? (
            <div className="text-center py-8 text-gray-500 text-sm">
              {searchTerm
                ? `No notes found matching "${searchTerm}"`
                : filter === 'favorites'
                ? 'No favorites yet'
                : filter === 'unread'
                ? 'All notes are read'
                : 'No notes found'}
            </div>
          ) : (
            filteredNotes.map((note) => {
              const isSelected = selectedId === note.id;
              const isFavorite = favorites.includes(note.id);
              const isRead = read.includes(note.id);

              return (
                <button
                  key={note.id}
                  onClick={() => {
                    onSelect(note.id);
                    if (window.innerWidth < 768) onClose();
                  }}
                  className={`
                    w-full text-left p-3 rounded-lg flex items-start group transition-all
                    ${isSelected 
                      ? 'bg-brand-50 border-brand-200 shadow-sm ring-1 ring-brand-200' 
                      : 'hover:bg-gray-50 border border-transparent hover:border-gray-200'}
                  `}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-sm font-semibold truncate ${isSelected ? 'text-brand-700' : 'text-gray-900'}`}>
                        {note.title}
                      </span>
                      <div className="flex gap-1">
                        {isFavorite && <BookmarkIcon className="w-3 h-3 text-yellow-500" filled />}
                        {isRead && <CheckCircleIcon className="w-3 h-3 text-green-500" filled />}
                      </div>
                    </div>
                    <p className={`text-xs truncate ${isSelected ? 'text-brand-600' : 'text-gray-500 group-hover:text-gray-600'}`}>
                      {note.subtitle}
                    </p>
                  </div>
                  {isSelected && <ChevronRightIcon className="w-4 h-4 text-brand-500 mt-1" />}
                </button>
              );
            })
          )}
        </nav>
      </aside>
    </>
  );
};

export default Sidebar;
