export type RegionId =
  | 'dead_city'
  | 'dark_forest'
  | 'frozen_mountains'
  | 'secret_lab'
  | 'desert_zone';

export type WeatherType = 'clear' | 'rain' | 'storm' | 'fog' | 'snow';

export type CameraMode = 'third_person' | 'first_person';

export type StanceType = 'stand' | 'crouch' | 'prone' | 'sprint' | 'slide' | 'swim' | 'climb' | 'driving';

export type WeaponCategory =
  | 'pistol'
  | 'assault_rifle'
  | 'shotgun'
  | 'sniper'
  | 'smg'
  | 'melee'
  | 'experimental';

export interface WeaponAttachments {
  optic: 'iron' | 'red_dot' | 'acog_4x';
  muzzle: 'standard' | 'suppressor' | 'compensator';
  magazine: 'standard' | 'extended';
  grip: 'standard' | 'tactical';
}

export interface WeaponDef {
  id: string;
  name: string;
  category: WeaponCategory;
  damage: number;
  headshotMult: number;
  fireRateMs: number;
  reloadTimeMs: number;
  magSize: number;
  reserveMax: number;
  range: number;
  spread: number;
  adsSpread: number;
  recoil: number;
  mobility: number;
  automatic: boolean;
  pelletCount?: number;
  color: string;
  description: string;
}

export type ItemCategory =
  | 'weapon'
  | 'medical'
  | 'food'
  | 'water'
  | 'ammo'
  | 'material'
  | 'gear'
  | 'attachment';

export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  rarity: ItemRarity;
  weight: number;
  maxStack: number;
  description: string;
  healAmount?: number;
  hungerAmount?: number;
  thirstAmount?: number;
  staminaAmount?: number;
  cureInjury?: boolean;
  warmthBonus?: number;
  armorBonus?: number;
  ammoAmount?: number;
  grenadeAmount?: number;
}

export interface InventorySlot {
  itemId: string;
  quantity: number;
}

export interface CraftingRecipe {
  id: string;
  outputItemId: string;
  outputQty: number;
  category: 'medical' | 'survival' | 'ammo' | 'gear' | 'attachment';
  ingredients: { itemId: string; quantity: number }[];
  craftTimeSec: number;
}

export type StructureType = 'shelter' | 'watchtower' | 'turret_barricade' | 'campfire';

