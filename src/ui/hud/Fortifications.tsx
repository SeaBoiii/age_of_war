import { useState } from 'react';
import { GAME_CONFIG } from '../../game/config/resolveConfig';
import { AGE_IDS, TURRET_ROLE_LABELS, type TurretRole } from '../../game/types';
import { AGE_THEME } from '../../game/view/theme';
import { AudioEngine } from '../../audio/AudioEngine';
import { gameBridge } from '../../state/gameBridge';
import type { BattleHud, GameUiState, TurretOptionHud, TurretSlotHud } from '../../state/types';
import { AgeEmblem, CloseIcon, GoldIcon, LockIcon, TurretRoleGlyph } from '../icons';
import { turretIconUrl } from '../assetUrl';
import { TURRET_ROLE_COLORS } from '../turretStyle';
import { Corners } from '../ornaments';

const px = (n: number) => `calc(var(--u) * ${n})`;
const fs = (min: number, n: number) => `max(${min}px, calc(var(--u) * ${n}))`;
const ROMAN = ['I', 'II', 'III'];


function tap(): void {
  AudioEngine.instance.unlock();
  AudioEngine.instance.ui('click');
}

/** Rendered turret portrait with a role-glyph fallback until the image exists. */
export function TurretPortrait({ turretId, role, size }: { turretId: string; role: TurretRole; size: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="grid place-items-center" style={{ width: size, height: size, color: TURRET_ROLE_COLORS[role] }}>
        <TurretRoleGlyph role={role} size="62%" />
      </span>
    );
  }
  return <img src={turretIconUrl(turretId)} alt="" draggable={false} className="object-contain" style={{ width: size, height: size }} onError={() => setFailed(true)} />;
}

function MkPips({ level, size = 0.8 }: { level: number; size?: number }) {
  return (
    <span className="flex gap-[calc(var(--u)*0.3)]" aria-label={`Mk ${ROMAN[level]}`}>
      {[0, 1, 2].map((l) => (
        <span key={l} className={`mk-pip ${l <= level ? 'on' : ''}`} style={{ width: px(size), height: px(size) }} />
      ))}
    </span>
  );
}

function SlotCard({ slot, hud, selected }: { slot: TurretSlotHud; hud: BattleHud; selected: boolean }) {
  const f = hud.fortifications;
  const isNext = slot.state === 'locked' && slot.slot === f.slotsUnlocked;
  const turret = slot.turret;
  return (
    <button
      type="button"
      className={`slot-card ${selected ? 'selected' : ''} slot-${slot.state} ${turret?.engaged ? 'engaged' : ''}`}
      aria-pressed={selected}
      aria-label={
        turret
          ? `Slot ${slot.slot + 1}: ${turret.name} Mk ${ROMAN[turret.level]}${turret.outdated ? ', outdated' : ''}`
          : slot.state === 'empty'
            ? `Slot ${slot.slot + 1}: empty`
            : `Slot ${slot.slot + 1}: locked`
      }
      onClick={() => {
        tap();
        gameBridge.dispatch({ type: 'set_turret_panel', open: true, slot: slot.slot });
      }}
    >
      <span className="slot-index">{slot.slot + 1}</span>
      {turret ? (
        <>
          <span className="slot-turret"><TurretPortrait turretId={turret.typeId} role={turret.role} size="100%" /></span>
          <span className="absolute bottom-[calc(var(--u)*0.5)] left-1/2 -translate-x-1/2"><MkPips level={turret.level} size={0.7} /></span>
          {turret.outdated && (
            <span className="absolute right-[calc(var(--u)*0.4)] top-[calc(var(--u)*0.4)]" title={`Built in the ${GAME_CONFIG.ages[turret.ageIndex]!.fullName}`}>
              <AgeEmblem age={AGE_IDS[turret.ageIndex]!} size={px(2)} />
            </span>
          )}
        </>
      ) : slot.state === 'empty' ? (
        <span className="slot-plus" aria-hidden="true">+</span>
      ) : (
        <span className="flex flex-col items-center gap-[calc(var(--u)*0.3)] text-[var(--ink-muted)]">
          <LockIcon size={px(2.2)} />
          {isNext && f.unlockCost !== null && (
            <span className="flex items-center gap-0.5 font-bold tabular-nums" style={{ fontSize: fs(9, 1.3), color: hud.gold >= f.unlockCost ? 'var(--gold)' : 'var(--bad)' }}>
              <GoldIcon size="1em" />
              {f.unlockCost}
            </span>
          )}
        </span>
      )}
    </button>
  );
}

