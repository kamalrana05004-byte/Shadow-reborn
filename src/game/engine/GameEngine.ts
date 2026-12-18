import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from '../audio/SoundEngine';
import {
  INTEL_DOCUMENTS,
  ITEMS,
  NPC_SURVIVORS,
  REGIONS,
  STRUCTURE_RECIPES,
  WEAPONS,
} from '../data/gameData';
import { MultiplayerClient } from '../network/MultiplayerClient';
import {
  CameraMode,
  EnemySnapshot,
  EnemyType,
  FloatingDamageNumber,
  GraphicsSettings,
  HudSnapshot,
  IntelDocument,
  InventorySlot,
  LootCrateState,
  MissionDef,
  NpcSurvivor,
  PlacedStructure,
  ProjectedEnemyLabel,
  RegionId,
  RemotePlayerState,
  SaveSlotData,
  StanceType,
  StructureType,
  VehicleState,
  WeatherType,
} from '../types';
import {
  CharacterRig,
  createCampfireMesh,
  createEnemyRig,
  createHelicopterMesh,
  createIntelMesh,
  createLootCrateMesh,
  createNpcMesh,
  createPlayerRig,
  createStructureMesh,
  createVehicleMesh,
  createWeaponMesh,
} from './models';
import { createProceduralTextures, ProceduralTextures } from './textures';
import {
  buildOpenWorld,
  ExplosiveBarrel,
  getRegionAt,
  groundHeightAt,
  InteractableProp,
  LadderZone,
  ObstacleBox,
  surfaceHeightAt,
  WalkablePlatform,
  WaterZone,
} from './world';

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _ndcCenter = new THREE.Vector2(0, 0);

interface LocalEnemy {
  data: EnemySnapshot;
  rig: CharacterRig;
  homeX: number;
  homeZ: number;
  speed: number;
  damage: number;
  lastAttackAt: number;
  lastSlamAt: number;
  respawnAt: number;
  animPhase: number;
}

interface LocalVehicle {
  state: VehicleState;
  group: THREE.Group;
  chassis: THREE.Group;
  wheels: THREE.Mesh[];
}

interface LocalCrate {
  state: LootCrateState;
  mesh: THREE.Group;
}

interface LocalStructure {
  data: PlacedStructure;
  group: THREE.Group;
  turretHead?: THREE.Group;
  lastShotAt: number;
}

interface TracerEffect {
  line: THREE.Line;
  expiresAt: number;
}

interface ParticleBurst {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  expiresAt: number;
}

interface ThrownGrenade {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  explodeAt: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  maxScale: number;
  expiresAt: number;
}

