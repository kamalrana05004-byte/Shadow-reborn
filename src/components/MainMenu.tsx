import React from 'react';
import {
  Crosshair,
  FolderOpen,
  Play,
  RotateCcw,
  Settings,
  Shield,
  Users,
} from 'lucide-react';
import { REGIONS } from '../game/data/gameData';
import { PlayerProfile, SaveSlotData } from '../game/types';

interface MainMenuProps {
  profile: PlayerProfile;
  latestSave: SaveSlotData | null;
  onContinue: () => void;
  onNewGame: () => void;
  onOpenMultiplayer: () => void;
  onOpenLoadGame: () => void;
  onOpenCharacter: () => void;
  onOpenSettings: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  profile,
  latestSave,
  onContinue,
  onNewGame,
  onOpenMultiplayer,
  onOpenLoadGame,
  onOpenCharacter,
  onOpenSettings,
}) => {
  const xpPct = Math.min(100, Math.round((profile.xp / Math.max(1, profile.xpToNext)) * 100));

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Subtle left-side scrim so menu text has high contrast while keeping 3D city & operative visible */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#090b0e]/90 via-[#090b0e]/45 to-transparent pointer-events-none" />

      {/* Top Operative Bar */}
      <header className="relative z-10 flex items-center justify-between gap-4 px-5 py-4 md:px-8 border-b border-white/10 bg-[#0b0e13]/85 pointer-events-auto">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded bg-[#181d26] border border-white/15 flex items-center justify-center text-red-500">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-3">
              <span className="font-display font-bold tracking-wider text-sm text-white">
                {profile.name}
              </span>
              <span className="font-mono-tabular text-xs text-amber-400">
                LVL {profile.level}
              </span>
            </div>
            <div className="flex items-center gap-2 mt-1">
              <div className="w-28 h-1.5 bg-white/10 rounded-sm overflow-hidden">
                <div className="h-full bg-amber-500" style={{ width: `${xpPct}%` }} />
              </div>
              <span className="font-mono-tabular text-[11px] text-slate-400">
                {profile.xp}/{profile.xpToNext} XP
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-5">
          <div className="hidden sm:flex items-center gap-4 text-xs font-mono-tabular">
            <span className="text-amber-400">{profile.salvage.toLocaleString()} SALVAGE</span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-300">{profile.kills} ELIMINATIONS</span>
          </div>
          <button
            onClick={onOpenSettings}
            className="p-2 rounded bg-[#141922] hover:bg-[#1e2532] border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
            title="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content: Left Title + Navigation */}
      <div className="relative z-10 flex-1 flex flex-col justify-center px-6 md:px-12 max-w-xl pointer-events-auto">
        <div className="mb-7">
          <p className="text-xs font-mono-tabular tracking-[0.25em] text-red-400 uppercase mb-2">
            Year 2045 · Open World Survival Shooter
          </p>
          <h1 className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-white leading-[0.95]">
            SHAD<span className="text-red-600">O</span>W
            <br />
            REBORN
          </h1>
          <div className="flex items-center gap-3 mt-3">
            <div className="h-[2px] w-10 bg-red-600" />
            <span className="font-display tracking-[0.35em] text-sm font-semibold text-slate-300">
              APOCALYPSE
            </span>
            <div className="h-[2px] w-10 bg-white/20" />
          </div>
        </div>

        <nav className="flex flex-col gap-2 w-full max-w-xs">
          {latestSave && (
            <button
              onClick={onContinue}
              className="group flex items-center justify-between px-4 py-3 rounded bg-red-600 hover:bg-red-500 text-white font-display font-semibold tracking-wider text-sm transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <Play className="w-4 h-4 fill-current" />
                CONTINUE
              </span>
              <span className="font-mono-tabular text-[11px] text-red-100">
                {REGIONS[latestSave.region]?.name}
              </span>
            </button>
          )}

          <button
            onClick={onNewGame}
            className={`flex items-center justify-between px-4 py-3 rounded font-display font-semibold tracking-wider text-sm border transition-colors cursor-pointer ${
              latestSave
                ? 'bg-[#12161e]/90 hover:bg-[#1a202c] border-white/10 text-slate-100'
                : 'bg-red-600 hover:bg-red-500 border-red-500 text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <RotateCcw className="w-4 h-4" />
              NEW CAMPAIGN
            </span>
            <span className="text-[11px] text-slate-300">Single Player</span>
          </button>

          <button
            onClick={onOpenMultiplayer}
            className="flex items-center justify-between px-4 py-3 rounded bg-[#12161e]/90 hover:bg-[#1a202c] border border-white/10 text-slate-100 font-display font-semibold tracking-wider text-sm transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3">
              <Users className="w-4 h-4 text-cyan-400" />
              MULTIPLAYER CO-OP
            </span>
            <span className="text-[11px] text-cyan-400">Online Squad</span>
          </button>

          <button
            onClick={onOpenLoadGame}
            className="flex items-center justify-between px-4 py-2.5 rounded bg-[#12161e]/90 hover:bg-[#1a202c] border border-white/10 text-slate-200 font-display font-medium tracking-wider text-sm transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3">
              <FolderOpen className="w-4 h-4 text-slate-400" />
              LOAD SAVE SLOT
            </span>
          </button>

          <button
            onClick={onOpenCharacter}
            className="flex items-center justify-between px-4 py-2.5 rounded bg-[#12161e]/90 hover:bg-[#1a202c] border border-white/10 text-slate-200 font-display font-medium tracking-wider text-sm transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3">
              <Crosshair className="w-4 h-4 text-amber-400" />
              CHARACTER & ARSENAL
            </span>
          </button>

          <button
            onClick={onOpenSettings}
            className="flex items-center justify-between px-4 py-2.5 rounded bg-[#12161e]/90 hover:bg-[#1a202c] border border-white/10 text-slate-200 font-display font-medium tracking-wider text-sm transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3">
              <Settings className="w-4 h-4 text-slate-400" />
              SETTINGS & CONTROLS
            </span>
          </button>
        </nav>
      </div>

      {/* Bottom 5-Region Overview Strip */}
      <footer className="relative z-10 hidden md:grid grid-cols-5 gap-3 px-8 py-4 border-t border-white/10 bg-[#0b0e13]/85 pointer-events-auto">
        {Object.values(REGIONS).map((reg) => (
          <div key={reg.id} className="px-3 py-2 rounded bg-[#121720] border border-white/10">
            <div className="flex items-center justify-between">
              <span className="font-display font-semibold text-xs text-white truncate">
                {reg.name}
              </span>
              <span className="text-[10px] font-mono-tabular text-amber-400">
                {reg.ambientTempC}°C
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">{reg.subtitle}</p>
          </div>
        ))}
      </footer>
    </div>
  );
};
