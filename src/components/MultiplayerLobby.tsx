import React, { useEffect, useState } from 'react';
import { Globe, Lock, Plus, RefreshCw, Users, X } from 'lucide-react';
import { REGIONS } from '../game/data/gameData';
import { MultiplayerSessionSummary, RegionId } from '../game/types';

interface MultiplayerLobbyProps {
  playerName: string;
  onClose: () => void;
  onJoinSession: (params: { sessionId?: string; code?: string }) => void;
}

export const MultiplayerLobby: React.FC<MultiplayerLobbyProps> = ({
  playerName,
  onClose,
  onJoinSession,
}) => {
  const [sessions, setSessions] = useState<MultiplayerSessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inviteCode, setInviteCode] = useState('');

  // Create session form
  const [newName, setNewName] = useState(`${playerName}'s Squad`);
  const [newRegion, setNewRegion] = useState<RegionId>('dead_city');
  const [isPublic, setIsPublic] = useState(true);
  const [creating, setCreating] = useState(false);

  const loadSessions = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/sessions');
      if (!res.ok) throw new Error('Server unreachable');
      const data = await res.json();
      setSessions(data.sessions || []);
    } catch {
      setError('Unable to reach multiplayer server. Verify server is running.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSessions();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName,
          region: newRegion,
          isPublic,
          hostName: playerName,
          maxPlayers: 4,
        }),
      });
      if (!res.ok) throw new Error('Failed to create session');
      const data = await res.json();
      onJoinSession({ sessionId: data.session.id });
    } catch {
      setError('Failed to create multiplayer session.');
      setCreating(false);
    }
  };

  const handleJoinCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = inviteCode.trim().toUpperCase();
    if (!code) return;
    setError(null);
    try {
      const res = await fetch(`/api/sessions/code/${encodeURIComponent(code)}`);
      if (!res.ok) {
        setError(`No active session found for code "${code}".`);
        return;
      }
      const data = await res.json();
      onJoinSession({ sessionId: data.session.id, code: data.session.code });
    } catch {
      setError('Failed to verify invite code.');
    }
  };

  return (
    <div className="fixed inset-0 z-30 bg-black/80 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-[#0e1218] border border-white/15 rounded-lg overflow-hidden shadow-2xl flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#121720]">
          <div className="flex items-center gap-3">
            <Users className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Online Cooperative Multiplayer
              </h2>
              <p className="text-xs text-slate-400">
                Authoritative WebSocket Co-Op · Shared Enemies, Vehicles & Squad Missions
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Public Session Browser + Code Join */}
          <div className="lg:col-span-2 space-y-4">
            <form onSubmit={handleJoinCode} className="flex gap-2">
              <input
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="Enter Squad Code (e.g. SHADOW)"
                className="flex-1 px-3 py-2 rounded bg-[#141923] border border-white/15 text-sm font-mono-tabular text-white outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-display font-semibold cursor-pointer"
              >
                Join by Code
              </button>
            </form>

            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-sm text-slate-200">
                Active Public Sessions
              </h3>
              <button
                onClick={loadSessions}
                className="px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 text-xs text-slate-300 flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>

            {error && (
              <div className="p-3 rounded bg-red-950/50 border border-red-500/40 text-xs text-red-300">
                {error}
              </div>
            )}

            {loading ? (
              <div className="p-6 text-center text-xs text-slate-400">Scanning active squads...</div>
            ) : sessions.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400 border border-white/10 rounded">
                No public squads found. Host a new Co-Op session on the right.
              </div>
            ) : (
              <div className="space-y-2.5">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="p-3.5 rounded bg-[#141923] border border-white/10 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display font-bold text-sm text-white">{s.name}</span>
                        <span className="font-mono-tabular text-[11px] text-cyan-400">
                          [{s.code}]
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {REGIONS[s.region]?.name} · Host: {s.hostName} · {s.missionTitle}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono-tabular text-xs text-slate-300">
                        {s.playerCount}/{s.maxPlayers}
                      </span>
                      <button
                        onClick={() => onJoinSession({ sessionId: s.id, code: s.code })}
                        disabled={s.playerCount >= s.maxPlayers}
                        className="px-4 py-2 rounded bg-red-600 hover:bg-red-500 disabled:bg-white/10 disabled:text-slate-500 text-white text-xs font-display font-semibold cursor-pointer"
                      >
                        Deploy
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Create New Session */}
          <form
            onSubmit={handleCreate}
            className="p-4 rounded bg-[#141923] border border-white/10 space-y-4 h-fit"
          >
            <h3 className="font-display font-bold text-base text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-red-500" /> Host New Co-Op Squad
            </h3>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Session Name</label>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
                className="w-full px-3 py-2 rounded bg-[#0c1016] border border-white/15 text-sm text-white outline-none"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Deployment Region</label>
              <select
                value={newRegion}
                onChange={(e) => setNewRegion(e.target.value as RegionId)}
                className="w-full px-3 py-2 rounded bg-[#0c1016] border border-white/15 text-sm text-white outline-none"
              >
                {Object.values(REGIONS).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1.5">Visibility</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsPublic(true)}
                  className={`flex-1 py-2 rounded text-xs flex items-center justify-center gap-1.5 border cursor-pointer ${
                    isPublic
                      ? 'bg-cyan-600 border-cyan-400 text-white'
                      : 'bg-[#0c1016] border-white/10 text-slate-300'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" /> Public
                </button>
                <button
                  type="button"
                  onClick={() => setIsPublic(false)}
                  className={`flex-1 py-2 rounded text-xs flex items-center justify-center gap-1.5 border cursor-pointer ${
                    !isPublic
                      ? 'bg-amber-600 border-amber-400 text-white'
                      : 'bg-[#0c1016] border-white/10 text-slate-300'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" /> Private
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full py-2.5 rounded bg-red-600 hover:bg-red-500 text-white font-display font-bold text-sm cursor-pointer"
            >
              {creating ? 'Creating Server...' : 'Create & Deploy Squad'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
