import {
  DEFAULT_ACHIEVEMENTS,
  DEFAULT_KEYBINDS,
  DEFAULT_SETTINGS,
  createInitialSaveState,
} from '../data/gameData';
import { GraphicsSettings, SaveSlotData } from '../types';

const SAVE_KEY_PREFIX = 'shadow_reborn_save_v1_';
const SETTINGS_KEY = 'shadow_reborn_settings_v1';
const CURRENT_VERSION = 2;

export const SAVE_SLOTS = ['autosave', 'slot_1', 'slot_2', 'slot_3'] as const;

export class SaveManager {
  static saveSlot(slotId: string, data: SaveSlotData): boolean {
    try {
      const payload: SaveSlotData = {
        ...data,
        version: CURRENT_VERSION,
        slotId,
        savedAt: new Date().toISOString(),
      };
      localStorage.setItem(SAVE_KEY_PREFIX + slotId, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  static loadSlot(slotId: string): SaveSlotData | null {
    try {
      const raw = localStorage.getItem(SAVE_KEY_PREFIX + slotId);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<SaveSlotData>;
      if (!parsed || typeof parsed !== 'object' || !parsed.survival || !parsed.playerPos) {
        return null;
      }
      const fallback = createInitialSaveState(slotId);
      return {
        ...fallback,
        ...parsed,
        version: CURRENT_VERSION,
        slotId,
        survival: { ...fallback.survival, ...parsed.survival },
        profile: { ...fallback.profile, ...(parsed.profile || {}) },
        customization: { ...fallback.customization, ...(parsed.customization || {}) },
        weaponAmmo: { ...fallback.weaponAmmo, ...(parsed.weaponAmmo || {}) },
        weaponAttachments: { ...fallback.weaponAttachments, ...(parsed.weaponAttachments || {}) },
        missions:
          Array.isArray(parsed.missions) && parsed.missions.length > 0 ? parsed.missions : fallback.missions,
        skills: Array.isArray(parsed.skills) && parsed.skills.length > 0 ? parsed.skills : fallback.skills,
        inventory: Array.isArray(parsed.inventory) ? parsed.inventory : fallback.inventory,
        placedStructures: Array.isArray(parsed.placedStructures) ? parsed.placedStructures : [],
        collectedIntel: Array.isArray(parsed.collectedIntel) ? parsed.collectedIntel : [],
        rescuedNpcs: Array.isArray(parsed.rescuedNpcs) ? parsed.rescuedNpcs : ['npc_medic'],
        achievements:
          Array.isArray(parsed.achievements) && parsed.achievements.length > 0
            ? parsed.achievements
            : structuredClone(DEFAULT_ACHIEVEMENTS),
        endingReached: parsed.endingReached || 'none',
      };
    } catch {
      return null;
    }
  }

  static listSlots(): { slotId: string; data: SaveSlotData | null }[] {
    return SAVE_SLOTS.map((slotId) => ({
      slotId,
      data: SaveManager.loadSlot(slotId),
    }));
  }

  static getLatestSave(): SaveSlotData | null {
    let newest: SaveSlotData | null = null;
    let newestTime = 0;
    for (const slotId of SAVE_SLOTS) {
      const data = SaveManager.loadSlot(slotId);
      if (data) {
        const t = Date.parse(data.savedAt) || 0;
        if (t >= newestTime) {
          newestTime = t;
          newest = data;
        }
      }
    }
    return newest;
  }

  static deleteSlot(slotId: string): void {
    try {
      localStorage.removeItem(SAVE_KEY_PREFIX + slotId);
    } catch {
      // Ignore storage errors
    }
  }

  static saveSettings(settings: GraphicsSettings): void {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
  }

  static loadSettings(): GraphicsSettings {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS, keyBindings: { ...DEFAULT_KEYBINDS } };
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        keyBindings: { ...DEFAULT_KEYBINDS, ...(parsed.keyBindings || {}) },
      };
    } catch {
      return { ...DEFAULT_SETTINGS, keyBindings: { ...DEFAULT_KEYBINDS } };
    }
  }
}