interface WorldDamagePopup {
  id: number;
  wx: number;
  wy: number;
  wz: number;
  amount: number;
  headshot: boolean;
  expiresAt: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onSaveStateChange: (state: SaveSlotData) => void;
  onNotification: (text: string, tone?: 'info' | 'reward' | 'warning') => void;
  onPlayerDeath: () => void;
  onOpenNpcDialogue: (npc: NpcSurvivor) => void;
  onOpenIntelLog: (intel: IntelDocument) => void;
  onBossVictoryChoice: () => void;
  onOpenBuildMenu: () => void;
  onOpenMapModal: () => void;
}

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;
  private textures!: ProceduralTextures;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private flashlight!: THREE.SpotLight;
  private vehicleHeadlight!: THREE.SpotLight;

  private obstacles: ObstacleBox[] = [];
  private wallColliders: THREE.Object3D[] = [];
  private platforms: WalkablePlatform[] = [];
  private ladders: LadderZone[] = [];
  private waterZones: WaterZone[] = [];
  private waterMeshes: THREE.Mesh[] = [];
  private props: InteractableProp[] = [];
  private barrels: ExplosiveBarrel[] = [];
  private campfires: { x: number; z: number; light: THREE.PointLight; flame: THREE.Mesh }[] = [];
  private basePlatformsCount = 0;
  private baseLaddersCount = 0;
  private basePropsCount = 0;
  private baseCampfiresCount = 0;
  private weatherParticles!: THREE.Points;
  private chopperRotor: THREE.Group | null = null;

  private playerRig!: CharacterRig;
  private fpWeaponGroup = new THREE.Group();
  private fpWeaponModel: THREE.Group | null = null;
  private fpRecoilOffset = 0;

  private enemies: Map<string, LocalEnemy> = new Map();
  private vehicles: Map<string, LocalVehicle> = new Map();
  private crates: Map<string, LocalCrate> = new Map();
  private structures: Map<string, LocalStructure> = new Map();
  private intelNodes: Map<string, { doc: IntelDocument; mesh: THREE.Group; collected: boolean }> = new Map();
  private npcNodes: Map<string, { npc: NpcSurvivor; mesh: THREE.Group }> = new Map();
  private remotePlayers: Map<
    string,
    {
      state: RemotePlayerState;
      rig: CharacterRig;
      lastFiringAt: number;
      animPhase: number;
      prevX: number;
      prevZ: number;
      weaponId: string;
    }
  > = new Map();

  private tracers: TracerEffect[] = [];
  private particles: ParticleBurst[] = [];
  private grenades: ThrownGrenade[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private damagePopups: WorldDamagePopup[] = [];
  private nextPopupId = 1;

  private mode: 'menu' | 'playing' | 'paused' = 'menu';
  private cameraMode: CameraMode = 'third_person';
  private pointerLocked = false;
  private settings: GraphicsSettings;
  private gameState: SaveSlotData;
  private mpClient: MultiplayerClient | null = null;

  // Player kinematics
  private px = 0;
  private py = 0;
  private pz = 20;
  private vy = 0;
  private yaw = 0;
  private pitch = -0.08;
  private onGround = true;
  private crouching = false;
  private prone = false;
  private sprinting = false;
  private inWater = false;
  private activeLadder: LadderZone | null = null;
  private slidingUntil = 0;
  private slideDirX = 0;
  private slideDirZ = 0;
  private ads = false;
  private activeVehicleId: string | null = null;
  private walkAnimPhase = 0;
  private footstepTimer = 0;
  private cameraShake = 0;
  private nitroBoostActive = false;
  private currentStance: StanceType = 'stand';

  // Combat state
  private firingHeld = false;
  private lastFireAt = 0;
  private lastMeleeAt = 0;
  private reloading = false;
  private reloadEndsAt = 0;
  private hitMarker: 'none' | 'body' | 'head' = 'none';
  private hitMarkerExpires = 0;
  private damageFlash = 0;
  private subtitle: string | null = null;
  private subtitleExpires = 0;

  // Input state
  private keys: Record<string, boolean> = {};
  private touchMove = { x: 0, y: 0 };
  private touchActions = {
    fire: false,
    ads: false,
    sprint: false,
    crouch: false,
  };

  // Loop & timing
  private frameId = 0;
  private disposed = false;
  private lastFrameTime = performance.now();
  private hudThrottle = 0;
  private mpSyncThrottle = 0;
  private fpsAcc = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private menuOrbitAngle = 0;

  constructor(
    container: HTMLElement,
    initialState: SaveSlotData,
    initialSettings: GraphicsSettings,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.gameState = structuredClone(initialState);
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;

    this.initRendererAndScene();
    this.initWorldAndEntities();
    this.bindEvents();
    this.applySettings(this.settings);
    this.startLoop();
  }

  private detectSoftwareWebGL(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initRendererAndScene() {
    this.isSoftwareGl = this.detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(
      this.container.clientWidth || window.innerWidth,
      this.container.clientHeight || window.innerHeight,
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    this.container.innerHTML = '';
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1f2630);
    this.scene.fog = new THREE.FogExp2(0x1f2630, 0.0085);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, w / h, 0.12, 420);
    this.scene.add(this.camera);

    this.fpWeaponGroup.position.set(0.24, -0.22, -0.45);
    this.fpWeaponGroup.rotation.y = Math.PI;
    this.fpWeaponGroup.visible = false;
    this.camera.add(this.fpWeaponGroup);

    this.hemiLight = new THREE.HemisphereLight(0x8fa8c8, 0x3b352c, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe7c2, 1.55);
    this.sunLight.position.set(65, 95, 55);
    this.sunLight.castShadow = !this.isSoftwareGl && this.settings.shadows;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 230;
    const d = 65;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.flashlight = new THREE.SpotLight(0xfef9c3, 2.2, 34, Math.PI / 5, 0.45, 1.5);
    this.flashlight.position.set(0, 0, 0);
    this.flashlight.target.position.set(0, 0, -10);
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlight.target);

    this.vehicleHeadlight = new THREE.SpotLight(0xfef3c7, 0, 56, Math.PI / 4, 0.45, 1.25);
    this.scene.add(this.vehicleHeadlight);
    this.scene.add(this.vehicleHeadlight.target);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private initWorldAndEntities() {
    const world = buildOpenWorld(this.scene, this.textures, this.isSoftwareGl);
    this.obstacles = world.obstacles;
    this.wallColliders = world.wallColliders;
    this.platforms = world.platforms;
    this.ladders = world.ladders;
    this.waterZones = world.waterZones;
    this.waterMeshes = world.waterMeshes;
    this.props = world.props;
    this.barrels = world.barrels;
    for (const b of this.barrels) {
      b.mesh.traverse((ch) => {
        ch.userData.barrelId = b.id;
      });
    }
    this.campfires = world.campfires;
    this.weatherParticles = world.weatherParticles;

    [
      { x: -12, z: 16 },
      { x: -135, z: -125 },
      { x: 128, z: -120 },
    ].forEach((pos) => {
      const cf = createCampfireMesh();
      cf.group.position.set(pos.x, groundHeightAt(pos.x, pos.z), pos.z);
      this.scene.add(cf.group);
      this.campfires.push({ x: pos.x, z: pos.z, light: cf.light, flame: cf.flame });
    });

    // Extraction helicopter at Desert Helipad
    const heli = createHelicopterMesh();
    heli.group.position.set(126, groundHeightAt(126, 136) + 0.25, 136);
    heli.group.rotation.y = -0.6;
    this.scene.add(heli.group);
    this.chopperRotor = heli.rotor;

    this.basePlatformsCount = this.platforms.length;
    this.baseLaddersCount = this.ladders.length;
    this.basePropsCount = this.props.length;
    this.baseCampfiresCount = this.campfires.length;

    this.rebuildPlayerRig();
    this.spawnInitialCrates();
    this.spawnInitialVehicles();
    this.spawnIntelAndNpcs();
    this.spawnSinglePlayerEnemies();
    this.rebuildPlacedStructures();
  }

  private rebuildPlayerRig() {
    if (this.playerRig) this.scene.remove(this.playerRig.root);
    this.playerRig = createPlayerRig(this.gameState.customization, this.textures.contactShadow);
    this.scene.add(this.playerRig.root);
    this.refreshEquippedWeaponMesh();
  }

  private refreshEquippedWeaponMesh() {
    const wId = this.getActiveWeaponId();
    while (this.playerRig.weaponMount.children.length > 1) {
      const c = this.playerRig.weaponMount.children[this.playerRig.weaponMount.children.length - 1];
      this.playerRig.weaponMount.remove(c);
    }
    this.playerRig.weaponMount.add(createWeaponMesh(wId));

    if (this.fpWeaponModel) this.fpWeaponGroup.remove(this.fpWeaponModel);
    this.fpWeaponModel = createWeaponMesh(wId);
    this.fpWeaponGroup.add(this.fpWeaponModel);
  }

  private spawnIntelAndNpcs() {
    for (const doc of INTEL_DOCUMENTS) {
      const mesh = createIntelMesh();
      mesh.position.set(doc.x, groundHeightAt(doc.x, doc.z), doc.z);
      const collected = this.gameState.collectedIntel.includes(doc.id);
      mesh.visible = !collected;
      this.scene.add(mesh);
      this.intelNodes.set(doc.id, { doc, mesh, collected });
    }

    for (const npc of NPC_SURVIVORS) {
      const mesh = createNpcMesh(npc.role, this.textures.contactShadow);
      mesh.position.set(npc.x, groundHeightAt(npc.x, npc.z), npc.z);
      this.scene.add(mesh);
      this.npcNodes.set(npc.id, {
        npc: { ...npc, rescued: this.gameState.rescuedNpcs.includes(npc.id) },
        mesh,
      });
    }
  }

  private rebuildPlacedStructures() {
    for (const st of this.structures.values()) {
      this.scene.remove(st.group);
    }
    this.structures.clear();
    this.platforms.length = this.basePlatformsCount;
    this.ladders.length = this.baseLaddersCount;
    this.props.length = this.basePropsCount;
    this.campfires.length = this.baseCampfiresCount;
    for (const ps of this.gameState.placedStructures || []) {
      this.mountStructureMesh(ps);
    }
  }

  private mountStructureMesh(ps: PlacedStructure) {
    const built = createStructureMesh(ps.type);
    built.group.position.set(ps.x, ps.y, ps.z);
    built.group.rotation.y = ps.yaw;
    this.scene.add(built.group);
    if (ps.type === 'campfire' && built.light && built.flame) {
      this.campfires.push({ x: ps.x, z: ps.z, light: built.light, flame: built.flame });
    }
    if (ps.type === 'watchtower') {
      this.platforms.push({
        minX: ps.x - 1.5,
        maxX: ps.x + 1.5,
        minZ: ps.z - 1.5,
        maxZ: ps.z + 1.5,
        y: ps.y + 3.05,
      });
      this.ladders.push({
        id: `lad_${ps.id}`,
        x: ps.x + Math.sin(ps.yaw) * 1.4,
        z: ps.z + Math.cos(ps.yaw) * 1.4,
        bottomY: ps.y + 0.1,
        topY: ps.y + 3.05,
        facingYaw: ps.yaw,
        label: 'Climb Watchtower Ladder',
      });
    }
    if (ps.type === 'shelter') {
      this.platforms.push({
        minX: ps.x - 2.1,
        maxX: ps.x + 2.1,
        minZ: ps.z - 2.1,
        maxZ: ps.z + 2.1,
        y: ps.y + 0.2,
      });
      this.props.push({
        id: `bed_${ps.id}`,
        kind: 'bed',
        x: ps.x,
        y: ps.y + 0.2,
        z: ps.z,
        label: 'Rest inside Safe Shelter (Heal & Rest)',
        cooldownMs: 12000,
        lastUsedAt: -99999,
      });
    }
    this.structures.set(ps.id, {
      data: ps,
      group: built.group,
      turretHead: built.turretHead,
      lastShotAt: 0,
    });
  }

  private spawnInitialCrates() {
    const crateSpots: Array<{ id: string; x: number; z: number; region: RegionId; items: InventorySlot[] }> = [
      {
        id: 'crate_city_1',
        x: 16,
        z: -10,
        region: 'dead_city',
        items: [
          { itemId: 'medkit', quantity: 1 },
          { itemId: 'rifle_ammo', quantity: 2 },
          { itemId: 'frag_grenade', quantity: 1 },
          { itemId: 'scrap_metal', quantity: 4 },
        ],
      },
      {
        id: 'crate_city_2',
        x: -18,
        z: -24,
        region: 'dead_city',
        items: [
          { itemId: 'ration_pack', quantity: 2 },
          { itemId: 'purified_water', quantity: 2 },
          { itemId: 'chemical_vial', quantity: 3 },
        ],
      },
      {
        id: 'crate_city_3',
        x: 24,
        z: -42,
        region: 'dead_city',
        items: [
          { itemId: 'kevlar_plate', quantity: 1 },
          { itemId: 'cloth_fiber', quantity: 5 },
          { itemId: 'rifle_ammo', quantity: 2 },
        ],
      },
      {
        id: 'crate_forest_1',
        x: -130,
        z: -120,
        region: 'dark_forest',
        items: [
          { itemId: 'bandage', quantity: 3 },
          { itemId: 'thermal_parka', quantity: 1 },
          { itemId: 'purified_water', quantity: 2 },
        ],
      },
      {
        id: 'crate_frozen_1',
        x: 134,
        z: -124,
        region: 'frozen_mountains',
        items: [
          { itemId: 'energy_stim', quantity: 2 },
          { itemId: 'rifle_ammo', quantity: 3 },
          { itemId: 'medkit', quantity: 1 },
        ],
      },
      {
        id: 'crate_desert_1',
        x: 132,
        z: 122,
        region: 'desert_zone',
        items: [
          { itemId: 'kevlar_plate', quantity: 1 },
          { itemId: 'scrap_metal', quantity: 8 },
          { itemId: 'frag_grenade', quantity: 2 },
        ],
      },
      {
        id: 'crate_lab_1',
        x: -130,
        z: 126,
        region: 'secret_lab',
        items: [
          { itemId: 'medkit', quantity: 2 },
          { itemId: 'veil_core', quantity: 1 },
          { itemId: 'energy_stim', quantity: 2 },
        ],
      },
    ];

    for (const sp of crateSpots) {
      const y = groundHeightAt(sp.x, sp.z);
      const mesh = createLootCrateMesh(this.textures.crate);
      mesh.position.set(sp.x, y, sp.z);
      this.scene.add(mesh);
      this.crates.set(sp.id, {
        state: { id: sp.id, x: sp.x, y, z: sp.z, region: sp.region, items: sp.items, looted: false },
        mesh,
      });
    }
  }

  private spawnInitialVehicles() {
    const defs: VehicleState[] = [
      {
        id: 'veh_jeep_1',
        type: 'jeep',
        name: 'Nomad Tactical 4x4',
        x: 10,
        y: 0,
        z: 14,
        yaw: 0.4,
        speed: 0,
        fuel: 100,
        maxFuel: 100,
        health: 500,
        maxHealth: 500,
        driverId: null,
        paintColor: '#4b5548',
      },
      {
        id: 'veh_moto_1',
        type: 'motorcycle',
        name: 'Viper Recon Bike',
        x: -10,
        y: 0,
        z: 6,
        yaw: -0.5,
        speed: 0,
        fuel: 100,
        maxFuel: 100,
        health: 260,
        maxHealth: 260,
        driverId: null,
        paintColor: '#b91c1c',
      },
      {
        id: 'veh_apc_1',
        type: 'armored',
        name: 'Bastion Armored Patrol',
        x: 120,
        y: 0,
        z: 112,
        yaw: 1.0,
        speed: 0,
        fuel: 100,
        maxFuel: 100,
        health: 950,
        maxHealth: 950,
        driverId: null,
        paintColor: '#a18862',
      },
    ];
    this.syncVehiclesList(defs);
  }

  private syncVehiclesList(list: VehicleState[]) {
    for (const v of list) {
      const existing = this.vehicles.get(v.id);
      if (existing) {
        if (this.activeVehicleId !== v.id) {
          existing.state = { ...v };
          existing.group.position.set(v.x, groundHeightAt(v.x, v.z), v.z);
          existing.group.rotation.y = v.yaw;
        }
      } else {
        const built = createVehicleMesh(v.type, v.paintColor, this.textures.contactShadow);
        built.group.position.set(v.x, groundHeightAt(v.x, v.z), v.z);
        built.group.rotation.y = v.yaw;
        this.scene.add(built.group);
        this.vehicles.set(v.id, {
          state: { ...v },
          group: built.group,
          chassis: built.chassis,
          wheels: built.wheels,
        });
      }
    }
  }

  private spawnSinglePlayerEnemies() {
    const specs: Array<{
      type: EnemyType;
      region: RegionId;
      x: number;
      z: number;
      hp: number;
      speed: number;
      damage: number;
      isBoss?: boolean;
    }> = [
      { type: 'infected', region: 'dead_city', x: -12, z: -10, hp: 85, speed: 4.1, damage: 9 },
      { type: 'infected', region: 'dead_city', x: 14, z: -22, hp: 85, speed: 4.2, damage: 9 },
      { type: 'stalker', region: 'dead_city', x: -20, z: -34, hp: 70, speed: 6.7, damage: 11 },
      { type: 'brute', region: 'dead_city', x: 10, z: -48, hp: 210, speed: 3.3, damage: 18 },
      { type: 'raider', region: 'dead_city', x: 34, z: -6, hp: 105, speed: 4.6, damage: 12 },
      { type: 'stalker', region: 'dark_forest', x: -120, z: -110, hp: 78, speed: 6.9, damage: 12 },
      { type: 'stalker', region: 'dark_forest', x: -145, z: -135, hp: 78, speed: 6.9, damage: 12 },
      { type: 'infected', region: 'dark_forest', x: -128, z: -142, hp: 95, speed: 4.3, damage: 10 },
      { type: 'veil_trooper', region: 'frozen_mountains', x: 126, z: -118, hp: 135, speed: 4.6, damage: 14 },
      { type: 'veil_trooper', region: 'frozen_mountains', x: 152, z: -138, hp: 135, speed: 4.6, damage: 14 },
      { type: 'raider', region: 'desert_zone', x: 130, z: 116, hp: 120, speed: 4.9, damage: 14 },
      { type: 'raider', region: 'desert_zone', x: 154, z: 138, hp: 120, speed: 4.9, damage: 14 },
      { type: 'veil_trooper', region: 'secret_lab', x: -122, z: 122, hp: 145, speed: 4.7, damage: 15 },
      { type: 'behemoth', region: 'secret_lab', x: -145, z: 148, hp: 900, speed: 3.7, damage: 24, isBoss: true },
    ];

    this.clearEnemies();
    specs.forEach((s, idx) => {
      this.upsertEnemy(
        {
          id: `sp_enemy_${idx}`,
          type: s.type,
          region: s.region,
          x: s.x,
          y: groundHeightAt(s.x, s.z),
          z: s.z,
          yaw: 0,
          hp: s.hp,
          maxHp: s.hp,
          state: 'patrol',
          isBoss: s.isBoss,
        },
        s.speed,
        s.damage,
      );
    });
  }

  private clearEnemies() {
    for (const e of this.enemies.values()) {
      this.scene.remove(e.rig.root);
    }
    this.enemies.clear();
  }

  private upsertEnemy(snap: EnemySnapshot, speed = 4.5, damage = 12) {
    const existing = this.enemies.get(snap.id);
    if (existing) {
      existing.data = { ...snap };
      existing.rig.root.visible = snap.state !== 'dead';
      return;
    }
    const rig = createEnemyRig(snap.type, this.textures.contactShadow);
    rig.root.position.set(snap.x, groundHeightAt(snap.x, snap.z), snap.z);
    rig.root.userData.enemyId = snap.id;
    rig.hitBodyMeshes.forEach((m) => (m.userData = { enemyId: snap.id, hitbox: 'body' }));
    rig.hitHeadMeshes.forEach((m) => (m.userData = { enemyId: snap.id, hitbox: 'head' }));
    rig.root.visible = snap.state !== 'dead';
    this.scene.add(rig.root);
    this.enemies.set(snap.id, {
      data: { ...snap },
      rig,
      homeX: snap.x,
      homeZ: snap.z,
      speed,
      damage,
      lastAttackAt: 0,
      lastSlamAt: 0,
      respawnAt: 0,
      animPhase: Math.random() * 6.28,
    });
  }

  // Public API
  public startPlay(saveData: SaveSlotData, mpClient: MultiplayerClient | null = null) {
    this.gameState = structuredClone(saveData);
    this.mpClient = mpClient;
    this.px = this.gameState.playerPos.x;
    this.pz = this.gameState.playerPos.z;
    this.py = groundHeightAt(this.px, this.pz);
    this.yaw = this.gameState.playerPos.yaw;
    this.pitch = -0.08;
    this.vy = 0;
    this.onGround = true;
    this.crouching = false;
    this.prone = false;
    this.sprinting = false;
    this.inWater = false;
    this.activeLadder = null;
    this.slidingUntil = 0;
    this.ads = false;
    this.firingHeld = false;
    this.reloading = false;
    this.activeVehicleId = null;
    this.nitroBoostActive = false;
    this.currentStance = 'stand';
    this.keys = {};
    this.mode = 'playing';

    for (const t of this.tracers) {
      this.scene.remove(t.line);
      t.line.geometry.dispose();
    }
    this.tracers = [];
    for (const p of this.particles) this.scene.remove(p.mesh);
    this.particles = [];
    for (const g of this.grenades) this.scene.remove(g.mesh);
    this.grenades = [];
    for (const sw of this.shockwaves) this.scene.remove(sw.mesh);
    this.shockwaves = [];
    this.damagePopups = [];

    for (const crate of this.crates.values()) {
      crate.state.looted = false;
      crate.mesh.visible = true;
    }
    for (const barrel of this.barrels) {
      barrel.exploded = false;
      barrel.mesh.visible = true;
    }
    for (const prop of this.props) {
      prop.lastUsedAt = -99999;
    }

    this.rebuildPlayerRig();
    this.rebuildPlacedStructures();

    for (const [id, node] of this.intelNodes.entries()) {
      node.collected = this.gameState.collectedIntel.includes(id);
      node.mesh.visible = !node.collected;
    }
    for (const [id, node] of this.npcNodes.entries()) {
      node.npc.rescued = this.gameState.rescuedNpcs.includes(id);
    }

    soundEngine.unlock();
    if (!this.mpClient) {
      this.clearRemotePlayers();
      this.spawnInitialVehicles();
      this.spawnSinglePlayerEnemies();
    }
    this.syncActiveMissionObjectives();
    this.showSubtitle('Operative deployed. Explore, build shelters [B], scavenge [E], and survive.', 4500);
    this.emitHud();
  }

  public returnToMenu() {
    this.mode = 'menu';
    this.activeVehicleId = null;
    this.firingHeld = false;
    this.clearRemotePlayers();
    soundEngine.updateVehicleEngine(false, 0);
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
  }

  public setPaused(paused: boolean) {
    if (this.mode === 'menu') return;
    this.mode = paused ? 'paused' : 'playing';
    this.firingHeld = false;
    this.keys = {};
    if (paused && document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
  }

  public requestPointerLock() {
    if (this.mode !== 'playing') return;
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Ignored on touch / restricted iframes
    }
  }

  public toggleCameraMode() {
    this.cameraMode = this.cameraMode === 'third_person' ? 'first_person' : 'third_person';
    this.playerRig.root.visible = this.cameraMode === 'third_person' && !this.activeVehicleId;
    this.fpWeaponGroup.visible = this.cameraMode === 'first_person' && !this.activeVehicleId;
  }

  public switchWeapon(index: number) {
    if (index < 0 || index >= this.gameState.equippedWeapons.length) return;
    this.gameState.activeWeaponIndex = index;
    this.reloading = false;
    this.refreshEquippedWeaponMesh();
    this.callbacks.onSaveStateChange(structuredClone(this.gameState));
  }

  public cycleWeapon() {
    const next = (this.gameState.activeWeaponIndex + 1) % this.gameState.equippedWeapons.length;
    this.switchWeapon(next);
  }

  public triggerReload() {
    const wDef = this.getActiveWeaponDef();
    if (wDef.category === 'melee' || this.reloading) return;
    const ammo = this.gameState.weaponAmmo[wDef.id];
    if (!ammo || ammo.mag >= this.getEffectiveMagSize(wDef) || ammo.reserve <= 0) return;

    const rapidSkill = this.getSkillRank('sk_rapid_reload');
    const mult = 1 - rapidSkill * 0.22;
    this.reloading = true;
    this.reloadEndsAt = performance.now() + wDef.reloadTimeMs * mult;
    soundEngine.playReload();
  }

  public triggerQuickHeal() {
    if (this.mode !== 'playing') return;
    if (this.gameState.survival.health >= this.gameState.survival.maxHealth && !this.gameState.survival.injured) {
      this.callbacks.onNotification('Health is already full', 'info');
      return;
    }
    if (this.gameState.inventory.some((i) => i.itemId === 'bandage' && i.quantity > 0)) {
      this.useItem('bandage');
    } else if (this.gameState.inventory.some((i) => i.itemId === 'medkit' && i.quantity > 0)) {
      this.useItem('medkit');
    } else {
      this.callbacks.onNotification('No medical supplies in backpack!', 'warning');
    }
  }

  public triggerMelee() {
    if (this.mode !== 'playing' || this.activeVehicleId) return;
    const now = performance.now();
    if (now - this.lastMeleeAt < 450) return;
    this.lastMeleeAt = now;
    soundEngine.playGunshot('melee', false);
    this.fpRecoilOffset = 0.14;

    for (const enemy of this.enemies.values()) {
      if (enemy.data.state === 'dead') continue;
      const dist = Math.hypot(enemy.data.x - this.px, enemy.data.z - this.pz);
      if (dist < 3.4) {
        this.applyLocalOrRemoteDamage(enemy.data.id, 46, false, WEAPONS.combat_knife);
        this.spawnImpactParticles(
          new THREE.Vector3(enemy.data.x, groundHeightAt(enemy.data.x, enemy.data.z) + 1.2, enemy.data.z),
          0xdc2626,
          6,
        );
      }
    }
  }

  public throwGrenade() {
    if (this.mode !== 'playing' || this.activeVehicleId) return;
    if (this.gameState.survival.grenades <= 0) {
      this.callbacks.onNotification('No frag grenades left! Craft more in Inventory.', 'warning');
      return;
    }
    this.gameState.survival.grenades -= 1;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.5, metalness: 0.4 }),
    );
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    mesh.position.set(this.px, this.py + 1.5, this.pz).addScaledVector(dir, 0.8);
    this.scene.add(mesh);

    const vel = dir.multiplyScalar(17).add(new THREE.Vector3(0, 4.5, 0));
    this.grenades.push({ mesh, vel, explodeAt: performance.now() + 1450 });
    this.callbacks.onSaveStateChange(structuredClone(this.gameState));
  }

  public buildStructure(type: StructureType): boolean {
    const recipe = STRUCTURE_RECIPES.find((r) => r.type === type);
    if (!recipe) return false;
    if (this.gameState.profile.salvage < recipe.salvageCost) {
      this.callbacks.onNotification(`Need ${recipe.salvageCost} Salvage to build ${recipe.name}`, 'warning');
      return false;
    }
    const steelSlot = this.gameState.inventory.find((s) => s.itemId === 'scrap_metal');
    if (recipe.steelCost > 0 && (!steelSlot || steelSlot.quantity < recipe.steelCost)) {
      this.callbacks.onNotification(`Need ${recipe.steelCost} Salvaged Steel to build ${recipe.name}`, 'warning');
      return false;
    }

    this.gameState.profile.salvage -= recipe.salvageCost;
    if (recipe.steelCost > 0 && steelSlot) {
      steelSlot.quantity -= recipe.steelCost;
      this.gameState.inventory = this.gameState.inventory.filter((s) => s.quantity > 0);
    }

    const bx = this.px - Math.sin(this.yaw) * 4.2;
    const bz = this.pz - Math.cos(this.yaw) * 4.2;
    const by = groundHeightAt(bx, bz);
    const ps: PlacedStructure = {
      id: `struct_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      type,
      x: bx,
      y: by,
      z: bz,
      yaw: this.yaw,
    };
    this.gameState.placedStructures.push(ps);
    this.gameState.profile.structuresBuilt += 1;
    this.mountStructureMesh(ps);
    soundEngine.playBuild();
    this.unlockAchievement('ach_architect');
    this.callbacks.onNotification(`Built ${recipe.name}!`, 'reward');
    this.callbacks.onSaveStateChange(structuredClone(this.gameState));
    return true;
  }

  public repairActiveVehicle() {
    if (!this.activeVehicleId) return;
    const veh = this.vehicles.get(this.activeVehicleId);
    if (!veh) return;
    if (this.gameState.profile.salvage < 40) {
      this.callbacks.onNotification('Need 40 Salvage to repair & refuel vehicle', 'warning');
      return;
    }
    this.gameState.profile.salvage -= 40;
    veh.state.health = veh.state.maxHealth;
    veh.state.fuel = veh.state.maxFuel;
    this.mpClient?.send({ type: 'vehicle:repair', vehicleId: veh.state.id });
    soundEngine.playBuild();
    this.callbacks.onNotification(`${veh.state.name} repaired & refueled!`, 'reward');
    this.callbacks.onSaveStateChange(structuredClone(this.gameState));
  }

  public rescueNpc(npcId: string) {
    const node = this.npcNodes.get(npcId);
    if (!node) return;
    if (!this.gameState.rescuedNpcs.includes(npcId)) {
      this.gameState.rescuedNpcs.push(npcId);
      node.npc.rescued = true;
      this.gameState.profile.survivorsRescued += 1;
      this.gameState.profile.xp += 150;
      this.gameState.profile.salvage += 120;
      this.unlockAchievement('ach_rescuer');
      this.callbacks.onNotification(`Rescued ${node.npc.name}! (+150 XP, +120 Salvage)`, 'reward');
      this.callbacks.onSaveStateChange(structuredClone(this.gameState));
    }
  }

  public triggerInteract() {
    if (this.mode !== 'playing') return;
    const now = performance.now();

    // 0. Detach if currently climbing ladder
    if (this.activeLadder) {
      this.activeLadder = null;
      return;
    }

    // 1. Check nearby NPC Survivor
    for (const node of this.npcNodes.values()) {
      if (Math.hypot(node.npc.x - this.px, node.npc.z - this.pz) < 3.8) {
        this.rescueNpc(node.npc.id);
        this.setPaused(true);
        this.callbacks.onOpenNpcDialogue({ ...node.npc });
        return;
      }
    }

    // 2. Check nearby Classified Intel Datapad
    for (const node of this.intelNodes.values()) {
      if (node.collected) continue;
      if (Math.hypot(node.doc.x - this.px, node.doc.z - this.pz) < 3.5) {
        node.collected = true;
        node.mesh.visible = false;
        if (!this.gameState.collectedIntel.includes(node.doc.id)) {
          this.gameState.collectedIntel.push(node.doc.id);
          this.gameState.profile.xp += 90;
        }
        soundEngine.playPickup();
        this.callbacks.onSaveStateChange(structuredClone(this.gameState));
        this.setPaused(true);
        this.callbacks.onOpenIntelLog(node.doc);
        return;
      }
    }

    // 3. Check nearby Loot Crate
    for (const crate of this.crates.values()) {
      if (crate.state.looted) continue;
      if (Math.hypot(crate.state.x - this.px, crate.state.z - this.pz) < 3.6) {
        this.lootCrate(crate);
        return;
      }
    }

    // 4. Check nearby Ladder
    for (const lad of this.ladders) {
      const horiz = Math.hypot(lad.x - this.px, lad.z - this.pz);
      if (horiz < 2.2 && this.py >= lad.bottomY - 1.5 && this.py <= lad.topY + 1.5) {
        this.activeLadder = lad;
        this.crouching = false;
        this.prone = false;
        this.vy = 0;
        this.callbacks.onNotification('Climbing ladder — W/S to move, Space/E to let go', 'info');
        return;
      }
    }

    // 5. Check nearby Interactive World Prop (Beds, Lockers, Med Cabinets, Water, Terminals, Pumps, Helicopter)
    for (const prop of this.props) {
      const dist = Math.hypot(prop.x - this.px, prop.z - this.pz);
      const dy = Math.abs(prop.y - this.py);
      const radius = prop.kind === 'helicopter' ? 5.6 : 3.2;
      if (dist < radius && dy < 3.2) {
        if (now - prop.lastUsedAt < prop.cooldownMs) {
          this.callbacks.onNotification('Already used recently — check back shortly.', 'info');
          return;
        }
        prop.lastUsedAt = now;
        this.useWorldProp(prop);
        return;
      }
    }

    // 6. Near Campfire — warm up & boost health
    for (const cf of this.campfires) {
      if (Math.hypot(cf.x - this.px, cf.z - this.pz) < 3.6) {
        this.gameState.survival.temperature = 37.0;
        this.gameState.survival.fatigue = Math.max(0, this.gameState.survival.fatigue - 18);
        this.gameState.survival.health = Math.min(this.gameState.survival.maxHealth, this.gameState.survival.health + 12);
        soundEngine.playPickup();
        this.callbacks.onNotification('Warmed up by campfire (+12 HP, Fatigue reduced)', 'reward');
        this.callbacks.onSaveStateChange(structuredClone(this.gameState));
        return;
      }
    }

    // 7. In or near Dark Forest River — drink fresh water
    if (this.inWater || this.waterZones.some((w) => this.px > w.minX - 2 && this.px < w.maxX + 2 && this.pz > w.minZ - 2 && this.pz < w.maxZ + 2)) {
      this.gameState.survival.thirst = Math.min(100, this.gameState.survival.thirst + 40);
      this.gameState.survival.temperature = Math.max(35.8, this.gameState.survival.temperature - 0.3);
      soundEngine.playPickup();
      this.callbacks.onNotification('Drank fresh river water (+40 Thirst)', 'info');
      this.callbacks.onSaveStateChange(structuredClone(this.gameState));
      return;
    }

    // 8. Fallback: Vehicle toggle
    this.triggerVehicleToggle();
  }

  private useWorldProp(prop: InteractableProp) {
    const s = this.gameState.survival;
    soundEngine.playPickup();

    if (prop.kind === 'bed') {
      s.health = Math.min(s.maxHealth, s.health + 55);
      s.stamina = s.maxStamina;
      s.fatigue = 0;
      s.injured = false;
      this.gameState.timeOfDay = (this.gameState.timeOfDay + 2.5) % 24;
      this.callbacks.onNotification('Rested comfortably (+55 HP, Full Stamina, 0 Fatigue)', 'reward');
    } else if (prop.kind === 'med_cabinet') {
      const addItem = (id: string, qty: number) => {
        const slot = this.gameState.inventory.find((i) => i.itemId === id);
        if (slot) slot.quantity += qty;
        else this.gameState.inventory.push({ itemId: id, quantity: qty });
      };
      addItem('medkit', 1);
      addItem('bandage', 2);
      this.callbacks.onNotification('Found 1 Medkit & 2 Bandages in Hospital Cabinet!', 'reward');
    } else if (prop.kind === 'ammo_locker') {
      const wId = this.getActiveWeaponId();
      const ammo = this.gameState.weaponAmmo[wId];
      if (ammo) ammo.reserve += 45;
      s.armor = Math.min(100, s.armor + 25);
      this.callbacks.onNotification('Armory Resupply (+45 Reserve Ammo, +25 Armor)', 'reward');
    } else if (prop.kind === 'water_tap') {
      s.thirst = Math.min(100, s.thirst + 55);
      s.stamina = Math.min(s.maxStamina, s.stamina + 20);
      this.callbacks.onNotification('Hydrated from water cooler (+55 Thirst)', 'info');
    } else if (prop.kind === 'fuel_pump') {
      for (const v of this.vehicles.values()) {
        v.state.fuel = v.state.maxFuel;
        v.state.health = v.state.maxHealth;
      }
      this.gameState.profile.salvage += 25;
      this.callbacks.onNotification('Refueled fleet vehicles & salvaged +25 credits!', 'reward');
    } else if (prop.kind === 'terminal') {
      this.gameState.profile.xp += 75;
      this.gameState.profile.salvage += 45;
      s.temperature = Math.max(36.8, s.temperature);
      this.callbacks.onNotification('Decrypted Black Veil Terminal (+75 XP, +45 Salvage)', 'reward');
      this.showSubtitle('Terminal scan complete: All hostile signatures & crates updated on minimap.', 3800);
    } else if (prop.kind === 'helicopter') {
      this.setPaused(true);
      this.callbacks.onOpenMapModal();
      this.callbacks.onNotification('Extraction Chopper ready — select destination sector on World Map.', 'info');
    }

    this.callbacks.onSaveStateChange(structuredClone(this.gameState));
  }

  public triggerVehicleToggle() {
    if (this.mode !== 'playing') return;
    if (this.activeVehicleId) {
      const veh = this.vehicles.get(this.activeVehicleId);
      if (veh) {
        veh.state.driverId = null;
        veh.state.speed = 0;
        this.px = veh.state.x + Math.cos(veh.state.yaw) * 2.6;
        this.pz = veh.state.z - Math.sin(veh.state.yaw) * 2.6;
        this.py = groundHeightAt(this.px, this.pz);
      }
      this.activeVehicleId = null;
      this.nitroBoostActive = false;
      this.mpClient?.send({ type: 'vehicle:exit' });
      soundEngine.updateVehicleEngine(false, 0);
      this.playerRig.root.visible = this.cameraMode === 'third_person';
      this.fpWeaponGroup.visible = this.cameraMode === 'first_person';
      return;
    }

    for (const veh of this.vehicles.values()) {
      if (veh.state.driverId && veh.state.driverId !== this.mpClient?.playerId) continue;
      if (Math.hypot(veh.state.x - this.px, veh.state.z - this.pz) < 4.8) {
        this.activeVehicleId = veh.state.id;
        veh.state.driverId = this.mpClient?.playerId || 'local';
        this.playerRig.root.visible = false;
        this.fpWeaponGroup.visible = false;
        this.mpClient?.send({ type: 'vehicle:enter', vehicleId: veh.state.id });
        this.callbacks.onNotification(`Entered ${veh.state.name} (Hold Shift for Nitro Boost)`, 'info');
        return;
      }
    }
  }

  public useItem(itemId: string) {
    const slot = this.gameState.inventory.find((s) => s.itemId === itemId && s.quantity > 0);
    const def = ITEMS[itemId];
    if (!slot || !def) return;

    if (def.category === 'ammo' && def.ammoAmount) {
      const wId = this.getActiveWeaponId();
      const ammo = this.gameState.weaponAmmo[wId];
      if (ammo) ammo.reserve += def.ammoAmount;
    } else if (def.grenadeAmount) {
      this.gameState.survival.grenades += def.grenadeAmount;
    } else {
      const s = this.gameState.survival;
      if (def.healAmount) s.health = Math.min(s.maxHealth, s.health + def.healAmount);
      if (def.hungerAmount) s.hunger = Math.min(100, s.hunger + def.hungerAmount);
      if (def.thirstAmount) s.thirst = Math.min(100, s.thirst + def.thirstAmount);
      if (def.staminaAmount) s.stamina = Math.min(s.maxStamina, s.stamina + def.staminaAmount);
      if (def.cureInjury) s.injured = false;
      if (def.armorBonus) s.armor = Math.min(100, s.armor + def.armorBonus);
      if (def.warmthBonus) s.temperature = Math.min(37.5, s.temperature + def.warmthBonus);
    }

    slot.quantity -= 1;
    this.gameState.inventory = this.gameState.inventory.filter((s) => s.quantity > 0);
    soundEngine.playPickup();
    this.callbacks.onNotification(`Used ${def.name}`, 'info');
    this.callbacks.onSaveStateChange(structuredClone(this.gameState));
  }

  public updateGameState(next: SaveSlotData) {
    const prevCustom = JSON.stringify(this.gameState.customization);
    this.gameState = structuredClone(next);
    if (JSON.stringify(this.gameState.customization) !== prevCustom) {
      this.rebuildPlayerRig();
    }
    this.refreshEquippedWeaponMesh();
    this.syncActiveMissionObjectives();
  }

  public fastTravelToRegion(region: RegionId) {
    const center = REGIONS[region].center;
    this.activeVehicleId = null;
    this.px = center.x;
    this.pz = center.z + 18;
    this.py = groundHeightAt(this.px, this.pz);
    this.gameState.region = region;
    if (!this.gameState.profile.discoveredRegions.includes(region)) {
      this.gameState.profile.discoveredRegions.push(region);
      if (this.gameState.profile.discoveredRegions.length >= 5) {
        this.unlockAchievement('ach_explorer');
      }
    }
    this.checkMissionProgress('reach', region);
    this.callbacks.onNotification(`Deployed to ${REGIONS[region].name}`, 'info');
    this.callbacks.onSaveStateChange(structuredClone(this.gameState));
  }

  public setWeather(weather: WeatherType) {
    this.gameState.weather = weather;
    this.callbacks.onSaveStateChange(structuredClone(this.gameState));
  }

  public setVehiclePaint(color: string) {
    for (const v of this.vehicles.values()) {
      v.state.paintColor = color;
      this.scene.remove(v.group);
      const rebuilt = createVehicleMesh(v.state.type, color, this.textures.contactShadow);
      rebuilt.group.position.copy(v.group.position);
      rebuilt.group.rotation.copy(v.group.rotation);
      this.scene.add(rebuilt.group);
      v.group = rebuilt.group;
      v.chassis = rebuilt.chassis;
      v.wheels = rebuilt.wheels;
    }
  }

  public applySettings(settings: GraphicsSettings) {
    this.settings = { ...settings };
    this.camera.fov = settings.fov;
    this.camera.updateProjectionMatrix();
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && settings.shadows && settings.preset !== 'low';
    this.sunLight.castShadow = this.renderer.shadowMap.enabled;
    const pr =
      this.isSoftwareGl
        ? 1
        : settings.preset === 'low'
          ? 0.85
          : settings.preset === 'medium'
            ? 1.15
            : Math.min(window.devicePixelRatio, 2);
    this.renderer.setPixelRatio(pr);
    soundEngine.setVolumes(settings.masterVolume, settings.musicVolume, settings.sfxVolume);
  }

  public setTouchMove(x: number, y: number) {
    this.touchMove.x = x;
    this.touchMove.y = y;
  }

  public addTouchLook(dx: number, dy: number) {
    const sens = 0.0042 * this.settings.touchSensitivity;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens, -1.25, 1.25);
  }

  public setTouchAction(action: 'fire' | 'ads' | 'sprint' | 'crouch', active: boolean) {
    this.touchActions[action] = active;
    if (action === 'crouch' && active) {
      this.crouching = !this.crouching;
    }
  }

  public toggleProne() {
    if (this.mode !== 'playing' || this.activeVehicleId || this.inWater || this.activeLadder) return;
    this.prone = !this.prone;
    if (this.prone) this.crouching = false;
  }

  public triggerJump() {
    if (this.mode !== 'playing' || this.activeVehicleId) return;
    if (this.activeLadder) {
      this.activeLadder = null;
      this.vy = 5.5;
      this.onGround = false;
      return;
    }
    if (this.prone) {
      this.prone = false;
      return;
    }
    if (this.onGround && this.gameState.survival.stamina > 12) {
      this.vy = 8.4;
      this.onGround = false;
      this.gameState.survival.stamina = Math.max(0, this.gameState.survival.stamina - 12);
    }
  }

  // Multiplayer server state sync handlers
  public applyServerInitialSync(
    players: RemotePlayerState[],
    enemies: EnemySnapshot[],
    vehicles: VehicleState[],
    lootedCrates: string[],
  ) {
    this.clearEnemies();
    enemies.forEach((e) => this.upsertEnemy(e));
    this.syncVehiclesList(vehicles);
    for (const cid of lootedCrates) {
      const c = this.crates.get(cid);
      if (c) {
        c.state.looted = true;
        c.mesh.visible = false;
      }
    }
    this.syncRemotePlayers(players);
  }

  public applyServerSnapshot(
    players: RemotePlayerState[],
    enemies: Partial<EnemySnapshot>[],
    vehicles: VehicleState[],
  ) {
    this.syncRemotePlayers(players);
    for (const patch of enemies) {
      if (!patch.id) continue;
      const local = this.enemies.get(patch.id);
      if (local) {
        if (typeof patch.x === 'number') local.data.x = patch.x;
        if (typeof patch.z === 'number') local.data.z = patch.z;
        if (typeof patch.yaw === 'number') local.data.yaw = patch.yaw;
        if (typeof patch.hp === 'number') local.data.hp = patch.hp;
        if (patch.state) local.data.state = patch.state;
        local.rig.root.visible = local.data.state !== 'dead';
      }
    }
    this.syncVehiclesList(vehicles);
  }

  public applyEnemyDamageFromServer(enemyId: string, hp: number, state: EnemySnapshot['state']) {
    const local = this.enemies.get(enemyId);
    if (!local) return;
    local.data.hp = hp;
    local.data.state = state;
    local.rig.root.visible = state !== 'dead';
  }

  public applyLootClaimedFromServer(crateId: string) {
    const crate = this.crates.get(crateId);
    if (crate) {
      crate.state.looted = true;
      crate.mesh.visible = false;
    }
  }

  public applyServerPlayerHit(damage: number) {
    this.takeDamage(damage);
  }

  public applyServerReward(xp: number, salvage: number, headshot: boolean, killedType: string) {
    this.grantRewards(xp, salvage, headshot, killedType);
    if (killedType === 'behemoth' && this.gameState.endingReached === 'none') {
      this.unlockAchievement('ach_behemoth');
      this.setPaused(true);
      this.callbacks.onBossVictoryChoice();
    }
  }

  private clearRemotePlayers() {
    for (const rp of this.remotePlayers.values()) {
      this.scene.remove(rp.rig.root);
    }
    this.remotePlayers.clear();
  }

  private syncRemotePlayers(players: RemotePlayerState[]) {
    const myId = this.mpClient?.playerId;
    const seen = new Set<string>();
    for (const p of players) {
      if (p.id === myId) continue;
      seen.add(p.id);
      const existing = this.remotePlayers.get(p.id);
      if (existing) {
        existing.state = p;
      } else {
        const rig = createPlayerRig(p.customization, this.textures.contactShadow);
        const wId = p.weaponId || 'm4a1_rifle';
        rig.weaponMount.add(createWeaponMesh(wId));
        rig.root.position.set(p.x, groundHeightAt(p.x, p.z), p.z);
        this.scene.add(rig.root);
        this.remotePlayers.set(p.id, {
          state: p,
          rig,
          lastFiringAt: 0,
          animPhase: 0,
          prevX: p.x,
          prevZ: p.z,
          weaponId: wId,
        });
      }
    }
    for (const [id, rp] of this.remotePlayers.entries()) {
      if (!seen.has(id)) {
        this.scene.remove(rp.rig.root);
        this.remotePlayers.delete(id);
      }
    }
  }

  public exportSaveState(): SaveSlotData {
    this.gameState.playerPos = { x: this.px, y: this.py, z: this.pz, yaw: this.yaw };
    return structuredClone(this.gameState);
  }

  private getActiveWeaponId(): string {
    return this.gameState.equippedWeapons[this.gameState.activeWeaponIndex] || 'm4a1_rifle';
  }

  private getActiveWeaponDef() {
    return WEAPONS[this.getActiveWeaponId()] || WEAPONS.m4a1_rifle;
  }

  private getEffectiveMagSize(wDef: typeof WEAPONS.m4a1_rifle): number {
    const att = this.gameState.weaponAttachments[wDef.id];
    if (att?.magazine === 'extended' && wDef.category !== 'melee') {
      return Math.round(wDef.magSize * 1.35);
    }
    return wDef.magSize;
  }

  private getSkillRank(id: string): number {
    return this.gameState.skills.find((s) => s.id === id)?.rank || 0;
  }

  private showSubtitle(text: string, durationMs = 3500) {
    if (!this.settings.subtitles) return;
    this.subtitle = text;
    this.subtitleExpires = performance.now() + durationMs;
  }

  private unlockAchievement(id: string) {
    const ach = this.gameState.achievements.find((a) => a.id === id);
    if (!ach || ach.unlocked) return;
    ach.unlocked = true;
    ach.unlockedAt = new Date().toISOString();
    soundEngine.playAchievement();
    this.callbacks.onNotification(`Achievement Unlocked: ${ach.title}`, 'reward');
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.mode === 'playing') e.preventDefault();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys[e.code] = true;
    if (this.mode !== 'playing') return;
    if (document.activeElement?.tagName === 'INPUT') return;

    const kb = this.settings.keyBindings;
    if (e.code === kb.reload) this.triggerReload();
    if (e.code === kb.camera) this.toggleCameraMode();
    if (e.code === kb.interact) this.triggerInteract();
    if (e.code === kb.vehicle) this.triggerVehicleToggle();
    if (e.code === kb.grenade) this.throwGrenade();
    if (e.code === kb.melee) this.triggerMelee();
    if (e.code === kb.heal) this.triggerQuickHeal();
    if (e.code === kb.prone) this.toggleProne();
    if (e.code === kb.build) {
      this.setPaused(true);
      this.callbacks.onOpenBuildMenu();
    }

    if (e.code === 'KeyC' || e.code === 'ControlLeft') {
      if (this.sprinting && this.onGround && !this.inWater && !this.prone) {
        this.slidingUntil = performance.now() + 550;
        this.slideDirX = -Math.sin(this.yaw);
        this.slideDirZ = -Math.cos(this.yaw);
        this.crouching = true;
      } else {
        this.crouching = !this.crouching;
        if (this.crouching) this.prone = false;
      }
    }
    if (e.code === 'Space') this.triggerJump();
    if (e.code === 'Digit1') this.switchWeapon(0);
    if (e.code === 'Digit2') this.switchWeapon(1);
    if (e.code === 'Digit3') this.switchWeapon(2);
    if (e.code === 'Digit4') this.switchWeapon(3);
    if (e.code === 'Digit5') this.switchWeapon(4);
    if (e.code === 'Digit6') this.switchWeapon(5);
    if (e.code === 'KeyQ') {
      if (this.onGround && !this.activeLadder && this.gameState.survival.stamina >= 18 && !this.activeVehicleId) {
        this.gameState.survival.stamina -= 18;
        const resolved = this.resolveObstacleCollision(
          this.px - Math.sin(this.yaw) * 2.6,
          this.pz - Math.cos(this.yaw) * 2.6,
          0.55,
          this.py,
        );
        this.px = resolved.x;
        this.pz = resolved.z;
        soundEngine.playFootstep('city');
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.mode !== 'playing') return;
    if (this.pointerLocked || e.buttons === 1 || e.buttons === 2) {
      const sens = 0.0022 * this.settings.sensitivity * (this.ads ? 0.6 : 1);
      this.yaw -= e.movementX * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * sens, -1.25, 1.25);
    }
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.mode !== 'playing') return;
    if (e.target !== this.renderer.domElement) return;
    soundEngine.unlock();
    if (!this.pointerLocked) {
      this.requestPointerLock();
    }
    if (e.button === 0) {
      this.firingHeld = true;
      this.tryFireWeapon();
    } else if (e.button === 2) {
      this.ads = true;
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.firingHeld = false;
    if (e.button === 2) this.ads = false;
  };

  private tryFireWeapon() {
    if (this.mode !== 'playing' || this.activeVehicleId || this.reloading) return;
    const now = performance.now();
    const wDef = this.getActiveWeaponDef();
    if (now - this.lastFireAt < wDef.fireRateMs) return;

    const ammo = this.gameState.weaponAmmo[wDef.id];
    if (wDef.category !== 'melee') {
      if (!ammo || ammo.mag <= 0) {
        this.triggerReload();
        return;
      }
      ammo.mag -= 1;
    }

    this.lastFireAt = now;
    const att = this.gameState.weaponAttachments[wDef.id];
    const suppressed = att?.muzzle === 'suppressor';
    soundEngine.playGunshot(wDef.category, suppressed);

    const recoilMult =
      (att?.grip === 'tactical' ? 0.75 : 1) *
      (1 - this.getSkillRank('sk_marksman') * 0.12) *
      (this.prone ? 0.55 : this.crouching ? 0.78 : 1);
    this.pitch = Math.min(1.25, this.pitch + wDef.recoil * recoilMult);
    this.fpRecoilOffset = 0.08;
    this.cameraShake = Math.max(this.cameraShake, wDef.category === 'shotgun' || wDef.category === 'sniper' ? 0.05 : 0.015);
    this.playerRig.muzzleFlash.visible = wDef.category !== 'melee';
    window.setTimeout(() => {
      if (!this.disposed) this.playerRig.muzzleFlash.visible = false;
    }, 55);

    const pellets = wDef.pelletCount || 1;
    const spread = (this.ads ? wDef.adsSpread : wDef.spread) * (this.prone ? 0.65 : 1);

    for (let p = 0; p < pellets; p++) {
      _ndcCenter.set((Math.random() - 0.5) * spread * 2, (Math.random() - 0.5) * spread * 2);
      _raycaster.setFromCamera(_ndcCenter, this.camera);
      _raycaster.far = wDef.range;

      const hitTargets: THREE.Object3D[] = [];
      for (const e of this.enemies.values()) {
        if (e.data.state !== 'dead') {
          hitTargets.push(...e.rig.hitHeadMeshes, ...e.rig.hitBodyMeshes);
        }
      }
      for (const b of this.barrels) {
        if (!b.exploded) hitTargets.push(b.mesh);
      }

      const hits = _raycaster.intersectObjects(hitTargets, true);
      const wallHits = _raycaster.intersectObjects(this.wallColliders, false);
      const wallDist = wallHits.length > 0 ? wallHits[0].distance : Infinity;

      const endPoint = _vec3A
        .copy(_raycaster.ray.origin)
        .addScaledVector(_raycaster.ray.direction, wDef.range);

      if (hits.length > 0 && hits[0].distance <= wallDist) {
        const hit = hits[0];
        endPoint.copy(hit.point);
        const barrelId = String(hit.object.userData.barrelId || '');
        if (barrelId) {
          const barrel = this.barrels.find((b) => b.id === barrelId && !b.exploded);
          if (barrel) this.detonateBarrel(barrel);
        } else {
          const enemyId = String(hit.object.userData.enemyId || '');
          const isHead = hit.object.userData.hitbox === 'head';
          if (enemyId) {
            this.handleHitEnemy(enemyId, isHead, wDef, hit.point);
          }
        }
      } else if (wallHits.length > 0) {
        endPoint.copy(wallHits[0].point);
        this.spawnImpactParticles(wallHits[0].point, 0x94a3b8, 3);
      }

      if (wDef.category !== 'melee') {
        const startPos = _vec3B.copy(this.camera.position).add(new THREE.Vector3(0.18, -0.14, 0));
        if (this.cameraMode === 'third_person') {
          this.playerRig.muzzleFlash.getWorldPosition(startPos);
        }
        this.spawnTracer(startPos, endPoint, wDef.category === 'experimental' ? 0x22d3ee : 0xfbbf24);
      }
    }

    if (wDef.category !== 'melee' && ammo && ammo.mag === 0 && ammo.reserve > 0) {
      this.triggerReload();
    }
  }

  private handleHitEnemy(
    enemyId: string,
    isHead: boolean,
    wDef: typeof WEAPONS.m4a1_rifle,
    hitPoint: THREE.Vector3,
  ) {
    this.hitMarker = isHead ? 'head' : 'body';
    this.hitMarkerExpires = performance.now() + 180;
    soundEngine.playHitMarker(isHead);
    this.spawnImpactParticles(hitPoint, isHead ? 0xfacc15 : 0xdc2626, isHead ? 8 : 5);
    this.applyLocalOrRemoteDamage(enemyId, wDef.damage, isHead, wDef);
  }

  private applyLocalOrRemoteDamage(
    enemyId: string,
    baseDamage: number,
    isHead: boolean,
    wDef: typeof WEAPONS.m4a1_rifle,
  ) {
    if (this.mpClient) {
      this.mpClient.send({
        type: 'combat:hit',
        enemyId,
        weaponId: wDef.id,
        headshot: isHead,
      });
      return;
    }

    const enemy = this.enemies.get(enemyId);
    if (!enemy || enemy.data.state === 'dead') return;

    const marksmanRank = this.getSkillRank('sk_marksman');
    const headRank = this.getSkillRank('sk_headhunter');
    const veilRank = this.getSkillRank('sk_veil_overload');
    let dmg = baseDamage * (1 + marksmanRank * 0.15);
    if (wDef.id === 'veil_plasma') dmg *= 1 + veilRank * 0.25;
    if (isHead) dmg *= wDef.headshotMult + headRank * 0.25;

    const finalDmg = Math.round(dmg);
    enemy.data.hp = Math.max(0, enemy.data.hp - finalDmg);
    enemy.data.state = enemy.data.hp <= 0 ? 'dead' : 'chase';

    this.damagePopups.push({
      id: this.nextPopupId++,
      wx: enemy.data.x + (Math.random() - 0.5) * 0.5,
      wy: groundHeightAt(enemy.data.x, enemy.data.z) + (enemy.data.isBoss ? 3.8 : 2.1),
      wz: enemy.data.z,
      amount: finalDmg,
      headshot: isHead,
      expiresAt: performance.now() + 750,
    });

    if (enemy.data.hp <= 0) {
      enemy.rig.root.visible = false;
      enemy.respawnAt = performance.now() + (enemy.data.isBoss ? 60000 : 22000);
      const xp = enemy.data.isBoss ? 450 : enemy.data.type === 'brute' ? 90 : 45;
      const salvage = enemy.data.isBoss ? 300 : enemy.data.type === 'brute' ? 50 : 22;
      this.grantRewards(xp, salvage, isHead, enemy.data.type);

      if (enemy.data.isBoss && this.gameState.endingReached === 'none') {
        this.unlockAchievement('ach_behemoth');
        this.setPaused(true);
        this.callbacks.onBossVictoryChoice();
      }
    }
  }

  private grantRewards(xp: number, salvage: number, headshot: boolean, killedType: string) {
    const scavBonus = 1 + this.getSkillRank('sk_scavenger') * 0.35;
    const p = this.gameState.profile;
    p.xp += xp;
    p.salvage += Math.round(salvage * scavBonus);
    p.kills += 1;
    if (headshot) p.headshots += 1;

    // Scavenge reserve ammo from fallen hostiles so combat sustains smoothly
    const activeDef = this.getActiveWeaponDef();
    const targetAmmoId = activeDef.category === 'melee' ? 'm4a1_rifle' : activeDef.id;
    const ammoSlot = this.gameState.weaponAmmo[targetAmmoId];
    if (ammoSlot) {
      const gained = killedType === 'behemoth' ? 30 : killedType === 'brute' ? 14 : 7;
      ammoSlot.reserve += gained;
    }

    if (p.kills >= 1) this.unlockAchievement('ach_first_blood');
    if (p.headshots >= 5) this.unlockAchievement('ach_sharpshooter');

    while (p.xp >= p.xpToNext) {
      p.xp -= p.xpToNext;
      p.level += 1;
      p.skillPoints += 1;
      p.xpToNext = Math.round(p.xpToNext * 1.35);
      this.callbacks.onNotification(`Level Up! Reached Level ${p.level} (+1 Skill Point)`, 'reward');
    }

    this.checkMissionProgress('kill', killedType);
    if (killedType === 'behemoth') {
      this.checkMissionProgress('boss', 'behemoth');
    }
    this.callbacks.onSaveStateChange(structuredClone(this.gameState));
  }

  private lootCrate(crate: LocalCrate) {
    crate.state.looted = true;
    crate.mesh.visible = false;
    soundEngine.playPickup();

    for (const item of crate.state.items) {
      if (item.itemId === 'frag_grenade') {
        this.gameState.survival.grenades += item.quantity;
        continue;
      }
      const existing = this.gameState.inventory.find((i) => i.itemId === item.itemId);
      if (existing) existing.quantity += item.quantity;
      else this.gameState.inventory.push({ ...item });
    }
    this.gameState.profile.cratesLooted += 1;
    this.gameState.profile.salvage += 35;
    if (this.gameState.profile.cratesLooted >= 3) {
      this.unlockAchievement('ach_scavenger');
    }

    if (this.mpClient) {
      this.mpClient.send({ type: 'loot:pickup', crateId: crate.state.id });
    }
    this.checkMissionProgress('collect', 'crate');
    this.callbacks.onNotification('Scavenged supply crate (+items & +35 Salvage)', 'reward');
    this.callbacks.onSaveStateChange(structuredClone(this.gameState));
  }

  private syncActiveMissionObjectives(): boolean {
    let changed = false;
    for (let mIdx = 0; mIdx < this.gameState.missions.length; mIdx++) {
      const mission = this.gameState.missions[mIdx];
      if (!mission.active || mission.completed) continue;

      for (const obj of mission.objectives) {
        if (obj.completed) continue;
        if (
          obj.targetType === 'reach' &&
          this.gameState.profile.discoveredRegions.includes(obj.targetValue as RegionId)
        ) {
          obj.currentCount = obj.requiredCount;
          obj.completed = true;
          changed = true;
        }
      }

      if (mission.objectives.every((o) => o.completed)) {
        mission.completed = true;
        mission.active = false;
        this.gameState.profile.xp += mission.xpReward;
        this.gameState.profile.salvage += mission.salvageReward;
        if (mission.itemRewards) {
          for (const ir of mission.itemRewards) {
            const ex = this.gameState.inventory.find((s) => s.itemId === ir.itemId);
            if (ex) ex.quantity += ir.quantity;
            else this.gameState.inventory.push({ ...ir });
          }
        }
        this.callbacks.onNotification(`Mission Completed: ${mission.title}`, 'reward');
        this.showSubtitle(`Mission Complete: ${mission.title}. Next sector unlocked.`, 4500);
        const nextM = this.gameState.missions[mIdx + 1];
        if (nextM && !nextM.completed) nextM.active = true;
        changed = true;
      }
    }
    return changed;
  }

  private checkMissionProgress(targetType: MissionDef['objectives'][0]['targetType'], value: string) {
    let changed = false;
    for (let mIdx = 0; mIdx < this.gameState.missions.length; mIdx++) {
      const mission = this.gameState.missions[mIdx];
      if (!mission.active || mission.completed) continue;

      for (const obj of mission.objectives) {
        if (obj.completed) continue;
        if (obj.targetType === targetType && (obj.targetValue === 'any' || obj.targetValue === value)) {
          obj.currentCount = Math.min(obj.requiredCount, obj.currentCount + 1);
          changed = true;
          if (obj.currentCount >= obj.requiredCount) {
            obj.completed = true;
          }
        }
      }
    }
    if (this.syncActiveMissionObjectives()) {
      changed = true;
    }
    if (changed) {
      this.callbacks.onSaveStateChange(structuredClone(this.gameState));
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, colorHex: number) {
    const geo = new THREE.BufferGeometry().setFromPoints([start.clone(), end.clone()]);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, expiresAt: performance.now() + 75 });
  }

  private spawnImpactParticles(pos: THREE.Vector3, colorHex: number, count: number) {
    const geo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    const exp = performance.now() + 340;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 6,
          1.5 + Math.random() * 4.5,
          (Math.random() - 0.5) * 6,
        ),
        expiresAt: exp,
      });
    }
  }

  private spawnShockwave(x: number, y: number, z: number, colorHex: number, maxScale: number) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 1.0, 28),
      new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y + 0.15, z);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, maxScale, expiresAt: performance.now() + 550 });
  }

  private takeDamage(rawDamage: number) {
    if (this.mode !== 'playing') return;
    const s = this.gameState.survival;
    let dmg = rawDamage;
    if (s.armor > 0) {
      const absorbed = Math.min(s.armor, dmg * 0.55);
      s.armor -= absorbed;
      dmg -= absorbed;
    }
    s.health = Math.max(0, s.health - dmg);
    if (dmg > 14 && Math.random() < 0.25) s.injured = true;
    this.damageFlash = 1.0;
    this.cameraShake = Math.max(this.cameraShake, 0.12);

    if (s.health <= 0) {
      s.health = s.maxHealth;
      s.hunger = Math.max(60, s.hunger);
      s.thirst = Math.max(60, s.thirst);
      s.injured = false;
      this.activeVehicleId = null;
      this.px = 0;
      this.pz = 20;
      this.py = groundHeightAt(0, 20);
      this.callbacks.onPlayerDeath();
    }
  }

  private detonateBarrel(barrel: ExplosiveBarrel) {
    if (barrel.exploded) return;
    barrel.exploded = true;
    barrel.mesh.visible = false;
    soundEngine.playExplosion();
    this.cameraShake = 0.28;
    const pos = new THREE.Vector3(barrel.x, barrel.y + 0.5, barrel.z);
    this.spawnImpactParticles(pos, 0xf97316, 18);
    this.spawnShockwave(barrel.x, barrel.y, barrel.z, 0xfbbf24, 10);

    for (const enemy of this.enemies.values()) {
      if (enemy.data.state === 'dead') continue;
      const dist = Math.hypot(enemy.data.x - barrel.x, enemy.data.z - barrel.z);
      if (dist < 10) {
        const dmg = Math.round(165 * (1 - dist / 11.5));
        this.applyLocalOrRemoteDamage(enemy.data.id, dmg, false, {
          ...WEAPONS.m870_shotgun,
          id: 'm870_shotgun',
          damage: dmg,
        });
      }
    }
    const pDist = Math.hypot(this.px - barrel.x, this.pz - barrel.z);
    if (pDist < 5.5) {
      this.takeDamage(Math.round(35 * (1 - pDist / 6)));
    }
  }

  private resolveObstacleCollision(x: number, z: number, radius: number, entityY = 0): { x: number; z: number } {
    let rx = THREE.MathUtils.clamp(x, -210, 210);
    let rz = THREE.MathUtils.clamp(z, -210, 210);
    for (const box of this.obstacles) {
      const minY = box.minY ?? -50;
      if (entityY + 0.45 >= box.maxY || entityY + 1.65 <= minY) continue;
      if (rx > box.minX - radius && rx < box.maxX + radius && rz > box.minZ - radius && rz < box.maxZ + radius) {
        const dLeft = Math.abs(rx - (box.minX - radius));
        const dRight = Math.abs(box.maxX + radius - rx);
        const dTop = Math.abs(rz - (box.minZ - radius));
        const dBot = Math.abs(box.maxZ + radius - rz);
        const minD = Math.min(dLeft, dRight, dTop, dBot);
        if (minD === dLeft) rx = box.minX - radius;
        else if (minD === dRight) rx = box.maxX + radius;
        else if (minD === dTop) rz = box.minZ - radius;
        else rz = box.maxZ + radius;
      }
    }
    return { x: rx, z: rz };
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
      this.lastFrameTime = now;

      this.fpsAcc += dt;
      this.fpsFrames += 1;
      if (this.fpsAcc >= 0.5) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAcc);
        this.fpsAcc = 0;
        this.fpsFrames = 0;
      }

      if (this.mode === 'menu') {
        this.updateMenuShowcase(dt);
      } else if (this.mode === 'playing') {
        this.updatePlaying(dt, now);
      }

      this.updateVfx(dt, now);
      this.updateEnvironmentAndWeather(dt, now);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateMenuShowcase(dt: number) {
    this.menuOrbitAngle += dt * 0.14;
    const gx = 0;
    const gz = 20;
    const gy = groundHeightAt(gx, gz);
    this.playerRig.root.visible = true;
    this.playerRig.root.position.set(gx, gy, gz);
    this.playerRig.root.rotation.y = Math.PI;

    const camX = gx + Math.sin(this.menuOrbitAngle) * 4.2;
    const camZ = gz + Math.cos(this.menuOrbitAngle) * 4.2 + 1.5;
    this.camera.position.set(camX, gy + 2.1, camZ);
    this.camera.lookAt(0, gy + 1.8, -22);
  }

  private updatePlaying(dt: number, now: number) {
    if (this.reloading && now >= this.reloadEndsAt) {
      this.reloading = false;
      const wDef = this.getActiveWeaponDef();
      const ammo = this.gameState.weaponAmmo[wDef.id];
      if (ammo) {
        const needed = this.getEffectiveMagSize(wDef) - ammo.mag;
        const take = Math.min(needed, ammo.reserve);
        ammo.mag += take;
        ammo.reserve -= take;
      }
    }

    if ((this.firingHeld || this.touchActions.fire) && this.getActiveWeaponDef().automatic) {
      this.tryFireWeapon();
    } else if (this.touchActions.fire && !this.getActiveWeaponDef().automatic) {
      this.tryFireWeapon();
      this.touchActions.fire = false;
    }

    const isAds = this.ads || this.touchActions.ads;
    const targetFov = this.nitroBoostActive
      ? this.settings.fov + 11
      : isAds
        ? this.getActiveWeaponId() === 'm24_sniper'
          ? 32
          : 48
        : this.settings.fov;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 12, dt);
    this.camera.updateProjectionMatrix();

    if (this.activeVehicleId) {
      this.updateVehicleDriving(dt);
    } else {
      this.nitroBoostActive = false;
      this.updateOnFootMovement(dt);
    }

    const currentRegion = getRegionAt(this.px, this.pz);
    if (currentRegion !== this.gameState.region) {
      this.gameState.region = currentRegion;
      if (!this.gameState.profile.discoveredRegions.includes(currentRegion)) {
        this.gameState.profile.discoveredRegions.push(currentRegion);
        this.callbacks.onNotification(`Discovered Region: ${REGIONS[currentRegion].name}`, 'reward');
        if (this.gameState.profile.discoveredRegions.length >= 5) {
          this.unlockAchievement('ach_explorer');
        }
      }
      this.checkMissionProgress('reach', currentRegion);
    }

    this.updateSurvivalStats(dt, currentRegion);
    this.updateEnemies(dt, now);
    this.updateSentryTurrets(now);
    this.updateRemotePlayers(dt);
    this.updateCameraTransform(dt);

    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 0.6);

    if (this.mpClient) {
      this.mpSyncThrottle += dt;
      if (this.mpSyncThrottle >= 0.05) {
        this.mpSyncThrottle = 0;
        this.mpClient.send({
          type: 'player:state',
          x: this.px,
          y: this.py,
          z: this.pz,
          yaw: this.yaw,
          pitch: this.pitch,
          stance: this.currentStance,
          weaponId: this.getActiveWeaponId(),
          hp: this.gameState.survival.health,
        });
        if (this.activeVehicleId) {
          const v = this.vehicles.get(this.activeVehicleId);
          if (v) {
            this.mpClient.send({
              type: 'vehicle:state',
              vehicleId: v.state.id,
              x: v.state.x,
              y: v.state.y,
              z: v.state.z,
              yaw: v.state.yaw,
              speed: v.state.speed,
              fuel: v.state.fuel,
            });
          }
        }
      }
    }

    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.065) {
      this.hudThrottle = 0;
      this.emitHud();
    }
  }

  private updateOnFootMovement(dt: number) {
    const now = performance.now();
    let forward = (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) - (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
    let strafe = (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) - (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);

    forward -= this.touchMove.y;
    strafe += this.touchMove.x;

    // 1. Ladder Climbing Mode
    if (this.activeLadder) {
      this.currentStance = 'climb';
      const lad = this.activeLadder;
      this.px = THREE.MathUtils.damp(this.px, lad.x + Math.sin(lad.facingYaw) * 0.45, 10, dt);
      this.pz = THREE.MathUtils.damp(this.pz, lad.z + Math.cos(lad.facingYaw) * 0.45, 10, dt);
      this.py += forward * 3.8 * dt;
      this.vy = 0;
      this.onGround = true;

      if (Math.abs(forward) > 0.05) {
        this.walkAnimPhase += dt * 9.5;
      }

      if (this.py >= lad.topY) {
        this.py = lad.topY + 0.05;
        this.px = lad.x - Math.sin(lad.facingYaw) * 1.1;
        this.pz = lad.z - Math.cos(lad.facingYaw) * 1.1;
        this.activeLadder = null;
      } else if (this.py <= lad.bottomY && forward < -0.1) {
        this.py = lad.bottomY;
        this.activeLadder = null;
      }

      this.animateHumanRig(Math.abs(forward) > 0.05, now);
      return;
    }

    // 2. Check Water / Swimming Zone
    const surfY = surfaceHeightAt(this.px, this.pz, this.py, this.platforms);
    const waterZone = this.waterZones.find(
      (wz) => this.px >= wz.minX && this.px <= wz.maxX && this.pz >= wz.minZ && this.pz <= wz.maxZ,
    );
    const isAboveBridge = waterZone && surfY > waterZone.surfaceY + 0.35;
    this.inWater = Boolean(waterZone && !isAboveBridge && groundHeightAt(this.px, this.pz) < waterZone.surfaceY - 0.55);
    if (this.inWater) {
      this.prone = false;
      this.crouching = false;
    }

    const isSliding = now < this.slidingUntil;
    const moving = Math.abs(forward) > 0.05 || Math.abs(strafe) > 0.05 || isSliding;
    const wantSprint =
      (this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.touchActions.sprint) &&
      moving &&
      !this.crouching &&
      !this.prone &&
      !isSliding;
    this.sprinting = wantSprint && this.gameState.survival.stamina > 4;

    const endurance = this.getSkillRank('sk_iron_lungs');
    if (this.sprinting || (this.inWater && moving)) {
      const drain = (this.inWater ? 9 : 15) * (1 - endurance * 0.18);
      this.gameState.survival.stamina = Math.max(0, this.gameState.survival.stamina - drain * dt);
      this.gameState.survival.fatigue = Math.min(100, this.gameState.survival.fatigue + 0.75 * dt);
    } else {
      const regenMult = this.gameState.survival.thirst < 20 || this.gameState.survival.hunger < 20 ? 0.45 : 1.0;
      const fatigueMult = 1 - (this.gameState.survival.fatigue / 100) * 0.35;
      this.gameState.survival.stamina = Math.min(
        this.gameState.survival.maxStamina,
        this.gameState.survival.stamina + 18 * regenMult * fatigueMult * dt,
      );
    }

    const wMob = this.getActiveWeaponDef().mobility;
    const baseSpeed = isSliding
      ? 10.6
      : this.inWater
        ? this.sprinting
          ? 5.2
          : 3.7
        : this.prone
          ? 2.15
          : this.crouching
            ? 3.2
            : this.sprinting
              ? 9.4
              : 5.6;
    const speed = baseSpeed * wMob * (this.gameState.survival.injured ? 0.78 : 1.0);

    if (isSliding) {
      const resolved = this.resolveObstacleCollision(
        this.px + this.slideDirX * speed * dt,
        this.pz + this.slideDirZ * speed * dt,
        0.55,
        this.py,
      );
      this.px = resolved.x;
      this.pz = resolved.z;
    } else if (moving) {
      const len = Math.hypot(forward, strafe);
      const nf = forward / Math.max(1, len);
      const ns = strafe / Math.max(1, len);
      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      const vx = (-sinY * nf + cosY * ns) * speed;
      const vz = (-cosY * nf - sinY * ns) * speed;

      const resolved = this.resolveObstacleCollision(this.px + vx * dt, this.pz + vz * dt, 0.55, this.py);
      this.px = resolved.x;
      this.pz = resolved.z;

      this.walkAnimPhase += dt * (this.sprinting ? 13 : this.inWater ? 7 : 8.5);
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0 && (this.onGround || this.inWater)) {
        this.footstepTimer = this.inWater ? 0.55 : this.sprinting ? 0.28 : 0.44;
        const r = this.gameState.region;
        soundEngine.playFootstep(r === 'frozen_mountains' ? 'snow' : r === 'dark_forest' ? 'forest' : 'city');
      }
    } else {
      this.walkAnimPhase = 0;
    }

    if (this.inWater && waterZone) {
      this.py = THREE.MathUtils.damp(this.py, waterZone.surfaceY - 0.85, 8, dt);
      this.vy = 0;
      this.onGround = true;
    } else {
      const groundY = surfaceHeightAt(this.px, this.pz, this.py, this.platforms);
      this.vy -= 22 * dt;
      this.py += this.vy * dt;
      if (this.py <= groundY) {
        this.py = groundY;
        this.vy = 0;
        this.onGround = true;
      }
    }

    this.currentStance = isSliding
      ? 'slide'
      : this.inWater
        ? 'swim'
        : this.prone
          ? 'prone'
          : this.crouching
            ? 'crouch'
            : this.sprinting
              ? 'sprint'
              : 'stand';

    this.animateHumanRig(moving, now);
  }

  private animateHumanRig(moving: boolean, now: number) {
    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.y = this.yaw + Math.PI;

    const breathe = Math.sin(now * 0.0028) * 0.014;
    this.playerRig.torso.scale.y = 1 + breathe;
    this.playerRig.headGroup.rotation.x = -this.pitch * 0.45;

    if (this.activeLadder) {
      this.playerRig.bodyGroup.rotation.x = 0;
      this.playerRig.bodyGroup.position.set(0, 0, 0);
      const climbSwing = moving ? Math.sin(this.walkAnimPhase) * 0.7 : 0;
      this.playerRig.leftLeg.rotation.x = climbSwing - 0.35;
      this.playerRig.rightLeg.rotation.x = -climbSwing - 0.35;
      this.playerRig.leftShin.rotation.x = 0.7;
      this.playerRig.rightShin.rotation.x = 0.7;
      this.playerRig.leftArm.rotation.x = -1.6 + climbSwing * 0.6;
      this.playerRig.rightArm.rotation.x = -1.6 - climbSwing * 0.6;
      this.playerRig.leftForearm.rotation.x = -0.85;
      this.playerRig.rightForearm.rotation.x = -0.85;
      return;
    }

    if (this.prone) {
      this.playerRig.bodyGroup.rotation.x = Math.PI / 2;
      this.playerRig.bodyGroup.position.set(0, 0.24, 0.75);
      const crawl = moving ? Math.sin(this.walkAnimPhase * 0.8) * 0.42 : 0;
      this.playerRig.leftLeg.rotation.x = crawl;
      this.playerRig.rightLeg.rotation.x = -crawl;
      this.playerRig.leftShin.rotation.x = 0.25;
      this.playerRig.rightShin.rotation.x = 0.25;
      this.playerRig.leftArm.rotation.x = -1.2 - crawl;
      this.playerRig.rightArm.rotation.x = -1.35 + crawl * 0.4;
      this.playerRig.leftForearm.rotation.x = -0.9;
      this.playerRig.rightForearm.rotation.x = -0.7;
      return;
    }

    if (this.inWater) {
      this.playerRig.bodyGroup.rotation.x = moving ? 1.15 : 0.18;
      this.playerRig.bodyGroup.position.set(0, moving ? 0.55 : 0, moving ? 0.35 : 0);
      const stroke = Math.sin(this.walkAnimPhase + now * 0.004) * 0.85;
      this.playerRig.leftLeg.rotation.x = stroke * 0.55;
      this.playerRig.rightLeg.rotation.x = -stroke * 0.55;
      this.playerRig.leftShin.rotation.x = 0.35;
      this.playerRig.rightShin.rotation.x = 0.35;
      this.playerRig.leftArm.rotation.x = -1.4 + stroke;
      this.playerRig.rightArm.rotation.x = -1.4 - stroke;
      this.playerRig.leftForearm.rotation.x = -0.4;
      this.playerRig.rightForearm.rotation.x = -0.4;
      return;
    }

    if (now < this.slidingUntil) {
      this.playerRig.bodyGroup.rotation.x = -0.52;
      this.playerRig.bodyGroup.position.set(0, -0.35, 0);
      this.playerRig.leftLeg.rotation.x = -0.95;
      this.playerRig.leftShin.rotation.x = 0.15;
      this.playerRig.rightLeg.rotation.x = -0.35;
      this.playerRig.rightShin.rotation.x = 1.25;
      this.playerRig.leftArm.rotation.x = -0.9;
      this.playerRig.rightArm.rotation.x = -1.2 + this.pitch * 0.4;
      return;
    }

    // Standard Stand / Walk / Sprint / Crouch with Knee & Two-Handed Aim Articulation
    this.playerRig.bodyGroup.rotation.x = this.crouching ? 0.16 : 0;
    this.playerRig.bodyGroup.position.set(0, this.crouching ? -0.34 : 0, 0);

    const swing = moving ? Math.sin(this.walkAnimPhase) * (this.sprinting ? 0.78 : 0.55) : 0;
    const kneeBendL = moving ? Math.max(0, -Math.sin(this.walkAnimPhase)) * 0.72 : this.crouching ? 0.85 : 0.08;
    const kneeBendR = moving ? Math.max(0, Math.sin(this.walkAnimPhase)) * 0.72 : this.crouching ? 0.85 : 0.08;

    this.playerRig.leftLeg.rotation.x = (this.crouching ? -0.55 : 0) + swing;
    this.playerRig.rightLeg.rotation.x = (this.crouching ? -0.55 : 0) - swing;
    this.playerRig.leftShin.rotation.x = kneeBendL;
    this.playerRig.rightShin.rotation.x = kneeBendR;

    const wCat = this.getActiveWeaponDef().category;
    const twoHanded = wCat !== 'pistol' && wCat !== 'melee';
    if (twoHanded) {
      this.playerRig.leftArm.rotation.set(-0.95, 0.42, 0);
      this.playerRig.leftForearm.rotation.x = -0.82;
    } else {
      this.playerRig.leftArm.rotation.set(-swing * 0.55, 0, 0);
      this.playerRig.leftForearm.rotation.x = -0.28;
    }
    this.playerRig.rightArm.rotation.x = -1.12 + this.pitch * 0.55;
    this.playerRig.rightForearm.rotation.x = -0.62;
  }

  private updateVehicleDriving(dt: number) {
    const veh = this.vehicles.get(this.activeVehicleId!);
    if (!veh) {
      this.activeVehicleId = null;
      return;
    }
    this.currentStance = 'driving';
    const v = veh.state;
    let throttle = (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) - (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
    let steer = (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0) - (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0);
    throttle -= this.touchMove.y;
    steer -= this.touchMove.x;

    this.nitroBoostActive = (this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.touchActions.sprint) && v.fuel > 1 && throttle > 0.1;
    const boostMult = this.nitroBoostActive ? 1.45 : 1.0;

    const maxSpeed = (v.type === 'motorcycle' ? 28 : v.type === 'armored' ? 19 : 24) * boostMult;
    const accel = (v.type === 'motorcycle' ? 22 : 16) * boostMult;

    if (v.fuel > 0 && Math.abs(throttle) > 0.05) {
      v.speed = THREE.MathUtils.clamp(v.speed + throttle * accel * dt, -10, maxSpeed);
      const fuelBurn = (0.6 * (this.nitroBoostActive ? 2.2 : 1.0) * (1 - this.getSkillRank('sk_mechanic') * 0.3)) * dt;
      v.fuel = Math.max(0, v.fuel - fuelBurn);
    } else {
      v.speed = THREE.MathUtils.damp(v.speed, 0, 3.2, dt);
    }

    if (this.keys['Space']) {
      v.speed = THREE.MathUtils.damp(v.speed, 0, 7.5, dt);
    }

    if (Math.abs(v.speed) > 0.4) {
      const steerDir = v.speed >= 0 ? 1 : -1;
      v.yaw += steer * steerDir * 2.1 * dt;
    }

    const nx = v.x + Math.sin(v.yaw) * v.speed * dt;
    const nz = v.z + Math.cos(v.yaw) * v.speed * dt;
    const resolved = this.resolveObstacleCollision(nx, nz, v.type === 'motorcycle' ? 0.9 : 1.7, v.y);
    if (Math.hypot(resolved.x - nx, resolved.z - nz) > 0.15) {
      v.speed *= -0.25;
    }
    v.x = resolved.x;
    v.z = resolved.z;
    v.y = surfaceHeightAt(v.x, v.z, v.y, this.platforms);

    veh.group.position.set(v.x, v.y, v.z);
    veh.group.rotation.y = v.yaw;
    // Realistic suspension tilt during acceleration and cornering
    veh.chassis.rotation.x = THREE.MathUtils.damp(veh.chassis.rotation.x, -throttle * 0.045, 8, dt);
    veh.chassis.rotation.z = THREE.MathUtils.damp(
      veh.chassis.rotation.z,
      steer * (v.type === 'motorcycle' ? 0.32 : 0.06) * Math.min(1, Math.abs(v.speed) / 14),
      8,
      dt,
    );

    for (const w of veh.wheels) {
      w.rotation.x += v.speed * dt * 1.4;
    }

    // Ramming impact against hostiles at speed
    if (Math.abs(v.speed) > 5.5) {
      const ramRadius = v.type === 'armored' ? 2.8 : v.type === 'motorcycle' ? 1.5 : 2.15;
      for (const enemy of this.enemies.values()) {
        if (enemy.data.state === 'dead') continue;
        const dx = enemy.data.x - v.x;
        const dz = enemy.data.z - v.z;
        const dist = Math.hypot(dx, dz);
        if (dist < ramRadius) {
          const ramDmg = Math.round(Math.abs(v.speed) * (v.type === 'armored' ? 7 : 4.5));
          this.applyLocalOrRemoteDamage(enemy.data.id, ramDmg, false, WEAPONS.m870_shotgun);
          this.spawnImpactParticles(
            new THREE.Vector3(enemy.data.x, groundHeightAt(enemy.data.x, enemy.data.z) + 1.0, enemy.data.z),
            0xdc2626,
            7,
          );
          if (!this.mpClient && dist > 0.01) {
            enemy.data.x += (dx / dist) * 2.4;
            enemy.data.z += (dz / dist) * 2.4;
          }
          v.speed *= 0.65;
          this.cameraShake = Math.max(this.cameraShake, 0.14);
          soundEngine.playHitMarker(false);
        }
      }
    }

    this.px = v.x;
    this.py = v.y;
    this.pz = v.z;
    soundEngine.updateVehicleEngine(true, Math.abs(v.speed));
  }

  private updateSurvivalStats(dt: number, region: RegionId) {
    const s = this.gameState.survival;
    const diffMult = this.settings.survivalDifficulty === 'hardcore' ? 1.75 : 1.0;
    const metaMult = 1 - this.getSkillRank('sk_metabolism') * 0.28;

    s.hunger = Math.max(0, s.hunger - 0.16 * diffMult * metaMult * dt);
    s.thirst = Math.max(0, s.thirst - 0.22 * diffMult * metaMult * dt);

    let targetTemp = 37.0;
    if (region === 'frozen_mountains') targetTemp = 34.4;
    else if (region === 'desert_zone') targetTemp = 38.2;
    if (this.inWater) targetTemp = Math.min(targetTemp, 35.6);

    const nearFire = this.campfires.some((cf) => Math.hypot(cf.x - this.px, cf.z - this.pz) < 8);
    const nearShelter = this.gameState.placedStructures.some(
      (st) => st.type === 'shelter' && Math.hypot(st.x - this.px, st.z - this.pz) < 5,
    );
    if (nearFire || nearShelter) {
      targetTemp = 37.0;
      if (nearShelter && s.health < s.maxHealth) {
        s.health = Math.min(s.maxHealth, s.health + 2.5 * dt);
      }
    }

    s.temperature = THREE.MathUtils.damp(s.temperature, targetTemp, 0.25, dt);

    if (s.hunger <= 0 || s.thirst <= 0 || s.injured || s.temperature < 35.0) {
      const drain =
        (s.injured ? 1.2 : 0) +
        (s.hunger <= 0 ? 0.6 : 0) +
        (s.thirst <= 0 ? 0.8 : 0) +
        (s.temperature < 35.0 ? 0.7 : 0);
      s.health = Math.max(0, s.health - drain * dt);
      if (s.health <= 0) this.takeDamage(1);
    }
  }

  private updateEnemies(dt: number, now: number) {
    for (const enemy of this.enemies.values()) {
      const d = enemy.data;
      if (d.state === 'dead') {
        if (!this.mpClient && enemy.respawnAt > 0 && now >= enemy.respawnAt) {
          d.hp = d.maxHp;
          d.x = enemy.homeX;
          d.z = enemy.homeZ;
          d.state = 'patrol';
          enemy.respawnAt = 0;
          enemy.rig.root.visible = true;
        }
        continue;
      }

      if (!this.mpClient) {
        const dx = this.px - d.x;
        const dz = this.pz - d.z;
        const dist = Math.hypot(dx, dz);
        const detectRange = this.prone ? 12 : this.crouching ? 21 : 35;

        if (dist < detectRange) {
          if (d.state === 'patrol') soundEngine.playEnemyRoar(d.isBoss);
          d.yaw = Math.atan2(dx, dz);
          const isRanged = d.type === 'raider' || d.type === 'veil_trooper';
          const stopDist = isRanged ? 11.5 : d.isBoss ? 3.2 : 1.9;

          if (d.isBoss && d.hp < d.maxHp * 0.65 && dist < 15 && now - enemy.lastSlamAt > 5200) {
            enemy.lastSlamAt = now;
            soundEngine.playBossSlam();
            this.cameraShake = 0.28;
            this.spawnShockwave(d.x, groundHeightAt(d.x, d.z), d.z, 0xef4444, 14);
            this.showSubtitle('ALPHA BEHEMOTH TRIGGERED SEISMIC SLAM — JUMP TO EVADE!', 2200);
            if (this.onGround && dist < 13) {
              this.takeDamage(20);
            }
          }

          if (dist > stopDist) {
            d.state = 'chase';
            const step = enemy.speed * dt;
            const resolved = this.resolveObstacleCollision(
              d.x + (dx / dist) * step,
              d.z + (dz / dist) * step,
              0.55,
              groundHeightAt(d.x, d.z),
            );
            d.x = resolved.x;
            d.z = resolved.z;
          } else {
            d.state = 'attack';
            const cd = isRanged ? 1350 : 1100;
            if (now - enemy.lastAttackAt > cd) {
              enemy.lastAttackAt = now;
              if (isRanged) {
                this.spawnTracer(
                  new THREE.Vector3(d.x, groundHeightAt(d.x, d.z) + 1.4, d.z),
                  new THREE.Vector3(this.px, this.py + 1.2, this.pz),
                  d.type === 'veil_trooper' ? 0x06b6d4 : 0xf97316,
                );
              }
              this.takeDamage(enemy.damage);
            }
          }
        } else {
          d.state = 'patrol';
          const a = now * 0.0005 + enemy.homeX;
          const tx = enemy.homeX + Math.cos(a) * 5;
          const tz = enemy.homeZ + Math.sin(a) * 5;
          const pdx = tx - d.x;
          const pdz = tz - d.z;
          const pd = Math.hypot(pdx, pdz);
          if (pd > 0.2) {
            d.yaw = Math.atan2(pdx, pdz);
            d.x += (pdx / pd) * 1.4 * dt;
            d.z += (pdz / pd) * 1.4 * dt;
          }
        }
      }

      const ey = groundHeightAt(d.x, d.z);
      enemy.rig.root.position.set(d.x, ey, d.z);
      enemy.rig.root.rotation.y = d.yaw;
      enemy.animPhase += dt * (d.state === 'chase' ? 9.5 : 4.0);
      const sw = Math.sin(enemy.animPhase) * 0.55;
      enemy.rig.leftLeg.rotation.x = sw;
      enemy.rig.rightLeg.rotation.x = -sw;
      enemy.rig.leftShin.rotation.x = Math.max(0, -sw) * 0.65;
      enemy.rig.rightShin.rotation.x = Math.max(0, sw) * 0.65;
      enemy.rig.leftArm.rotation.x = d.state === 'chase' ? -1.1 + sw * 0.4 : -sw * 0.4;
      enemy.rig.rightArm.rotation.x = d.state === 'chase' ? -1.1 - sw * 0.4 : sw * 0.4;
      enemy.rig.leftForearm.rotation.x = -0.45;
      enemy.rig.rightForearm.rotation.x = -0.45;
    }
  }

  private updateSentryTurrets(now: number) {
    for (const st of this.structures.values()) {
      if (st.data.type !== 'turret_barricade' || !st.turretHead) continue;
      let nearest: LocalEnemy | null = null;
      let bestDist = 26;
      for (const e of this.enemies.values()) {
        if (e.data.state === 'dead') continue;
        const d = Math.hypot(e.data.x - st.data.x, e.data.z - st.data.z);
        if (d < bestDist) {
          bestDist = d;
          nearest = e;
        }
      }
      if (nearest) {
        const angle = Math.atan2(nearest.data.x - st.data.x, nearest.data.z - st.data.z);
        st.turretHead.rotation.y = angle - st.data.yaw;
        if (now - st.lastShotAt > 520) {
          st.lastShotAt = now;
          this.spawnTracer(
            new THREE.Vector3(st.data.x, st.data.y + 1.95, st.data.z),
            new THREE.Vector3(nearest.data.x, groundHeightAt(nearest.data.x, nearest.data.z) + 1.2, nearest.data.z),
            0x34d399,
          );
          soundEngine.playGunshot('smg', true);
          this.applyLocalOrRemoteDamage(nearest.data.id, 18, false, WEAPONS.vector_smg);
        }
      }
    }
  }

  private updateRemotePlayers(dt: number) {
    const now = performance.now();
    for (const rp of this.remotePlayers.values()) {
      const s = rp.state;
      const targetY = groundHeightAt(s.x, s.z);
      const speed = Math.hypot(s.x - rp.prevX, s.z - rp.prevZ) / Math.max(0.016, dt);
      rp.prevX = s.x;
      rp.prevZ = s.z;

      rp.rig.root.position.x = THREE.MathUtils.damp(rp.rig.root.position.x, s.x, 12, dt);
      rp.rig.root.position.y = THREE.MathUtils.damp(rp.rig.root.position.y, targetY, 12, dt);
      rp.rig.root.position.z = THREE.MathUtils.damp(rp.rig.root.position.z, s.z, 12, dt);
      rp.rig.root.rotation.y = s.yaw + Math.PI;
      rp.rig.root.visible = !s.vehicleId;

      if (s.weaponId && rp.weaponId !== s.weaponId) {
        rp.weaponId = s.weaponId;
        while (rp.rig.weaponMount.children.length > 1) {
          const c = rp.rig.weaponMount.children[rp.rig.weaponMount.children.length - 1];
          rp.rig.weaponMount.remove(c);
        }
        rp.rig.weaponMount.add(createWeaponMesh(s.weaponId));
      }

      const moving = speed > 0.35;
      rp.animPhase += moving ? dt * (s.stance === 'sprint' ? 12 : 8.5) : 0;
      rp.rig.headGroup.rotation.x = -(s.pitch || 0) * 0.45;

      if (s.stance === 'prone') {
        rp.rig.bodyGroup.rotation.x = Math.PI / 2;
        rp.rig.bodyGroup.position.set(0, 0.24, 0.75);
        const crawl = moving ? Math.sin(rp.animPhase * 0.8) * 0.4 : 0;
        rp.rig.leftLeg.rotation.x = crawl;
        rp.rig.rightLeg.rotation.x = -crawl;
        rp.rig.leftArm.rotation.x = -1.2 - crawl;
        rp.rig.rightArm.rotation.x = -1.35 + crawl * 0.4;
      } else if (s.stance === 'swim') {
        rp.rig.bodyGroup.rotation.x = moving ? 1.15 : 0.18;
        rp.rig.bodyGroup.position.set(0, moving ? 0.55 : 0, moving ? 0.35 : 0);
        const stroke = Math.sin(rp.animPhase + now * 0.004) * 0.85;
        rp.rig.leftArm.rotation.x = -1.4 + stroke;
        rp.rig.rightArm.rotation.x = -1.4 - stroke;
      } else {
        const crouched = s.stance === 'crouch';
        rp.rig.bodyGroup.rotation.x = crouched ? 0.16 : 0;
        rp.rig.bodyGroup.position.set(0, crouched ? -0.34 : 0, 0);
        const sw = moving ? Math.sin(rp.animPhase) * (s.stance === 'sprint' ? 0.75 : 0.55) : 0;
        rp.rig.leftLeg.rotation.x = (crouched ? -0.55 : 0) + sw;
        rp.rig.rightLeg.rotation.x = (crouched ? -0.55 : 0) - sw;
        rp.rig.leftShin.rotation.x = moving ? Math.max(0, -Math.sin(rp.animPhase)) * 0.7 : crouched ? 0.85 : 0.08;
        rp.rig.rightShin.rotation.x = moving ? Math.max(0, Math.sin(rp.animPhase)) * 0.7 : crouched ? 0.85 : 0.08;
        rp.rig.leftArm.rotation.set(-0.95, 0.42, 0);
        rp.rig.leftForearm.rotation.x = -0.82;
        rp.rig.rightArm.rotation.x = -1.12;
        rp.rig.rightForearm.rotation.x = -0.62;
      }
    }
  }

  private updateCameraTransform(dt: number) {
    const shakeX = this.cameraShake > 0 ? (Math.random() - 0.5) * this.cameraShake : 0;
    const shakeY = this.cameraShake > 0 ? (Math.random() - 0.5) * this.cameraShake : 0;

    if (this.activeVehicleId) {
      const v = this.vehicles.get(this.activeVehicleId)?.state;
      if (v) {
        const dist = v.type === 'armored' ? 7.2 : 5.4;
        const camYaw = this.yaw;
        const targetPos = _vec3A.set(
          v.x + Math.sin(camYaw) * dist + shakeX,
          v.y + 2.6 - Math.sin(this.pitch) * 2.0 + shakeY,
          v.z + Math.cos(camYaw) * dist,
        );
        this.camera.position.lerp(targetPos, 1 - Math.exp(-10 * dt));
        this.camera.lookAt(v.x, v.y + 1.2, v.z);
      }
      return;
    }

    const eyeH = this.prone ? 0.44 : this.crouching || performance.now() < this.slidingUntil ? 1.05 : 1.62;
    if (this.cameraMode === 'first_person') {
      this.camera.position.set(this.px + shakeX, this.py + eyeH + shakeY, this.pz);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;

      this.fpRecoilOffset = THREE.MathUtils.damp(this.fpRecoilOffset, 0, 14, dt);
      const isAds = this.ads || this.touchActions.ads;
      this.fpWeaponGroup.position.x = THREE.MathUtils.damp(this.fpWeaponGroup.position.x, isAds ? 0.0 : 0.24, 14, dt);
      this.fpWeaponGroup.position.y = THREE.MathUtils.damp(this.fpWeaponGroup.position.y, isAds ? -0.17 : -0.22, 14, dt);
      this.fpWeaponGroup.position.z = -0.45 + this.fpRecoilOffset;
      return;
    }

    const isAds = this.ads || this.touchActions.ads;
    const dist = isAds ? 2.15 : 3.45;
    const shoulder = isAds ? 0.58 : 0.72;
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);

    const desiredX = this.px + sinY * dist * Math.cos(this.pitch) + cosY * shoulder + shakeX;
    const desiredY =
      Math.max(this.py + 0.5, this.py + eyeH + 0.2 - Math.sin(this.pitch) * dist) + shakeY;
    const desiredZ = this.pz + cosY * dist * Math.cos(this.pitch) - sinY * shoulder;

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, desiredX, 16, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredY, 16, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, desiredZ, 16, dt);

    _camDir.set(
      this.px + cosY * (shoulder * 0.4) - sinY * 14,
      this.py + eyeH + Math.sin(this.pitch) * 14,
      this.pz - sinY * (shoulder * 0.4) - cosY * 14,
    );
    this.camera.lookAt(_camDir);
  }

  private updateVfx(dt: number, now: number) {
    // Tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      if (now >= this.tracers[i].expiresAt) {
        const t = this.tracers[i];
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        (t.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      }
    }

    // Impact particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (now >= p.expiresAt) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      } else {
        p.vel.y -= 14 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
      }
    }

    // Grenades
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.vel.y -= 18 * dt;
      g.mesh.position.addScaledVector(g.vel, dt);
      const gy = groundHeightAt(g.mesh.position.x, g.mesh.position.z);
      if (g.mesh.position.y < gy + 0.14) {
        g.mesh.position.y = gy + 0.14;
        g.vel.y *= -0.4;
        g.vel.x *= 0.6;
        g.vel.z *= 0.6;
      }

      if (now >= g.explodeAt) {
        const pos = g.mesh.position.clone();
        this.scene.remove(g.mesh);
        this.grenades.splice(i, 1);
        soundEngine.playExplosion();
        this.cameraShake = 0.25;
        this.spawnImpactParticles(pos, 0xf97316, 16);
        this.spawnShockwave(pos.x, pos.y, pos.z, 0xfbbf24, 9);

        for (const enemy of this.enemies.values()) {
          if (enemy.data.state === 'dead') continue;
          const dist = Math.hypot(enemy.data.x - pos.x, enemy.data.z - pos.z);
          if (dist < 9.5) {
            const dmg = Math.round(145 * (1 - dist / 11));
            this.applyLocalOrRemoteDamage(enemy.data.id, dmg, false, {
              ...WEAPONS.m870_shotgun,
              id: 'm870_shotgun',
              damage: dmg,
            });
          }
        }
        for (const barrel of this.barrels) {
          if (!barrel.exploded && Math.hypot(barrel.x - pos.x, barrel.z - pos.z) < 6) {
            this.detonateBarrel(barrel);
          }
        }
      }
    }

    // Shockwave rings
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      if (now >= sw.expiresAt) {
        this.scene.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      } else {
        const progress = 1 - (sw.expiresAt - now) / 550;
        const s = 1 + progress * sw.maxScale;
        sw.mesh.scale.set(s, s, 1);
        (sw.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - progress);
      }
    }

    // Damage popups expiry
    this.damagePopups = this.damagePopups.filter((d) => now < d.expiresAt);
  }

  private updateEnvironmentAndWeather(dt: number, now: number) {
    if (this.chopperRotor) {
      this.chopperRotor.rotation.y += dt * 4.5;
    }

    this.sunLight.position.set(this.px + 55, 85, this.pz + 45);
    this.sunLight.target.position.set(this.px, 0, this.pz);

    this.gameState.timeOfDay = (this.gameState.timeOfDay + dt * 0.04) % 24;
    const hour = this.gameState.timeOfDay;
    const dayFactor = Math.max(0.18, Math.sin(((hour - 6) / 12) * Math.PI));
    this.sunLight.intensity = 0.4 + dayFactor * 1.3;
    this.hemiLight.intensity = 0.35 + dayFactor * 0.45;
    const darkEnvironment = dayFactor < 0.48 || this.gameState.region === 'secret_lab' || this.gameState.region === 'dark_forest';
    this.flashlight.intensity = !this.activeVehicleId && darkEnvironment ? 3.2 : 0;

    if (this.activeVehicleId && darkEnvironment) {
      const veh = this.vehicles.get(this.activeVehicleId)?.state;
      if (veh) {
        const fwdX = Math.sin(veh.yaw);
        const fwdZ = Math.cos(veh.yaw);
        this.vehicleHeadlight.intensity = 4.5;
        this.vehicleHeadlight.position.set(veh.x + fwdX * 2.1, veh.y + 1.15, veh.z + fwdZ * 2.1);
        this.vehicleHeadlight.target.position.set(veh.x + fwdX * 22, veh.y + 0.3, veh.z + fwdZ * 22);
      } else {
        this.vehicleHeadlight.intensity = 0;
      }
    } else {
      this.vehicleHeadlight.intensity = 0;
    }

    const regInfo = REGIONS[this.gameState.region];
    const targetFog = _vec3C.set(
      parseInt(regInfo.fogColor.slice(1, 3), 16) / 255,
      parseInt(regInfo.fogColor.slice(3, 5), 16) / 255,
      parseInt(regInfo.fogColor.slice(5, 7), 16) / 255,
    );
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.lerp(new THREE.Color(targetFog.x, targetFog.y, targetFog.z), dt * 1.5);
    (this.scene.background as THREE.Color).copy(fog.color);

    const w = this.gameState.region === 'frozen_mountains' ? 'snow' : this.gameState.weather;
    const showPrecip = w === 'rain' || w === 'storm' || w === 'snow';
    this.weatherParticles.visible = showPrecip;
    if (showPrecip) {
      this.weatherParticles.position.set(this.px, 0, this.pz);
      const pos = this.weatherParticles.geometry.attributes.position as THREE.BufferAttribute;
      const fallSpeed = w === 'snow' ? 4.5 : 19;
      for (let i = 0; i < pos.count; i++) {
        let py = pos.getY(i) - fallSpeed * dt;
        if (py < 0) py = 26;
        pos.setY(i, py);
      }
      pos.needsUpdate = true;
    }

    for (const cf of this.campfires) {
      cf.light.intensity = 2.8 + Math.sin(now * 0.015 + cf.x) * 0.6;
      cf.flame.scale.y = 0.85 + Math.sin(now * 0.02 + cf.z) * 0.25;
    }

    for (const wm of this.waterMeshes) {
      wm.position.y = 0.12 + Math.sin(now * 0.0022) * 0.035;
    }
  }

  private emitHud() {
    const now = performance.now();
    const wDef = this.getActiveWeaponDef();
    const ammo = this.gameState.weaponAmmo[wDef.id] || { mag: 1, reserve: 1 };
    const vw = this.container.clientWidth || window.innerWidth;
    const vh = this.container.clientHeight || window.innerHeight;

    let nearbyPrompt: HudSnapshot['nearbyPrompt'] = null;
    for (const node of this.npcNodes.values()) {
      if (Math.hypot(node.npc.x - this.px, node.npc.z - this.pz) < 3.8) {
        nearbyPrompt = {
          label: `Talk to ${node.npc.name}`,
          actionKey: this.settings.keyBindings.interact.replace('Key', ''),
          type: 'npc',
          targetId: node.npc.id,
        };
        break;
      }
    }
    if (!nearbyPrompt) {
      for (const node of this.intelNodes.values()) {
        if (!node.collected && Math.hypot(node.doc.x - this.px, node.doc.z - this.pz) < 3.5) {
          nearbyPrompt = {
            label: `Collect Intel: ${node.doc.title}`,
            actionKey: this.settings.keyBindings.interact.replace('Key', ''),
            type: 'intel',
          };
          break;
        }
      }
    }
    if (!nearbyPrompt) {
      for (const crate of this.crates.values()) {
        if (!crate.state.looted && Math.hypot(crate.state.x - this.px, crate.state.z - this.pz) < 3.6) {
          nearbyPrompt = {
            label: 'Scavenge Supply Crate',
            actionKey: this.settings.keyBindings.interact.replace('Key', ''),
            type: 'loot',
          };
          break;
        }
      }
    }
    if (!nearbyPrompt) {
      for (const lad of this.ladders) {
        if (
          Math.hypot(lad.x - this.px, lad.z - this.pz) < 2.2 &&
          this.py >= lad.bottomY - 1.5 &&
          this.py <= lad.topY + 1.5
        ) {
          nearbyPrompt = {
            label: this.activeLadder ? 'Release Ladder' : lad.label,
            actionKey: this.settings.keyBindings.interact.replace('Key', ''),
            type: 'ladder',
          };
          break;
        }
      }
    }
    if (!nearbyPrompt) {
      for (const prop of this.props) {
        const rad = prop.kind === 'helicopter' ? 5.6 : 3.2;
        if (Math.hypot(prop.x - this.px, prop.z - this.pz) < rad && Math.abs(prop.y - this.py) < 3.2) {
          nearbyPrompt = {
            label: prop.label,
            actionKey: this.settings.keyBindings.interact.replace('Key', ''),
            type: 'prop',
          };
          break;
        }
      }
    }
    if (!nearbyPrompt) {
      for (const cf of this.campfires) {
        if (Math.hypot(cf.x - this.px, cf.z - this.pz) < 3.6) {
          nearbyPrompt = {
            label: 'Warm Up & Rest at Campfire',
            actionKey: this.settings.keyBindings.interact.replace('Key', ''),
            type: 'campfire',
          };
          break;
        }
      }
    }
    if (!nearbyPrompt && this.inWater) {
      nearbyPrompt = {
        label: 'Drink Fresh River Water',
        actionKey: this.settings.keyBindings.interact.replace('Key', ''),
        type: 'water',
      };
    }
    if (!nearbyPrompt && !this.activeVehicleId) {
      for (const veh of this.vehicles.values()) {
        if (
          (!veh.state.driverId || veh.state.driverId === this.mpClient?.playerId) &&
          Math.hypot(veh.state.x - this.px, veh.state.z - this.pz) < 4.8
        ) {
          nearbyPrompt = {
            label: `Drive ${veh.state.name}`,
            actionKey: this.settings.keyBindings.vehicle.replace('Key', ''),
            type: 'vehicle',
          };
          break;
        }
      }
    }

    let nearbyBoss: EnemySnapshot | null = null;
    const minimapEntities: HudSnapshot['minimapEntities'] = [];
    const enemyLabels: ProjectedEnemyLabel[] = [];

    for (const e of this.enemies.values()) {
      if (e.data.state === 'dead') continue;
      if (e.data.isBoss && Math.hypot(e.data.x - this.px, e.data.z - this.pz) < 52) {
        nearbyBoss = e.data;
      }
      minimapEntities.push({ x: e.data.x, z: e.data.z, kind: e.data.isBoss ? 'boss' : 'enemy' });

      // Project damaged or close enemies onto HUD screen space
      const dist = Math.hypot(e.data.x - this.px, e.data.z - this.pz);
      if (dist < 32 && (e.data.hp < e.data.maxHp || e.data.isBoss)) {
        _projVec.set(e.data.x, groundHeightAt(e.data.x, e.data.z) + (e.data.isBoss ? 4.3 : 2.15), e.data.z);
        _projVec.project(this.camera);
        if (_projVec.z < 1 && _projVec.z > -1) {
          enemyLabels.push({
            id: e.data.id,
            x: ((_projVec.x + 1) / 2) * vw,
            y: ((-_projVec.y + 1) / 2) * vh,
            name: e.data.type.replace('_', ' ').toUpperCase(),
            hp: e.data.hp,
            maxHp: e.data.maxHp,
            isBoss: Boolean(e.data.isBoss),
          });
        }
      }
    }

    const damageNumbers: FloatingDamageNumber[] = [];
    for (const dp of this.damagePopups) {
      _projVec.set(dp.wx, dp.wy, dp.wz);
      _projVec.project(this.camera);
      if (_projVec.z < 1 && _projVec.z > -1) {
        damageNumbers.push({
          id: dp.id,
          x: ((_projVec.x + 1) / 2) * vw,
          y: ((-_projVec.y + 1) / 2) * vh,
          amount: dp.amount,
          headshot: dp.headshot,
        });
      }
    }

    for (const c of this.crates.values()) {
      if (!c.state.looted) minimapEntities.push({ x: c.state.x, z: c.state.z, kind: 'loot' });
    }
    for (const v of this.vehicles.values()) {
      minimapEntities.push({ x: v.state.x, z: v.state.z, kind: 'vehicle' });
    }
    for (const rp of this.remotePlayers.values()) {
      minimapEntities.push({ x: rp.state.x, z: rp.state.z, kind: 'teammate' });
    }
    for (const n of this.npcNodes.values()) {
      minimapEntities.push({ x: n.npc.x, z: n.npc.z, kind: 'npc' });
    }
    for (const intel of this.intelNodes.values()) {
      if (!intel.collected) minimapEntities.push({ x: intel.doc.x, z: intel.doc.z, kind: 'intel' });
    }
    for (const st of this.structures.values()) {
      minimapEntities.push({ x: st.data.x, z: st.data.z, kind: 'structure' });
    }

    const activeMission = this.gameState.missions.find((m) => m.active && !m.completed);
    const activeObj = activeMission?.objectives.find((o) => !o.completed);
    if (activeObj?.waypoint) {
      minimapEntities.push({ x: activeObj.waypoint.x, z: activeObj.waypoint.z, kind: 'objective' });
    }

    const inVeh = this.activeVehicleId ? this.vehicles.get(this.activeVehicleId)?.state || null : null;

    this.callbacks.onHudUpdate({
      fps: this.currentFps,
      region: this.gameState.region,
      weather: this.gameState.weather,
      timeOfDay: this.gameState.timeOfDay,
      cameraMode: this.cameraMode,
      pointerLocked: this.pointerLocked,
      survival: { ...this.gameState.survival },
      activeWeapon: wDef,
      magAmmo: ammo.mag,
      reserveAmmo: ammo.reserve,
      reloading: this.reloading,
      reloadProgress: this.reloading ? 1 - Math.max(0, (this.reloadEndsAt - now) / wDef.reloadTimeMs) : 0,
      ads: this.ads || this.touchActions.ads,
      inVehicle: inVeh ? { ...inVeh } : null,
      nearbyPrompt,
      nearbyBoss,
      hitMarker: now < this.hitMarkerExpires ? this.hitMarker : 'none',
      damageFlash: this.damageFlash,
      playerX: this.px,
      playerZ: this.pz,
      playerYaw: this.yaw,
      minimapEntities,
      subtitle: now < this.subtitleExpires ? this.subtitle : null,
      enemyLabels,
      damageNumbers,
      nitroBoostActive: this.nitroBoostActive,
      stance: this.currentStance,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    soundEngine.updateVehicleEngine(false, 0);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);

    this.renderer.dispose();
  }
}
