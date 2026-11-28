import Phaser from 'phaser';

/**
 * Small procedural textures for particles, projectiles and decals. Generated
 * once at runtime with Canvas 2D: crisp at any quality preset and zero download.
 */

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: Draw): void {
  if (scene.textures.exists(key)) {
    return;
  }
  const texture = scene.textures.createCanvas(key, w, h);
  if (!texture) {
    return;
  }
  const ctx = texture.getContext();
  ctx.clearRect(0, 0, w, h);
  draw(ctx, w, h);
  texture.refresh();
}

function radial(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, stops: Array<[number, string]>): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [o, c] of stops) {
    g.addColorStop(o, c);
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createProceduralTextures(scene: Phaser.Scene): void {
  make(scene, 'fx_dot', 32, 32, (ctx) => radial(ctx, 16, 16, 16, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.75)'], [1, 'rgba(255,255,255,0)']]));
  make(scene, 'fx_glow', 128, 128, (ctx) => radial(ctx, 64, 64, 64, [[0, 'rgba(255,255,255,0.9)'], [0.25, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]));
  make(scene, 'fx_hard', 12, 12, (ctx) => radial(ctx, 6, 6, 6, [[0, 'rgba(255,255,255,1)'], [0.7, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]));
  make(scene, 'fx_spark', 48, 48, (ctx) => {
    ctx.translate(24, 24);
    for (let i = 0; i < 4; i += 1) {
      ctx.rotate(Math.PI / 4);
      const g = ctx.createLinearGradient(-24, 0, 24, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(255,255,255,1)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-24, i % 2 === 0 ? -2.2 : -1.2, 48, i % 2 === 0 ? 4.4 : 2.4);
    }
    radial(ctx, 0, 0, 7, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]);
  });
  make(scene, 'fx_ring', 128, 128, (ctx) => {
    ctx.strokeStyle = 'rgba(255,255,255,1)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(64, 64, 52, 0, Math.PI * 2);
    ctx.stroke();
  });
  make(scene, 'fx_smoke', 64, 64, (ctx) => {
    const rnd = seeded(7);
    for (let i = 0; i < 9; i += 1) {
      const x = 32 + (rnd() - 0.5) * 26;
      const y = 32 + (rnd() - 0.5) * 26;
      radial(ctx, x, y, 14 + rnd() * 10, [[0, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]);
    }
  });
  make(scene, 'fx_streak', 64, 8, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,1)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(32, 4, 32, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  make(scene, 'fx_slash', 128, 128, (ctx) => {
    ctx.translate(64, 64);
    for (let i = 0; i < 12; i += 1) {
      const t = i / 11;
      ctx.strokeStyle = `rgba(255,255,255,${0.08 + t * 0.6})`;
      ctx.lineWidth = 2 + t * 7;
      ctx.beginPath();
      ctx.arc(0, 0, 50 - t * 4, -1.9 + t * 0.12, 0.9 - t * 0.1);
      ctx.stroke();
    }
  });
  make(scene, 'fx_shard', 16, 32, (ctx) => {
    ctx.fillStyle = 'rgba(255,255,255,1)';
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(15, 16);
    ctx.lineTo(8, 32);
    ctx.lineTo(1, 16);
    ctx.closePath();
    ctx.fill();
  });
  make(scene, 'fx_leaf', 16, 10, (ctx) => {
    ctx.fillStyle = 'rgba(255,255,255,1)';
    ctx.beginPath();
    ctx.ellipse(8, 5, 7, 3.5, 0.3, 0, Math.PI * 2);
    ctx.fill();
  });
  make(scene, 'fx_rune', 160, 160, (ctx) => {
    ctx.translate(80, 80);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 60, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 12; i += 1) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 12);
      ctx.beginPath();
      ctx.moveTo(0, -60);
      ctx.lineTo(-5, -70);
      ctx.moveTo(0, -60);
      ctx.lineTo(5, -70);
      ctx.moveTo(-3, -64);
      ctx.lineTo(3, -64);
      ctx.stroke();
      ctx.restore();
    }
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 6; i += 1) {
      const a = (i * Math.PI * 2) / 6 - Math.PI / 2;
      const r = 52;
      if (i === 0) {
        ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      } else {
        ctx.lineTo(Math.cos(a * 2) * r, Math.sin(a * 2) * r);
      }
    }
    ctx.stroke();
  });
  make(scene, 'fx_cross', 32, 32, (ctx) => {
    ctx.fillStyle = 'rgba(255,255,255,1)';
    ctx.fillRect(13, 2, 6, 28);
    ctx.fillRect(2, 13, 28, 6);
  });

  // Projectiles (pointing +X).
  make(scene, 'proj_arrow', 46, 10, (ctx) => {
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(4, 5);
    ctx.lineTo(38, 5);
    ctx.stroke();
    ctx.fillStyle = '#d8dde3';
    ctx.beginPath();
    ctx.moveTo(46, 5);
    ctx.lineTo(36, 1);
    ctx.lineTo(37, 5);
    ctx.lineTo(36, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f2ead8';
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.lineTo(10, 5);
    ctx.lineTo(0, 9);
    ctx.lineTo(4, 5);
    ctx.closePath();
    ctx.fill();
  });
  make(scene, 'proj_bolt', 74, 16, (ctx) => {
    ctx.fillStyle = '#7a5532';
    ctx.fillRect(6, 6, 54, 4);
    ctx.fillStyle = '#c9d1db';
    ctx.beginPath();
    ctx.moveTo(74, 8);
    ctx.lineTo(56, 1);
    ctx.lineTo(59, 8);
    ctx.lineTo(56, 15);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e9dcc0';
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(14, 8);
    ctx.lineTo(0, 14);
    ctx.closePath();
    ctx.fill();
  });
  make(scene, 'proj_harpoon', 84, 20, (ctx) => {
    ctx.fillStyle = '#5b4632';
    ctx.fillRect(4, 8, 62, 4);
    ctx.fillStyle = '#a8c8ff';
    ctx.beginPath();
    ctx.moveTo(84, 10);
    ctx.lineTo(62, 1);
    ctx.lineTo(66, 10);
    ctx.lineTo(62, 19);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#e3f2ff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(18, 10);
    ctx.lineTo(26, 4);
    ctx.lineTo(34, 15);
    ctx.lineTo(44, 5);
    ctx.lineTo(54, 14);
    ctx.stroke();
  });
  const ball = (key: string, size: number, base: string, light: string, dark: string) =>
    make(scene, key, size, size, (ctx) => {
      const r = size / 2;
      const g = ctx.createRadialGradient(r * 0.7, r * 0.6, r * 0.1, r, r, r);
      g.addColorStop(0, light);
      g.addColorStop(0.45, base);
      g.addColorStop(1, dark);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(r, r, r - 1, 0, Math.PI * 2);
      ctx.fill();
    });
  ball('proj_cannonball', 22, '#3b3f46', '#9aa3ad', '#121418');
  ball('proj_bomb', 22, '#2d2a28', '#8a7f72', '#0e0c0b');
  ball('proj_rock', 34, '#6b5d52', '#b09a86', '#2b211b');
  make(scene, 'proj_orb', 36, 36, (ctx) => radial(ctx, 18, 18, 18, [[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,0.95)'], [0.55, 'rgba(255,255,255,0.4)'], [1, 'rgba(255,255,255,0)']]));
  make(scene, 'proj_bullet', 40, 8, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 40, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.7, 'rgba(255,240,200,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,1)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(20, 4, 20, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  make(scene, 'proj_hex', 40, 40, (ctx) => {
    radial(ctx, 20, 20, 20, [[0, 'rgba(255,255,255,0.95)'], [0.4, 'rgba(255,255,255,0.5)'], [1, 'rgba(255,255,255,0)']]);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 40; i += 1) {
      const a = i * 0.45;
      const r = 3 + i * 0.36;
      ctx.lineTo(20 + Math.cos(a) * r, 20 + Math.sin(a) * r);
    }
    ctx.stroke();
  });

  // Faction identification pips (shape differs, not just colour).
  make(scene, 'pip_player', 16, 18, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#10141c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(2, 2);
    ctx.lineTo(14, 2);
    ctx.lineTo(14, 9);
    ctx.quadraticCurveTo(14, 15, 8, 17);
    ctx.quadraticCurveTo(2, 15, 2, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });
  make(scene, 'pip_ai', 18, 18, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#10141c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(9, 1);
    ctx.lineTo(12, 6);
    ctx.lineTo(17, 9);
    ctx.lineTo(12, 12);
    ctx.lineTo(9, 17);
    ctx.lineTo(6, 12);
    ctx.lineTo(1, 9);
    ctx.lineTo(6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });
  make(scene, 'bird', 24, 12, (ctx) => {
    ctx.strokeStyle = 'rgba(30,30,40,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(1, 3);
    ctx.quadraticCurveTo(7, 0, 12, 7);
    ctx.quadraticCurveTo(17, 0, 23, 3);
    ctx.stroke();
  });
  make(scene, 'bird_down', 24, 12, (ctx) => {
    ctx.strokeStyle = 'rgba(30,30,40,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(1, 10);
    ctx.quadraticCurveTo(7, 6, 12, 5);
    ctx.quadraticCurveTo(17, 6, 23, 10);
    ctx.stroke();
  });
  make(scene, 'vignette', 256, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 110, 60, 128, 128, 190);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  });
  make(scene, 'gradient_v', 4, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(255,255,255,1)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 256);
  });
}

/** Builds a copy of `sourceKey` whose left part fades out (used for the right-hand faction's environment). */
export function createFadedTexture(scene: Phaser.Scene, sourceKey: string, targetKey: string, fadeStart: number, fadeEnd: number): string {
  if (scene.textures.exists(targetKey)) {
    return targetKey;
  }
  const source = scene.textures.get(sourceKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const w = source.width;
  const h = source.height;
  const texture = scene.textures.createCanvas(targetKey, w, h);
  if (!texture) {
    return sourceKey;
  }
  const ctx = texture.getContext();
  ctx.drawImage(source, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  const g = ctx.createLinearGradient(w * fadeStart, 0, w * fadeEnd, 0);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  texture.refresh();
  return targetKey;
}
