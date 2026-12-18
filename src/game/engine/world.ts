import * as THREE from 'three';
import { RegionId } from '../types';
import { ProceduralTextures } from './textures';

export interface ObstacleBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY: number;
}

export interface WalkablePlatform {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Either constant height or sloped height function */
  y: number | ((x: number, z: number) => number);
}

export interface LadderZone {
  id: string;
  x: number;
  z: number;
  bottomY: number;
  topY: number;
  facingYaw: number;
  label: string;
}

export interface WaterZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  surfaceY: number;
}

export interface InteractableProp {
  id: string;
  kind: 'bed' | 'water_tap' | 'med_cabinet' | 'ammo_locker' | 'terminal' | 'fuel_pump' | 'helicopter';
  x: number;
  y: number;
  z: number;
  label: string;
  cooldownMs: number;
  lastUsedAt: number;
}

export interface ExplosiveBarrel {
  id: string;
  x: number;
  y: number;
  z: number;
  mesh: THREE.Group;
  exploded: boolean;
}

export interface WorldBuildResult {
  obstacles: ObstacleBox[];
  platforms: WalkablePlatform[];
  ladders: LadderZone[];
  waterZones: WaterZone[];
  waterMeshes: THREE.Mesh[];
  props: InteractableProp[];
  barrels: ExplosiveBarrel[];
  campfires: { x: number; z: number; light: THREE.PointLight; flame: THREE.Mesh }[];
  weatherParticles: THREE.Points;
  wallColliders: THREE.Object3D[];
}

export function getRegionAt(x: number, z: number): RegionId {
  if (x < -55 && z < -55) return 'dark_forest';
  if (x > 55 && z < -55) return 'frozen_mountains';
  if (x < -55 && z > 55) return 'secret_lab';
  if (x > 55 && z > 55) return 'desert_zone';
  return 'dead_city';
}

export function groundHeightAt(x: number, z: number): number {
  const distFromCenter = Math.hypot(x, z);
  const cityMask = THREE.MathUtils.smoothstep(distFromCenter, 55, 110);

  let h =
    (Math.sin(x * 0.028) * Math.cos(z * 0.028) * 3.2 +
      Math.sin(x * 0.065 + z * 0.04) * 1.1) *
    cityMask;

  // Dead City Metro underground ramp & tunnel (-8..8, z: -56..-80)
  if (x > -8 && x < 8 && z < -54 && z > -82) {
    const t = THREE.MathUtils.clamp((-54 - z) / 14, 0, 1);
    if (z > -76) {
      h = -3.4 * t;
    } else {
      const exitT = THREE.MathUtils.clamp((-82 - z) / -6, 0, 1);
      h = -3.4 * exitT;
    }
    return h;
  }

  // Dark Forest River & Lake basin (z: -106..-84, x: -170..-78)
  if (x > -172 && x < -76 && z > -108 && z < -82) {
    const cx = THREE.MathUtils.smoothstep(Math.abs(z + 95), 13, 4);
    const ex = THREE.MathUtils.smoothstep(Math.abs(x + 124), 48, 34);
    h = THREE.MathUtils.lerp(h, -1.65, cx * ex);
  }

  // Frozen Mountains higher alpine elevation (NE)
  if (x > 50 && z < -50) {
    const mFactor = THREE.MathUtils.smoothstep(Math.hypot(x - 140, z + 130), 115, 25);
    h += mFactor * (7.5 + Math.sin(x * 0.08) * 2.2);
  }

  // Secret Lab flat concrete pad (SW)
  if (x < -90 && z > 90) {
    const labDist = Math.hypot(x + 135, z - 135);
    const flatten = 1 - THREE.MathUtils.smoothstep(labDist, 22, 46);
    h *= 1 - flatten;
  }

  // Desert Military Airfield flat runway (SE)
  if (x > 90 && z > 90) {
    const desDist = Math.hypot(x - 140, z - 130);
    const flatten = 1 - THREE.MathUtils.smoothstep(desDist, 26, 48);
    h *= 1 - flatten;
  }

  // Perimeter rim
  const rim = THREE.MathUtils.smoothstep(Math.max(Math.abs(x), Math.abs(z)), 210, 265);
  h += rim * 26;

  return h;
}

export function surfaceHeightAt(
  x: number,
  z: number,
  currentY: number,
  platforms: WalkablePlatform[],
): number {
  let best = groundHeightAt(x, z);
  for (const p of platforms) {
    if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ) {
      const py = typeof p.y === 'function' ? p.y(x, z) : p.y;
      if (py <= currentY + 1.15 && py > best) {
        best = py;
      }
    }
  }
  return best;
}

