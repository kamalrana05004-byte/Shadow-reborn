import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { MainMenu } from './components/MainMenu';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { PauseInventoryModal, PauseTab } from './components/PauseInventoryModal';
import {
  BaseBuildModal,
  BossEndingModal,
  IntelLogModal,
  NpcDialogueModal,
} from './components/StoryModals';
import { TouchControls } from './components/TouchControls';
import { createInitialSaveState, WEAPONS } from './game/data/gameData';
import { GameEngine } from './game/engine/GameEngine';
import { MultiplayerClient } from './game/network/MultiplayerClient';
import { SaveManager } from './game/save/SaveManager';
import {
  ChatMessage,
  GraphicsSettings,
  HudSnapshot,
  IntelDocument,
  NpcSurvivor,
  RegionId,
  RemotePlayerState,
  SaveSlotData,
  StructureType,
  WeatherType,
} from './game/types';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const mpClientRef = useRef<MultiplayerClient | null>(null);

  const [settings, setSettings] = useState<GraphicsSettings>(() => SaveManager.loadSettings());
  const [latestSave, setLatestSave] = useState<SaveSlotData | null>(() => SaveManager.getLatestSave());
  const [gameState, setGameState] = useState<SaveSlotData>(
    () => SaveManager.getLatestSave() || createInitialSaveState('slot_1'),
  );

  const [screen, setScreen] = useState<'menu' | 'playing'>('menu');
  const [pauseTab, setPauseTab] = useState<PauseTab | null>(null);
  const [mpLobbyOpen, setMpLobbyOpen] = useState(false);
  const [activeNpc, setActiveNpc] = useState<NpcSurvivor | null>(null);
  const [activeIntel, setActiveIntel] = useState<IntelDocument | null>(null);
  const [buildModalOpen, setBuildModalOpen] = useState(false);
  const [endingModalOpen, setEndingModalOpen] = useState(false);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [toasts, setToasts] = useState<{ id: number; text: string; tone: string }[]>([]);
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  // Multiplayer UI state
  const [mpStatus, setMpStatus] = useState<'disconnected' | 'connecting' | 'connected' | 'reconnecting'>(
    'disconnected',
  );
  const [sessionCode, setSessionCode] = useState<string | null>(null);
  const [remotePlayers, setRemotePlayers] = useState<RemotePlayerState[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const pushToast = useCallback((text: string, tone: 'info' | 'reward' | 'warning' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  // Detect touch hardware
  useEffect(() => {
    const touchCapable = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    setIsTouchDevice(touchCapable);
  }, []);

  // Mount Three.js engine once
  useEffect(() => {
    if (!canvasMountRef.current) return;
    const initial = SaveManager.getLatestSave() || createInitialSaveState('slot_1');
    const initialSettings = SaveManager.loadSettings();

    const engine = new GameEngine(canvasMountRef.current, initial, initialSettings, {
      onHudUpdate: (snap) => setHud(snap),
      onSaveStateChange: (next) => {
        setGameState(next);
      },
      onNotification: (text, tone) => pushToast(text, tone),
      onPlayerDeath: () => pushToast('Operative downed. Respawned at Dead City Safe Zone.', 'warning'),
      onOpenNpcDialogue: (npc) => setActiveNpc(npc),
      onOpenIntelLog: (doc) => setActiveIntel(doc),
      onBossVictoryChoice: () => setEndingModalOpen(true),
      onOpenBuildMenu: () => setBuildModalOpen(true),
      onOpenMapModal: () => setPauseTab('map'),
    });
    engineRef.current = engine;

    return () => {
      mpClientRef.current?.disconnect();
      engine.dispose();
      engineRef.current = null;
    };
  }, [pushToast]);

  // Global keyboard shortcuts for Inventory / Map / Pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return;

      if (screen !== 'playing') {
        if (e.code === 'Escape') {
          if (pauseTab) setPauseTab(null);
          else if (mpLobbyOpen) setMpLobbyOpen(false);
        }
        return;
      }

      if (e.code === 'Tab') {
        e.preventDefault();
        setActiveNpc(null);
        setActiveIntel(null);
        setBuildModalOpen(false);
        setPauseTab((prev) => {
          const next = prev ? null : 'inventory';
          engineRef.current?.setPaused(Boolean(next));
          return next;
        });
      } else if (e.code === 'KeyM') {
        setActiveNpc(null);
        setActiveIntel(null);
        setBuildModalOpen(false);
        setPauseTab((prev) => {
          const next = prev === 'map' ? null : 'map';
          engineRef.current?.setPaused(Boolean(next));
          return next;
        });
      } else if (e.code === 'Escape') {
        if (pauseTab || activeNpc || activeIntel || buildModalOpen) {
          setPauseTab(null);
          setActiveNpc(null);
          setActiveIntel(null);
          setBuildModalOpen(false);
          engineRef.current?.setPaused(false);
        } else if (!endingModalOpen && !mpLobbyOpen) {
          setPauseTab('inventory');
          engineRef.current?.setPaused(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, pauseTab, activeNpc, activeIntel, buildModalOpen, endingModalOpen, mpLobbyOpen]);

  // Periodic autosave every 25s during Single Player
  useEffect(() => {
    if (screen !== 'playing' || mpStatus !== 'disconnected') return;
    const timer = window.setInterval(() => {
      if (!engineRef.current) return;
      const snap = engineRef.current.exportSaveState();
      SaveManager.saveSlot('autosave', snap);
      setLatestSave(snap);
    }, 25000);
    return () => window.clearInterval(timer);
  }, [screen, mpStatus]);

  const handleContinue = () => {
    const stored = SaveManager.getLatestSave();
    const save = stored ? structuredClone(stored) : structuredClone(gameState);
    // Preserve any character / arsenal tweaks made on the Main Menu right before deploying
    save.customization = structuredClone(gameState.customization);
    save.profile.name = gameState.profile.name;
    save.weaponAttachments = structuredClone(gameState.weaponAttachments);
    save.equippedWeapons = [...gameState.equippedWeapons];
    save.activeWeaponIndex = gameState.activeWeaponIndex;

    setGameState(save);
    setScreen('playing');
    setPauseTab(null);
    setActiveNpc(null);
    setActiveIntel(null);
    setBuildModalOpen(false);
    setEndingModalOpen(false);
    engineRef.current?.startPlay(save, null);
  };

  const handleNewGame = () => {
    const fresh = createInitialSaveState('slot_1', gameState.customization, gameState.profile.name);
    fresh.weaponAttachments = structuredClone(gameState.weaponAttachments);
    SaveManager.saveSlot('slot_1', fresh);
    setLatestSave(fresh);
    setGameState(fresh);
    setScreen('playing');
    setPauseTab(null);
    setActiveNpc(null);
    setActiveIntel(null);
    setBuildModalOpen(false);
    setEndingModalOpen(false);
    engineRef.current?.startPlay(fresh, null);
  };

  const handleJoinMultiplayer = (params: { sessionId?: string; code?: string }) => {
    mpClientRef.current?.disconnect();
    setChatMessages([]);
    setRemotePlayers([]);

    const mp = new MultiplayerClient({
      onConnected: (_pid, sessionInfo) => {
        setSessionCode(sessionInfo.code);
        pushToast(`Connected to Co-Op Squad [${sessionInfo.code}]`, 'reward');
      },
      onInitialSync: (players, enemies, vehicles, lootedCrates) => {
        setRemotePlayers(players.filter((p) => p.id !== mp.playerId));
        engineRef.current?.applyServerInitialSync(players, enemies, vehicles, lootedCrates);
      },
      onWorldSnapshot: (players, enemies, vehicles) => {
        setRemotePlayers(players.filter((p) => p.id !== mp.playerId));
        engineRef.current?.applyServerSnapshot(players, enemies, vehicles);
      },
      onPlayerJoined: (player) => {
        pushToast(`${player.name} joined the squad`, 'info');
      },
      onPlayerLeft: (pid) => {
        setRemotePlayers((prev) => prev.filter((p) => p.id !== pid));
      },
      onEnemyDamaged: (enemyId, hp, state) => {
        engineRef.current?.applyEnemyDamageFromServer(enemyId, hp, state);
      },
      onVehicleUpdated: () => {
        // Synced on next snapshot
      },
      onLootClaimed: (crateId) => {
        engineRef.current?.applyLootClaimedFromServer(crateId);
      },
      onPlayerHit: (dmg) => {
        engineRef.current?.applyServerPlayerHit(dmg);
      },
      onRewardGranted: (xp, salvage, headshot, killedType) => {
        engineRef.current?.applyServerReward(xp, salvage, headshot, killedType);
      },
      onMissionUpdated: (kills, goal, bossDefeated) => {
        if (bossDefeated) {
          pushToast('Squad Objective Complete: Behemoth Neutralized!', 'reward');
        } else if (kills >= goal) {
          pushToast(`Squad Purge Quota Met (${kills}/${goal})`, 'reward');
        }
      },
      onChatMessage: (msg) => {
        setChatMessages((prev) => [...prev.slice(-24), msg]);
      },
      onStatusChange: (status) => {
        setMpStatus(status);
      },
      onError: (msg) => {
        pushToast(msg, 'warning');
      },
    });

    mpClientRef.current = mp;
    const baseState = createInitialSaveState('coop', gameState.customization, gameState.profile.name);
    setGameState(baseState);
    setMpLobbyOpen(false);
    setScreen('playing');
    setPauseTab(null);
    engineRef.current?.startPlay(baseState, mp);

    mp.connect({
      sessionId: params.sessionId,
      code: params.code,
      playerName: baseState.profile.name,
      weaponId: baseState.equippedWeapons[baseState.activeWeaponIndex] || 'm4a1_rifle',
      customization: baseState.customization,
    });
  };

  const handleExitToMenu = () => {
    if (mpClientRef.current) {
      mpClientRef.current.disconnect();
      mpClientRef.current = null;
      setMpStatus('disconnected');
      setSessionCode(null);
      setRemotePlayers([]);
    } else if (engineRef.current) {
      const snap = engineRef.current.exportSaveState();
      SaveManager.saveSlot('autosave', snap);
      setLatestSave(snap);
    }
    setPauseTab(null);
    setActiveNpc(null);
    setActiveIntel(null);
    setBuildModalOpen(false);
    setEndingModalOpen(false);
    setScreen('menu');
    engineRef.current?.returnToMenu();
  };

  const handleQuickSave = () => {
    if (!engineRef.current) return;
    const snap = engineRef.current.exportSaveState();
    SaveManager.saveSlot('slot_1', snap);
    setLatestSave(snap);
    pushToast('Game saved to Slot 1', 'reward');
  };

  const handleUpdateState = (next: SaveSlotData) => {
    setGameState(next);
    engineRef.current?.updateGameState(next);
  };

  const handleUpdateSettings = (next: GraphicsSettings) => {
    setSettings(next);
    SaveManager.saveSettings(next);
    engineRef.current?.applySettings(next);
  };

  const mobileControlsEnabled =
    settings.mobileControlsMode === 'always' ||
    (settings.mobileControlsMode === 'auto' && isTouchDevice);

  const fallbackHud: HudSnapshot = hud || {
    fps: 60,
    region: gameState.region,
    weather: gameState.weather,
    timeOfDay: gameState.timeOfDay,
    cameraMode: 'third_person',
    pointerLocked: false,
    survival: gameState.survival,
    activeWeapon: WEAPONS[gameState.equippedWeapons[gameState.activeWeaponIndex]] || WEAPONS.m4a1_rifle,
    magAmmo: 30,
    reserveAmmo: 120,
    reloading: false,
    reloadProgress: 0,
    ads: false,
    inVehicle: null,
    nearbyPrompt: null,
    nearbyBoss: null,
    hitMarker: 'none',
    damageFlash: 0,
    playerX: gameState.playerPos.x,
    playerZ: gameState.playerPos.z,
    playerYaw: gameState.playerPos.yaw,
    minimapEntities: [],
    subtitle: null,
    enemyLabels: [],
    damageNumbers: [],
    nitroBoostActive: false,
    stance: 'stand',
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#090b0e]">
      {/* Isolated WebGL Viewport Container */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Main Menu Overlay */}
      {screen === 'menu' && (
        <MainMenu
          profile={gameState.profile}
          latestSave={latestSave}
          onContinue={handleContinue}
          onNewGame={handleNewGame}
          onOpenMultiplayer={() => setMpLobbyOpen(true)}
          onOpenLoadGame={() => setPauseTab('saves')}
          onOpenCharacter={() => setPauseTab('character')}
          onOpenSettings={() => setPauseTab('settings')}
        />
      )}

      {/* Active Gameplay HUD */}
      {screen === 'playing' && !pauseTab && !activeNpc && !activeIntel && !buildModalOpen && !endingModalOpen && (
        <>
          <GameHUD
            hud={fallbackHud}
            missions={gameState.missions}
            equippedWeapons={gameState.equippedWeapons}
            activeWeaponIndex={gameState.activeWeaponIndex}
            remotePlayers={remotePlayers}
            mpStatus={mpStatus}
            sessionCode={sessionCode}
            chatMessages={chatMessages}
            mobileControlsEnabled={mobileControlsEnabled}
            onSelectWeapon={(idx) => engineRef.current?.switchWeapon(idx)}
            onToggleCamera={() => engineRef.current?.toggleCameraMode()}
            onOpenPauseTab={(tab) => {
              setPauseTab(tab);
              engineRef.current?.setPaused(true);
            }}
            onQuickSave={handleQuickSave}
            onToggleMobileHud={() =>
              handleUpdateSettings({
                ...settings,
                mobileControlsMode: mobileControlsEnabled ? 'off' : 'always',
              })
            }
            onOpenBuildMenu={() => {
              engineRef.current?.setPaused(true);
              setBuildModalOpen(true);
            }}
            onQuickHeal={() => engineRef.current?.triggerQuickHeal()}
            onThrowGrenade={() => engineRef.current?.throwGrenade()}
            onRepairVehicle={() => engineRef.current?.repairActiveVehicle()}
            onSendChat={(text) => mpClientRef.current?.send({ type: 'chat:message', text })}
            onCopyCode={() => {
              if (!sessionCode) return;
              navigator.clipboard?.writeText(sessionCode).catch(() => {});
              pushToast(`Copied Squad Invite Code: ${sessionCode}`, 'info');
            }}
            onRequestPointerLock={() => engineRef.current?.requestPointerLock()}
          />

          {mobileControlsEnabled && (
            <TouchControls
              inVehicle={Boolean(fallbackHud.inVehicle)}
              onMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
              onLook={(dx, dy) => engineRef.current?.addTouchLook(dx, dy)}
              onFire={(a) => engineRef.current?.setTouchAction('fire', a)}
              onAds={(a) => engineRef.current?.setTouchAction('ads', a)}
              onSprint={(a) => engineRef.current?.setTouchAction('sprint', a)}
              onCrouch={() => engineRef.current?.setTouchAction('crouch', true)}
              onJump={() => engineRef.current?.triggerJump()}
              onReload={() => engineRef.current?.triggerReload()}
              onInteract={() => engineRef.current?.triggerInteract()}
              onVehicle={() => engineRef.current?.triggerVehicleToggle()}
              onSwitchWeapon={() => engineRef.current?.cycleWeapon()}
              onToggleCamera={() => engineRef.current?.toggleCameraMode()}
              onGrenade={() => engineRef.current?.throwGrenade()}
              onQuickHeal={() => engineRef.current?.triggerQuickHeal()}
              onProne={() => engineRef.current?.toggleProne()}
            />
          )}
        </>
      )}

      {/* Pause / Inventory / Map / Character / Settings Modal */}
      {pauseTab && (
        <PauseInventoryModal
          initialTab={pauseTab}
          inGame={screen === 'playing'}
          gameState={gameState}
          settings={settings}
          playerPos={{ x: fallbackHud.playerX, z: fallbackHud.playerZ }}
          onClose={() => {
            setPauseTab(null);
            engineRef.current?.setPaused(false);
          }}
          onUpdateState={handleUpdateState}
          onUseItem={(itemId) => engineRef.current?.useItem(itemId)}
          onUpdateSettings={handleUpdateSettings}
          onFastTravel={(reg: RegionId) => engineRef.current?.fastTravelToRegion(reg)}
          onSetWeather={(w: WeatherType) => engineRef.current?.setWeather(w)}
          onSetVehiclePaint={(col) => engineRef.current?.setVehiclePaint(col)}
          onLoadSlot={(slot) => {
            setGameState(slot);
            setScreen('playing');
            setPauseTab(null);
            engineRef.current?.startPlay(slot, null);
            pushToast(`Loaded ${slot.slotId}`, 'info');
          }}
          onSaveSlot={(slotId) => {
            if (!engineRef.current) return;
            const snap = engineRef.current.exportSaveState();
            SaveManager.saveSlot(slotId, snap);
            setLatestSave(snap);
            pushToast(`Saved to ${slotId}`, 'reward');
          }}
          onOpenBuildMenu={() => {
            setPauseTab(null);
            setBuildModalOpen(true);
            engineRef.current?.setPaused(true);
          }}
          onExitToMenu={handleExitToMenu}
        />
      )}

      {/* NPC Survivor Dialogue & Trading */}
      {activeNpc && (
        <NpcDialogueModal
          npc={activeNpc}
          salvage={gameState.profile.salvage}
          onBuyItem={(itemId, cost) => {
            const live = engineRef.current ? engineRef.current.exportSaveState() : structuredClone(gameState);
            if (live.profile.salvage < cost) return;
            live.profile.salvage -= cost;
            if (itemId === 'frag_grenade') {
              live.survival.grenades += 1;
            } else {
              const slot = live.inventory.find((i) => i.itemId === itemId);
              if (slot) slot.quantity += 1;
              else live.inventory.push({ itemId, quantity: 1 });
            }
            handleUpdateState(live);
            pushToast(`Traded for ${itemId.replace('_', ' ')}`, 'reward');
          }}
          onClose={() => {
            setActiveNpc(null);
            engineRef.current?.setPaused(false);
          }}
        />
      )}

      {/* Classified Intel Datapad Reader */}
      {activeIntel && (
        <IntelLogModal
          doc={activeIntel}
          onClose={() => {
            setActiveIntel(null);
            engineRef.current?.setPaused(false);
          }}
        />
      )}

      {/* Base Construction Modal */}
      {buildModalOpen && (
        <BaseBuildModal
          salvage={gameState.profile.salvage}
          steelCount={gameState.inventory.find((i) => i.itemId === 'scrap_metal')?.quantity || 0}
          onBuild={(type: StructureType) => {
            engineRef.current?.buildStructure(type);
          }}
          onClose={() => {
            setBuildModalOpen(false);
            engineRef.current?.setPaused(false);
          }}
        />
      )}

      {/* Campaign Ending Decision Modal */}
      {endingModalOpen && (
        <BossEndingModal
          onSelectEnding={(choice) => {
            const live = engineRef.current ? engineRef.current.exportSaveState() : structuredClone(gameState);
            live.endingReached = choice;
            live.profile.xp += 500;
            if (choice === 'destroy_veil') {
              live.profile.salvage += 1000;
              pushToast('Ending I: Ashes of Freedom — Lab 09 purged! (+1,000 Salvage, +500 XP)', 'reward');
            } else {
              live.survival.maxHealth += 50;
              live.survival.health = live.survival.maxHealth;
              pushToast('Ending II: Dawn of Humanity — Cure broadcast! (+50 Max Health, +500 XP)', 'reward');
            }
            SaveManager.saveSlot('autosave', live);
            setLatestSave(live);
            handleUpdateState(live);
            setEndingModalOpen(false);
            engineRef.current?.setPaused(false);
          }}
        />
      )}

      {/* Multiplayer Lobby Modal */}
      {mpLobbyOpen && (
        <MultiplayerLobby
          playerName={gameState.profile.name}
          onClose={() => setMpLobbyOpen(false)}
          onJoinSession={handleJoinMultiplayer}
        />
      )}

      {/* Toast Notifications */}
      <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center gap-1.5 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-1.5 rounded text-xs font-medium border shadow-lg ${
              t.tone === 'reward'
                ? 'bg-amber-950/95 border-amber-500/50 text-amber-200'
                : t.tone === 'warning'
                  ? 'bg-red-950/95 border-red-500/50 text-red-200'
                  : 'bg-[#121720]/95 border-white/15 text-slate-100'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
