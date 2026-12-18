import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type RegionId = 'dead_city' | 'dark_forest' | 'frozen_mountains' | 'secret_lab' | 'desert_zone';

interface ServerEnemy {
  id: string;
  type: 'infected' | 'stalker' | 'brute' | 'raider' | 'veil_trooper' | 'behemoth';
  region: RegionId;
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeZ: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  state: 'patrol' | 'alert' | 'chase' | 'attack' | 'dead';
  respawnAt: number;
  lastAttackAt: number;
  isBoss?: boolean;
}

interface ServerVehicle {
  id: string;
  type: 'jeep' | 'motorcycle' | 'armored';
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

interface ServerPlayer {
  id: string;
  name: string;
  ws: WebSocket;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  stance: string;
  weaponId: string;
  vehicleId: string | null;
  hp: number;
  maxHp: number;
  customization: Record<string, unknown>;
  lastShotAt: number;
  lastSeenAt: number;
}

interface GameSession {
  id: string;
  name: string;
  code: string;
  isPublic: boolean;
  region: RegionId;
  hostName: string;
  maxPlayers: number;
  missionTitle: string;
  squadKills: number;
  squadGoal: number;
  bossDefeated: boolean;
  players: Map<string, ServerPlayer>;
  enemies: ServerEnemy[];
  vehicles: ServerVehicle[];
  lootedCrates: Set<string>;
  createdAt: number;
}

const WEAPON_DAMAGE: Record<string, { damage: number; headshotMult: number; minIntervalMs: number }> = {
  m9_pistol: { damage: 24, headshotMult: 2.0, minIntervalMs: 140 },
  m4a1_rifle: { damage: 30, headshotMult: 1.9, minIntervalMs: 75 },
  m870_shotgun: { damage: 72, headshotMult: 1.5, minIntervalMs: 550 },
  m24_sniper: { damage: 98, headshotMult: 2.5, minIntervalMs: 850 },
  vector_smg: { damage: 22, headshotMult: 1.75, minIntervalMs: 55 },
  combat_knife: { damage: 45, headshotMult: 1.5, minIntervalMs: 320 },
  veil_plasma: { damage: 48, headshotMult: 2.1, minIntervalMs: 110 },
};

const REGION_SPAWNS: Record<RegionId, { x: number; z: number }> = {
  dead_city: { x: 0, z: 18 },
  dark_forest: { x: -135, z: -120 },
  frozen_mountains: { x: 140, z: -130 },
  secret_lab: { x: -135, z: 135 },
  desert_zone: { x: 145, z: 130 },
};

function createSessionEnemies(): ServerEnemy[] {
  const list: ServerEnemy[] = [];
  const specs: Array<{
    type: ServerEnemy['type'];
    region: RegionId;
    x: number;
    z: number;
    hp: number;
    speed: number;
    damage: number;
    isBoss?: boolean;
  }> = [
    // Dead City
    { type: 'infected', region: 'dead_city', x: -18, z: -12, hp: 90, speed: 4.2, damage: 10 },
    { type: 'infected', region: 'dead_city', x: 22, z: -24, hp: 90, speed: 4.3, damage: 10 },
    { type: 'stalker', region: 'dead_city', x: -28, z: -38, hp: 75, speed: 6.8, damage: 12 },
    { type: 'brute', region: 'dead_city', x: 15, z: -48, hp: 220, speed: 3.3, damage: 20 },
    { type: 'raider', region: 'dead_city', x: 38, z: 8, hp: 110, speed: 4.8, damage: 14 },
    // Dark Forest
    { type: 'stalker', region: 'dark_forest', x: -120, z: -105, hp: 80, speed: 7.0, damage: 12 },
    { type: 'infected', region: 'dark_forest', x: -150, z: -130, hp: 100, speed: 4.5, damage: 11 },
    { type: 'raider', region: 'dark_forest', x: -115, z: -148, hp: 120, speed: 4.9, damage: 14 },
    // Frozen Mountains
    { type: 'veil_trooper', region: 'frozen_mountains', x: 128, z: -118, hp: 140, speed: 4.7, damage: 15 },
    { type: 'brute', region: 'frozen_mountains', x: 155, z: -142, hp: 240, speed: 3.4, damage: 22 },
    // Secret Lab
    { type: 'veil_trooper', region: 'secret_lab', x: -122, z: 120, hp: 150, speed: 4.8, damage: 16 },
    { type: 'behemoth', region: 'secret_lab', x: -145, z: 148, hp: 950, speed: 3.8, damage: 28, isBoss: true },
    // Desert Zone
    { type: 'raider', region: 'desert_zone', x: 132, z: 118, hp: 125, speed: 5.0, damage: 15 },
    { type: 'veil_trooper', region: 'desert_zone', x: 158, z: 142, hp: 150, speed: 4.8, damage: 16 },
  ];

  specs.forEach((s, idx) => {
    list.push({
      id: `srv_enemy_${idx}`,
      type: s.type,
      region: s.region,
      x: s.x,
      y: 0,
      z: s.z,
      homeX: s.x,
      homeZ: s.z,
      yaw: 0,
      hp: s.hp,
      maxHp: s.hp,
      speed: s.speed,
      damage: s.damage,
      state: 'patrol',
      respawnAt: 0,
      lastAttackAt: 0,
      isBoss: s.isBoss,
    });
  });
  return list;
}

function createSessionVehicles(): ServerVehicle[] {
  return [
    {
      id: 'veh_jeep_1',
      type: 'jeep',
      name: 'Nomad Tactical 4x4',
      x: 12,
      y: 0,
      z: 22,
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
      x: -14,
      y: 0,
      z: 10,
      yaw: -0.6,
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
      yaw: 1.1,
      speed: 0,
      fuel: 100,
      maxFuel: 100,
      health: 950,
      maxHealth: 950,
      driverId: null,
      paintColor: '#a18862',
    },
  ];
}

const sessions = new Map<string, GameSession>();

function generateCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function createGameSession(params: {
  name: string;
  isPublic: boolean;
  region: RegionId;
  hostName: string;
  maxPlayers?: number;
}): GameSession {
  const id = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const session: GameSession = {
    id,
    name: params.name.slice(0, 40) || 'Dead City Co-Op',
    code: generateCode(),
    isPublic: params.isPublic,
    region: params.region || 'dead_city',
    hostName: params.hostName.slice(0, 24) || 'Operative',
    maxPlayers: Math.min(4, Math.max(2, params.maxPlayers ?? 4)),
    missionTitle: 'Co-Op Operation: Purge Sector & Neutralize Behemoth',
    squadKills: 0,
    squadGoal: 12,
    bossDefeated: false,
    players: new Map(),
    enemies: createSessionEnemies(),
    vehicles: createSessionVehicles(),
    lootedCrates: new Set(),
    createdAt: Date.now(),
  };
  sessions.set(id, session);
  return session;
}

// Seed one default public co-op room so players can jump right in or invite friends
const defaultRoom = createGameSession({
  name: 'Sector Zero Co-Op',
  isPublic: true,
  region: 'dead_city',
  hostName: 'Vanguard Server',
  maxPlayers: 4,
});
defaultRoom.code = 'SHADOW';

function broadcastToSession(session: GameSession, payload: unknown, excludePlayerId?: string) {
  const raw = JSON.stringify(payload);
  for (const [pid, player] of session.players.entries()) {
    if (excludePlayerId && pid === excludePlayerId) continue;
    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(raw);
    }
  }
}

