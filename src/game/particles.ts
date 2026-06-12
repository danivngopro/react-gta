import type { GameState, Particle } from './types';

const MAX_DECALS = 220;

export function spawnParticle(s: GameState, p: Particle): void {
  if (s.particles.length < 600) s.particles.push(p);
}

export function addDecal(s: GameState, x: number, y: number, r: number, color: string): void {
  s.decals.push({ x, y, r, color });
  if (s.decals.length > MAX_DECALS) s.decals.shift();
}

export function burst(
  s: GameState,
  x: number,
  y: number,
  count: number,
  kind: Particle['kind'],
  color: string,
  speed: number,
  life: number,
  size: number,
): void {
  for (let i = 0; i < count; i++) {
    const a = s.rng() * Math.PI * 2;
    const v = speed * (0.3 + s.rng() * 0.7);
    spawnParticle(s, {
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life: life * (0.5 + s.rng() * 0.5),
      maxLife: life,
      size: size * (0.6 + s.rng() * 0.8),
      color,
      kind,
    });
  }
}

export function sparks(s: GameState, x: number, y: number, n = 6): void {
  burst(s, x, y, n, 'spark', '#ffd866', 220, 0.35, 2.5);
}

export function blood(s: GameState, x: number, y: number, n = 10): void {
  burst(s, x, y, n, 'blood', '#8e1414', 140, 0.5, 3);
  addDecal(s, x, y, 10 + s.rng() * 8, 'rgba(110, 14, 14, 0.75)');
}

export function smokePuff(s: GameState, x: number, y: number): void {
  burst(s, x, y, 1, 'smoke', 'rgba(90,90,95,0.5)', 30, 1.4, 9);
}

export function explosionFx(s: GameState, x: number, y: number): void {
  burst(s, x, y, 26, 'fire', '#ff9b2d', 260, 0.6, 8);
  burst(s, x, y, 18, 'fire', '#ffd23d', 300, 0.45, 6);
  burst(s, x, y, 22, 'smoke', 'rgba(60,60,62,0.6)', 90, 1.8, 14);
  spawnParticle(s, {
    x,
    y,
    vx: 0,
    vy: 0,
    life: 0.18,
    maxLife: 0.18,
    size: 70,
    color: '#fff3c0',
    kind: 'flash',
  });
  addDecal(s, x, y, 42, 'rgba(18, 16, 14, 0.8)');
}

export function updateParticles(s: GameState, dt: number): void {
  const out: Particle[] = [];
  for (const p of s.particles) {
    p.life -= dt;
    if (p.life <= 0) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const damp = p.kind === 'smoke' ? 0.5 : 3;
    p.vx -= p.vx * Math.min(1, damp * dt);
    p.vy -= p.vy * Math.min(1, damp * dt);
    if (p.kind === 'smoke') p.size += 14 * dt;
    out.push(p);
  }
  s.particles = out;
}