function OptionCard({ option, slot }: { option: TurretOptionHud; slot: number }) {
  const color = TURRET_ROLE_COLORS[option.role];
  return (
    <button
      type="button"
      className="turret-option"
      style={{ ['--role' as string]: color }}
      aria-disabled={!option.affordable}
      onClick={() => {
        tap();
        gameBridge.dispatch({ type: 'build_turret', slot, turretId: option.typeId });
      }}
    >
      <span className="portrait-well">
        <TurretPortrait turretId={option.typeId} role={option.role} size="100%" />
      </span>
      <span className="flex min-w-0 flex-col items-start gap-[calc(var(--u)*0.25)] text-left">
        <span className="flex items-center gap-[calc(var(--u)*0.5)] font-display font-bold leading-tight text-[var(--ink)]" style={{ fontSize: fs(11, 1.6) }}>
          {option.older && <AgeEmblem age={AGE_IDS[option.ageIndex]!} size="1.1em" />}
          {option.name}
        </span>
        <span className="role-chip" style={{ fontSize: fs(9, 1.15) }}>
          <TurretRoleGlyph role={option.role} size="1.1em" /> {TURRET_ROLE_LABELS[option.role]}
        </span>
        <span className="leading-snug text-[var(--ink-soft)]" style={{ fontSize: fs(10, 1.25) }}>{option.description}</span>
        <span className="flex gap-[calc(var(--u)*0.8)] tabular-nums text-[var(--ink-muted)]" style={{ fontSize: fs(9, 1.2) }}>
          <span><b className="text-[var(--ink)]">{option.dps}</b> dps</span>
          <span><b className="text-[var(--ink)]">{option.range}</b> range</span>
          <span className={option.canHitFlying ? 'text-[var(--good)]' : 'text-[var(--warn)]'}>{option.canHitFlying ? 'Hits flyers' : 'Ground only'}</span>
        </span>
      </span>
      <span className={`price-tag ${option.affordable ? '' : 'short'}`} style={{ fontSize: fs(11, 1.6) }}>
        <GoldIcon size="1em" /> {option.buildCost}
      </span>
    </button>
  );
}

/** Designs from earlier ages: cheaper and weaker, folded away until asked for. */
function OlderDesigns({ options, slot }: { options: TurretOptionHud[]; slot: number }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="grid gap-[calc(var(--u)*0.8)]">
      <button type="button" className="older-designs-toggle" aria-expanded={open} onClick={() => { tap(); setOpen(!open); }} style={{ fontSize: fs(10, 1.3) }}>
        <span>{open ? '▾' : '▸'} Older designs</span>
        <span className="text-[var(--ink-muted)]">cheaper, weaker - {options.length} from earlier ages</span>
      </button>
      {open && (
        <div className="grid gap-[calc(var(--u)*0.8)] @xl:grid-cols-3">
          {options.map((option) => <OptionCard key={option.typeId} option={option} slot={slot} />)}
        </div>
      )}
    </div>
  );
}

