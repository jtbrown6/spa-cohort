import React, { useEffect, useState } from 'react';
import { TtsSettings } from '../types';
import { XIcon } from './Icons';
import { getSpanishVoices, isTtsSupported, loadVoices, speak } from '../utils/tts';

interface TtsSettingsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  settings: TtsSettings;
  onChange: (settings: TtsSettings) => void;
}

const RATE_OPTIONS: { label: string; value: number }[] = [
  { label: 'Slow', value: 0.7 },
  { label: 'Normal', value: 0.9 },
  { label: 'Fast', value: 1.1 },
];

const TtsSettingsSheet: React.FC<TtsSettingsSheetProps> = ({ isOpen, onClose, settings, onChange }) => {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (isOpen && isTtsSupported()) {
      loadVoices().then(() => setVoices(getSpanishVoices()));
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const supported = isTtsSupported();

  const update = (patch: Partial<TtsSettings>) => onChange({ ...settings, ...patch });

  const preview = () =>
    speak('Hola, vamos a practicar español.', { rate: settings.rate, voiceURI: settings.voiceURI });

  return (
    <>
      <div className="fixed inset-0 bg-black/40 z-40" onClick={onClose} />
      <div className="fixed inset-x-0 bottom-0 z-50 bg-white rounded-t-2xl shadow-xl safe-bottom animate-[slideUp_200ms_ease] max-h-[80vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
          <h2 className="text-lg font-bold text-gray-900">Listen Settings</h2>
          <button onClick={onClose} className="p-2 -mr-2 text-gray-500" aria-label="Close">
            <XIcon className="w-6 h-6" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-6">
          {!supported && (
            <p className="text-sm text-gray-500">
              Text-to-speech isn't available in this browser.
            </p>
          )}

          {supported && (
            <>
              {/* Enable toggle */}
              <label className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-800">Tap to hear</span>
                <button
                  onClick={() => update({ enabled: !settings.enabled })}
                  className={`relative w-12 h-7 rounded-full transition-colors ${
                    settings.enabled ? 'bg-brand-600' : 'bg-gray-300'
                  }`}
                  role="switch"
                  aria-checked={settings.enabled}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-6 h-6 bg-white rounded-full shadow transition-transform ${
                      settings.enabled ? 'translate-x-5' : ''
                    }`}
                  />
                </button>
              </label>

              {/* Rate */}
              <div>
                <p className="text-sm font-medium text-gray-800 mb-2">Speed</p>
                <div className="flex gap-2">
                  {RATE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => update({ rate: opt.value })}
                      className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${
                        Math.abs(settings.rate - opt.value) < 0.01
                          ? 'bg-brand-50 border-brand-300 text-brand-700'
                          : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Voice */}
              <div>
                <p className="text-sm font-medium text-gray-800 mb-2">Voice</p>
                {voices.length === 0 ? (
                  <p className="text-sm text-gray-500">No Spanish voices found on this device.</p>
                ) : (
                  <select
                    value={settings.voiceURI ?? ''}
                    onChange={(e) => update({ voiceURI: e.target.value || null })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    <option value="">Automatic (best match)</option>
                    {voices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <button
                onClick={preview}
                className="w-full py-3 rounded-lg bg-brand-600 text-white font-medium hover:bg-brand-700 transition-colors"
              >
                Preview voice
              </button>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default TtsSettingsSheet;
