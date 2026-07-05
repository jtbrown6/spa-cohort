import React, { useRef } from 'react';
import { NoteData, TtsSettings } from '../types';
import { BookmarkIcon, CheckCircleIcon, MenuIcon, SpeakerIcon } from './Icons';
import { extractSpanish, isTtsSupported, speak } from '../utils/tts';

interface NoteViewProps {
  note: NoteData;
  isFavorite: boolean;
  isRead: boolean;
  onToggleFavorite: () => void;
  onToggleRead: () => void;
  onMenuClick: () => void;
  tts: TtsSettings;
  onOpenTtsSettings: () => void;
}

const SPEAKABLE_SELECTOR = 'li, p, td, th, h4';

const NoteView: React.FC<NoteViewProps> = ({
  note,
  isFavorite,
  isRead,
  onToggleFavorite,
  onToggleRead,
  onMenuClick,
  tts,
  onOpenTtsSettings
}) => {
  const contentRef = useRef<HTMLDivElement>(null);

  const handleContentClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!tts.enabled || !isTtsSupported()) return;

    const target = (e.target as HTMLElement).closest(SPEAKABLE_SELECTOR) as HTMLElement | null;
    if (!target || !contentRef.current?.contains(target)) return;

    // For list items with nested lists, only read this item's own text.
    const clone = target.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('ul, ol, table').forEach((el) => el.remove());
    const text = extractSpanish(clone.textContent || '');
    if (!text) return;

    speak(text, { rate: tts.rate, voiceURI: tts.voiceURI });

    target.classList.remove('tts-active');
    // Force reflow so the animation restarts on rapid taps.
    void target.offsetWidth;
    target.classList.add('tts-active');
    window.setTimeout(() => target.classList.remove('tts-active'), 700);
  };

  return (
    <main className="flex-1 h-full overflow-y-auto bg-white flex flex-col">
      {/* Sticky Header */}
      <header className="sticky top-0 z-10 bg-white/80 backdrop-blur-md border-b border-gray-200 px-4 sm:px-6 py-4 flex items-center justify-between shadow-sm safe-top">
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
        
        <div className="flex items-center gap-1 sm:gap-2">
          {isTtsSupported() && (
            <button
              onClick={onOpenTtsSettings}
              className={`
                p-2 rounded-full transition-colors
                ${tts.enabled ? 'bg-brand-50 text-brand-600' : 'text-gray-400 hover:bg-gray-50 hover:text-gray-600'}
              `}
              title="Listen settings"
              aria-label="Listen settings"
            >
              <SpeakerIcon className="w-5 h-5" />
            </button>
          )}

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

      {tts.enabled && isTtsSupported() && (
        <div className="bg-brand-50/60 border-b border-brand-100 px-4 sm:px-6 py-2 text-xs text-brand-700 text-center">
          Tap any line to hear it in Spanish
        </div>
      )}

      {/* Content Area */}
      <div className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 pb-28 md:pb-8">
        <article className="prose prose-blue max-w-none">
          {/* 
            We style the raw HTML content using arbitrary Tailwind classes on the wrapper.
            This ensures consistency without needing external CSS files.
          */}
          <div 
            ref={contentRef}
            onClick={handleContentClick}
            className={`${tts.enabled && isTtsSupported() ? '[&_li]:tts-speakable [&>p]:tts-speakable [&_h4]:tts-speakable [&_td]:tts-speakable [&_th]:tts-speakable ' : ''}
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
            `}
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
