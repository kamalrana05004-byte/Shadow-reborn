import React, { useState } from 'react';
import {
  Award,
  Backpack,
  Check,
  Crosshair,
  FileText,
  Hammer,
  Lock,
  MapPin,
  RotateCcw,
  Save,
  Settings,
  Shield,
  Sliders,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  CRAFTING_RECIPES,
  DEFAULT_KEYBINDS,
  INTEL_DOCUMENTS,
  ITEMS,
  REGIONS,
  WEAPONS,
} from '../game/data/gameData';
import { SAVE_SLOTS, SaveManager } from '../game/save/SaveManager';
import {
  CharacterCustomization,
  GraphicsSettings,
  KeyBindings,
  RegionId,
  SaveSlotData,
  WeaponAttachments,
  WeatherType,
} from '../game/types';

export type PauseTab =
  | 'inventory'
  | 'weapons'
  | 'character'
  | 'map'
  | 'missions'
  | 'skills'
  | 'archive'
  | 'saves'
  | 'settings';

interface PauseInventoryModalProps {
  initialTab: PauseTab;
  inGame: boolean;
  gameState: SaveSlotData;
  settings: GraphicsSettings;
  playerPos?: { x: number; z: number };
  onClose: () => void;
  onUpdateState: (next: SaveSlotData) => void;
  onUseItem: (itemId: string) => void;
  onUpdateSettings: (next: GraphicsSettings) => void;
  onFastTravel: (region: RegionId) => void;
  onSetWeather: (weather: WeatherType) => void;
  onSetVehiclePaint: (color: string) => void;
  onLoadSlot: (slot: SaveSlotData) => void;
  onSaveSlot: (slotId: string) => void;
  onOpenBuildMenu?: () => void;
  onExitToMenu: () => void;
}

