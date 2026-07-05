import React from 'react';
import { ListIcon, SearchIcon, StarIcon, SpeakerIcon } from './Icons';
import { isTtsSupported } from '../utils/tts';

interface BottomNavProps {
  onBrowse: () => void;
  onSearch: () => void;
  onFavorites: () => void;
  onListen: () => void;
}

const NavButton: React.FC<{
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ label, onClick, children }) => (
  <button
    onClick={onClick}
    className="flex-1 flex flex-col items-center justify-center gap-0.5 py-2 text-gray-500 active:text-brand-600 active:bg-brand-50 transition-colors"
    aria-label={label}
  >
    {children}
    <span className="text-[11px] font-medium">{label}</span>
  </button>
);

const BottomNav: React.FC<BottomNavProps> = ({ onBrowse, onSearch, onFavorites, onListen }) => {
  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-white/95 backdrop-blur-md border-t border-gray-200 flex items-stretch safe-bottom">
      <NavButton label="Browse" onClick={onBrowse}>
        <ListIcon className="w-5 h-5" />
      </NavButton>
      <NavButton label="Search" onClick={onSearch}>
        <SearchIcon className="w-5 h-5" />
      </NavButton>
      <NavButton label="Favorites" onClick={onFavorites}>
        <StarIcon className="w-5 h-5" />
      </NavButton>
      {isTtsSupported() && (
        <NavButton label="Listen" onClick={onListen}>
          <SpeakerIcon className="w-5 h-5" />
        </NavButton>
      )}
    </nav>
  );
};

export default BottomNav;