function SlotDetail({ slot, hud }: { slot: TurretSlotHud; hud: BattleHud }) {
  const f = hud.fortifications;
  if (slot.state === 'locked') {
    const isNext = slot.slot === f.slotsUnlocked;
    return (
      <div className="flex flex-col items-center justify-center gap-[calc(var(--u)*1)] py-[calc(var(--u)*1.4)] text-center">
        <p className="text-[var(--ink-soft)]" style={{ fontSize: fs(11, 1.5) }}>
          {isNext ? `Build a platform for a ${['second', 'third', 'fourth', 'fifth'][slot.slot - 1] ?? 'new'} turret.` : `Open slot ${f.slotsUnlocked + 1} first.`}
        </p>
        {isNext && f.unlockCost !== null && (
          <button type="button" className="btn btn-primary" aria-disabled={hud.gold < f.unlockCost} onClick={() => { tap(); gameBridge.dispatch({ type: 'unlock_turret_slot' }); }}>
            Open slot {slot.slot + 1} <span className="flex items-center gap-0.5 tabular-nums"><GoldIcon size="1em" />{f.unlockCost}</span>
          </button>
        )}
        {f.upgradesDisabled && <p className="text-[var(--warn)]" style={{ fontSize: fs(10, 1.3) }}>Iron Bastion: extra slots and upgrades are disabled.</p>}
      </div>
    );
  }
  if (slot.state === 'empty' || !slot.turret) {
    const current = f.options.filter((option) => !option.older);
    const older = f.options.filter((option) => option.older);
    return (
      <div className="grid gap-[calc(var(--u)*0.8)]">
        <div className="grid gap-[calc(var(--u)*0.8)] @xl:grid-cols-3">
          {current.map((option) => <OptionCard key={option.typeId} option={option} slot={slot.slot} />)}
        </div>
        {older.length > 0 && <OlderDesigns options={older} slot={slot.slot} />}
      </div>
    );
  }
  const t = slot.turret;
  const color = TURRET_ROLE_COLORS[t.role];
  const canUpgrade = t.upgradeCost !== null && hud.gold >= t.upgradeCost;
  return (
    <div className="flex flex-wrap items-center gap-[calc(var(--u)*1.6)]" style={{ ['--role' as string]: color }}>
      <span className="portrait-well large">
        <TurretPortrait turretId={t.typeId} role={t.role} size="100%" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-[calc(var(--u)*0.8)]">
          <span className="font-display font-bold text-[var(--ink)]" style={{ fontSize: fs(13, 2.1) }}>{t.name}</span>
          <span className="font-display font-bold" style={{ color: 'var(--gold)', fontSize: fs(11, 1.6) }}>Mk {ROMAN[t.level]}</span>
          <MkPips level={t.level} size={0.9} />
          <span className="role-chip" style={{ fontSize: fs(9, 1.15) }}><TurretRoleGlyph role={t.role} size="1.1em" /> {TURRET_ROLE_LABELS[t.role]}</span>
        </div>
        <div className="mt-[calc(var(--u)*0.5)] flex flex-wrap gap-[calc(var(--u)*1.4)] tabular-nums text-[var(--ink-soft)]" style={{ fontSize: fs(10, 1.4) }}>
          <span><b className="text-[var(--ink)]">{t.dps}</b> dps{t.nextDps !== null && <span className="text-[var(--good)]"> → {t.nextDps}</span>}</span>
          <span><b className="text-[var(--ink)]">{t.range}</b> range</span>
          <span>{t.engaged ? <span className="text-[var(--warn)]">Firing</span> : 'Standing guard'}</span>
        </div>
        {t.outdated && (
          <p className="mt-[calc(var(--u)*0.5)] text-[var(--warn)]" style={{ fontSize: fs(10, 1.3) }}>
            Built in the {GAME_CONFIG.ages[t.ageIndex]!.fullName}. Dismantle it to mount a turret of your current age.
          </p>
        )}
      </div>
      <div className="flex flex-col gap-[calc(var(--u)*0.6)]">
        {t.upgradeCost !== null ? (
          <button type="button" className="btn btn-primary" aria-disabled={!canUpgrade || f.upgradesDisabled} onClick={() => { tap(); gameBridge.dispatch({ type: 'upgrade_turret', slot: slot.slot }); }}>
            Upgrade to Mk {ROMAN[t.level + 1]} <span className="flex items-center gap-0.5 tabular-nums"><GoldIcon size="1em" />{t.upgradeCost}</span>
          </button>
        ) : (
          <span className="text-center font-display font-bold text-[var(--gold)]" style={{ fontSize: fs(11, 1.4) }}>Fully upgraded</span>
        )}
        <button type="button" className="btn btn-ghost" onClick={() => { tap(); gameBridge.dispatch({ type: 'sell_turret', slot: slot.slot }); }}>
          Dismantle <span className="flex items-center gap-0.5 tabular-nums text-[var(--good)]">+{t.sellValue}</span>
        </button>
      </div>
    </div>
  );
}

/** The fortification panel: five turret slots on your fortress and what to do with the selected one. */
export function FortificationPanel({ state, stacked = false }: { state: GameUiState; stacked?: boolean }) {
  const hud = state.hud;
  if (!hud || hud.aiVsAi || !state.turretPanel.open) {
    return null;
  }
  const f = hud.fortifications;
  const selected = f.slots[state.turretPanel.slot] ?? f.slots[0]!;
  const theme = AGE_THEME[AGE_IDS[hud.player.ageIndex]!];
  return (
    <div
      className={stacked ? 'relative px-[calc(var(--u)*2.4)] pt-[calc(var(--u)*3.6)]' : 'fort-host absolute left-1/2 w-[min(96%,calc(var(--u)*120))] -translate-x-1/2'}
      style={{ bottom: stacked ? undefined : px(25) }}
    >
      <div className="frame rise-in p-[calc(var(--u)*1.6)]" role="dialog" aria-label="Fortifications" style={{ ['--age' as string]: theme.css }}>
        <Corners size={px(3)} />
        <div className="mb-[calc(var(--u)*1.2)] flex items-center justify-between gap-3">
          <div>
            <h2 className="title-metal leading-none" style={{ fontSize: fs(16, 2.8) }}>Fortifications</h2>
            <p className="text-[var(--ink-muted)]" style={{ fontSize: fs(10, 1.35) }}>
              {f.slotsUnlocked}/{f.maxSlots} slots open - turret power <b className="text-[var(--ink-soft)]">{f.power}</b> dps. Press 1-5 to pick a slot.
            </p>
          </div>
          <button type="button" className="btn btn-ghost" style={{ padding: '0.45em' }} aria-label="Close fortifications (T)" onClick={() => { tap(); gameBridge.dispatch({ type: 'set_turret_panel', open: false }); }}>
            <CloseIcon size="1.1em" />
          </button>
        </div>
        <div className="mb-[calc(var(--u)*1.4)] grid grid-cols-5 gap-[calc(var(--u)*0.8)]">
          {f.slots.map((slot) => <SlotCard key={slot.slot} slot={slot} hud={hud} selected={slot.slot === selected.slot} />)}
        </div>
        <SlotDetail slot={selected} hud={hud} />
      </div>
    </div>
  );
}