function addWall(
  parent: THREE.Group,
  obstacles: ObstacleBox[],
  wx: number,
  wy: number,
  wz: number,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  originX: number,
  originY: number,
  originZ: number,
  wallColliders?: THREE.Object3D[],
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(wx, wy + h / 2, wz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  if (wallColliders) wallColliders.push(mesh);

  obstacles.push({
    minX: originX + wx - w / 2 - 0.15,
    maxX: originX + wx + w / 2 + 0.15,
    minZ: originZ + wz - d / 2 - 0.15,
    maxZ: originZ + wz + d / 2 + 0.15,
    minY: originY + wy,
    maxY: originY + wy + h,
  });
}

function addLadderMesh(
  scene: THREE.Scene,
  ladders: LadderZone[],
  id: string,
  x: number,
  bottomY: number,
  topY: number,
  z: number,
  facingYaw: number,
  label: string,
) {
  const h = topY - bottomY;
  const g = new THREE.Group();
  g.position.set(x, bottomY, z);
  g.rotation.y = facingYaw;

  const railMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45, metalness: 0.6 });
  const railL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, h + 0.4, 8), railMat);
  railL.position.set(-0.26, h / 2 + 0.1, 0);
  const railR = railL.clone();
  railR.position.x = 0.26;
  g.add(railL, railR);

  const rungCount = Math.max(4, Math.floor(h / 0.42));
  for (let i = 0; i < rungCount; i++) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.52, 6), railMat);
    rung.rotation.z = Math.PI / 2;
    rung.position.set(0, 0.35 + i * 0.42, 0);
    g.add(rung);
  }
  scene.add(g);

  ladders.push({ id, x, z, bottomY, topY, facingYaw, label });
}

function createPropMesh(kind: InteractableProp['kind']): THREE.Group {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.7 });

  if (kind === 'bed') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.32, 2.1), metal);
    frame.position.y = 0.25;
    const mattress = new THREE.Mesh(
      new THREE.BoxGeometry(1.02, 0.18, 1.98),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 }),
    );
    mattress.position.y = 0.48;
    const pillow = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.12, 0.38),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.9 }),
    );
    pillow.position.set(0, 0.61, -0.72);
    g.add(frame, mattress, pillow);
    return g;
  }

  if (kind === 'med_cabinet') {
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.5, 0.5),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.2 }),
    );
    cab.position.y = 0.75;
    const cross = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.45, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.6 }),
    );
    cross.position.set(0, 0.95, 0.26);
    g.add(cab, cross);
    return g;
  }

  if (kind === 'ammo_locker') {
    const locker = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 1.75, 0.58),
      new THREE.MeshStandardMaterial({ color: 0x2f3e2e, roughness: 0.5, metalness: 0.55 }),
    );
    locker.position.y = 0.88;
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.18, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.8 }),
    );
    badge.position.set(0, 1.25, 0.3);
    g.add(locker, badge);
    return g;
  }

  if (kind === 'water_tap') {
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 1.25, 12),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.5 }),
    );
    tank.position.y = 0.625;
    const spout = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.32), metal);
    spout.position.set(0, 0.92, 0.36);
    g.add(tank, spout);
    return g;
  }

  if (kind === 'fuel_pump') {
    const pump = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 1.65, 0.55),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45, metalness: 0.4 }),
    );
    pump.position.y = 0.825;
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.28, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.8 }),
    );
    screen.position.set(0, 1.22, 0.28);
    g.add(pump, screen);
    return g;
  }

  // terminal
  const desk = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.92, 0.72), metal);
  desk.position.y = 0.46;
  const monitor = new THREE.Mesh(
    new THREE.BoxGeometry(0.78, 0.48, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 1.4 }),
  );
  monitor.position.set(0, 1.22, -0.1);
  monitor.rotation.x = -0.18;
  g.add(desk, monitor);
  return g;
}

function createBarrelMesh(): THREE.Group {
  const g = new THREE.Group();
  const drum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.36, 1.05, 14),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.5 }),
  );
  drum.position.y = 0.525;
  drum.castShadow = true;

  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.375, 0.375, 0.16, 14),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.4, metalness: 0.3 }),
  );
  band.position.y = 0.525;
  g.add(drum, band);
  return g;
}

