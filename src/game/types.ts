import type { City } from './city';
import type { Rng } from './rng';
import type { Sfx } from './audio';

export type CarKind = 'sedan' | 'taxi' | 'sport' | 'van' | 'police';

export interface Car {
  id: number;
  kind: CarKind;
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  len: number;
  width: number;
  color: string;
  hp: number;
  wrecked: boolean;
  /** kinematic traffic driver; null once the car is player-driven or disturbed */
  traffic: { dir: { x: number; y: number }; lastDecision: string } | null;
  /** police pursuit driver */
  cop: { stuckTime: number; reverseUntil: number } | null;
  smokeT: number;
}

export type PedState = 'walk' | 'flee' | 'dead';

export interface Ped {
  id: number;
  x: number;
  y: number;
  angle: number;
  state: PedState;
  speed: number;
  target: { x: number; y: number } | null;
  hp: number;
  cop: boolean;
  shootCd: number;
  deadT: number;
  shirt: string;
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  fromCop: boolean;
  dmg: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'spark' | 'smoke' | 'blood' | 'fire' | 'flash';
}

export interface Decal {
  x: number;
  y: number;
  r: number;
  color: string;
}

export interface Pickup {
  x: number;
  y: number;
  kind: 'cash' | 'health';
  taken: boolean;
}

export interface Player {
  x: number;
  y: number;
  angle: number;
  hp: number;
  carId: number | null;
  fireCd: number;
  lastHitT: number;
}

export interface Wanted {
  stars: number;
  lastCrime: number;
}

export interface Camera {
  x: number;
  y: number;
  zoom: number;
  shake: number;
  viewW: number;
  viewH: number;
}

export type Mode = 'title' | 'play' | 'dead';

export interface GameState {
  t: number;
  mode: Mode;
  city: City;
  rng: Rng;
  player: Player;
  cars: Car[];
  peds: Ped[];
  bullets: Bullet[];
  particles: Particle[];
  decals: Decal[];
  pickups: Pickup[];
  camera: Camera;
  wanted: Wanted;
  money: number;
  prompt: string;
  nextId: number;
  sfx: Sfx;
}

export interface HudSnapshot {
  mode: Mode;
  hp: number;
  money: number;
  stars: number;
  prompt: string;
  inCar: boolean;
}
