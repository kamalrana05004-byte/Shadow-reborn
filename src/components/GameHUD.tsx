import React, { useEffect, useRef, useState } from 'react';
import {
  Backpack,
  Bomb,
  Camera,
  Fuel,
  Hammer,
  Heart,
  MapPin,
  Menu,
  MessageSquare,
  PlusSquare,
  Save,
  Shield,
  Smartphone,
  Thermometer,
  Users,
  Wrench,
} from 'lucide-react';
import { REGIONS, WEAPONS } from '../game/data/gameData';
import {
  ChatMessage,
  HudSnapshot,
  MissionDef,
  RemotePlayerState,
} from '../game/types';

interface GameHUDProps {
  hud: HudSnapshot;
  missions: MissionDef[];
  equippedWeapons: string[];
  activeWeaponIndex: number;
  remotePlayers: RemotePlayerState[];
  mpStatus: 'disconnected' | 'connecting' | 'connected' | 'reconnecting';
  sessionCode: string | null;
  chatMessages: ChatMessage[];
  mobileControlsEnabled: boolean;
  onSelectWeapon: (idx: number) => void;
  onToggleCamera: () => void;
  onOpenPauseTab: (tab: 'inventory' | 'map' | 'missions' | 'settings') => void;
  onQuickSave: () => void;
  onToggleMobileHud: () => void;
  onOpenBuildMenu: () => void;
  onQuickHeal: () => void;
  onThrowGrenade: () => void;
  onRepairVehicle: () => void;
  onSendChat: (text: string) => void;
  onCopyCode?: () => void;
  onRequestPointerLock: () => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  missions,
  equippedWeapons,
  activeWeaponIndex,
  remotePlayers,
  mpStatus,
  sessionCode,
  chatMessages,
  mobileControlsEnabled,
  onSelectWeapon,
  onToggleCamera,
  onOpenPauseTab,
  onQuickSave,
  onToggleMobileHud,
  onOpenBuildMenu,
  onQuickHeal,
  onThrowGrenade,
  onRepairVehicle,
  onSendChat,
  onCopyCode,
  onRequestPointerLock,
}) => {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [chatOpen, setChatOpen] = useState(false);

  const activeMission = missions.find((m) => m.active && !m.completed);
  const regionInfo = REGIONS[hud.region];

  useEffect(() => {
    const canvas = minimapRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const half = size / 2;
    const scale = 1.25;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#0c1016';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    [22, 44].forEach((r) => {
      ctx.beginPath();
      ctx.arc(half, half, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    const cosY = Math.cos(hud.playerYaw);
    const sinY = Math.sin(hud.playerYaw);

    for (const ent of hud.minimapEntities) {
      const dx = ent.x - hud.playerX;
      const dz = ent.z - hud.playerZ;
      const rx = dx * cosY - dz * sinY;
      const rz = dx * sinY + dz * cosY;
      const px = half + rx * scale;
      const py = half + rz * scale;

      const clampedDist = Math.hypot(px - half, py - half);
      const maxR = half - 6;
      const drawX = clampedDist > maxR ? half + ((px - half) / clampedDist) * maxR : px;
      const drawY = clampedDist > maxR ? half + ((py - half) / clampedDist) * maxR : py;

      ctx.beginPath();
      if (ent.kind === 'enemy') {
        ctx.fillStyle = '#ef4444';
        ctx.arc(drawX, drawY, 3, 0, Math.PI * 2);
      } else if (ent.kind === 'boss') {
        ctx.fillStyle = '#f43f5e';
        ctx.arc(drawX, drawY, 5, 0, Math.PI * 2);
      } else if (ent.kind === 'loot') {
        ctx.fillStyle = '#f59e0b';
        ctx.rect(drawX - 2.5, drawY - 2.5, 5, 5);
      } else if (ent.kind === 'vehicle') {
        ctx.fillStyle = '#06b6d4';
        ctx.rect(drawX - 3, drawY - 3, 6, 6);
      } else if (ent.kind === 'teammate' || ent.kind === 'npc') {
        ctx.fillStyle = '#10b981';
        ctx.arc(drawX, drawY, 3.5, 0, Math.PI * 2);
      } else if (ent.kind === 'intel') {
        ctx.fillStyle = '#22d3ee';
        ctx.arc(drawX, drawY, 3, 0, Math.PI * 2);
      } else if (ent.kind === 'structure') {
        ctx.fillStyle = '#a3e635';
        ctx.rect(drawX - 2.5, drawY - 2.5, 5, 5);
      } else if (ent.kind === 'objective') {
        ctx.fillStyle = '#facc15';
        ctx.arc(drawX, drawY, 4, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(half, half - 5);
    ctx.lineTo(half - 4, half + 4);
    ctx.lineTo(half + 4, half + 4);
    ctx.closePath();
    ctx.fill();
  }, [hud]);

  const s = hud.survival;
  const spreadPx = hud.ads ? 5 : 13;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Projected Enemy HP Bars */}
      {hud.enemyLabels.map((lbl) => (
        <div
          key={lbl.id}
          className="absolute -translate-x-1/2 -translate-y-full pointer-events-none"
          style={{ left: `${lbl.x}px`, top: `${lbl.y}px` }}
        >
          <div className="px-1.5 py-0.5 rounded bg-black/75 border border-white/10 text-[9px] font-mono-tabular text-slate-200 text-center whitespace-nowrap mb-0.5">
            {lbl.name}
          </div>
          <div className="w-16 h-1.5 bg-black/80 rounded-sm overflow-hidden border border-white/15">
            <div
              className={lbl.isBoss ? 'h-full bg-rose-500' : 'h-full bg-red-500'}
              style={{ width: `${Math.max(0, (lbl.hp / lbl.maxHp) * 100)}%` }}
            />
          </div>
        </div>
      ))}

      {/* Projected Floating Damage Popups */}
      {hud.damageNumbers.map((dn) => (
        <div
          key={dn.id}
          className={`absolute -translate-x-1/2 -translate-y-1/2 font-mono-tabular font-bold pointer-events-none ${
            dn.headshot ? 'text-sm text-amber-400' : 'text-xs text-white'
          }`}
          style={{ left: `${dn.x}px`, top: `${dn.y}px` }}
        >
          {dn.headshot ? `CRIT -${dn.amount}` : `-${dn.amount}`}
        </div>
      ))}

      {/* Damage Vignette */}
      {hud.damageFlash > 0 && (
        <div
          className="absolute inset-0 pointer-events-none border-[18px] border-red-600/60"
          style={{ opacity: hud.damageFlash * 0.7 }}
        />
      )}

      {/* TOP-LEFT: Survival Vitals + Co-Op Squad */}
      <div className="absolute top-3 left-3 flex flex-col gap-2 w-56 sm:w-64 pointer-events-auto">
        <div className="p-2.5 rounded bg-[#0c0f14]/88 border border-white/10">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="flex items-center gap-1.5 text-red-400 font-semibold">
              <Heart className="w-3.5 h-3.5" /> HEALTH
            </span>
            <span className="font-mono-tabular text-white">
              {Math.ceil(s.health)}/{s.maxHealth}
            </span>
          </div>
          <div className="h-2 bg-white/10 rounded-sm overflow-hidden mb-2">
            <div
              className="h-full bg-red-600 transition-all duration-100"
              style={{ width: `${(s.health / s.maxHealth) * 100}%` }}
            />
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
            <div>
              <div className="flex justify-between text-slate-300">
                <span>STAMINA</span>
                <span className="font-mono-tabular">{Math.round(s.stamina)}%</span>
              </div>
              <div className="h-1 bg-white/10 rounded-sm mt-0.5">
                <div className="h-full bg-amber-400" style={{ width: `${(s.stamina / s.maxStamina) * 100}%` }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-slate-300">
                <span className="flex items-center gap-1">
                  <Shield className="w-3 h-3 text-cyan-400" /> ARMOR
                </span>
                <span className="font-mono-tabular">{Math.round(s.armor)}</span>
              </div>
              <div className="h-1 bg-white/10 rounded-sm mt-0.5">
                <div className="h-full bg-cyan-500" style={{ width: `${s.armor}%` }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-slate-300">
                <span>HUNGER</span>
                <span className="font-mono-tabular">{Math.round(s.hunger)}%</span>
              </div>
              <div className="h-1 bg-white/10 rounded-sm mt-0.5">
                <div className="h-full bg-emerald-500" style={{ width: `${s.hunger}%` }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-slate-300">
                <span>THIRST</span>
                <span className="font-mono-tabular">{Math.round(s.thirst)}%</span>
              </div>
              <div className="h-1 bg-white/10 rounded-sm mt-0.5">
                <div className="h-full bg-sky-400" style={{ width: `${s.thirst}%` }} />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-white/10 text-[11px] font-mono-tabular text-slate-300">
            <span className="flex items-center gap-1">
              <Thermometer className="w-3 h-3 text-amber-400" />
              {s.temperature.toFixed(1)}°C
            </span>
            <span className="uppercase text-amber-300 font-semibold">{hud.stance}</span>
            {s.injured ? (
              <span className="text-red-400 font-semibold">BLEEDING</span>
            ) : (
              <span className="text-slate-400">FAT {Math.round(s.fatigue)}%</span>
            )}
            <span className="text-slate-400">{hud.fps} FPS</span>
          </div>
        </div>

        {/* Squad list in Co-op */}
        {mpStatus !== 'disconnected' && (
          <div className="p-2 rounded bg-[#0c0f14]/88 border border-white/10 text-xs">
            <div className="flex items-center justify-between text-[11px] text-cyan-400 font-mono-tabular mb-1">
              <button
                onClick={onCopyCode}
                title="Copy Squad Invite Code"
                className="flex items-center gap-1 hover:text-cyan-200 cursor-pointer"
              >
                <Users className="w-3 h-3" /> CO-OP · {sessionCode}
              </button>
              <span className="uppercase">{mpStatus}</span>
            </div>
            {remotePlayers.length === 0 ? (
              <p className="text-[11px] text-slate-400">Waiting for squadmates...</p>
            ) : (
              <div className="flex flex-col gap-1">
                {remotePlayers.map((rp) => (
                  <div key={rp.id} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-200 truncate">{rp.name}</span>
                    <div className="w-16 h-1.5 bg-white/10 rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-emerald-500"
                        style={{ width: `${Math.max(0, (rp.hp / rp.maxHp) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* TOP-CENTER: Region Header, Action Toolbar & Boss Bar */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-auto">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded bg-[#0c0f14]/88 border border-white/10 text-xs">
          <span className="font-display font-semibold text-white whitespace-nowrap">
            {regionInfo.name}
          </span>
          <span className="text-slate-500">·</span>
          <span className="font-mono-tabular text-slate-300 whitespace-nowrap">
            {Math.floor(hud.timeOfDay).toString().padStart(2, '0')}:
            {Math.floor((hud.timeOfDay % 1) * 60)
              .toString()
              .padStart(2, '0')}
          </span>
          <span className="hidden sm:inline text-slate-500">·</span>
          <div className="hidden sm:flex items-center gap-1.5">
            <button
              onClick={() => onOpenPauseTab('inventory')}
              className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 text-slate-200 cursor-pointer flex items-center gap-1"
              title="Inventory & Crafting (Tab)"
            >
              <Backpack className="w-3 h-3" /> Bag
            </button>
            <button
              onClick={onOpenBuildMenu}
              className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 text-amber-300 cursor-pointer flex items-center gap-1"
              title="Base Building (B)"
            >
              <Hammer className="w-3 h-3" /> Build
            </button>
            <button
              onClick={() => onOpenPauseTab('map')}
              className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 text-slate-200 cursor-pointer flex items-center gap-1"
              title="World Map (M)"
            >
              <MapPin className="w-3 h-3" /> Map
            </button>
            <button
              onClick={onQuickSave}
              className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 text-slate-200 cursor-pointer flex items-center gap-1"
              title="Quick Save"
            >
              <Save className="w-3 h-3" /> Save
            </button>
            <button
              onClick={onToggleMobileHud}
              className={`px-2 py-0.5 rounded cursor-pointer flex items-center gap-1 ${
                mobileControlsEnabled ? 'bg-amber-600 text-white' : 'bg-white/5 hover:bg-white/15 text-slate-200'
              }`}
              title="Toggle Touch Controls"
            >
              <Smartphone className="w-3 h-3" /> Touch
            </button>
            <button
              onClick={() => onOpenPauseTab('settings')}
              className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 text-slate-200 cursor-pointer flex items-center gap-1"
              title="Pause Menu (Esc)"
            >
              <Menu className="w-3 h-3" /> Menu
            </button>
          </div>
        </div>

        {hud.nearbyBoss && (
          <div className="w-72 sm:w-96 p-2.5 rounded bg-[#140a0d]/92 border border-red-500/40">
            <div className="flex justify-between text-xs font-display font-bold text-red-400 mb-1">
              <span>ALPHA BEHEMOTH · FACILITY 09</span>
              <span className="font-mono-tabular">
                {hud.nearbyBoss.hp}/{hud.nearbyBoss.maxHp}
              </span>
            </div>
            <div className="h-2.5 bg-black/60 rounded-sm overflow-hidden">
              <div
                className="h-full bg-red-600"
                style={{ width: `${(hud.nearbyBoss.hp / hud.nearbyBoss.maxHp) * 100}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* TOP-RIGHT: Minimap & Active Mission */}
      <div className="absolute top-3 right-3 flex flex-col items-end gap-2 pointer-events-auto">
        <div className="relative rounded-full overflow-hidden border-2 border-white/15 bg-[#0c1016]">
          <canvas ref={minimapRef} width={116} height={116} className="block" />
          <span className="absolute top-1 left-1/2 -translate-x-1/2 text-[9px] font-mono-tabular text-amber-400">
            N
          </span>
        </div>

        {activeMission && (
          <div className="hidden sm:block w-60 p-2.5 rounded bg-[#0c0f14]/88 border border-white/10 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="font-display font-semibold text-amber-400 truncate">
                {activeMission.title}
              </div>
              {(() => {
                const nextObj = activeMission.objectives.find((o) => !o.completed);
                if (!nextObj?.waypoint) return null;
                const dx = nextObj.waypoint.x - hud.playerX;
                const dz = nextObj.waypoint.z - hud.playerZ;
                const dist = Math.round(Math.hypot(dx, dz));
                const deg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
                const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
                const card = dirs[Math.round(deg / 45) % 8];
                return (
                  <span className="font-mono-tabular text-[10px] text-yellow-300 shrink-0">
                    {dist}m {card}
                  </span>
                );
              })()}
            </div>
            <div className="flex flex-col gap-1 mt-1.5">
              {activeMission.objectives.map((obj) => (
                <div
                  key={obj.id}
                  className={`flex items-center justify-between text-[11px] ${
                    obj.completed ? 'text-emerald-400 line-through' : 'text-slate-200'
                  }`}
                >
                  <span className="truncate pr-2">{obj.label}</span>
                  <span className="font-mono-tabular shrink-0">
                    {obj.currentCount}/{obj.requiredCount}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="sm:hidden flex gap-1.5">
          <button
            onClick={onOpenBuildMenu}
            className="px-2.5 py-1.5 rounded bg-[#0c0f14]/90 border border-amber-500/30 text-xs text-amber-300 cursor-pointer"
          >
            Build
          </button>
          <button
            onClick={() => onOpenPauseTab('inventory')}
            className="px-3 py-1.5 rounded bg-[#0c0f14]/90 border border-white/15 text-xs text-white cursor-pointer"
          >
            Menu
          </button>
        </div>
      </div>

      {/* CENTER: Crosshair & Hitmarker */}
      {!hud.inVehicle && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="relative">
            <div
              className="absolute left-1/2 -translate-x-1/2 w-[2px] h-2.5 bg-white/90"
              style={{ bottom: `${spreadPx}px` }}
            />
            <div
              className="absolute left-1/2 -translate-x-1/2 w-[2px] h-2.5 bg-white/90"
              style={{ top: `${spreadPx}px` }}
            />
            <div
              className="absolute top-1/2 -translate-y-1/2 h-[2px] w-2.5 bg-white/90"
              style={{ right: `${spreadPx}px` }}
            />
            <div
              className="absolute top-1/2 -translate-y-1/2 h-[2px] w-2.5 bg-white/90"
              style={{ left: `${spreadPx}px` }}
            />
            <div className="w-1 h-1 rounded-full bg-red-500" />

            {hud.hitMarker !== 'none' && (
              <div
                className={`absolute -inset-3 flex items-center justify-center font-bold text-lg ${
                  hud.hitMarker === 'head' ? 'text-red-500' : 'text-white'
                }`}
              >
                ×
              </div>
            )}
          </div>
        </div>
      )}

      {hud.reloading ? (
        <div className="absolute top-[56%] left-1/2 -translate-x-1/2 w-36 bg-[#0c0f14]/90 border border-white/15 rounded px-2 py-1 text-center">
          <span className="text-[10px] font-mono-tabular text-amber-400 block mb-1">RELOADING</span>
          <div className="h-1 bg-white/10 rounded-sm overflow-hidden">
            <div className="h-full bg-amber-500" style={{ width: `${hud.reloadProgress * 100}%` }} />
          </div>
        </div>
      ) : (
        !hud.inVehicle &&
        hud.activeWeapon.category !== 'melee' &&
        hud.magAmmo === 0 && (
          <div className="absolute top-[56%] left-1/2 -translate-x-1/2 px-2.5 py-1 rounded bg-[#1a0d10]/90 border border-red-500/45 text-[10px] font-mono-tabular text-red-300">
            {hud.reserveAmmo > 0 ? '[R] RELOAD' : 'NO AMMO'}
          </div>
        )
      )}

      {hud.nearbyPrompt && (
        <div className="absolute bottom-36 left-1/2 -translate-x-1/2 px-4 py-2 rounded bg-[#0c0f14]/92 border border-amber-500/40 text-xs font-medium text-white flex items-center gap-2">
          <span className="px-1.5 py-0.5 rounded bg-amber-500 text-black font-mono-tabular font-bold">
            {hud.nearbyPrompt.actionKey}
          </span>
          <span>{hud.nearbyPrompt.label}</span>
        </div>
      )}

      {!hud.pointerLocked && !mobileControlsEnabled && (
        <button
          onClick={onRequestPointerLock}
          className="hidden md:flex absolute bottom-5 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded bg-[#0c0f14]/88 border border-white/15 text-xs text-slate-300 hover:text-white pointer-events-auto cursor-pointer items-center gap-2"
        >
          <span>Click viewport to lock aim</span>
          <span className="text-slate-500">·</span>
          <span className="text-slate-400">WASD Move · C/Z Crouch/Prone · E Use/Climb · G Frag · B Build · V Cam</span>
        </button>
      )}

      {hud.subtitle && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 max-w-lg px-4 py-2 rounded bg-black/85 border border-white/10 text-xs sm:text-sm text-slate-100 text-center">
          {hud.subtitle}
        </div>
      )}

      {/* BOTTOM-LEFT: Squad Chat */}
      {mpStatus !== 'disconnected' && !mobileControlsEnabled && (
        <div className="absolute bottom-3 left-3 w-72 pointer-events-auto">
          {chatMessages.length > 0 && (
            <div className="mb-1.5 max-h-28 overflow-y-auto p-2 rounded bg-[#0c0f14]/80 border border-white/10 text-[11px] space-y-1">
              {chatMessages.slice(-5).map((m) => (
                <div key={m.id}>
                  <span className="text-cyan-400 font-semibold">{m.sender}: </span>
                  <span className="text-slate-200">{m.text}</span>
                </div>
              ))}
            </div>
          )}
          {chatOpen ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (chatInput.trim()) {
                  onSendChat(chatInput.trim());
                  setChatInput('');
                }
                setChatOpen(false);
              }}
              className="flex gap-1"
            >
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Squad message..."
                autoFocus
                className="flex-1 px-2.5 py-1.5 rounded bg-[#0c0f14]/95 border border-white/20 text-xs text-white outline-none"
              />
              <button
                type="submit"
                className="px-2.5 py-1 rounded bg-cyan-600 text-white text-xs cursor-pointer"
              >
                Send
              </button>
            </form>
          ) : (
            <button
              onClick={() => setChatOpen(true)}
              className="px-2.5 py-1 rounded bg-[#0c0f14]/85 border border-white/10 text-[11px] text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
            >
              <MessageSquare className="w-3 h-3 text-cyan-400" /> Squad Chat
            </button>
          )}
        </div>
      )}

      {/* BOTTOM-RIGHT: Weapon & Tactical Belt OR Vehicle Speedometer */}
      {!mobileControlsEnabled && (
        <div className="absolute bottom-3 right-3 flex flex-col items-end gap-2 pointer-events-auto">
          {hud.inVehicle ? (
            <div className="p-3 rounded bg-[#0c0f14]/90 border border-white/10 w-64">
              <div className="flex items-center justify-between text-xs text-cyan-400 font-display font-semibold mb-1">
                <span>{hud.inVehicle.name}</span>
                <span className="font-mono-tabular text-slate-300">
                  {hud.nitroBoostActive ? 'NITRO' : '[F] EXIT'}
                </span>
              </div>
              <div className="flex items-baseline justify-between my-1">
                <span className="font-mono-tabular text-3xl font-bold text-white">
                  {Math.round(Math.abs(hud.inVehicle.speed) * 3.6)}
                </span>
                <span className="text-xs text-slate-400 font-mono-tabular">KM/H</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px] mt-1">
                <div>
                  <span className="flex items-center gap-1 text-amber-400">
                    <Fuel className="w-3 h-3" /> {Math.round(hud.inVehicle.fuel)}%
                  </span>
                  <div className="h-1 bg-white/10 mt-0.5">
                    <div className="h-full bg-amber-500" style={{ width: `${hud.inVehicle.fuel}%` }} />
                  </div>
                </div>
                <div>
                  <span className="flex items-center gap-1 text-emerald-400">
                    <Wrench className="w-3 h-3" /> {Math.round((hud.inVehicle.health / hud.inVehicle.maxHealth) * 100)}%
                  </span>
                  <div className="h-1 bg-white/10 mt-0.5">
                    <div
                      className="h-full bg-emerald-500"
                      style={{ width: `${(hud.inVehicle.health / hud.inVehicle.maxHealth) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
              <button
                onClick={onRepairVehicle}
                className="mt-2.5 w-full py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] font-mono-tabular text-amber-300 cursor-pointer"
              >
                Repair & Refuel (40 Salvage)
              </button>
            </div>
          ) : (
            <>
              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  onClick={onQuickHeal}
                  className="px-2 py-1 rounded bg-[#0c0f14]/88 border border-emerald-500/30 text-[10px] font-mono-tabular text-emerald-300 hover:bg-emerald-950/50 flex items-center gap-1 cursor-pointer"
                  title="Quick Heal (H)"
                >
                  <PlusSquare className="w-3 h-3" /> H · Heal
                </button>
                <button
                  onClick={onThrowGrenade}
                  className="px-2 py-1 rounded bg-[#0c0f14]/88 border border-amber-500/30 text-[10px] font-mono-tabular text-amber-300 hover:bg-amber-950/50 flex items-center gap-1 cursor-pointer"
                  title="Throw Frag Grenade (G)"
                >
                  <Bomb className="w-3 h-3" /> G · {s.grenades}
                </button>
                {equippedWeapons.map((wId, idx) => {
                  const def = WEAPONS[wId];
                  const active = idx === activeWeaponIndex;
                  return (
                    <button
                      key={wId}
                      onClick={() => onSelectWeapon(idx)}
                      className={`px-2 py-1 rounded text-[10px] font-mono-tabular border cursor-pointer ${
                        active
                          ? 'bg-red-600 border-red-500 text-white'
                          : 'bg-[#0c0f14]/88 border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      {idx + 1} · {def?.name.split(' ')[0]}
                    </button>
                  );
                })}
              </div>

              <div className="p-3 rounded bg-[#0c0f14]/90 border border-white/10 flex items-center gap-4">
                <button
                  onClick={onToggleCamera}
                  className="px-2 py-1 rounded bg-white/5 hover:bg-white/15 border border-white/10 text-[11px] font-mono-tabular text-slate-200 flex items-center gap-1 cursor-pointer"
                  title="Switch Camera (V)"
                >
                  <Camera className="w-3.5 h-3.5 text-amber-400" />
                  {hud.cameraMode === 'third_person' ? '3RD' : '1ST'}
                </button>
                <div className="text-right">
                  <div className="font-display font-semibold text-xs text-slate-200">
                    {hud.activeWeapon.name}
                  </div>
                  <div className="font-mono-tabular text-2xl font-bold text-white leading-tight">
                    {hud.activeWeapon.category === 'melee' ? (
                      <span className="text-sm text-slate-400">MELEE</span>
                    ) : (
                      <>
                        {hud.magAmmo}{' '}
                        <span className="text-sm font-normal text-slate-400">/ {hud.reserveAmmo}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
