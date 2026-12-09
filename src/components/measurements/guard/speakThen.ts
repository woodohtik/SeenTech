/** Says a line in Arabic, then `then` (also when it cannot be said, or saying it fails). */
export function speakThen(text: string, then: () => void) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) { then(); return; }
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'ar-SA';
  utterance.onend = then;
  utterance.onerror = then;
  window.speechSynthesis.speak(utterance);
}
