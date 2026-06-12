import type { HudSnapshot } from '../game/types';

const MAX_STARS = 5;

export function Hud({ hud }: { hud: HudSnapshot }) {
  if (hud.mode === 'title') {
    return (
      <div className="overlay title-screen">
        <div className="title-block">
          <h1 className="game-title">
            <span className="title-react">REACT</span>
            <span className="title-gta">GTA</span>
          </h1>
          <p className="tagline">WELCOME TO PROCEDURE CITY. EVERYTHING HERE IS A CRIME.</p>
          <div className="controls-card">
            <div><kbd>WASD</kbd> MOVE / DRIVE</div>
            <div><kbd>MOUSE</kbd> AIM + SHOOT</div>
            <div><kbd>E</kbd> JACK / EXIT CAR</div>
            <div><kbd>SPACE</kbd> HANDBRAKE</div>
            <div><kbd>SHIFT</kbd> SPRINT</div>
          </div>
          <p className="press-start">PRESS ANY KEY TO CAUSE TROUBLE</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="hud-topleft">
        <div className="money">
          ${String(hud.money).padStart(8, '0')}
        </div>
        <div className="health-shell">
          <div
            className={`health-fill${hud.hp <= 30 ? ' health-low' : ''}`}
            style={{ width: `${hud.hp}%` }}
          />
          <span className="health-label">{hud.hp}</span>
        </div>
      </div>

      <div className="hud-stars" aria-label={`wanted level ${hud.stars}`}>
        {Array.from({ length: MAX_STARS }, (_, i) => (
          <span key={i} className={i < hud.stars ? 'star on' : 'star'}>
            ★
          </span>
        ))}
      </div>

      {hud.prompt && <div className="hud-prompt">{hud.prompt}</div>}

      {hud.mode === 'dead' && (
        <div className="overlay wasted-screen">
          <div className="wasted-text">WASTED</div>
          <div className="wasted-sub">PRESS R FOR ANOTHER LIFE</div>
        </div>
      )}
    </>
  );
}
