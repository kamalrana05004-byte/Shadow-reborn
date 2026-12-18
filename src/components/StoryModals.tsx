import React from 'react';
import { Award, FileText, Flame, Hammer, Heart, Shield, ShoppingBag, X } from 'lucide-react';
import { STRUCTURE_RECIPES } from '../game/data/gameData';
import { IntelDocument, NpcSurvivor, StructureType } from '../game/types';

interface NpcModalProps {
  npc: NpcSurvivor;
  salvage: number;
  onBuyItem: (itemId: string, cost: number) => void;
  onClose: () => void;
}

export const NpcDialogueModal: React.FC<NpcModalProps> = ({
  npc,
  salvage,
  onBuyItem,
  onClose,
}) => {
  const stock = [
    { itemId: 'medkit', name: 'Field Medkit', desc: '+60 HP & Cure Injury', cost: 45 },
    { itemId: 'rifle_ammo', name: '5.56mm Ammo Box', desc: '+45 Reserve Rounds', cost: 30 },
    { itemId: 'frag_grenade', name: 'M67 Frag Grenade', desc: '+1 Explosive Grenade', cost: 40 },
    { itemId: 'kevlar_plate', name: 'Kevlar Armor Plate', desc: '+50 Ballistic Armor', cost: 60 },
  ];

  return (
    <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-[#0e1218] border border-emerald-500/35 rounded-lg overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 bg-[#121720] border-b border-white/10">
          <div>
            <span className="text-[11px] font-mono-tabular text-emerald-400 uppercase">{npc.role}</span>
            <h2 className="font-display text-xl font-bold text-white">{npc.name}</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3.5 rounded bg-[#141a24] border border-white/10 space-y-2 text-sm text-slate-200">
            <p className="italic text-emerald-300">&ldquo;{npc.greeting}&rdquo;</p>
            <p className="text-xs text-slate-300 leading-relaxed">{npc.storyLine}</p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="font-display font-semibold text-sm text-white flex items-center gap-1.5">
                <ShoppingBag className="w-4 h-4 text-amber-400" /> Settlement Supply Exchange
              </span>
              <span className="font-mono-tabular text-xs text-amber-400">
                Your Salvage: {salvage}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {stock.map((s) => (
                <div key={s.itemId} className="p-3 rounded bg-[#141923] border border-white/10 flex flex-col justify-between gap-2">
                  <div>
                    <div className="font-display font-semibold text-sm text-white">{s.name}</div>
                    <div className="text-[11px] text-slate-400">{s.desc}</div>
                  </div>
                  <button
                    onClick={() => onBuyItem(s.itemId, s.cost)}
                    disabled={salvage < s.cost}
                    className={`py-1.5 rounded text-xs font-semibold cursor-pointer ${
                      salvage >= s.cost
                        ? 'bg-amber-500 hover:bg-amber-400 text-black'
                        : 'bg-white/5 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    Trade ({s.cost} Salvage)
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface IntelModalProps {
  doc: IntelDocument;
  onClose: () => void;
}

export const IntelLogModal: React.FC<IntelModalProps> = ({ doc, onClose }) => (
  <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
    <div className="w-full max-w-lg bg-[#0e1218] border border-cyan-500/40 rounded-lg overflow-hidden shadow-2xl">
      <div className="flex items-center justify-between px-5 py-4 bg-[#101822] border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <FileText className="w-5 h-5 text-cyan-400" />
          <div>
            <span className="text-[10px] font-mono-tabular text-cyan-400 uppercase">{doc.classification}</span>
            <h2 className="font-display text-lg font-bold text-white">{doc.title}</h2>
          </div>
        </div>
        <button onClick={onClose} className="p-1.5 rounded bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-5 space-y-4">
        <p className="text-sm text-slate-200 leading-relaxed">{doc.content}</p>
        <div className="flex items-center justify-between pt-3 border-t border-white/10 text-xs font-mono-tabular text-slate-400">
          <span>Author: {doc.author}</span>
          <span className="text-emerald-400">+90 XP Recovered</span>
        </div>
        <button
          onClick={onClose}
          className="w-full py-2 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-display font-semibold text-xs cursor-pointer"
        >
          Archive & Continue
        </button>
      </div>
    </div>
  </div>
);

interface BuildModalProps {
  salvage: number;
  steelCount: number;
  onBuild: (type: StructureType) => void;
  onClose: () => void;
}

export const BaseBuildModal: React.FC<BuildModalProps> = ({
  salvage,
  steelCount,
  onBuild,
  onClose,
}) => (
  <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
    <div className="w-full max-w-2xl bg-[#0e1218] border border-amber-500/35 rounded-lg overflow-hidden shadow-2xl">
      <div className="flex items-center justify-between px-5 py-4 bg-[#121720] border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <Hammer className="w-5 h-5 text-amber-400" />
          <div>
            <h2 className="font-display text-lg font-bold text-white">Tactical Base Construction</h2>
            <p className="text-xs font-mono-tabular text-slate-400">
              Available: {salvage} Salvage · {steelCount} Salvaged Steel
            </p>
          </div>
        </div>
        <button onClick={onClose} className="p-1.5 rounded bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
        {STRUCTURE_RECIPES.map((rec) => {
          const canAfford = salvage >= rec.salvageCost && steelCount >= rec.steelCost;
          return (
            <div key={rec.type} className="p-4 rounded bg-[#141923] border border-white/10 flex flex-col justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-sm text-white">{rec.name}</h3>
                <p className="text-xs text-slate-400 mt-1">{rec.description}</p>
              </div>
              <div>
                <div className="text-[11px] font-mono-tabular text-amber-400 mb-2">
                  Cost: {rec.salvageCost} Salvage {rec.steelCost > 0 ? `· ${rec.steelCost} Steel` : ''}
                </div>
                <button
                  onClick={() => {
                    onBuild(rec.type);
                    onClose();
                  }}
                  disabled={!canAfford}
                  className={`w-full py-2 rounded text-xs font-display font-semibold cursor-pointer ${
                    canAfford
                      ? 'bg-amber-500 hover:bg-amber-400 text-black'
                      : 'bg-white/5 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  Deploy Structure Ahead
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  </div>
);

interface EndingModalProps {
  onSelectEnding: (choice: 'destroy_veil' | 'reclaim_cure') => void;
}

export const BossEndingModal: React.FC<EndingModalProps> = ({ onSelectEnding }) => (
  <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
    <div className="w-full max-w-2xl bg-[#0e1218] border border-red-500/45 rounded-lg overflow-hidden shadow-2xl">
      <div className="px-6 py-5 bg-[#160d11] border-b border-white/10">
        <div className="flex items-center gap-2 text-amber-400 text-xs font-mono-tabular uppercase mb-1">
          <Award className="w-4 h-4" /> Alpha Behemoth Neutralized · Final Protocol
        </div>
        <h2 className="font-display text-2xl font-bold text-white">Decide the Future of Humanity</h2>
        <p className="text-sm text-slate-300 mt-2 leading-relaxed">
          Inside Secret Laboratory 09, the Alpha Behemoth&apos;s containment core pulses with both the Black Veil bioweapon
          and the unrefined genetic cure. Choose how Shadow Reborn ends:
        </p>
      </div>

      <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          onClick={() => onSelectEnding('destroy_veil')}
          className="p-4 rounded bg-[#181216] hover:bg-[#24161b] border border-red-500/40 text-left flex flex-col justify-between gap-3 cursor-pointer"
        >
          <div>
            <div className="flex items-center gap-2 font-display font-bold text-base text-red-400">
              <Flame className="w-4 h-4" /> Ending I: Ashes of Freedom
            </div>
            <p className="text-xs text-slate-300 mt-2 leading-relaxed">
              Detonate Lab 09 and purge the Black Veil core forever so no faction can weaponize the outbreak again.
            </p>
          </div>
          <span className="text-xs font-mono-tabular text-amber-400">+1,000 Salvage · +500 XP</span>
        </button>

        <button
          onClick={() => onSelectEnding('reclaim_cure')}
          className="p-4 rounded bg-[#101918] hover:bg-[#142422] border border-emerald-500/40 text-left flex flex-col justify-between gap-3 cursor-pointer"
        >
          <div>
            <div className="flex items-center gap-2 font-display font-bold text-base text-emerald-400">
              <Heart className="w-4 h-4" /> Ending II: Dawn of Humanity
            </div>
            <p className="text-xs text-slate-300 mt-2 leading-relaxed">
              Stabilize the cure sequence and broadcast the formula to every surviving settlement across the five regions.
            </p>
          </div>
          <span className="text-xs font-mono-tabular text-emerald-400">+50 Max Health · +500 XP</span>
        </button>
      </div>

      <div className="px-6 py-3 bg-[#0a0d12] border-t border-white/10 text-xs text-slate-400 flex items-center gap-2">
        <Shield className="w-3.5 h-3.5 text-slate-400" />
        After choosing, you may continue exploring the open world, building bases, and playing Co-Op.
      </div>
    </div>
  </div>
);
