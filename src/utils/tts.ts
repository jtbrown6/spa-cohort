// Zero-cost text-to-speech using the browser's built-in SpeechSynthesis API.

export const isTtsSupported = (): boolean =>
  typeof window !== 'undefined' && 'speechSynthesis' in window;

let cachedVoices: SpeechSynthesisVoice[] = [];

/**
 * Voices load asynchronously in most browsers. Resolve once they're available
 * (or immediately if already loaded).
 */
export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!isTtsSupported()) return Promise.resolve([]);

  const existing = window.speechSynthesis.getVoices();
  if (existing.length) {
    cachedVoices = existing;
    return Promise.resolve(existing);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      cachedVoices = window.speechSynthesis.getVoices();
      resolve(cachedVoices);
    };
    window.speechSynthesis.addEventListener('voiceschanged', finish, { once: true });
    // Fallback in case the event never fires.
    setTimeout(finish, 1000);
  });
}

export function getSpanishVoices(): SpeechSynthesisVoice[] {
  const voices = cachedVoices.length ? cachedVoices : (isTtsSupported() ? window.speechSynthesis.getVoices() : []);
  return voices.filter((v) => v.lang.toLowerCase().startsWith('es'));
}

/** Pick the best Spanish voice, honoring a preferred voiceURI when set. */
export function pickVoice(preferredUri?: string | null): SpeechSynthesisVoice | null {
  const spanish = getSpanishVoices();
  if (!spanish.length) return null;

  if (preferredUri) {
    const match = spanish.find((v) => v.voiceURI === preferredUri);
    if (match) return match;
  }

  const byPriority = ['es-mx', 'es-us', 'es-es', 'es-419', 'es'];
  for (const pref of byPriority) {
    const match = spanish.find((v) => v.lang.toLowerCase().startsWith(pref));
    if (match) return match;
  }
  return spanish[0];
}

interface SpeakOptions {
  rate?: number;
  voiceURI?: string | null;
}

export function speak(text: string, opts: SpeakOptions = {}): void {
  if (!isTtsSupported() || !text.trim()) return;

  // Cancel anything currently playing so taps feel responsive.
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  const voice = pickVoice(opts.voiceURI);
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  } else {
    utterance.lang = 'es-ES';
  }
  utterance.rate = opts.rate ?? 0.9;
  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking(): void {
  if (isTtsSupported()) window.speechSynthesis.cancel();
}

const ARROW = /→|->|=>/;

/**
 * Notes mix English and Spanish. Extract the Spanish portion to read aloud:
 * - "English → Spanish"  -> speak the part after the last arrow
 * - "term: definition"   -> speak the term (Spanish) when it's short (<= 4 words)
 * - otherwise             -> speak the whole line
 */
export function extractSpanish(raw: string): string {
  const text = raw.replace(/\s+/g, ' ').trim();
  if (!text) return '';

  if (ARROW.test(text)) {
    const parts = text.split(ARROW);
    return parts[parts.length - 1].trim();
  }

  const colonIdx = text.indexOf(':');
  if (colonIdx > 0) {
    const term = text.slice(0, colonIdx).trim();
    // Vocab lines like "hogar: home/hearth" — the term before ':' is Spanish.
    if (term.split(' ').length <= 4) {
      // Some lines list variants like "el refrigerador/la nevera"; keep first.
      return term.split('|')[0].trim();
    }
  }

  return text;
}
