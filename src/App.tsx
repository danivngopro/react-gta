import { useEffect, useRef, useState } from 'react';
import { Game } from './game/Game';
import type { HudSnapshot } from './game/types';
import { Hud } from './hud/Hud';

const INITIAL_HUD: HudSnapshot = {
  mode: 'title',
  hp: 100,
  money: 0,
  stars: 0,
  prompt: '',
  inCar: false,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const game = new Game(canvasRef.current!, setHud);
    game.start();
    if (import.meta.env.DEV) (window as unknown as { __game: Game }).__game = game;
    return () => game.destroy();
  }, []);

  return (
    <div className="app">
      <canvas ref={canvasRef} className="game-canvas" />
      <Hud hud={hud} />
      <div className="crt-overlay" />
    </div>
  );
}
