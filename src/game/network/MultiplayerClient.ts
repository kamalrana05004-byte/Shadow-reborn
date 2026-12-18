import {
  CharacterCustomization,
  ChatMessage,
  EnemySnapshot,
  RemotePlayerState,
  VehicleState,
} from '../types';

export interface ServerWorldCallbacks {
  onConnected: (playerId: string, sessionInfo: { id: string; name: string; code: string; squadKills: number; squadGoal: number; bossDefeated: boolean }) => void;
  onWorldSnapshot: (players: RemotePlayerState[], enemies: Partial<EnemySnapshot>[], vehicles: VehicleState[]) => void;
  onInitialSync: (players: RemotePlayerState[], enemies: EnemySnapshot[], vehicles: VehicleState[], lootedCrates: string[]) => void;
  onPlayerJoined: (player: RemotePlayerState) => void;
  onPlayerLeft: (playerId: string) => void;
  onEnemyDamaged: (enemyId: string, hp: number, state: EnemySnapshot['state'], headshot: boolean) => void;
  onVehicleUpdated: (vehicle: VehicleState) => void;
  onLootClaimed: (crateId: string) => void;
  onPlayerHit: (damage: number) => void;
  onRewardGranted: (xp: number, salvage: number, headshot: boolean, killedType: string) => void;
  onMissionUpdated: (squadKills: number, squadGoal: number, bossDefeated: boolean) => void;
  onChatMessage: (msg: ChatMessage) => void;
  onStatusChange: (status: 'disconnected' | 'connecting' | 'connected' | 'reconnecting') => void;
  onError: (msg: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: ServerWorldCallbacks;
  private reconnectTimer: number | null = null;
  private joinPayload: Record<string, unknown> | null = null;
  private intentionalClose = false;
  public playerId = `op_${Math.random().toString(36).slice(2, 9)}`;

  constructor(callbacks: ServerWorldCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(params: {
    sessionId?: string;
    code?: string;
    playerName: string;
    weaponId: string;
    customization: CharacterCustomization;
  }) {
    this.intentionalClose = false;
    this.joinPayload = {
      type: 'join',
      playerId: this.playerId,
      sessionId: params.sessionId,
      code: params.code,
      playerName: params.playerName,
      weaponId: params.weaponId,
      customization: params.customization,
    };
    this.openSocket();
  }

  private openSocket() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.callbacks.onStatusChange(this.reconnectTimer ? 'reconnecting' : 'connecting');
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      if (this.reconnectTimer) {
        window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      if (this.joinPayload) {
        ws.send(JSON.stringify(this.joinPayload));
      }
    };

    ws.onmessage = (ev) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      switch (msg.type) {
        case 'init':
          this.callbacks.onStatusChange('connected');
          this.callbacks.onConnected(
            String(msg.playerId),
            msg.session as { id: string; name: string; code: string; squadKills: number; squadGoal: number; bossDefeated: boolean },
          );
          this.callbacks.onInitialSync(
            (msg.players as RemotePlayerState[]) || [],
            (msg.enemies as EnemySnapshot[]) || [],
            (msg.vehicles as VehicleState[]) || [],
            (msg.lootedCrates as string[]) || [],
          );
          break;
        case 'world:snapshot':
          this.callbacks.onWorldSnapshot(
            (msg.players as RemotePlayerState[]) || [],
            (msg.enemies as Partial<EnemySnapshot>[]) || [],
            (msg.vehicles as VehicleState[]) || [],
          );
          break;
        case 'player:joined':
          if (msg.player) this.callbacks.onPlayerJoined(msg.player as RemotePlayerState);
          break;
        case 'player:left':
          this.callbacks.onPlayerLeft(String(msg.playerId));
          break;
        case 'enemy:damaged':
          this.callbacks.onEnemyDamaged(
            String(msg.enemyId),
            Number(msg.hp),
            msg.state as EnemySnapshot['state'],
            Boolean(msg.headshot),
          );
          break;
        case 'vehicle:updated':
          if (msg.vehicle) this.callbacks.onVehicleUpdated(msg.vehicle as VehicleState);
          break;
        case 'loot:claimed':
          this.callbacks.onLootClaimed(String(msg.crateId));
          break;
        case 'player:hit':
          this.callbacks.onPlayerHit(Number(msg.damage) || 0);
          break;
        case 'reward:granted':
          this.callbacks.onRewardGranted(
            Number(msg.xp) || 0,
            Number(msg.salvage) || 0,
            Boolean(msg.headshot),
            String(msg.killedType || ''),
          );
          break;
        case 'mission:updated':
          this.callbacks.onMissionUpdated(
            Number(msg.squadKills) || 0,
            Number(msg.squadGoal) || 12,
            Boolean(msg.bossDefeated),
          );
          break;
        case 'chat:message':
          this.callbacks.onChatMessage(msg as unknown as ChatMessage);
          break;
        case 'error':
          this.callbacks.onError(String(msg.message || 'Multiplayer error'));
          break;
      }
    };

    ws.onclose = () => {
      if (this.intentionalClose) {
        this.callbacks.onStatusChange('disconnected');
        return;
      }
      this.callbacks.onStatusChange('reconnecting');
      this.reconnectTimer = window.setTimeout(() => {
        this.openSocket();
      }, 2000);
    };
  }

  public send(payload: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public disconnect() {
    this.intentionalClose = true;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.callbacks.onStatusChange('disconnected');
  }
}
