import { useEffect, useMemo, useRef } from 'react';
import { AudioEngine } from '../../audio/AudioEngine';
import { FACTION_PALETTES } from '../../game/view/theme';
import { gameBridge } from '../../state/gameBridge';
import type { GameUiState } from '../../state/types';
import { EyeIcon, HomeIcon } from '../icons';

const px = (n: number) => `calc(var(--u) * ${n})`;

function teamColors(palette: GameUiState['progress']['cosmetics']['palette']): { player: string; ai: string } {
  return {
    player: FACTION_PALETTES[palette].css,
    ai: palette === 'crimson' ? FACTION_PALETTES.azure.css : FACTION_PALETTES.crimson.css,
  };
}

/**
 * The lane map: the whole battlefield in one strip, drawn every frame from the scene's live view.
 * Shows both strongholds, the relic, every unit and your current view; click or drag to look there.
 */
export function LaneMap({ state }: { state: GameUiState }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const palette = state.progress.cosmetics.palette;
  const colors = useMemo(() => teamColors(palette), [palette]);
  const colorsRef = useRef(colors);
  const draggingRef = useRef(false);
  useEffect(() => {
    colorsRef.current = colors;
  }, [colors]);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const canvas = canvasRef.current;
      const live = gameBridge.live;
      if (!canvas || !live.active) {
        return;
      }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return;
      }
      const pad = h * 0.9;
      const toX = (x: number) => pad + (x / live.worldWidth) * (w - pad * 2);
      const mid = h * 0.58;
      ctx.clearRect(0, 0, w, h);
      // Lane track.
      const track = ctx.createLinearGradient(0, mid - h * 0.12, 0, mid + h * 0.12);
      track.addColorStop(0, 'rgba(255,236,190,0.28)');
      track.addColorStop(1, 'rgba(120,90,50,0.35)');
      ctx.fillStyle = track;
      ctx.beginPath();
      ctx.roundRect(pad * 0.6, mid - h * 0.1, w - pad * 1.2, h * 0.2, h * 0.1);
      ctx.fill();
      // Current view.
      const v0 = toX(Math.max(0, live.viewLeft));
      const v1 = toX(Math.min(live.worldWidth, live.viewLeft + live.viewWidth));
      ctx.fillStyle = 'rgba(255, 224, 122, 0.16)';
      ctx.strokeStyle = 'rgba(255, 224, 122, 0.95)';
      ctx.lineWidth = Math.max(1.5, h * 0.06);
      ctx.beginPath();
      ctx.roundRect(v0, h * 0.1, Math.max(4, v1 - v0), h * 0.8, h * 0.18);
      ctx.fill();
      ctx.stroke();
      // Relic.
      const rx = toX(live.relicX);
      const owner = live.relicOwner;
      ctx.fillStyle = owner === 'player' ? colorsRef.current.player : owner === 'ai' ? colorsRef.current.ai : '#ffe07a';
      ctx.strokeStyle = '#07090f';
      ctx.lineWidth = Math.max(1, h * 0.05);
      ctx.beginPath();
      ctx.moveTo(rx, mid - h * 0.26);
      ctx.lineTo(rx + h * 0.16, mid);
      ctx.lineTo(rx, mid + h * 0.26);
      ctx.lineTo(rx - h * 0.16, mid);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Units.
      const r = Math.max(1.6, h * 0.085);
      for (let i = 0; i < live.unitCount; i += 1) {
        const x = toX(live.units[i * 3]!);
        const side = live.units[i * 3 + 1]!;
        const flying = live.units[i * 3 + 2]! > 0;
        ctx.fillStyle = side === 0 ? colorsRef.current.player : colorsRef.current.ai;
        ctx.beginPath();
        ctx.arc(x, flying ? mid - h * 0.24 : mid + (side === 0 ? -1 : 1) * h * 0.04, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Strongholds.
      for (const [index, color] of [[0, colorsRef.current.player], [1, colorsRef.current.ai]] as const) {
        const bx = toX(live.bases[index]!);
        const s = h * 0.34;
        ctx.fillStyle = color;
        ctx.strokeStyle = '#07090f';
        ctx.lineWidth = Math.max(1.2, h * 0.06);
        ctx.beginPath();
        ctx.moveTo(bx - s, mid - s * 0.9);
        ctx.lineTo(bx + s, mid - s * 0.9);
        ctx.lineTo(bx + s, mid + s * 0.2);
        ctx.quadraticCurveTo(bx + s * 0.8, mid + s * 0.9, bx, mid + s * 1.15);
        ctx.quadraticCurveTo(bx - s * 0.8, mid + s * 0.9, bx - s, mid + s * 0.2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const jumpFromEvent = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const padCss = rect.height * 0.9;
    const t = (event.clientX - rect.left - padCss) / Math.max(1, rect.width - padCss * 2);
    const x = Math.max(0, Math.min(1, t)) * gameBridge.live.worldWidth;
    gameBridge.dispatch({ type: 'camera', action: 'jump', x });
  };

  const hud = state.hud;
  if (!hud) {
    return null;
  }
  const follow = gameBridge.live.follow;
  return (
    <div className="lane-map pointer-events-auto" role="group" aria-label="Battlefield map">
      <button type="button" className="lane-map-btn" title="Back to your stronghold (Home)" aria-label="Back to your stronghold"
        onClick={() => { AudioEngine.instance.ui('click'); gameBridge.dispatch({ type: 'camera', action: 'home' }); }}>
        <HomeIcon size={px(1.7)} />
      </button>
      <canvas
        ref={canvasRef}
        className="lane-map-canvas"
        aria-label="Click or drag to look at that part of the battlefield"
        onPointerDown={(event) => {
          draggingRef.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          jumpFromEvent(event);
        }}
        onPointerMove={(event) => {
          if (draggingRef.current) {
            jumpFromEvent(event);
          }
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
      />
      <button type="button" className={`lane-map-btn ${follow ? 'on' : ''}`} title="Follow the front line (C)" aria-pressed={follow} aria-label="Follow the front line"
        onClick={() => { AudioEngine.instance.ui('click'); gameBridge.dispatch({ type: 'camera', action: follow ? 'free' : 'follow' }); }}>
        <EyeIcon size={px(1.7)} />
      </button>
    </div>
  );
}
