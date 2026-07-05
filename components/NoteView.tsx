import React from 'react';
import { NoteData } from '../types';
import { BookmarkIcon, CheckCircleIcon, MenuIcon } from './Icons';

interface NoteViewProps {
  note: NoteData;
  isFavorite: boolean;
  isRead: boolean;
  onToggleFavorite: () => void;
  onToggleRead: () => void;
  onMenuClick: () => void;
}

const NoteView: React.FC<NoteViewProps> = ({
  note,
  isFavorite,
  isRead,
  onToggleFavorite,
  onToggleRead,
  onMenuClick
}) => {
  return (
    <main className="flex-1 h-full overflow-y-auto bg-white flex flex-col">
      {/* Sticky Header */}
      <header className="sticky top-0 z-10 bg-white/80 backdrop-blur-md border-b border-gray-200 px-6 py-4 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-4">
          <button 
            onClick={onMenuClick}
            className="md:hidden p-2 -ml-2 text-gray-600 hover:bg-gray-100 rounded-md"
          >
            <MenuIcon className="w-6 h-6" />
          </button>
          <div>
            <h2 className="text-xl font-bold text-gray-900 leading-tight">{note.title}</h2>
            <p className="text-sm text-gray-500">{note.subtitle}</p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <button
            onClick={onToggleRead}
            className={`
              p-2 rounded-full transition-colors flex items-center gap-2 text-sm font-medium
              ${isRead ? 'bg-green-50 text-green-700' : 'text-gray-400 hover:bg-gray-50 hover:text-gray-600'}
            `}
            title={isRead ? "Mark as unread" : "Mark as read"}
          >
            <CheckCircleIcon className="w-5 h-5" filled={isRead} />
            <span className="hidden sm:inline">{isRead ? "Completed" : "Mark Complete"}</span>
          </button>
          
          <button
            onClick={onToggleFavorite}
            className={`
              p-2 rounded-full transition-colors
              ${isFavorite ? 'bg-yellow-50 text-yellow-500' : 'text-gray-400 hover:bg-gray-50 hover:text-gray-600'}
            `}
            title={isFavorite ? "Remove from favorites" : "Add to favorites"}
          >
            <BookmarkIcon className="w-5 h-5" filled={isFavorite} />
          </button>
        </div>
      </header>

      {/* Content Area */}
      <div className="flex-1 w-full max-w-4xl mx-auto px-6 py-8">
        <article className="prose prose-blue max-w-none">
          {/* 
            We style the raw HTML content using arbitrary Tailwind classes on the wrapper.
            This ensures consistency without needing external CSS files.
          */}
          <div 
            className="
              [&>h2]:text-2xl [&>h2]:font-bold [&>h2]:text-brand-800 [&>h2]:mt-8 [&>h2]:mb-4 [&>h2]:border-b [&>h2]:border-brand-100 [&>h2]:pb-2
              [&>h3]:text-xl [&>h3]:font-semibold [&>h3]:text-brand-600 [&>h3]:mt-6 [&>h3]:mb-3
              [&>h4]:text-lg [&>h4]:font-medium [&>h4]:text-gray-800 [&>h4]:mt-4 [&>h4]:mb-2
              [&>p]:text-gray-700 [&>p]:leading-relaxed [&>p]:mb-4
              [&>ul]:list-disc [&>ul]:pl-6 [&>ul]:space-y-2 [&>ul]:mb-6 [&>ul]:text-gray-700
              [&>ol]:list-decimal [&>ol]:pl-6 [&>ol]:space-y-2 [&>ol]:mb-6 [&>ol]:text-gray-700
              [&_li]:pl-1
              [&_li>ul]:mt-2 [&_li>ol]:mt-2
              [&_table]:w-full [&_table]:my-6 [&_table]:border-collapse [&_table]:text-sm [&_table]:overflow-hidden [&_table]:rounded-lg [&_table]:ring-1 [&_table]:ring-gray-200
              [&_thead_th]:bg-gray-50 [&_thead_th]:font-semibold [&_thead_th]:text-gray-700
              [&_th]:border [&_th]:border-gray-200 [&_th]:px-4 [&_th]:py-2 [&_th]:text-left [&_th]:align-top
              [&_td]:border [&_td]:border-gray-200 [&_td]:px-4 [&_td]:py-2 [&_td]:text-gray-700 [&_td]:align-top
              [&_tbody_tr:nth-child(even)]:bg-gray-50/50
              [&_td:first-child]:font-semibold [&_td:first-child]:text-gray-900 [&_td:first-child]:bg-gray-50/70
              [&_table_strong]:font-bold [&_table_strong]:text-brand-700
            "
            dangerouslySetInnerHTML={{ __html: note.content }} 
          />
        </article>
        
        <div className="mt-12 pt-8 border-t border-gray-100 text-center text-gray-400 text-sm">
          End of {note.title}
        </div>
      </div>
    </main>
  );
};

export default NoteView;