export interface PlacedStructure {
  id: string;
  type: StructureType;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface StructureRecipe {
  type: StructureType;
  name: string;
  description: string;
  salvageCost: number;
  steelCost: number;
}

export interface SurvivalStats {
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  hunger: number;
  thirst: number;
  temperature: number;
  fatigue: number;
  injured: boolean;
  armor: number;
  grenades: number;
}

export type EnemyType =
  | 'infected'
  | 'stalker'
  | 'brute'
  | 'raider'
  | 'veil_trooper'
  | 'behemoth';

export interface EnemySnapshot {
  id: string;
  type: EnemyType;
  region: RegionId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  state: 'patrol' | 'alert' | 'chase' | 'attack' | 'dead';
  isBoss?: boolean;
}

export type VehicleType = 'jeep' | 'motorcycle' | 'armored';

export interface VehicleState {
  id: string;
  type: VehicleType;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  fuel: number;
  maxFuel: number;
  health: number;
  maxHealth: number;
  driverId: string | null;
  paintColor: string;
}

export interface LootCrateState {
  id: string;
  x: number;
  y: number;
  z: number;
  region: RegionId;
  items: InventorySlot[];
  looted: boolean;
}

export interface IntelDocument {
  id: string;
  title: string;
  region: RegionId;
  x: number;
  z: number;
  author: string;
  classification: string;
  content: string;
}

export interface NpcSurvivor {
  id: string;
  name: string;
  role: string;
  region: RegionId;
  x: number;
  z: number;
  greeting: string;
  storyLine: string;
  rescued: boolean;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  unlockedAt?: string;
}

export interface MissionObjective {
  id: string;
  label: string;
  targetType: 'reach' | 'kill' | 'collect' | 'boss' | 'build' | 'rescue';
  targetValue: string;
  requiredCount: number;
  currentCount: number;
  completed: boolean;
  waypoint?: { x: number; z: number; region: RegionId };
}

export interface MissionDef {
  id: string;
  title: string;
  category: 'main' | 'side' | 'rescue' | 'boss';
  region: RegionId;
  description: string;
  briefing: string;
  objectives: MissionObjective[];
  xpReward: number;
  salvageReward: number;
  itemRewards?: InventorySlot[];
  completed: boolean;
  active: boolean;
}

export interface SkillNode {
  id: string;
  name: string;
  branch: 'combat' | 'survival' | 'tech';
  description: string;
  cost: number;
  maxRank: number;
  rank: number;
  requires?: string;
}

export interface CharacterCustomization {
  gender: 'male' | 'female';
  facePreset: number;
  hairStyle: number;
  skinTone: string;
  armorColor: string;
  backpackStyle: 'tactical' | 'expedition' | 'compact';
  helmetOn: boolean;
}

export interface KeyBindings {
  reload: string;
  interact: string;
  vehicle: string;
  camera: string;
  grenade: string;
  melee: string;
  heal: string;
  build: string;
  prone: string;
}

export interface GraphicsSettings {
  preset: 'low' | 'medium' | 'high' | 'ultra';
  shadows: boolean;
  fov: number;
  sensitivity: number;
  touchSensitivity: number;
  mobileControlsMode: 'auto' | 'always' | 'off';
  survivalDifficulty: 'standard' | 'hardcore';
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  subtitles: boolean;
  keyBindings: KeyBindings;
}

export interface PlayerProfile {
  name: string;
  level: number;
  xp: number;
  xpToNext: number;
  salvage: number;
  skillPoints: number;
  kills: number;
  headshots: number;
  cratesLooted: number;
  structuresBuilt: number;
  survivorsRescued: number;
  discoveredRegions: RegionId[];
}

export interface SaveSlotData {
  version: number;
  slotId: string;
  savedAt: string;
  region: RegionId;
  playerPos: { x: number; y: number; z: number; yaw: number };
  survival: SurvivalStats;
  inventory: InventorySlot[];
  equippedWeapons: string[];
  activeWeaponIndex: number;
  weaponAmmo: Record<string, { mag: number; reserve: number }>;
  weaponAttachments: Record<string, WeaponAttachments>;
  missions: MissionDef[];
  skills: SkillNode[];
  customization: CharacterCustomization;
  profile: PlayerProfile;
  weather: WeatherType;
  timeOfDay: number;
  placedStructures: PlacedStructure[];
  collectedIntel: string[];
  rescuedNpcs: string[];
  achievements: AchievementDef[];
  endingReached: 'none' | 'destroy_veil' | 'reclaim_cure';
}

export interface RemotePlayerState {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  stance: StanceType;
  weaponId: string;
  vehicleId: string | null;
  hp: number;
  maxHp: number;
  customization: CharacterCustomization;
  lastFiringAt?: number;
}

export interface MultiplayerSessionSummary {
  id: string;
  name: string;
  code: string;
  isPublic: boolean;
  region: RegionId;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  missionTitle: string;
}

export interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  timestamp: number;
  system?: boolean;
}

export interface ProjectedEnemyLabel {
  id: string;
  x: number;
  y: number;
  name: string;
  hp: number;
  maxHp: number;
  isBoss: boolean;
}

export interface FloatingDamageNumber {
  id: number;
  x: number;
  y: number;
  amount: number;
  headshot: boolean;
}

export interface HudSnapshot {
  fps: number;
  region: RegionId;
  weather: WeatherType;
  timeOfDay: number;
  cameraMode: CameraMode;
  pointerLocked: boolean;
  survival: SurvivalStats;
  activeWeapon: WeaponDef;
  magAmmo: number;
  reserveAmmo: number;
  reloading: boolean;
  reloadProgress: number;
  ads: boolean;
  inVehicle: VehicleState | null;
  nearbyPrompt: {
    label: string;
    actionKey: string;
    type: 'loot' | 'vehicle' | 'campfire' | 'lab' | 'intel' | 'npc' | 'prop' | 'ladder' | 'water';
    targetId?: string;
  } | null;
  nearbyBoss: EnemySnapshot | null;
  hitMarker: 'none' | 'body' | 'head';
  damageFlash: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  minimapEntities: {
    x: number;
    z: number;
    kind: 'enemy' | 'boss' | 'loot' | 'vehicle' | 'teammate' | 'objective' | 'npc' | 'intel' | 'structure';
  }[];
  subtitle: string | null;
  enemyLabels: ProjectedEnemyLabel[];
  damageNumbers: FloatingDamageNumber[];
  nitroBoostActive: boolean;
  stance: StanceType;
}
