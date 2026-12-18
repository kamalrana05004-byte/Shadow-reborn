import React, { useRef, useState } from 'react';
import {
  ArrowUp,
  Camera,
  Car,
  Crosshair,
  Hand,
  RefreshCw,
  Shield,
  Zap,
} from 'lucide-react';

interface TouchControlsProps {
  inVehicle: boolean;
  onMove: (x: number, y: number) => void;
  onLook: (dx: number, dy: number) => void;
  onFire: (active: boolean) => void;
  onAds: (active: boolean) => void;
  onSprint: (active: boolean) => void;
  onCrouch: () => void;
  onJump: () => void;
  onReload: () => void;
  onInteract: () => void;
  onVehicle: () => void;
  onSwitchWeapon: () => void;
  onToggleCamera: () => void;
  onGrenade: () => void;
  onQuickHeal: () => void;
  onProne: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  inVehicle,
  onMove,
  onLook,
  onFire,
  onAds,
  onSprint,
  onCrouch,
  onJump,
  onReload,
  onInteract,
  onVehicle,
  onSwitchWeapon,
  onToggleCamera,
  onGrenade,
  onQuickHeal,
  onProne,
}) => {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const joyTouchId = useRef<number | null>(null);
  const joyCenter = useRef({ x: 0, y: 0 });
  const lookTouchId = useRef<number | null>(null);
  const lastLook = useRef({ x: 0, y: 0 });
  const [adsActive, setAdsActive] = useState(false);
  const [sprintActive, setSprintActive] = useState(false);

  const handleJoyStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    const t = e.changedTouches[0];
    const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
    joyTouchId.current = t.identifier;
    joyCenter.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(t.clientX, t.clientY);
  };

  const handleJoyMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === joyTouchId.current) {
        updateJoy(t.clientX, t.clientY);
      }
    }
  };

  const handleJoyEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyTouchId.current) {
        joyTouchId.current = null;
        setKnob({ x: 0, y: 0 });
        onMove(0, 0);
      }
    }
  };

  const updateJoy = (cx: number, cy: number) => {
    const maxR = 44;
    let dx = cx - joyCenter.current.x;
    let dy = cy - joyCenter.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / maxR, dy / maxR);
  };

  const handleLookStart = (e: React.TouchEvent) => {
    const t = e.changedTouches[0];
    lookTouchId.current = t.identifier;
    lastLook.current = { x: t.clientX, y: t.clientY };
  };

  const handleLookMove = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchId.current) {
        onLook(t.clientX - lastLook.current.x, t.clientY - lastLook.current.y);
        lastLook.current = { x: t.clientX, y: t.clientY };
      }
    }
  };

  const handleLookEnd = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchId.current) {
        lookTouchId.current = null;
      }
    }
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Right-half invisible touch-look surface */}
      <div
        className="absolute top-14 right-0 bottom-0 left-1/3 pointer-events-auto"
        onTouchStart={handleLookStart}
        onTouchMove={handleLookMove}
        onTouchEnd={handleLookEnd}
      />

      {/* Left Virtual Joystick */}
      <div
        className="absolute bottom-6 left-6 w-28 h-28 rounded-full bg-[#0c0f14]/65 border-2 border-white/20 flex items-center justify-center pointer-events-auto"
        onTouchStart={handleJoyStart}
        onTouchMove={handleJoyMove}
        onTouchEnd={handleJoyEnd}
      >
        <div
          className="w-12 h-12 rounded-full bg-white/80 border border-white shadow"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>

      {/* Sprint Toggle above Joystick */}
      <button
        onTouchStart={(e) => {
          e.stopPropagation();
          const next = !sprintActive;
          setSprintActive(next);
          onSprint(next);
        }}
        onClick={() => {
          const next = !sprintActive;
          setSprintActive(next);
          onSprint(next);
        }}
        className={`absolute bottom-36 left-12 w-11 h-11 rounded-full border flex items-center justify-center pointer-events-auto ${
          sprintActive ? 'bg-amber-500 border-amber-400 text-black' : 'bg-[#0c0f14]/80 border-white/20 text-white'
        }`}
        aria-label="Sprint"
      >
        <Zap className="w-4 h-4" />
      </button>

      {/* Right Action Cluster */}
      <div className="absolute bottom-6 right-5 flex flex-col items-end gap-2.5 pointer-events-auto">
        <div className="flex items-center gap-2">
          <button
            onClick={onProne}
            className="px-2.5 h-10 rounded-full bg-[#0c0f14]/85 border border-white/25 text-[11px] font-mono-tabular text-white"
          >
            PRONE
          </button>
          <button
            onClick={onQuickHeal}
            className="px-2.5 h-10 rounded-full bg-emerald-700/85 border border-emerald-400 text-[11px] font-mono-tabular text-white"
          >
            HEAL
          </button>
          <button
            onClick={onGrenade}
            className="px-2.5 h-10 rounded-full bg-amber-700/85 border border-amber-400 text-[11px] font-mono-tabular text-white"
          >
            FRAG
          </button>
          <button
            onClick={onToggleCamera}
            className="w-10 h-10 rounded-full bg-[#0c0f14]/80 border border-white/20 text-white flex items-center justify-center"
            aria-label="Switch Camera"
          >
            <Camera className="w-4 h-4" />
          </button>
          <button
            onClick={onSwitchWeapon}
            className="px-3 h-10 rounded-full bg-[#0c0f14]/80 border border-white/20 text-xs font-mono-tabular text-white"
          >
            SWAP
          </button>
          <button
            onClick={onVehicle}
            className={`w-10 h-10 rounded-full border flex items-center justify-center ${
              inVehicle ? 'bg-cyan-500 border-cyan-400 text-black' : 'bg-[#0c0f14]/80 border-white/20 text-white'
            }`}
            aria-label="Vehicle"
          >
            <Car className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={onInteract}
            className="w-12 h-12 rounded-full bg-amber-600/85 border border-amber-400 text-white flex items-center justify-center"
            aria-label="Interact"
          >
            <Hand className="w-5 h-5" />
          </button>
          <button
            onClick={onCrouch}
            className="w-12 h-12 rounded-full bg-[#0c0f14]/80 border border-white/20 text-white flex items-center justify-center"
            aria-label="Crouch"
          >
            <Shield className="w-5 h-5" />
          </button>
          <button
            onClick={onReload}
            className="w-12 h-12 rounded-full bg-[#0c0f14]/80 border border-white/20 text-white flex items-center justify-center"
            aria-label="Reload"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
          <button
            onClick={onJump}
            className="w-12 h-12 rounded-full bg-[#0c0f14]/80 border border-white/20 text-white flex items-center justify-center"
            aria-label="Jump"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              const next = !adsActive;
              setAdsActive(next);
              onAds(next);
            }}
            className={`w-14 h-14 rounded-full border-2 flex items-center justify-center ${
              adsActive ? 'bg-amber-500 border-amber-300 text-black' : 'bg-[#0c0f14]/85 border-white/25 text-white'
            }`}
            aria-label="Aim"
          >
            <Crosshair className="w-6 h-6" />
          </button>

          <button
            onTouchStart={(e) => {
              e.stopPropagation();
              onFire(true);
            }}
            onTouchEnd={(e) => {
              e.stopPropagation();
              onFire(false);
            }}
            onMouseDown={() => onFire(true)}
            onMouseUp={() => onFire(false)}
            className="w-20 h-20 rounded-full bg-red-600/90 active:bg-red-500 border-2 border-red-300 text-white font-display font-bold text-sm flex items-center justify-center shadow-lg"
          >
            FIRE
          </button>
        </div>
      </div>
    </div>
  );
};