export const PauseInventoryModal: React.FC<PauseInventoryModalProps> = ({
  initialTab,
  inGame,
  gameState,
  settings,
  playerPos,
  onClose,
  onUpdateState,
  onUseItem,
  onUpdateSettings,
  onFastTravel,
  onSetWeather,
  onSetVehiclePaint,
  onLoadSlot,
  onSaveSlot,
  onOpenBuildMenu,
  onExitToMenu,
}) => {
  const [tab, setTab] = useState<PauseTab>(initialTab);
  const [selectedWeapon, setSelectedWeapon] = useState<string>(
    gameState.equippedWeapons[gameState.activeWeaponIndex] || 'm4a1_rifle',
  );
  const [slotsRefresh, setSlotsRefresh] = useState(0);
  const [rebindingKey, setRebindingKey] = useState<keyof KeyBindings | null>(null);

  const slots = SAVE_SLOTS.map((id) => ({ id, data: SaveManager.loadSlot(id) }));
  void slotsRefresh;

  const formatKeyCode = (code: string) => {
    if (code.startsWith('Key')) return code.slice(3);
    if (code.startsWith('Digit')) return code.slice(5);
    return code;
  };

  React.useEffect(() => {
    if (!rebindingKey) return;
    const handleKeyCapture = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setRebindingKey(null);
        return;
      }
      onUpdateSettings({
        ...settings,
        keyBindings: {
          ...settings.keyBindings,
          [rebindingKey]: e.code,
        },
      });
      setRebindingKey(null);
    };
    window.addEventListener('keydown', handleKeyCapture, true);
    return () => window.removeEventListener('keydown', handleKeyCapture, true);
  }, [rebindingKey, settings, onUpdateSettings]);

  const totalWeight = gameState.inventory.reduce((sum, s) => {
    const def = ITEMS[s.itemId];
    return sum + (def ? def.weight * s.quantity : 0);
  }, 0);

  const handleCraft = (recipeId: string) => {
    const recipe = CRAFTING_RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return;
    for (const ing of recipe.ingredients) {
      const owned = gameState.inventory.find((s) => s.itemId === ing.itemId)?.quantity || 0;
      if (owned < ing.quantity) return;
    }

    const next = structuredClone(gameState);
    for (const ing of recipe.ingredients) {
      const slot = next.inventory.find((s) => s.itemId === ing.itemId);
      if (slot) slot.quantity -= ing.quantity;
    }
    next.inventory = next.inventory.filter((s) => s.quantity > 0);
    if (recipe.outputItemId === 'frag_grenade') {
      next.survival.grenades += recipe.outputQty;
    } else {
      const outSlot = next.inventory.find((s) => s.itemId === recipe.outputItemId);
      if (outSlot) outSlot.quantity += recipe.outputQty;
      else next.inventory.push({ itemId: recipe.outputItemId, quantity: recipe.outputQty });
    }
    onUpdateState(next);
  };

  const handleDropItem = (itemId: string) => {
    const next = structuredClone(gameState);
    const slot = next.inventory.find((s) => s.itemId === itemId);
    if (!slot) return;
    slot.quantity -= 1;
    next.inventory = next.inventory.filter((s) => s.quantity > 0);
    onUpdateState(next);
  };

  const handleUpgradeSkill = (skillId: string) => {
    if (gameState.profile.skillPoints <= 0) return;
    const next = structuredClone(gameState);
    const node = next.skills.find((s) => s.id === skillId);
    if (!node || node.rank >= node.maxRank || next.profile.skillPoints < node.cost) return;
    if (node.requires) {
      const req = next.skills.find((s) => s.id === node.requires);
      if (!req || req.rank === 0) return;
    }
    node.rank += 1;
    next.profile.skillPoints -= node.cost;
    if (node.id === 'sk_iron_lungs') next.survival.maxStamina += 25;
    if (node.id === 'sk_thick_skin') {
      next.survival.maxHealth += 25;
      next.survival.health += 25;
    }
    onUpdateState(next);
  };

  const updateAttachment = <K extends keyof WeaponAttachments>(
    weaponId: string,
    key: K,
    value: WeaponAttachments[K],
  ) => {
    const next = structuredClone(gameState);
    if (!next.weaponAttachments[weaponId]) {
      next.weaponAttachments[weaponId] = {
        optic: 'iron',
        muzzle: 'standard',
        magazine: 'standard',
        grip: 'standard',
      };
    }
    next.weaponAttachments[weaponId][key] = value;
    onUpdateState(next);
  };

  const updateCustom = <K extends keyof CharacterCustomization>(
    key: K,
    val: CharacterCustomization[K],
  ) => {
    const next = structuredClone(gameState);
    next.customization[key] = val;
    onUpdateState(next);
  };

  const tabs: Array<{ id: PauseTab; label: string; icon: React.ReactNode }> = [
    ...(inGame
      ? [
          { id: 'inventory' as PauseTab, label: 'Inventory & Craft', icon: <Backpack className="w-3.5 h-3.5" /> },
          { id: 'map' as PauseTab, label: 'World Map', icon: <MapPin className="w-3.5 h-3.5" /> },
          { id: 'missions' as PauseTab, label: 'Missions', icon: <Shield className="w-3.5 h-3.5" /> },
          { id: 'skills' as PauseTab, label: 'Skill Tree', icon: <Sliders className="w-3.5 h-3.5" /> },
        ]
      : []),
    { id: 'weapons' as PauseTab, label: 'Weapons', icon: <Crosshair className="w-3.5 h-3.5" /> },
    { id: 'character' as PauseTab, label: 'Character & Vehicle', icon: <User className="w-3.5 h-3.5" /> },
    { id: 'archive' as PauseTab, label: 'Archive & Achievements', icon: <Award className="w-3.5 h-3.5" /> },
    { id: 'saves' as PauseTab, label: 'Save / Load', icon: <Save className="w-3.5 h-3.5" /> },
    { id: 'settings' as PauseTab, label: 'Settings', icon: <Settings className="w-3.5 h-3.5" /> },
  ];

  const activeWeaponDef = WEAPONS[selectedWeapon] || WEAPONS.m4a1_rifle;
  const activeAtt = gameState.weaponAttachments[selectedWeapon] || {
    optic: 'iron',
    muzzle: 'standard',
    magazine: 'standard',
    grip: 'standard',
  };

  return (
    <div className="fixed inset-0 z-30 bg-black/80 flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-5xl h-[88vh] bg-[#0e1218] border border-white/15 rounded-lg flex flex-col overflow-hidden shadow-2xl">
        {/* Header Bar */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-[#121720]">
          <div className="flex items-center gap-2 overflow-x-auto">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded text-xs font-display font-semibold whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition-colors ${
                  tab === t.id
                    ? 'bg-red-600 text-white'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 shrink-0 ml-2">
            {inGame && (
              <button
                onClick={onExitToMenu}
                className="px-3 py-1.5 rounded bg-white/5 hover:bg-red-900/50 border border-white/10 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Main Menu
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {/* INVENTORY & CRAFTING */}
          {tab === 'inventory' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-display text-lg font-bold text-white">Backpack Inventory</h2>
                  <span className="font-mono-tabular text-xs text-slate-400">
                    Weight: {totalWeight.toFixed(1)} / 35.0 kg
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {gameState.inventory.map((slot) => {
                    const def = ITEMS[slot.itemId];
                    if (!def) return null;
                    const usable =
                      def.healAmount ||
                      def.hungerAmount ||
                      def.thirstAmount ||
                      def.staminaAmount ||
                      def.armorBonus ||
                      def.warmthBonus ||
                      def.ammoAmount;
                    return (
                      <div
                        key={slot.itemId}
                        className="p-3 rounded bg-[#141923] border border-white/10 flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="font-display font-semibold text-sm text-white">
                              {def.name}
                            </span>
                            <span className="font-mono-tabular text-xs text-amber-400">
                              ×{slot.quantity}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1">{def.description}</p>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-white/5">
                          <span className="text-[10px] font-mono-tabular text-slate-500">
                            {(def.weight * slot.quantity).toFixed(1)} kg · {def.rarity}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {usable && (
                              <button
                                onClick={() => onUseItem(slot.itemId)}
                                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium cursor-pointer"
                              >
                                Use
                              </button>
                            )}
                            <button
                              onClick={() => handleDropItem(slot.itemId)}
                              className="p-1 rounded bg-white/5 hover:bg-red-900/60 text-slate-400 hover:text-red-300 cursor-pointer"
                              title="Drop 1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h2 className="font-display text-lg font-bold text-white mb-3 flex items-center gap-2">
                  <Hammer className="w-4 h-4 text-amber-400" /> Field Crafting Workbench
                </h2>
                <div className="space-y-2.5">
                  {CRAFTING_RECIPES.map((rec) => {
                    const outDef = ITEMS[rec.outputItemId];
                    if (!outDef) return null;
                    const canCraft = rec.ingredients.every(
                      (ing) =>
                        (gameState.inventory.find((s) => s.itemId === ing.itemId)?.quantity || 0) >=
                        ing.quantity,
                    );
                    return (
                      <div
                        key={rec.id}
                        className="p-3 rounded bg-[#141923] border border-white/10 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="font-display font-semibold text-sm text-white">
                            {outDef.name} <span className="text-amber-400">×{rec.outputQty}</span>
                          </div>
                          <div className="flex flex-wrap gap-2 mt-1 text-[11px] font-mono-tabular">
                            {rec.ingredients.map((ing) => {
                              const owned =
                                gameState.inventory.find((s) => s.itemId === ing.itemId)?.quantity || 0;
                              const ok = owned >= ing.quantity;
                              return (
                                <span
                                  key={ing.itemId}
                                  className={ok ? 'text-emerald-400' : 'text-red-400'}
                                >
                                  {ITEMS[ing.itemId]?.name}: {owned}/{ing.quantity}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                        <button
                          onClick={() => handleCraft(rec.id)}
                          disabled={!canCraft}
                          className={`px-3 py-1.5 rounded text-xs font-display font-semibold cursor-pointer ${
                            canCraft
                              ? 'bg-amber-500 hover:bg-amber-400 text-black'
                              : 'bg-white/5 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          Craft
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* WEAPONS & ATTACHMENTS */}
          {tab === 'weapons' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="space-y-2">
                <h2 className="font-display text-lg font-bold text-white mb-2">Arsenal</h2>
                {Object.values(WEAPONS).map((w) => {
                  const ammo = gameState.weaponAmmo[w.id];
                  const active = w.id === selectedWeapon;
                  return (
                    <button
                      key={w.id}
                      onClick={() => setSelectedWeapon(w.id)}
                      className={`w-full text-left p-3 rounded border cursor-pointer transition-colors ${
                        active
                          ? 'bg-red-600/20 border-red-500 text-white'
                          : 'bg-[#141923] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="flex justify-between font-display font-semibold text-sm">
                        <span>{w.name}</span>
                        <span className="font-mono-tabular text-xs text-amber-400">
                          {w.category === 'melee' ? 'BLADE' : `${ammo?.mag ?? 0}/${ammo?.reserve ?? 0}`}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400 uppercase">{w.category.replace('_', ' ')}</span>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-2 p-4 rounded bg-[#141923] border border-white/10 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-2xl font-bold text-white">{activeWeaponDef.name}</h3>
                    <p className="text-xs text-slate-400 mt-1">{activeWeaponDef.description}</p>
                  </div>
                  <button
                    onClick={() => {
                      const next = structuredClone(gameState);
                      if (!next.equippedWeapons.includes(activeWeaponDef.id)) {
                        next.equippedWeapons[next.activeWeaponIndex] = activeWeaponDef.id;
                      } else {
                        next.activeWeaponIndex = next.equippedWeapons.indexOf(activeWeaponDef.id);
                      }
                      onUpdateState(next);
                    }}
                    className="px-4 py-2 rounded bg-red-600 hover:bg-red-500 text-white text-xs font-display font-semibold cursor-pointer"
                  >
                    Equip Weapon
                  </button>
                </div>

                {/* Ballistic Stats */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Damage', val: Math.min(100, activeWeaponDef.damage) },
                    { label: 'Range', val: Math.min(100, Math.round((activeWeaponDef.range / 240) * 100)) },
                    {
                      label: 'Accuracy',
                      val: Math.max(20, Math.round((1 - activeWeaponDef.adsSpread * 10) * 100)),
                    },
                    { label: 'Mobility', val: Math.round(activeWeaponDef.mobility * 88) },
                  ].map((st) => (
                    <div key={st.label} className="p-2.5 rounded bg-[#0c1016] border border-white/10">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-400">{st.label}</span>
                        <span className="font-mono-tabular text-white">{st.val}</span>
                      </div>
                      <div className="h-1.5 bg-white/10 rounded-sm">
                        <div className="h-full bg-amber-500" style={{ width: `${st.val}%` }} />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Attachments */}
                {activeWeaponDef.category !== 'melee' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/10">
                    <div>
                      <label className="text-xs text-slate-400 block mb-1.5">Optic Sight</label>
                      <div className="flex gap-1.5">
                        {(['iron', 'red_dot', 'acog_4x'] as const).map((op) => (
                          <button
                            key={op}
                            onClick={() => updateAttachment(selectedWeapon, 'optic', op)}
                            className={`flex-1 py-1.5 rounded text-xs border cursor-pointer ${
                              activeAtt.optic === op
                                ? 'bg-amber-500 border-amber-400 text-black font-semibold'
                                : 'bg-[#0c1016] border-white/10 text-slate-300'
                            }`}
                          >
                            {op.replace('_', ' ').toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="text-xs text-slate-400 block mb-1.5">Muzzle Attachment</label>
                      <div className="flex gap-1.5">
                        {(['standard', 'suppressor', 'compensator'] as const).map((mz) => (
                          <button
                            key={mz}
                            onClick={() => updateAttachment(selectedWeapon, 'muzzle', mz)}
                            className={`flex-1 py-1.5 rounded text-xs border cursor-pointer ${
                              activeAtt.muzzle === mz
                                ? 'bg-amber-500 border-amber-400 text-black font-semibold'
                                : 'bg-[#0c1016] border-white/10 text-slate-300'
                            }`}
                          >
                            {mz.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="text-xs text-slate-400 block mb-1.5">Magazine</label>
                      <div className="flex gap-1.5">
                        {(['standard', 'extended'] as const).map((mg) => (
                          <button
                            key={mg}
                            onClick={() => updateAttachment(selectedWeapon, 'magazine', mg)}
                            className={`flex-1 py-1.5 rounded text-xs border cursor-pointer ${
                              activeAtt.magazine === mg
                                ? 'bg-amber-500 border-amber-400 text-black font-semibold'
                                : 'bg-[#0c1016] border-white/10 text-slate-300'
                            }`}
                          >
                            {mg === 'extended' ? 'EXTENDED (+35%)' : 'STANDARD'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="text-xs text-slate-400 block mb-1.5">Underbarrel Grip</label>
                      <div className="flex gap-1.5">
                        {(['standard', 'tactical'] as const).map((gr) => (
                          <button
                            key={gr}
                            onClick={() => updateAttachment(selectedWeapon, 'grip', gr)}
                            className={`flex-1 py-1.5 rounded text-xs border cursor-pointer ${
                              activeAtt.grip === gr
                                ? 'bg-amber-500 border-amber-400 text-black font-semibold'
                                : 'bg-[#0c1016] border-white/10 text-slate-300'
                            }`}
                          >
                            {gr === 'tactical' ? 'TACTICAL (-25% RECOIL)' : 'STANDARD'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* CHARACTER & VEHICLE CUSTOMIZATION */}
          {tab === 'character' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="p-4 rounded bg-[#141923] border border-white/10 space-y-4">
                <h2 className="font-display text-lg font-bold text-white">Operative Appearance</h2>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Callsign</label>
                  <input
                    value={gameState.profile.name}
                    onChange={(e) => {
                      const next = structuredClone(gameState);
                      next.profile.name = e.target.value.slice(0, 20) || 'OPERATIVE_01';
                      onUpdateState(next);
                    }}
                    className="w-full px-3 py-2 rounded bg-[#0c1016] border border-white/15 text-sm text-white outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1">Body Build</label>
                  <div className="flex gap-2">
                    {(['male', 'female'] as const).map((g) => (
                      <button
                        key={g}
                        onClick={() => updateCustom('gender', g)}
                        className={`flex-1 py-2 rounded text-xs font-semibold uppercase border cursor-pointer ${
                          gameState.customization.gender === g
                            ? 'bg-red-600 border-red-500 text-white'
                            : 'bg-[#0c1016] border-white/10 text-slate-300'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1">Skin Tone</label>
                  <div className="flex gap-2">
                    {['#e8c3a9', '#c69574', '#9c6b49', '#61402c'].map((col) => (
                      <button
                        key={col}
                        onClick={() => updateCustom('skinTone', col)}
                        className={`w-9 h-9 rounded border-2 cursor-pointer ${
                          gameState.customization.skinTone === col ? 'border-white' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: col }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1">Tactical Armor Camo</label>
                  <div className="flex gap-2">
                    {[
                      { hex: '#2d352e', label: 'Forest' },
                      { hex: '#1e242c', label: 'Shadow' },
                      { hex: '#6e5e49', label: 'Desert' },
                      { hex: '#475569', label: 'Arctic' },
                    ].map((a) => (
                      <button
                        key={a.hex}
                        onClick={() => updateCustom('armorColor', a.hex)}
                        className={`px-3 py-1.5 rounded text-xs border cursor-pointer flex items-center gap-1.5 ${
                          gameState.customization.armorColor === a.hex
                            ? 'border-amber-400 text-white bg-white/10'
                            : 'border-white/10 text-slate-300 bg-[#0c1016]'
                        }`}
                      >
                        <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: a.hex }} />
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <span className="text-sm text-slate-200">Ballistic Helmet</span>
                  <button
                    onClick={() => updateCustom('helmetOn', !gameState.customization.helmetOn)}
                    className={`px-4 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                      gameState.customization.helmetOn ? 'bg-emerald-600 text-white' : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {gameState.customization.helmetOn ? 'Equipped' : 'Off'}
                  </button>
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1">Backpack Loadout</label>
                  <div className="flex gap-2">
                    {(['compact', 'tactical', 'expedition'] as const).map((bp) => (
                      <button
                        key={bp}
                        onClick={() => updateCustom('backpackStyle', bp)}
                        className={`flex-1 py-1.5 rounded text-xs uppercase border cursor-pointer ${
                          gameState.customization.backpackStyle === bp
                            ? 'bg-amber-500 border-amber-400 text-black font-semibold'
                            : 'bg-[#0c1016] border-white/10 text-slate-300'
                        }`}
                      >
                        {bp}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-4 rounded bg-[#141923] border border-white/10 space-y-4">
                <h2 className="font-display text-lg font-bold text-white">Vehicle Customization & Weather</h2>
                <div>
                  <label className="text-xs text-slate-400 block mb-2">Fleet Paint Finish</label>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { hex: '#4b5548', name: 'Olive Drab' },
                      { hex: '#1e242b', name: 'Obsidian' },
                      { hex: '#b91c1c', name: 'Crimson' },
                      { hex: '#a18862', name: 'Sandstorm' },
                      { hex: '#334155', name: 'Arctic Slate' },
                    ].map((p) => (
                      <button
                        key={p.hex}
                        onClick={() => onSetVehiclePaint(p.hex)}
                        className="px-3 py-2 rounded bg-[#0c1016] hover:bg-white/10 border border-white/10 text-xs text-slate-200 flex items-center gap-2 cursor-pointer"
                      >
                        <span className="w-4 h-4 rounded-sm" style={{ backgroundColor: p.hex }} />
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>

                {inGame && (
                  <div className="pt-4 border-t border-white/10">
                    <label className="text-xs text-slate-400 block mb-2">World Weather Simulation</label>
                    <div className="flex flex-wrap gap-2">
                      {(['clear', 'rain', 'storm', 'fog', 'snow'] as WeatherType[]).map((w) => (
                        <button
                          key={w}
                          onClick={() => onSetWeather(w)}
                          className={`px-3 py-1.5 rounded text-xs uppercase border cursor-pointer ${
                            gameState.weather === w
                              ? 'bg-cyan-600 border-cyan-400 text-white'
                              : 'bg-[#0c1016] border-white/10 text-slate-300'
                          }`}
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* WORLD MAP */}
          {tab === 'map' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 relative h-96 rounded bg-[#0b0e14] border border-white/15 overflow-hidden p-4">
                <div className="text-xs font-mono-tabular text-slate-400 mb-2">
                  SECTOR MAP · PLAYER ({Math.round(playerPos?.x ?? 0)}, {Math.round(playerPos?.z ?? 0)})
                </div>
                {Object.values(REGIONS).map((reg) => {
                  const leftPct = 50 + (reg.center.x / 220) * 38;
                  const topPct = 50 + (reg.center.z / 220) * 38;
                  const current = gameState.region === reg.id;
                  return (
                    <button
                      key={reg.id}
                      onClick={() => {
                        onFastTravel(reg.id);
                        onClose();
                      }}
                      style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 px-3 py-2 rounded border text-left cursor-pointer transition-transform hover:scale-105 ${
                        current
                          ? 'bg-red-600/90 border-red-300 text-white'
                          : 'bg-[#141923]/95 border-white/15 text-slate-200 hover:border-amber-400'
                      }`}
                    >
                      <div className="font-display font-bold text-xs whitespace-nowrap">{reg.name}</div>
                      <div className="text-[10px] font-mono-tabular text-amber-300">
                        {reg.ambientTempC}°C · Deploy
                      </div>
                    </button>
                  );
                })}
                {playerPos && (
                  <div
                    className="absolute w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-white -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                    style={{
                      left: `${50 + (playerPos.x / 220) * 38}%`,
                      top: `${50 + (playerPos.z / 220) * 38}%`,
                    }}
                  />
                )}
              </div>

              <div className="space-y-2.5">
                <h3 className="font-display text-lg font-bold text-white">5 Explorable Regions</h3>
                {Object.values(REGIONS).map((reg) => (
                  <div key={reg.id} className="p-3 rounded bg-[#141923] border border-white/10">
                    <div className="flex justify-between items-center">
                      <span className="font-display font-semibold text-sm text-white">{reg.name}</span>
                      <button
                        onClick={() => {
                          onFastTravel(reg.id);
                          onClose();
                        }}
                        className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-black text-[11px] font-semibold cursor-pointer"
                      >
                        Deploy
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">{reg.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* MISSIONS */}
          {tab === 'missions' && (
            <div className="space-y-3">
              <h2 className="font-display text-lg font-bold text-white">Campaign & Sector Operations</h2>
              {gameState.missions.map((m) => (
                <div
                  key={m.id}
                  className={`p-4 rounded border ${
                    m.completed
                      ? 'bg-emerald-950/20 border-emerald-500/30'
                      : m.active
                        ? 'bg-[#171c26] border-amber-500/50'
                        : 'bg-[#141923] border-white/10'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-mono-tabular text-amber-400 uppercase">
                        {m.category} · {REGIONS[m.region].name}
                      </span>
                      <h3 className="font-display font-bold text-base text-white">{m.title}</h3>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono-tabular text-xs text-slate-300">
                        +{m.xpReward} XP · +{m.salvageReward} Salvage
                      </span>
                      {m.completed ? (
                        <span className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs flex items-center gap-1">
                          <Check className="w-3 h-3" /> Completed
                        </span>
                      ) : (
                        <button
                          onClick={() => {
                            const next = structuredClone(gameState);
                            next.missions.forEach((item) => {
                              if (!item.completed) item.active = item.id === m.id;
                            });
                            onUpdateState(next);
                          }}
                          className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                            m.active ? 'bg-amber-500 text-black' : 'bg-white/10 text-white hover:bg-white/20'
                          }`}
                        >
                          {m.active ? 'Tracking' : 'Track Mission'}
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-slate-400 mt-1.5">{m.briefing}</p>
                  <div className="mt-3 space-y-1">
                    {m.objectives.map((o) => (
                      <div key={o.id} className="flex justify-between text-xs font-mono-tabular">
                        <span className={o.completed ? 'text-emerald-400 line-through' : 'text-slate-200'}>
                          • {o.label}
                        </span>
                        <span className="text-slate-400">
                          {o.currentCount}/{o.requiredCount}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* SKILL TREE */}
          {tab === 'skills' && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-lg font-bold text-white">Operative Skill Tree</h2>
                <span className="font-mono-tabular text-sm text-amber-400 font-bold">
                  Available Skill Points: {gameState.profile.skillPoints}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {(['combat', 'survival', 'tech'] as const).map((branch) => (
                  <div key={branch} className="space-y-3 p-3 rounded bg-[#12161f] border border-white/10">
                    <h3 className="font-display font-bold text-sm uppercase tracking-wider text-red-400">
                      {branch} Specialization
                    </h3>
                    {gameState.skills
                      .filter((s) => s.branch === branch)
                      .map((sk) => {
                        const reqMet =
                          !sk.requires ||
                          (gameState.skills.find((r) => r.id === sk.requires)?.rank || 0) > 0;
                        const canBuy =
                          reqMet &&
                          sk.rank < sk.maxRank &&
                          gameState.profile.skillPoints >= sk.cost;
                        return (
                          <div key={sk.id} className="p-3 rounded bg-[#0c1016] border border-white/10">
                            <div className="flex justify-between items-center">
                              <span className="font-display font-semibold text-sm text-white">
                                {sk.name}
                              </span>
                              <span className="font-mono-tabular text-xs text-amber-400">
                                {sk.rank}/{sk.maxRank}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400 mt-1">{sk.description}</p>
                            <button
                              onClick={() => handleUpgradeSkill(sk.id)}
                              disabled={!canBuy}
                              className={`mt-2 w-full py-1.5 rounded text-xs font-semibold cursor-pointer ${
                                sk.rank >= sk.maxRank
                                  ? 'bg-emerald-700/40 text-emerald-300 cursor-default'
                                  : canBuy
                                    ? 'bg-red-600 hover:bg-red-500 text-white'
                                    : 'bg-white/5 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              {sk.rank >= sk.maxRank
                                ? 'Maxed'
                                : !reqMet
                                  ? 'Requires Previous Node'
                                  : `Unlock (${sk.cost} SP)`}
                            </button>
                          </div>
                        );
                      })}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ARCHIVE, ACHIEVEMENTS & BASE STRUCTURES */}
          {tab === 'archive' && (
            <div className="space-y-6">
              {/* Career Summary */}
              <div className="p-4 rounded bg-[#141923] border border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h2 className="font-display text-lg font-bold text-white">Operative Service Record</h2>
                  <span className="font-mono-tabular text-xs text-amber-400">
                    Campaign Outcome:{' '}
                    {gameState.endingReached === 'destroy_veil'
                      ? 'Ending I — Ashes of Freedom'
                      : gameState.endingReached === 'reclaim_cure'
                        ? 'Ending II — Dawn of Humanity'
                        : 'In Progress'}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                  {[
                    { label: 'Eliminations', val: gameState.profile.kills },
                    { label: 'Headshots', val: gameState.profile.headshots },
                    { label: 'Crates Looted', val: gameState.profile.cratesLooted },
                    { label: 'Bases Built', val: gameState.profile.structuresBuilt },
                    { label: 'Rescued NPCs', val: gameState.profile.survivorsRescued },
                    { label: 'Intel Found', val: `${gameState.collectedIntel.length}/${INTEL_DOCUMENTS.length}` },
                  ].map((stat) => (
                    <div key={stat.label} className="p-2.5 rounded bg-[#0c1016] border border-white/10">
                      <div className="text-[11px] text-slate-400">{stat.label}</div>
                      <div className="font-mono-tabular text-lg font-bold text-white mt-0.5">{stat.val}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Achievements */}
              <div>
                <h3 className="font-display text-base font-bold text-white mb-2.5 flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-400" /> Field Achievements (
                  {gameState.achievements.filter((a) => a.unlocked).length}/{gameState.achievements.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {gameState.achievements.map((ach) => (
                    <div
                      key={ach.id}
                      className={`p-3 rounded border ${
                        ach.unlocked
                          ? 'bg-amber-950/20 border-amber-500/40'
                          : 'bg-[#141923] border-white/10 opacity-70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-semibold text-sm text-white">{ach.title}</span>
                        {ach.unlocked ? (
                          <Check className="w-4 h-4 text-amber-400 shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">{ach.description}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Classified Intel Documents */}
              <div>
                <h3 className="font-display text-base font-bold text-white mb-2.5 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-cyan-400" /> Black Veil Intel Archive
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {INTEL_DOCUMENTS.map((doc) => {
                    const found = gameState.collectedIntel.includes(doc.id);
                    return (
                      <div
                        key={doc.id}
                        className={`p-3.5 rounded border ${
                          found ? 'bg-[#111923] border-cyan-500/35' : 'bg-[#141923] border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-semibold text-sm text-white">
                            {found ? doc.title : 'Encrypted Black Veil Datapad'}
                          </span>
                          <span className="text-[10px] font-mono-tabular text-cyan-400 uppercase">
                            {REGIONS[doc.region].name}
                          </span>
                        </div>
                        {found ? (
                          <>
                            <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{doc.content}</p>
                            <div className="text-[10px] font-mono-tabular text-slate-500 mt-2">
                              {doc.classification} · {doc.author}
                            </div>
                          </>
                        ) : (
                          <p className="text-xs text-slate-500 mt-1.5">
                            Locate and press Interact near the glowing cyan datapad in {REGIONS[doc.region].name}.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Base Construction Summary */}
              <div className="p-4 rounded bg-[#141923] border border-white/10">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                    <Hammer className="w-4 h-4 text-amber-400" /> Deployed Base Structures (
                    {gameState.placedStructures.length})
                  </h3>
                  {inGame && onOpenBuildMenu && (
                    <button
                      onClick={onOpenBuildMenu}
                      className="px-3 py-1 rounded bg-amber-500 hover:bg-amber-400 text-black text-xs font-display font-semibold cursor-pointer"
                    >
                      Open Build Menu
                    </button>
                  )}
                </div>
                {gameState.placedStructures.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No structures deployed yet. Press Build [B] in the field to construct shelters, turrets, and campfires.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {gameState.placedStructures.map((st) => (
                      <div
                        key={st.id}
                        className="px-2.5 py-1.5 rounded bg-[#0c1016] border border-white/10 text-xs font-mono-tabular text-slate-300"
                      >
                        {st.type.replace('_', ' ').toUpperCase()} ({Math.round(st.x)}, {Math.round(st.z)})
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SAVE / LOAD */}
          {tab === 'saves' && (
            <div className="space-y-3">
              <h2 className="font-display text-lg font-bold text-white">Save Slots & Recovery</h2>
              {slots.map(({ id, data }) => (
                <div
                  key={id}
                  className="p-4 rounded bg-[#141923] border border-white/10 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-display font-bold text-sm text-white uppercase">
                      {id === 'autosave' ? 'Autosave Slot' : id.replace('_', ' ')}
                    </div>
                    {data ? (
                      <p className="text-xs font-mono-tabular text-slate-400 mt-0.5">
                        {REGIONS[data.region]?.name} · LVL {data.profile.level} · Saved{' '}
                        {new Date(data.savedAt).toLocaleString()}
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500 mt-0.5">Empty slot</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {inGame && id !== 'autosave' && (
                      <button
                        onClick={() => {
                          onSaveSlot(id);
                          setSlotsRefresh((v) => v + 1);
                        }}
                        className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-black text-xs font-semibold cursor-pointer"
                      >
                        Save Here
                      </button>
                    )}
                    {data && (
                      <button
                        onClick={() => {
                          onLoadSlot(data);
                          onClose();
                        }}
                        className="px-3 py-1.5 rounded bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        Load
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* SETTINGS */}
          {tab === 'settings' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="p-4 rounded bg-[#141923] border border-white/10 space-y-4">
                <h2 className="font-display text-lg font-bold text-white">Graphics & Performance</h2>
                <div>
                  <label className="text-xs text-slate-400 block mb-1.5">Quality Preset</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['low', 'medium', 'high', 'ultra'] as const).map((p) => (
                      <button
                        key={p}
                        onClick={() => onUpdateSettings({ ...settings, preset: p, shadows: p !== 'low' })}
                        className={`py-1.5 rounded text-xs uppercase border cursor-pointer ${
                          settings.preset === p
                            ? 'bg-red-600 border-red-500 text-white font-semibold'
                            : 'bg-[#0c1016] border-white/10 text-slate-300'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Field of View (FOV)</span>
                    <span className="font-mono-tabular">{settings.fov}°</span>
                  </div>
                  <input
                    type="range"
                    min={55}
                    max={95}
                    value={settings.fov}
                    onChange={(e) => onUpdateSettings({ ...settings, fov: Number(e.target.value) })}
                    className="w-full accent-red-600"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1.5">Survival Difficulty</label>
                  <div className="flex gap-2">
                    {(['standard', 'hardcore'] as const).map((d) => (
                      <button
                        key={d}
                        onClick={() => onUpdateSettings({ ...settings, survivalDifficulty: d })}
                        className={`flex-1 py-1.5 rounded text-xs uppercase border cursor-pointer ${
                          settings.survivalDifficulty === d
                            ? 'bg-amber-500 border-amber-400 text-black font-semibold'
                            : 'bg-[#0c1016] border-white/10 text-slate-300'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1.5">Touchscreen Controls (Android/Mobile)</label>
                  <div className="flex gap-2">
                    {(['auto', 'always', 'off'] as const).map((m) => (
                      <button
                        key={m}
                        onClick={() => onUpdateSettings({ ...settings, mobileControlsMode: m })}
                        className={`flex-1 py-1.5 rounded text-xs uppercase border cursor-pointer ${
                          settings.mobileControlsMode === m
                            ? 'bg-cyan-600 border-cyan-400 text-white font-semibold'
                            : 'bg-[#0c1016] border-white/10 text-slate-300'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-4 rounded bg-[#141923] border border-white/10 space-y-4">
                <h2 className="font-display text-lg font-bold text-white">Controls & Audio</h2>
                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Mouse Sensitivity</span>
                    <span className="font-mono-tabular">{settings.sensitivity.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={2.5}
                    step={0.1}
                    value={settings.sensitivity}
                    onChange={(e) => onUpdateSettings({ ...settings, sensitivity: Number(e.target.value) })}
                    className="w-full accent-red-600"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Master Volume</span>
                    <span className="font-mono-tabular">{Math.round(settings.masterVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.masterVolume}
                    onChange={(e) => onUpdateSettings({ ...settings, masterVolume: Number(e.target.value) })}
                    className="w-full accent-red-600"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Combat & Effects Volume</span>
                    <span className="font-mono-tabular">{Math.round(settings.sfxVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.sfxVolume}
                    onChange={(e) => onUpdateSettings({ ...settings, sfxVolume: Number(e.target.value) })}
                    className="w-full accent-red-600"
                  />
                </div>

                <div className="pt-3 border-t border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-semibold text-slate-200">Custom PC Keybindings</div>
                    <button
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          keyBindings: { ...DEFAULT_KEYBINDS },
                        })
                      }
                      className="px-2 py-1 rounded bg-white/5 hover:bg-white/15 text-[11px] text-slate-300 flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset Defaults
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-xs">
                    {(
                      [
                        { k: 'interact', label: 'Interact / Loot' },
                        { k: 'reload', label: 'Reload Weapon' },
                        { k: 'vehicle', label: 'Enter / Exit Vehicle' },
                        { k: 'camera', label: 'Switch 1st / 3rd Cam' },
                        { k: 'grenade', label: 'Throw Frag Grenade' },
                        { k: 'melee', label: 'Quick Melee' },
                        { k: 'heal', label: 'Quick Field Heal' },
                        { k: 'build', label: 'Open Base Build' },
                        { k: 'prone', label: 'Prone / Crawl' },
                      ] as const
                    ).map((item) => {
                      const listening = rebindingKey === item.k;
                      return (
                        <button
                          key={item.k}
                          onClick={() => setRebindingKey(listening ? null : item.k)}
                          className={`px-2.5 py-1.5 rounded border flex items-center justify-between cursor-pointer ${
                            listening
                              ? 'bg-red-600/30 border-red-400 text-white'
                              : 'bg-[#0c1016] border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <span className="text-[11px] truncate pr-2">{item.label}</span>
                          <span className="font-mono-tabular text-[11px] font-bold text-amber-400 shrink-0">
                            {listening ? 'PRESS KEY' : formatKeyCode(settings.keyBindings[item.k])}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono-tabular pt-1">
                    Move: WASD · Fire/Aim: LMB/RMB · Sprint/Nitro: Shift · Dodge: Q · Jump: Space
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