export function buildOpenWorld(
  scene: THREE.Scene,
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): WorldBuildResult {
  const obstacles: ObstacleBox[] = [];
  const platforms: WalkablePlatform[] = [];
  const ladders: LadderZone[] = [];
  const waterZones: WaterZone[] = [];
  const waterMeshes: THREE.Mesh[] = [];
  const props: InteractableProp[] = [];
  const barrels: ExplosiveBarrel[] = [];
  const campfires: WorldBuildResult['campfires'] = [];
  const wallColliders: THREE.Object3D[] = [];

  const registerProp = (
    id: string,
    kind: InteractableProp['kind'],
    x: number,
    y: number,
    z: number,
    yaw: number,
    label: string,
    cooldownMs: number,
    createVisual = true,
  ) => {
    if (createVisual) {
      const m = createPropMesh(kind);
      m.position.set(x, y, z);
      m.rotation.y = yaw;
      scene.add(m);
    }
    props.push({ id, kind, x, y, z, label, cooldownMs, lastUsedAt: -99999 });
  };

  // 1. Continuous 5-Region Terrain Mesh
  const terrainSize = 560;
  const segs = isSoftwareGl ? 104 : 150;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = groundHeightAt(x, z);
    posAttr.setY(i, y);

    const reg = getRegionAt(x, z);
    const noise = (Math.sin(x * 0.19) * Math.cos(z * 0.21) + 1) * 0.04;
    if (reg === 'dead_city') {
      c.setHex(0x2d3138).offsetHSL(0, 0, noise - 0.02);
    } else if (reg === 'dark_forest') {
      c.setHex(y < 0.05 ? 0x3b3528 : 0x263829).offsetHSL(0, 0.03, noise);
    } else if (reg === 'frozen_mountains') {
      c.setHex(y > 6 ? 0xdbe7f0 : 0x8ea1b2).offsetHSL(0, 0, noise * 0.5);
    } else if (reg === 'secret_lab') {
      c.setHex(0x202b36).offsetHSL(0, 0, noise * 0.4);
    } else {
      c.setHex(0x8c704c).offsetHSL(0, 0.02, noise);
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMesh = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.04 }),
  );
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);
  wallColliders.push(terrainMesh);

  // 2. Dead City Highway & Cross-Roads
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    roughness: 0.85,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mainAvenue = new THREE.Mesh(new THREE.PlaneGeometry(18, 92), roadMat);
  mainAvenue.rotation.x = -Math.PI / 2;
  mainAvenue.position.set(0, 0.05, -8);
  mainAvenue.receiveShadow = true;
  scene.add(mainAvenue);

  const crossRoad = new THREE.Mesh(new THREE.PlaneGeometry(120, 14), roadMat);
  crossRoad.rotation.x = -Math.PI / 2;
  crossRoad.position.set(0, 0.07, -14);
  crossRoad.receiveShadow = true;
  scene.add(crossRoad);

  // Underground Metro Station Overpass & Tunnel (-8..8, z: -56..-82)
  const concreteMat = new THREE.MeshStandardMaterial({ map: textures.concrete, roughness: 0.85, metalness: 0.08 });
  const darkFrameMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.55, metalness: 0.5 });
  const glassWinMat = new THREE.MeshStandardMaterial({
    color: 0x2a394a,
    roughness: 0.18,
    metalness: 0.85,
    transparent: true,
    opacity: 0.55,
  });
  const metroRoof = new THREE.Mesh(new THREE.BoxGeometry(17, 0.45, 16), concreteMat);
  metroRoof.position.set(0, 0.25, -68);
  metroRoof.receiveShadow = true;
  scene.add(metroRoof);
  platforms.push({ minX: -8.5, maxX: 8.5, minZ: -76, maxZ: -60, y: 0.48 });

  const metroLight = new THREE.PointLight(0xfbbf24, 3.2, 22, 1.5);
  metroLight.position.set(0, -1.0, -69);
  scene.add(metroLight);

  // Abandoned Subway Train Car inside tunnel
  const subwayCar = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 2.4, 9.5),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.6 }),
  );
  subwayCar.position.set(-4.2, -2.1, -69);
  scene.add(subwayCar);
  obstacles.push({ minX: -5.9, maxX: -2.5, minZ: -73.8, maxZ: -64.2, minY: -3.5, maxY: 0 });
  registerProp('prop_metro_water', 'water_tap', 4.5, -3.4, -71, -Math.PI / 2, 'Drink Metro Water Dispenser', 8000);

  // 3. Enterable Dead City Hospital (West: -30, 6) - Doorway faces East toward main avenue
  {
    const hx = -30;
    const hz = 6;
    const hy = groundHeightAt(hx, hz);
    const hg = new THREE.Group();
    hg.position.set(hx, hy, hz);
    const hospMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.78, metalness: 0.06 });

    // Floor & Walkable Roof (height 5.8m)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(14, 0.25, 14), concreteMat);
    floor.position.y = 0.12;
    floor.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.35, 14.4), concreteMat);
    roof.position.y = 5.8;
    roof.castShadow = true;
    roof.receiveShadow = true;
    hg.add(floor, roof);
    platforms.push({ minX: hx - 7, maxX: hx + 7, minZ: hz - 7, maxZ: hz + 7, y: hy + 0.25 });
    platforms.push({ minX: hx - 7.2, maxX: hx + 7.2, minZ: hz - 7.2, maxZ: hz + 7.2, y: hy + 6.0 });

    // Back (West), North, South solid walls; East wall split for 3.6m doorway
    addWall(hg, obstacles, -6.8, 0.2, 0, 0.45, 5.5, 14, hospMat, hx, hy, hz, wallColliders);
    addWall(hg, obstacles, 0, 0.2, -6.8, 14, 5.5, 0.45, hospMat, hx, hy, hz, wallColliders);
    addWall(hg, obstacles, 0, 0.2, 6.8, 14, 5.5, 0.45, hospMat, hx, hy, hz, wallColliders);
    addWall(hg, obstacles, 6.8, 0.2, -4.4, 0.45, 5.5, 5.2, hospMat, hx, hy, hz, wallColliders);
    addWall(hg, obstacles, 6.8, 0.2, 4.4, 0.45, 5.5, 5.2, hospMat, hx, hy, hz, wallColliders);
    addWall(hg, obstacles, 6.8, 3.3, 0, 0.45, 2.4, 3.8, hospMat, hx, hy, hz, wallColliders);

    const hospLight = new THREE.PointLight(0xe0f2fe, 2.8, 18, 1.5);
    hospLight.position.set(0, 4.8, 0);
    const crossH = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.65, 2.2),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.9 }),
    );
    crossH.position.set(7.1, 4.6, 0);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 0.65), crossH.material);
    crossV.position.set(7.1, 4.6, 0);
    hg.add(hospLight, crossH, crossV);
    scene.add(hg);
    wallColliders.push(floor, roof);

    addLadderMesh(scene, ladders, 'lad_hosp', hx, hy + 0.1, hy + 6.0, hz + 7.25, 0, 'Climb Hospital Roof Ladder');
    registerProp('prop_hosp_med', 'med_cabinet', hx - 5.2, hy + 0.25, hz - 3.5, Math.PI / 2, 'Scavenge Hospital Med Cabinet', 45000);
    registerProp('prop_hosp_bed', 'bed', hx - 4.5, hy + 0.25, hz + 3.6, Math.PI / 2, 'Rest on Hospital Bed (Heal & Rest)', 15000);
  }

  // 4. Enterable Dead City Police Station (East: 30, 8) - Doorway faces West
  {
    const px = 30;
    const pz = 8;
    const py = groundHeightAt(px, pz);
    const pg = new THREE.Group();
    pg.position.set(px, py, pz);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(14, 0.25, 14), concreteMat);
    floor.position.y = 0.12;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.35, 14.4), darkFrameMat);
    roof.position.y = 5.6;
    roof.castShadow = true;
    pg.add(floor, roof);
    wallColliders.push(floor, roof);
    platforms.push({ minX: px - 7, maxX: px + 7, minZ: pz - 7, maxZ: pz + 7, y: py + 0.25 });
    platforms.push({ minX: px - 7.2, maxX: px + 7.2, minZ: pz - 7.2, maxZ: pz + 7.2, y: py + 5.8 });

    addWall(pg, obstacles, 6.8, 0.2, 0, 0.45, 5.3, 14, concreteMat, px, py, pz, wallColliders);
    addWall(pg, obstacles, 0, 0.2, -6.8, 14, 5.3, 0.45, concreteMat, px, py, pz, wallColliders);
    addWall(pg, obstacles, 0, 0.2, 6.8, 14, 5.3, 0.45, concreteMat, px, py, pz, wallColliders);
    addWall(pg, obstacles, -6.8, 0.2, -4.4, 0.45, 5.3, 5.2, concreteMat, px, py, pz, wallColliders);
    addWall(pg, obstacles, -6.8, 0.2, 4.4, 0.45, 5.3, 5.2, concreteMat, px, py, pz, wallColliders);
    addWall(pg, obstacles, -6.8, 3.2, 0, 0.45, 2.3, 3.8, concreteMat, px, py, pz, wallColliders);

    const pLight = new THREE.PointLight(0x93c5fd, 2.8, 18, 1.5);
    pLight.position.set(0, 4.6, 0);
    const pSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.9, 4.2),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, emissive: 0x1d4ed8, emissiveIntensity: 0.9 }),
    );
    pSign.position.set(-7.1, 4.4, 0);
    pg.add(pLight, pSign);
    scene.add(pg);

    addLadderMesh(scene, ladders, 'lad_police', px - 7.25, py + 0.1, py + 5.8, pz + 4.8, -Math.PI / 2, 'Climb Precinct Roof Ladder');
    registerProp('prop_pol_ammo', 'ammo_locker', px + 5.2, py + 0.25, pz - 3.0, -Math.PI / 2, 'Open Police Armory Locker', 45000);
    registerProp('prop_pol_term', 'terminal', px + 5.0, py + 0.25, pz + 3.4, -Math.PI / 2, 'Access Precinct Dispatch Terminal', 40000);
  }

  // 5. Enterable Shopping Mall / Tower Block (-26, -34) with Fire Escape Balcony Ladder
  {
    const mx = -26;
    const mz = -34;
    const my = groundHeightAt(mx, mz);
    const mg = new THREE.Group();
    mg.position.set(mx, my, mz);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(14, 0.25, 14), concreteMat);
    floor.position.y = 0.12;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.35, 14.4), darkFrameMat);
    deck.position.y = 6.2;
    deck.castShadow = true;
    const upperTower = new THREE.Mesh(new THREE.BoxGeometry(9, 14, 9), concreteMat);
    upperTower.position.set(-1.5, 13.4, -1.5);
    upperTower.castShadow = true;
    const windows = new THREE.Mesh(new THREE.BoxGeometry(9.15, 9, 9.15), glassWinMat);
    windows.position.set(-1.5, 13.4, -1.5);
    mg.add(floor, deck, upperTower, windows);
    wallColliders.push(floor, deck, upperTower);

    platforms.push({ minX: mx - 7, maxX: mx + 7, minZ: mz - 7, maxZ: mz + 7, y: my + 0.25 });
    platforms.push({ minX: mx - 7.2, maxX: mx + 7.2, minZ: mz - 7.2, maxZ: mz + 7.2, y: my + 6.4 });

    addWall(mg, obstacles, -6.8, 0.2, 0, 0.45, 5.9, 14, concreteMat, mx, my, mz, wallColliders);
    addWall(mg, obstacles, 0, 0.2, -6.8, 14, 5.9, 0.45, concreteMat, mx, my, mz, wallColliders);
    addWall(mg, obstacles, 0, 0.2, 6.8, 14, 5.9, 0.45, concreteMat, mx, my, mz, wallColliders);
    addWall(mg, obstacles, 6.8, 0.2, -4.5, 0.45, 5.9, 5, glassWinMat, mx, my, mz, wallColliders);
    addWall(mg, obstacles, 6.8, 0.2, 4.5, 0.45, 5.9, 5, glassWinMat, mx, my, mz, wallColliders);
    scene.add(mg);

    addLadderMesh(scene, ladders, 'lad_mall', mx, my + 0.1, my + 6.4, mz + 7.25, 0, 'Climb Mall Fire Escape');
    registerProp('prop_mall_water', 'water_tap', mx - 4.8, my + 0.25, mz - 4.5, Math.PI / 4, 'Drink Mall Bottled Cooler', 10000);
  }

  // Remaining City Skyscrapers (tall landmarks)
  const tallTowers: Array<[number, number, number, number, number]> = [
    [28, -36, 15, 28, 14],
    [-42, -16, 12, 24, 16],
    [44, -18, 12, 20, 16],
    [24, -64, 14, 25, 14],
  ];
  for (const [bx, bz, w, h, d] of tallTowers) {
    const bGroup = new THREE.Group();
    const gy = groundHeightAt(bx, bz);
    bGroup.position.set(bx, gy, bz);

    const core = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), concreteMat);
    core.position.y = h / 2;
    core.castShadow = true;
    core.receiveShadow = true;
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.8, d + 0.6), darkFrameMat);
    parapet.position.y = h - 0.3;
    const windowBand = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, h * 0.55, d + 0.12), glassWinMat);
    windowBand.position.y = h * 0.52;
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.25, 5.5, 6), darkFrameMat);
    antenna.position.set(w * 0.22, h + 2.75, d * 0.22);

    bGroup.add(core, windowBand, parapet, antenna);
    scene.add(bGroup);
    wallColliders.push(core);
    obstacles.push({ minX: bx - w / 2 - 0.3, maxX: bx + w / 2 + 0.3, minZ: bz - d / 2 - 0.3, maxZ: bz + d / 2 + 0.3, maxY: gy + h });
  }

  // City tactical waist-high barricades (vaultable/step-up capable)
  const barrierMat = new THREE.MeshStandardMaterial({ color: 0x52575e, roughness: 0.9 });
  [
    [-6, -8],
    [6, -24],
    [-8, -36],
    [10, 4],
  ].forEach(([cx, cz]) => {
    const gy = groundHeightAt(cx, cz);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.05, 0.8), barrierMat);
    bar.position.set(cx, gy + 0.525, cz);
    bar.castShadow = true;
    bar.receiveShadow = true;
    scene.add(bar);
    wallColliders.push(bar);
    obstacles.push({ minX: cx - 1.9, maxX: cx + 1.9, minZ: cz - 0.45, maxZ: cz + 0.45, maxY: gy + 1.05 });
    platforms.push({ minX: cx - 1.9, maxX: cx + 1.9, minZ: cz - 0.45, maxZ: cz + 0.45, y: gy + 1.05 });
  });

  // 6. Dark Forest River, Swimming Water Zone & Walkable Wooden Bridge
  {
    const waterGeo = new THREE.PlaneGeometry(88, 22, 24, 8);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x0e7490,
      roughness: 0.14,
      metalness: 0.65,
      transparent: true,
      opacity: 0.78,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.set(-124, 0.12, -95);
    scene.add(waterMesh);
    waterMeshes.push(waterMesh);
    waterZones.push({ minX: -168, maxX: -80, minZ: -106, maxZ: -84, surfaceY: 0.12 });

    // Wooden Bridge crossing the river at x = -124
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.88 });
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.35, 25), woodMat);
    bridgeDeck.position.set(-124, 1.05, -95);
    bridgeDeck.castShadow = true;
    bridgeDeck.receiveShadow = true;
    scene.add(bridgeDeck);

    // Bridge ramps on north & south ends
    const rampS = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.3, 4.5), woodMat);
    rampS.position.set(-124, 0.55, -80.8);
    rampS.rotation.x = 0.24;
    const rampN = rampS.clone();
    rampN.position.z = -109.2;
    rampN.rotation.x = -0.24;
    scene.add(rampS, rampN);
    platforms.push({ minX: -127.3, maxX: -120.7, minZ: -111, maxZ: -79, y: 1.24 });

    // Forest Tents
    const tentMat = new THREE.MeshStandardMaterial({ color: 0x4d5e43, roughness: 0.88 });
    [
      [-141, -120],
      [-129, -132],
    ].forEach(([tx, tz]) => {
      const ty = groundHeightAt(tx, tz);
      const tent = new THREE.Mesh(new THREE.ConeGeometry(3.2, 2.6, 4), tentMat);
      tent.rotation.y = Math.PI / 4;
      tent.position.set(tx, ty + 1.3, tz);
      tent.castShadow = true;
      scene.add(tent);
    });
    registerProp('prop_forest_bed', 'bed', -129, groundHeightAt(-129, -132), -132, 0.6, 'Rest at Forest Survivor Tent', 15000, false);
  }

  // 7. Instanced Pine Trees in Dark Forest & Frozen Mountains
  const treeCount = 128;
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.35, 3.2, 6);
  trunkGeo.translate(0, 1.6, 0);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.92 }), treeCount);
  trunkInst.castShadow = true;

  const foliageGeo = new THREE.ConeGeometry(2.1, 6.2, 7);
  foliageGeo.translate(0, 5.2, 0);
  const foliageInst = new THREE.InstancedMesh(foliageGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), treeCount);
  foliageInst.castShadow = true;

  const dummy = new THREE.Object3D();
  const tintColor = new THREE.Color();
  for (let i = 0; i < treeCount; i++) {
    const inSnow = i >= 84;
    let tx = inSnow ? 72 + Math.random() * 125 : -65 - Math.random() * 130;
    let tz = -62 - Math.random() * 130;
    // Keep trees out of river channel & bridge
    if (!inSnow && tz > -109 && tz < -81) tz -= 32;

    const ty = groundHeightAt(tx, tz);
    const sc = 0.85 + Math.random() * 0.35;
    dummy.position.set(tx, ty, tz);
    dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    foliageInst.setMatrixAt(i, dummy.matrix);

    if (inSnow) {
      tintColor.setHex(0xbcd3df).offsetHSL(0, 0, (Math.random() - 0.5) * 0.08);
    } else {
      tintColor.setHex(0x214228).offsetHSL((Math.random() - 0.5) * 0.03, 0, (Math.random() - 0.5) * 0.08);
    }
    foliageInst.setColorAt(i, tintColor);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  foliageInst.instanceMatrix.needsUpdate = true;
  if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  foliageInst.computeBoundingSphere();
  scene.add(trunkInst, foliageInst);

  // 8. Enterable Frozen Mountains Radar Station (NE: 140, -130) + Climbable Roof
  {
    const rx = 140;
    const rz = -130;
    const ry = groundHeightAt(rx, rz);
    const rg = new THREE.Group();
    rg.position.set(rx, ry, rz);
    const metalWallMat = new THREE.MeshStandardMaterial({ map: textures.metalPanel, roughness: 0.45, metalness: 0.6 });

    const floor = new THREE.Mesh(new THREE.BoxGeometry(14, 0.25, 14), metalWallMat);
    floor.position.y = 0.12;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.35, 14.4), metalWallMat);
    roof.position.y = 4.9;
    roof.castShadow = true;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(3.8, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.2 }),
    );
    dome.position.y = 8.4;
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2 }),
    );
    beacon.position.y = 12.6;
    const rLight = new THREE.PointLight(0x38bdf8, 3.0, 18, 1.5);
    rLight.position.set(0, 4.0, 0);
    rg.add(floor, roof, dome, beacon, rLight);

    platforms.push({ minX: rx - 7, maxX: rx + 7, minZ: rz - 7, maxZ: rz + 7, y: ry + 0.25 });
    platforms.push({ minX: rx - 7.2, maxX: rx + 7.2, minZ: rz - 7.2, maxZ: rz + 7.2, y: ry + 5.1 });

    addWall(rg, obstacles, 6.8, 0.2, 0, 0.45, 4.7, 14, metalWallMat, rx, ry, rz, wallColliders);
    addWall(rg, obstacles, 0, 0.2, -6.8, 14, 4.7, 0.45, metalWallMat, rx, ry, rz, wallColliders);
    addWall(rg, obstacles, 0, 0.2, 6.8, 14, 4.7, 0.45, metalWallMat, rx, ry, rz, wallColliders);
    addWall(rg, obstacles, -6.8, 0.2, -4.5, 0.45, 4.7, 5, metalWallMat, rx, ry, rz, wallColliders);
    addWall(rg, obstacles, -6.8, 0.2, 4.5, 0.45, 4.7, 5, metalWallMat, rx, ry, rz, wallColliders);
    wallColliders.push(floor, roof);
    scene.add(rg);

    addLadderMesh(scene, ladders, 'lad_radar', rx, ry + 0.1, ry + 5.1, rz + 7.25, 0, 'Climb Radar Roof Ladder');
    registerProp('prop_radar_term', 'terminal', rx + 4.8, ry + 0.25, rz, -Math.PI / 2, 'Activate Thermal Radar Terminal', 35000);
  }

  // 9. Secret Laboratory 09 Complex (SW: -135, 135) with Enterable Bays & Console
  {
    const lx = -135;
    const lz = 135;
    const ly = groundHeightAt(lx, lz);
    const labGroup = new THREE.Group();
    labGroup.position.set(lx, ly, lz);
    const labWallMat = new THREE.MeshStandardMaterial({ map: textures.metalPanel, roughness: 0.4, metalness: 0.65 });

    const pad = new THREE.Mesh(new THREE.BoxGeometry(34, 0.35, 34), labWallMat);
    pad.position.y = 0.18;
    pad.receiveShadow = true;
    platforms.push({ minX: lx - 17, maxX: lx + 17, minZ: lz - 17, maxZ: lz + 17, y: ly + 0.36 });

    addWall(labGroup, obstacles, -13, 0.3, 0, 0.6, 6.5, 26, labWallMat, lx, ly, lz, wallColliders);
    addWall(labGroup, obstacles, 13, 0.3, 0, 0.6, 6.5, 26, labWallMat, lx, ly, lz, wallColliders);

    const containmentMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 1.6,
      transparent: true,
      opacity: 0.78,
    });
    for (let i = -1; i <= 1; i++) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 4.2, 12), containmentMat);
      pod.position.set(i * 6.5, 2.4, -12);
      labGroup.add(pod);
    }

    const labLight = new THREE.PointLight(0x22d3ee, 4.5, 34, 1.5);
    labLight.position.set(0, 6, 0);
    labGroup.add(pad, labLight);
    scene.add(labGroup);

    registerProp('prop_lab_term', 'terminal', lx, ly + 0.36, lz - 6, 0, 'Hack Black Veil Mainframe', 40000);
  }

  // 10. Desert Military Zone Enterable Bunker, Climbable Watchtower & Helipad (SE: 140, 130)
  {
    const dx = 140;
    const dz = 130;
    const dy = groundHeightAt(dx, dz);
    const milGroup = new THREE.Group();
    milGroup.position.set(dx, dy, dz);

    const runway = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 58),
      new THREE.MeshStandardMaterial({ map: textures.asphalt, roughness: 0.9 }),
    );
    runway.rotation.x = -Math.PI / 2;
    runway.position.set(-14, 0.08, 0);
    runway.receiveShadow = true;

    // Climbable Watchtower (local +10, -8)
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x73634a, roughness: 0.78, metalness: 0.25 });
    [
      [8.2, -9.8],
      [11.8, -9.8],
      [8.2, -6.2],
      [11.8, -6.2],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 8.6, 0.35), towerMat);
      post.position.set(px, 4.3, pz);
      post.castShadow = true;
      milGroup.add(post);
    });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.35, 5.6), towerMat);
    deck.position.set(10, 8.2, -8);
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.3, 6.2), darkFrameMat);
    cabRoof.position.set(10, 11.4, -8);
    milGroup.add(deck, cabRoof);
    platforms.push({ minX: dx + 7.2, maxX: dx + 12.8, minZ: dz - 10.8, maxZ: dz - 5.2, y: dy + 8.4 });
    addLadderMesh(scene, ladders, 'lad_desert_tower', dx + 10, dy + 0.1, dy + 8.4, dz - 5.05, 0, 'Climb Military Watchtower');

    // Enterable Command Bunker (local +8, +10)
    const bFloor = new THREE.Mesh(new THREE.BoxGeometry(11, 0.25, 8), concreteMat);
    bFloor.position.set(8, 0.12, 10);
    const bRoof = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.4, 8.4), towerMat);
    bRoof.position.set(8, 3.6, 10);
    bRoof.castShadow = true;
    milGroup.add(runway, bFloor, bRoof);
    platforms.push({ minX: dx + 2.5, maxX: dx + 13.5, minZ: dz + 6, maxZ: dz + 14, y: dy + 0.25 });
    platforms.push({ minX: dx + 2.3, maxX: dx + 13.7, minZ: dz + 5.8, maxZ: dz + 14.2, y: dy + 3.8 });

    addWall(milGroup, obstacles, 13.3, 0.2, 10, 0.4, 3.4, 8, towerMat, dx, dy, dz, wallColliders);
    addWall(milGroup, obstacles, 8, 0.2, 6.2, 11, 3.4, 0.4, towerMat, dx, dy, dz, wallColliders);
    addWall(milGroup, obstacles, 8, 0.2, 13.8, 11, 3.4, 0.4, towerMat, dx, dy, dz, wallColliders);
    addWall(milGroup, obstacles, 2.7, 0.2, 7.2, 0.4, 3.4, 2.4, towerMat, dx, dy, dz, wallColliders);
    addWall(milGroup, obstacles, 2.7, 0.2, 12.8, 0.4, 3.4, 2.4, towerMat, dx, dy, dz, wallColliders);
    wallColliders.push(bRoof, subwayCar, metroRoof);
    scene.add(milGroup);

    registerProp('prop_des_ammo', 'ammo_locker', dx + 11.8, dy + 0.25, dz + 8.0, -Math.PI / 2, 'Open Desert Armory Locker', 45000);
    registerProp('prop_des_bed', 'bed', dx + 11.2, dy + 0.25, dz + 12.2, -Math.PI / 2, 'Rest in Command Bunker', 15000);
    registerProp('prop_des_fuel', 'fuel_pump', dx - 4, dy, dz - 8, Math.PI / 2, 'Refuel & Grab Jerrycan Fuel', 20000);

    // Desert Extraction Helipad
    const hx = 126;
    const hz = 136;
    const hy = groundHeightAt(hx, hz);
    const helipad = new THREE.Mesh(
      new THREE.CylinderGeometry(7.5, 7.8, 0.25, 16),
      new THREE.MeshStandardMaterial({ map: textures.concrete, roughness: 0.85 }),
    );
    helipad.position.set(hx, hy + 0.12, hz);
    scene.add(helipad);
    registerProp('prop_heli_extract', 'helicopter', hx, hy + 0.25, hz, 0, 'Board Extraction Chopper (Airlift)', 2000, false);
  }

  // 11. Shootable Explosive Red Fuel Barrels near Combat Zones
  [
    { id: 'brl_city_1', x: -8, z: -12 },
    { id: 'brl_city_2', x: 11, z: -26 },
    { id: 'brl_city_3', x: 12, z: -45 },
    { id: 'brl_forest_1', x: -123, z: -113 },
    { id: 'brl_frozen_1', x: 130, z: -120 },
    { id: 'brl_desert_1', x: 135, z: 120 },
    { id: 'brl_lab_1', x: -138, z: 142 },
  ].forEach((b) => {
    const by = groundHeightAt(b.x, b.z);
    const mesh = createBarrelMesh();
    mesh.position.set(b.x, by, b.z);
    scene.add(mesh);
    barrels.push({ id: b.id, x: b.x, y: by, z: b.z, mesh, exploded: false });
  });

  // 12. Instanced Rocks scattered across outer regions
  const rockCount = 70;
  const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
  const rockInst = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0x5c6066, roughness: 0.92 }), rockCount);
  rockInst.castShadow = true;
  for (let i = 0; i < rockCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 68 + Math.random() * 145;
    const rx = Math.cos(angle) * dist;
    const rz = Math.sin(angle) * dist;
    const ry = groundHeightAt(rx, rz);
    const s = 0.7 + Math.random() * 1.8;
    dummy.position.set(rx, ry + s * 0.35, rz);
    dummy.rotation.set(Math.random(), Math.random(), Math.random());
    dummy.scale.set(s * 1.2, s * 0.8, s);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  scene.add(rockInst);

  // 13. Weather Particles
  const particleCount = isSoftwareGl ? 350 : 900;
  const pPositions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    pPositions[i * 3] = (Math.random() - 0.5) * 80;
    pPositions[i * 3 + 1] = Math.random() * 26;
    pPositions[i * 3 + 2] = (Math.random() - 0.5) * 80;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
  const weatherParticles = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({ color: 0xcbd5e1, size: 0.16, transparent: true, opacity: 0.6 }),
  );
  weatherParticles.visible = false;
  weatherParticles.frustumCulled = false;
  scene.add(weatherParticles);

  return {
    obstacles,
    platforms,
    ladders,
    waterZones,
    waterMeshes,
    props,
    barrels,
    campfires,
    weatherParticles,
    wallColliders,
  };
}