function serializePlayers(session: GameSession) {
  return Array.from(session.players.values()).map((p) => ({
    id: p.id,
    name: p.name,
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: p.yaw,
    pitch: p.pitch,
    stance: p.stance,
    weaponId: p.weaponId,
    vehicleId: p.vehicleId,
    hp: p.hp,
    maxHp: p.maxHp,
    customization: p.customization,
  }));
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, sessions: sessions.size });
  });

  app.get('/api/sessions', (_req, res) => {
    const list = Array.from(sessions.values())
      .filter((s) => s.isPublic)
      .map((s) => ({
        id: s.id,
        name: s.name,
        code: s.code,
        isPublic: s.isPublic,
        region: s.region,
        hostName: s.hostName,
        playerCount: s.players.size,
        maxPlayers: s.maxPlayers,
        missionTitle: s.missionTitle,
      }));
    res.json({ sessions: list });
  });

  app.post('/api/sessions', (req, res) => {
    const body = req.body || {};
    const validRegions: RegionId[] = [
      'dead_city',
      'dark_forest',
      'frozen_mountains',
      'secret_lab',
      'desert_zone',
    ];
    const region: RegionId = validRegions.includes(body.region) ? body.region : 'dead_city';
    const session = createGameSession({
      name: String(body.name || 'Squad Operation'),
      isPublic: body.isPublic !== false,
      region,
      hostName: String(body.hostName || 'Operative'),
      maxPlayers: Number(body.maxPlayers || 4),
    });
    res.status(201).json({
      session: {
        id: session.id,
        name: session.name,
        code: session.code,
        isPublic: session.isPublic,
        region: session.region,
        hostName: session.hostName,
        playerCount: session.players.size,
        maxPlayers: session.maxPlayers,
        missionTitle: session.missionTitle,
      },
    });
  });

  app.get('/api/sessions/code/:code', (req, res) => {
    const code = String(req.params.code || '').toUpperCase().trim();
    const found = Array.from(sessions.values()).find((s) => s.code === code);
    if (!found) {
      res.status(404).json({ error: 'Session code not found' });
      return;
    }
    res.json({
      session: {
        id: found.id,
        name: found.name,
        code: found.code,
        isPublic: found.isPublic,
        region: found.region,
        hostName: found.hostName,
        playerCount: found.players.size,
        maxPlayers: found.maxPlayers,
        missionTitle: found.missionTitle,
      },
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let activeSessionId: string | null = null;
    let activePlayerId: string | null = null;

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawData.toString());
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'join') {
        const sessionId = String(msg.sessionId || '');
        const code = String(msg.code || '').toUpperCase().trim();
        let session = sessions.get(sessionId);
        if (!session && code) {
          session = Array.from(sessions.values()).find((s) => s.code === code);
        }
        if (!session) {
          ws.send(JSON.stringify({ type: 'error', message: 'Session not found' }));
          return;
        }
        if (session.players.size >= session.maxPlayers && !session.players.has(String(msg.playerId))) {
          ws.send(JSON.stringify({ type: 'error', message: 'Session is full' }));
          return;
        }

        const pid = String(msg.playerId || `op_${Math.random().toString(36).slice(2, 8)}`);
        const spawn = REGION_SPAWNS[session.region] || REGION_SPAWNS.dead_city;
        const player: ServerPlayer = {
          id: pid,
          name: String(msg.playerName || 'Operative').slice(0, 20),
          ws,
          x: spawn.x + (Math.random() - 0.5) * 6,
          y: 0,
          z: spawn.z + (Math.random() - 0.5) * 6,
          yaw: 0,
          pitch: 0,
          stance: 'stand',
          weaponId: String(msg.weaponId || 'm4a1_rifle'),
          vehicleId: null,
          hp: 100,
          maxHp: 100,
          customization: (msg.customization as Record<string, unknown>) || {},
          lastShotAt: 0,
          lastSeenAt: Date.now(),
        };

        activeSessionId = session.id;
        activePlayerId = pid;
        session.players.set(pid, player);

        ws.send(
          JSON.stringify({
            type: 'init',
            playerId: pid,
            session: {
              id: session.id,
              name: session.name,
              code: session.code,
              region: session.region,
              squadKills: session.squadKills,
              squadGoal: session.squadGoal,
              bossDefeated: session.bossDefeated,
            },
            players: serializePlayers(session),
            enemies: session.enemies,
            vehicles: session.vehicles,
            lootedCrates: Array.from(session.lootedCrates),
          }),
        );

        broadcastToSession(
          session,
          {
            type: 'player:joined',
            player: {
              id: player.id,
              name: player.name,
              x: player.x,
              y: player.y,
              z: player.z,
              yaw: player.yaw,
              pitch: player.pitch,
              stance: player.stance,
              weaponId: player.weaponId,
              vehicleId: player.vehicleId,
              hp: player.hp,
              maxHp: player.maxHp,
              customization: player.customization,
            },
          },
          pid,
        );
        return;
      }

      if (!activeSessionId || !activePlayerId) return;
      const session = sessions.get(activeSessionId);
      if (!session) return;
      const player = session.players.get(activePlayerId);
      if (!player) return;
      player.lastSeenAt = Date.now();

      if (type === 'player:state') {
        const x = Number(msg.x);
        const y = Number(msg.y);
        const z = Number(msg.z);
        if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
          // Basic anti-teleport clamp per tick or map bounds
          player.x = Math.max(-260, Math.min(260, x));
          player.y = Math.max(-10, Math.min(80, y));
          player.z = Math.max(-260, Math.min(260, z));
        }
        player.yaw = Number(msg.yaw) || 0;
        player.pitch = Number(msg.pitch) || 0;
        player.stance = String(msg.stance || 'stand');
        player.weaponId = String(msg.weaponId || player.weaponId);
        if (typeof msg.hp === 'number') {
          player.hp = Math.max(0, Math.min(player.maxHp, msg.hp));
        }
        return;
      }

      if (type === 'combat:hit') {
        const enemyId = String(msg.enemyId || '');
        const weaponId = String(msg.weaponId || player.weaponId);
        const headshot = Boolean(msg.headshot);
        const weaponSpec = WEAPON_DAMAGE[weaponId] || WEAPON_DAMAGE.m4a1_rifle;
        const now = Date.now();
        if (now - player.lastShotAt < weaponSpec.minIntervalMs * 0.7) {
          return; // Rate-limit suspicious rapid fire
        }
        player.lastShotAt = now;

        const enemy = session.enemies.find((e) => e.id === enemyId);
        if (!enemy || enemy.state === 'dead') return;

        const dmg = Math.round(weaponSpec.damage * (headshot ? weaponSpec.headshotMult : 1));
        enemy.hp = Math.max(0, enemy.hp - dmg);
        enemy.state = enemy.hp <= 0 ? 'dead' : 'chase';

        if (enemy.hp <= 0) {
          enemy.respawnAt = now + (enemy.isBoss ? 45000 : 18000);
          session.squadKills += 1;
          if (enemy.isBoss) session.bossDefeated = true;

          const xpReward = enemy.isBoss ? 400 : enemy.type === 'brute' ? 85 : 40;
          const salvageReward = enemy.isBoss ? 250 : enemy.type === 'brute' ? 45 : 20;

          player.ws.send(
            JSON.stringify({
              type: 'reward:granted',
              xp: xpReward,
              salvage: salvageReward,
              headshot,
              killedType: enemy.type,
            }),
          );

          broadcastToSession(session, {
            type: 'mission:updated',
            squadKills: session.squadKills,
            squadGoal: session.squadGoal,
            bossDefeated: session.bossDefeated,
          });
        }

        broadcastToSession(session, {
          type: 'enemy:damaged',
          enemyId: enemy.id,
          hp: enemy.hp,
          state: enemy.state,
          attackerId: player.id,
          headshot,
        });
        return;
      }

      if (type === 'vehicle:enter') {
        const vehicleId = String(msg.vehicleId || '');
        const veh = session.vehicles.find((v) => v.id === vehicleId);
        if (!veh) return;
        if (veh.driverId && veh.driverId !== player.id) return; // Occupied
        veh.driverId = player.id;
        player.vehicleId = veh.id;
        broadcastToSession(session, {
          type: 'vehicle:updated',
          vehicle: veh,
        });
        return;
      }

      if (type === 'vehicle:exit') {
        const veh = session.vehicles.find((v) => v.driverId === player.id);
        if (veh) {
          veh.driverId = null;
          veh.speed = 0;
          broadcastToSession(session, {
            type: 'vehicle:updated',
            vehicle: veh,
          });
        }
        player.vehicleId = null;
        return;
      }

      if (type === 'vehicle:state') {
        const veh = session.vehicles.find((v) => v.id === String(msg.vehicleId) && v.driverId === player.id);
        if (!veh) return;
        veh.x = Number(msg.x) || veh.x;
        veh.y = Number(msg.y) || veh.y;
        veh.z = Number(msg.z) || veh.z;
        veh.yaw = Number(msg.yaw) || veh.yaw;
        veh.speed = Number(msg.speed) || 0;
        veh.fuel = Math.max(0, Math.min(veh.maxFuel, Number(msg.fuel ?? veh.fuel)));
        return;
      }

      if (type === 'vehicle:repair') {
        const veh = session.vehicles.find((v) => v.id === String(msg.vehicleId));
        if (!veh) return;
        veh.health = veh.maxHealth;
        veh.fuel = veh.maxFuel;
        broadcastToSession(session, {
          type: 'vehicle:updated',
          vehicle: veh,
        });
        return;
      }

      if (type === 'loot:pickup') {
        const crateId = String(msg.crateId || '');
        if (!crateId || session.lootedCrates.has(crateId)) return;
        session.lootedCrates.add(crateId);
        broadcastToSession(session, {
          type: 'loot:claimed',
          crateId,
          playerId: player.id,
        });
        return;
      }

      if (type === 'chat:message') {
        const text = String(msg.text || '').trim().slice(0, 160);
        if (!text) return;
        broadcastToSession(session, {
          type: 'chat:message',
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          sender: player.name,
          text,
          timestamp: Date.now(),
        });
      }
    });

    ws.on('close', () => {
      if (!activeSessionId || !activePlayerId) return;
      const session = sessions.get(activeSessionId);
      if (!session) return;
      const veh = session.vehicles.find((v) => v.driverId === activePlayerId);
      if (veh) {
        veh.driverId = null;
        veh.speed = 0;
        broadcastToSession(session, { type: 'vehicle:updated', vehicle: veh });
      }
      session.players.delete(activePlayerId);
      broadcastToSession(session, { type: 'player:left', playerId: activePlayerId });
    });
  });

  // Authoritative server simulation tick (10 Hz)
  setInterval(() => {
    const now = Date.now();
    for (const session of sessions.values()) {
      if (session.players.size === 0) continue;

      const alivePlayers = Array.from(session.players.values()).filter((p) => p.hp > 0);
      for (const enemy of session.enemies) {
        if (enemy.state === 'dead') {
          if (enemy.respawnAt > 0 && now >= enemy.respawnAt) {
            enemy.hp = enemy.maxHp;
            enemy.x = enemy.homeX;
            enemy.z = enemy.homeZ;
            enemy.state = 'patrol';
            enemy.respawnAt = 0;
          }
          continue;
        }

        let nearest: ServerPlayer | null = null;
        let minDist = Infinity;
        for (const p of alivePlayers) {
          const dx = p.x - enemy.x;
          const dz = p.z - enemy.z;
          const d = Math.hypot(dx, dz);
          if (d < minDist) {
            minDist = d;
            nearest = p;
          }
        }

        if (nearest && minDist < 42) {
          const dx = nearest.x - enemy.x;
          const dz = nearest.z - enemy.z;
          enemy.yaw = Math.atan2(dx, dz);
          if (minDist > 2.3) {
            enemy.state = 'chase';
            const step = enemy.speed * 0.1;
            enemy.x += (dx / minDist) * step;
            enemy.z += (dz / minDist) * step;
          } else {
            enemy.state = 'attack';
            if (now - enemy.lastAttackAt > 1200) {
              enemy.lastAttackAt = now;
              nearest.ws.send(
                JSON.stringify({
                  type: 'player:hit',
                  damage: enemy.damage,
                  attackerId: enemy.id,
                }),
              );
            }
          }
        } else {
          enemy.state = 'patrol';
          const angle = now * 0.0004 + enemy.homeX;
          const tx = enemy.homeX + Math.cos(angle) * 5;
          const tz = enemy.homeZ + Math.sin(angle) * 5;
          const dx = tx - enemy.x;
          const dz = tz - enemy.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.2) {
            enemy.yaw = Math.atan2(dx, dz);
            enemy.x += (dx / d) * 0.18;
            enemy.z += (dz / d) * 0.18;
          }
        }
      }

      broadcastToSession(session, {
        type: 'world:snapshot',
        players: serializePlayers(session),
        enemies: session.enemies.map((e) => ({
          id: e.id,
          x: e.x,
          z: e.z,
          yaw: e.yaw,
          hp: e.hp,
          state: e.state,
        })),
        vehicles: session.vehicles,
      });
    }
  }, 100);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Shadow Reborn server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
