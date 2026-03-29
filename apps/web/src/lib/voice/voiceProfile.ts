const FEMALE_VOICES = {
  warm: 'en-US-JennyNeural',
  intense: 'en-US-AriaNeural',
  youthful: 'en-US-AnaNeural',
  british: 'en-GB-SoniaNeural',
} as const;

const MALE_VOICES = {
  warm: 'en-US-GuyNeural',
  intense: 'en-US-TonyNeural',
  youthful: 'en-US-DavisNeural',
  british: 'en-GB-RyanNeural',
  britishDeep: 'en-GB-ThomasNeural',
} as const;

export const ALLOWED_VOICE_PROFILES = [
  FEMALE_VOICES.warm,
  FEMALE_VOICES.intense,
  FEMALE_VOICES.youthful,
  FEMALE_VOICES.british,
  MALE_VOICES.warm,
  MALE_VOICES.intense,
  MALE_VOICES.youthful,
  MALE_VOICES.british,
  MALE_VOICES.britishDeep,
] as const;

export type VoiceProfileId = (typeof ALLOWED_VOICE_PROFILES)[number];

export function inferVoiceProfileId(
  promptLike: string,
  fallbackIndex = 0,
  existingVoiceProfileId?: VoiceProfileId | null
): VoiceProfileId {
  const normalized = promptLike.toLowerCase();

  if (normalized.includes('harry potter')) {
    return MALE_VOICES.british;
  }
  if (normalized.includes('dumbledore') || normalized.includes('albus dumbledore')) {
    return MALE_VOICES.britishDeep;
  }
  if (normalized.includes('hermione')) {
    return FEMALE_VOICES.british;
  }

  const feminineHints = [
    'woman', 'girl', 'female', 'princess', 'queen', 'witch', 'sister', 'mother', 'daughter',
    'heroine', 'wednesday', 'elsa', 'hermione', 'katniss', 'wanda', 'arya', 'elphaba',
  ];
  const masculineHints = [
    'man', 'boy', 'male', 'king', 'prince', 'wizard', 'scholar', 'father', 'son',
    'hero', 'batman', 'superman', 'harry', 'gandalf', 'obi-wan', 'luke', 'tony stark',
  ];
  const youthfulHints = ['young', 'teen', 'teenage', 'student', 'kid', 'child'];
  const warmHints = ['warm', 'gentle', 'kind', 'supportive', 'calm', 'soft'];
  const intenseHints = ['stern', 'dry', 'sharp', 'cold', 'grim', 'serious', 'stoic'];
  const britishHints = ['british', 'uk', 'england', 'english', 'hogwarts', 'london'];

  const isFeminine = feminineHints.some((hint) => normalized.includes(hint));
  const isMasculine = masculineHints.some((hint) => normalized.includes(hint));
  const isYouthful = youthfulHints.some((hint) => normalized.includes(hint));
  const isWarm = warmHints.some((hint) => normalized.includes(hint));
  const isIntense = intenseHints.some((hint) => normalized.includes(hint));
  const isBritish = britishHints.some((hint) => normalized.includes(hint));

  if (isFeminine) {
    if (isBritish) return FEMALE_VOICES.british;
    if (isYouthful) return FEMALE_VOICES.youthful;
    if (isIntense) return FEMALE_VOICES.intense;
    return isWarm ? FEMALE_VOICES.warm : FEMALE_VOICES.intense;
  }

  if (isMasculine) {
    if (isBritish) return MALE_VOICES.british;
    if (isYouthful) return MALE_VOICES.youthful;
    if (isIntense) return MALE_VOICES.intense;
    return isWarm ? MALE_VOICES.warm : MALE_VOICES.youthful;
  }

  if (existingVoiceProfileId && ALLOWED_VOICE_PROFILES.includes(existingVoiceProfileId as (typeof ALLOWED_VOICE_PROFILES)[number])) {
    return existingVoiceProfileId;
  }

  return ALLOWED_VOICE_PROFILES[fallbackIndex % ALLOWED_VOICE_PROFILES.length];
}
