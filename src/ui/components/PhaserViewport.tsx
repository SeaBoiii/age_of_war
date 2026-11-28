import { useEffect, useRef } from 'react';
import type Phaser from 'phaser';
import { createPhaserGame } from '../../game/createPhaserGame';
import { gameBridge } from '../../state/gameBridge';

export function PhaserViewport() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || gameRef.current) {
      return;
    }
    const game = createPhaserGame(container, gameBridge);
    gameRef.current = game;
    if (import.meta.env.DEV) {
      (window as unknown as { __aowGame?: Phaser.Game }).__aowGame = game;
    }
    // The stage is resized by CSS (aspect-ratio / container queries), which does not always
    // emit a window resize; observe the parent directly so FIT scaling always tracks it.
    const observer = new ResizeObserver(() => game.scale.refresh());
    observer.observe(container);

    return () => {
      observer.disconnect();
      game.destroy(true);
      gameRef.current = null;
    };
  }, []);

  return <div ref={containerRef} className="h-full w-full" />;
}
