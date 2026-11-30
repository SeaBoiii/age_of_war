import Phaser from 'phaser';
import { WORLD_HEIGHT, WORLD_WIDTH } from './constants/balance';
import { BattleScene } from './scenes/BattleScene';
import { QUALITY_PRESETS } from './view/quality';
import type { GameBridge } from '../state/gameBridge';

export function createPhaserGame(parent: HTMLDivElement, bridge: GameBridge): Phaser.Game {
  const scale = QUALITY_PRESETS[bridge.getState().settings.quality].resolutionScale;
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: '#141a26',
    width: Math.round(WORLD_WIDTH * scale),
    height: Math.round(WORLD_HEIGHT * scale),
    scene: [new BattleScene(bridge)],
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    loader: {
      // Relative asset URLs resolve under the Vite base path (GitHub Pages sub-directory).
      baseURL: import.meta.env.BASE_URL,
      maxParallelDownloads: 8,
    },
    render: {
      antialias: true,
      pixelArt: false,
      roundPixels: false,
      powerPreference: 'high-performance',
    },
    fps: {
      target: 60,
      smoothStep: true,
    },
    disableContextMenu: true,
    banner: false,
  });
}
