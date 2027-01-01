import { DEFAULT_SAVE, SAVE_KEY } from './constants';
import { SaveData } from './types';

let memFallback: string | null = null;

export function loadSave(): SaveData {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY) ?? memFallback;
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      ...structuredClone(DEFAULT_SAVE),
      ...parsed,
      bestScores: {
        ...DEFAULT_SAVE.bestScores,
        ...(parsed.bestScores ?? {}),
      },
      unlockedSkills:
        Array.isArray(parsed.unlockedSkills) && parsed.unlockedSkills.length > 0
          ? parsed.unlockedSkills
          : [...DEFAULT_SAVE.unlockedSkills],
      equippedSkills:
        Array.isArray(parsed.equippedSkills) && parsed.equippedSkills.length === 4
          ? parsed.equippedSkills
          : [...DEFAULT_SAVE.equippedSkills],
      unlockedSkins:
        Array.isArray(parsed.unlockedSkins) && parsed.unlockedSkins.length > 0
          ? parsed.unlockedSkins
          : [...DEFAULT_SAVE.unlockedSkins],
      leftHanded: Boolean(parsed.leftHanded),
      stats: {
        ...DEFAULT_SAVE.stats,
        ...(parsed.stats ?? {}),
      },
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function persistSave(data: SaveData): void {
  try {
    const raw = JSON.stringify(data);
    memFallback = raw;
    window.localStorage.setItem(SAVE_KEY, raw);
  } catch {
    // ignore storage quota errors
  }
}
