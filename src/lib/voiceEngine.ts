import { VOICE_PROFILES, type VoiceProfileConfig } from './constants';
import type { VoiceProfileId } from './types';

export interface SimpleVoiceDescriptor {
  name: string;
  lang: string;
}

export function getVoiceProfile(voiceId: VoiceProfileId): VoiceProfileConfig {
  return VOICE_PROFILES.find((v) => v.id === voiceId) ?? VOICE_PROFILES[0];
}

const MALE_HINTS = [
  'male',
  'david',
  'daniel',
  'mark',
  'alex',
  'rishi',
  'prabhat',
  'madhur',
  'ryan',
  'guy',
  'george',
  'arthur',
  'james',
  'aaron',
  'fred',
  'thomas',
  'oliver',
  'christopher',
  'hemant',
];

const FEMALE_HINTS = [
  'female',
  'samantha',
  'victoria',
  'zira',
  'karen',
  'lekha',
  'neerja',
  'swara',
  'veena',
  'heera',
  'kalpana',
  'aria',
  'jenny',
  'sonia',
  'susan',
  'tessa',
  'fiona',
  'serena',
  'moira',
  'emma',
  'google uk english female',
];

/**
 * Pure voice matcher: selects the best matching distinct browser speechSynthesis voice
 * for the requested Male/Female persona and locale (`hi-IN`, `en-IN`, `en-US`, `en-GB`).
 */
export function selectDistinctVoiceIndex(
  voices: SimpleVoiceDescriptor[],
  profile: VoiceProfileConfig,
  preferredLang: string,
): number {
  if (voices.length === 0) return -1;

  const langPrefix = preferredLang.toLowerCase().split('-')[0];
  const exactLang = preferredLang.toLowerCase();
  const desiredHints = profile.gender === 'male' ? MALE_HINTS : FEMALE_HINTS;
  const oppositeHints = profile.gender === 'male' ? FEMALE_HINTS : MALE_HINTS;

  let bestIndex = 0;
  let bestScore = -9999;

  for (let i = 0; i < voices.length; i++) {
    const v = voices[i];
    const nameLower = v.name.toLowerCase();
    const vLang = v.lang.toLowerCase();
    let score = 0;

    if (vLang === exactLang) score += 45;
    else if (vLang.startsWith(langPrefix)) score += 26;
    else if (vLang.startsWith('en')) score += 10;

    for (const kw of profile.preferredKeywords) {
      if (nameLower.includes(kw)) {
        score += 40;
        break;
      }
    }

    if (desiredHints.some((h) => nameLower.includes(h))) score += 35;
    if (oppositeHints.some((h) => nameLower.includes(h))) score -= 60;

    // Slight differentiation between the two male or two female variants when multiple voices exist
    if (profile.id === 'pro-male' || profile.id === 'crisp-female') {
      score += (i % 3) * 2;
    }

    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }

  return bestIndex;
}

export function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[#*_~>]/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function speakWithAstraVoice(
  text: string,
  voiceId: VoiceProfileId,
  lang: 'en-US' | 'en-GB' | 'en-IN' | 'hi-IN',
  callbacks?: { onStart?: () => void; onEnd?: () => void; onError?: () => void },
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    callbacks?.onError?.();
    return false;
  }

  const synth = window.speechSynthesis;
  synth.cancel();

  const cleaned = cleanTextForSpeech(text);
  if (!cleaned) {
    callbacks?.onEnd?.();
    return false;
  }

  const profile = getVoiceProfile(voiceId);
  const utterance = new SpeechSynthesisUtterance(cleaned);
  utterance.lang = lang;
  utterance.pitch = profile.pitch;
  utterance.rate = profile.rate;
  utterance.volume = 1;

  const voices = synth.getVoices();
  if (voices.length > 0) {
    const idx = selectDistinctVoiceIndex(
      voices.map((v) => ({ name: v.name, lang: v.lang })),
      profile,
      lang,
    );
    if (idx >= 0 && voices[idx]) {
      utterance.voice = voices[idx];
    }
  }

  utterance.onstart = () => callbacks?.onStart?.();
  utterance.onend = () => callbacks?.onEnd?.();
  utterance.onerror = () => callbacks?.onEnd?.();

  synth.speak(utterance);
  return true;
}

export function stopAstraVoice(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
