import { CAR_MAX_SPEED, GRID, TILE, WORLD } from './constants';
import { generateCity, randomTileOfType, SIDEWALK } from './city';
import { makeRng } from './rng';
import { Input } from './input';
import { Sfx } from './audio';
import { makeWanted, updateWanted } from './wanted';
import { carSpeed, ensureTraffic, playerPos, spawnTrafficCar, updateCars } from './cars';
import { ensurePeds, updatePeds } from './peds';
import { ensurePolice, updateFootCops } from './police';
import { updateBullets } from './bullets';
import { updateParticles } from './particles';
import { updatePlayer } from './player';
import { createGround, createMinimap, drawFrame } from './render';
import type { GameState, HudSnapshot } from './types';

export class Game {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private input = new Input();
  private sfx = new Sfx();
  private state: GameState;
  private ground: HTMLCanvasElement;
  private minimap: HTMLCanvasElement;
  private raf = 0;
  private lastT = 0;
  private cssW = 0;
  private cssH = 0;
  private dpr = 1;
  private spawnTimer = 0;
  private lastHudJson = '';
  private onHud: (h: HudSnapshot) => void;
  private onResize = () => this.resize();

  constructor(canvas: HTMLCanvasElement, onHud: (h: HudSnapshot) => void) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.onHud = onHud;
    this.state = this.makeState();
    this.ground = createGround(this.state.city);
    this.minimap = createMinimap(this.state.city);
    this.input.attach(canvas);
    window.addEventListener('resize', this.onResize);
    this.resize();
  }

  private makeState(): GameState {
    const rng = makeRng((Math.random() * 2 ** 31) | 0);
    const city = generateCity(rng);

    // spawn on a sidewalk near the middle of town
    let spawn = { x: WORLD / 2, y: WORLD / 2 };
    for (let i = 0; i < 80; i++) {
      const p = randomTileOfType(city, rng, SIDEWALK);
      if (p && Math.hypot(p.x - WORLD / 2, p.y - WORLD / 2) < 900) {
        spawn = p;
        break;
      }
    }

    const s: GameState = {
      t: 0,
      mode: 'title',
      city,
      rng,
      player: { x: spawn.x, y: spawn.y, angle: 0, hp: 100, carId: null, fireCd: 0, lastHitT: -10 },
      cars: [],
      peds: [],
      bullets: [],
      particles: [],
      decals: [],
      pickups: [],
      camera: { x: spawn.x, y: spawn.y, zoom: 0.85, shake: 0, viewW: 0, viewH: 0 },
      wanted: makeWanted(),
      money: 0,
      prompt: '',
      nextId: 1,
      sfx: this.sfx,
    };

    // pickups scattered on sidewalks
    for (let i = 0; i < 26; i++) {
      const p = randomTileOfType(city, rng, SIDEWALK);
      if (p) s.pickups.push({ x: p.x, y: p.y, kind: i < 18 ? 'cash' : 'health', taken: false });
    }

    // a few parked cars near spawn so the fun starts immediately
    for (let i = 0; i < 5; i++) {
      const before = s.cars.length;
      spawnTrafficCar(s, 90, 480);
      if (s.cars.length > before) {
        const car = s.cars[s.cars.length - 1];
        car.traffic = null;
        car.vx = 0;
        car.vy = 0;
      }
    }
    return s;
  }

  /** Dev-only access for debugging from the console. */
  get debug(): GameState {
    return this.state;
  }

  start(): void {
    this.lastT = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.input.detach();
    this.sfx.engineStop();
    window.removeEventListener('resize', this.onResize);
  }

  private reset(): void {
    this.sfx.engineStop();
    this.state = this.makeState();
    this.state.mode = 'play';
    this.ground = createGround(this.state.city);
    this.minimap = createMinimap(this.state.city);
  }

  private resize(): void {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cssW = window.innerWidth;
    this.cssH = window.innerHeight;
    this.canvas.width = Math.floor(this.cssW * this.dpr);
    this.canvas.height = Math.floor(this.cssH * this.dpr);
    this.canvas.style.width = `${this.cssW}px`;
    this.canvas.style.height = `${this.cssH}px`;
  }

  private loop = (now: number): void => {
    const dt = Math.min(0.04, (now - this.lastT) / 1000);
    this.lastT = now;
    this.update(dt);
    drawFrame(this.ctx, this.state, this.ground, this.minimap, this.cssW, this.cssH, this.dpr);
    this.pushHud();
    this.input.endFrame();
    this.raf = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    const s = this.state;
    s.t += dt;

    if (s.mode === 'title' && this.input.anyInput) {
      s.mode = 'play';
      this.sfx.unlock();
    }
    if (s.mode === 'dead' && this.input.justPressed('r')) {
      this.reset();
      return;
    }

    const cam = s.camera;
    const worldMouse = {
      x: cam.x + (this.input.mouseX - this.cssW / 2) / cam.zoom,
      y: cam.y + (this.input.mouseY - this.cssH / 2) / cam.zoom,
    };

    if (s.mode === 'play') updatePlayer(s, this.input, worldMouse, dt);

    updateCars(s, dt);
    updatePeds(s, dt);
    updateFootCops(s, dt);
    updateBullets(s, dt);
    updateParticles(s, dt);
    updateWanted(s.wanted, s.t);

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = 0.4;
      ensureTraffic(s);
      ensurePeds(s);
      if (s.mode === 'play') ensurePolice(s);
    }

    this.updateCamera(dt);
  }

  private updateCamera(dt: number): void {
    const s = this.state;
    const cam = s.camera;
    let tx: number;
    let ty: number;
    let tZoom: number;

    if (s.mode === 'title') {
      // attract-mode drift around the city center
      tx = WORLD / 2 + Math.cos(s.t * 0.08) * GRID * TILE * 0.22;
      ty = WORLD / 2 + Math.sin(s.t * 0.06) * GRID * TILE * 0.22;
      tZoom = 0.8;
    } else {
      const pos = playerPos(s);
      tx = pos.x;
      ty = pos.y;
      const car = s.player.carId !== null ? s.cars.find((c) => c.id === s.player.carId) : null;
      if (car) {
        tx += car.vx * 0.35;
        ty += car.vy * 0.35;
        tZoom = Math.max(0.62, 0.95 - (carSpeed(car) / CAR_MAX_SPEED) * 0.3);
      } else {
        tZoom = 1.05;
      }
    }

    const k = Math.min(1, 4.5 * dt);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
    cam.zoom += (tZoom - cam.zoom) * Math.min(1, 2.5 * dt);
    cam.shake = Math.max(0, cam.shake - cam.shake * 5 * dt - 2 * dt);
  }

  private pushHud(): void {
    const s = this.state;
    const snap: HudSnapshot = {
      mode: s.mode,
      hp: Math.max(0, Math.ceil(s.player.hp)),
      money: s.money,
      stars: s.wanted.stars,
      prompt: s.prompt,
      inCar: s.player.carId !== null,
    };
    const json = JSON.stringify(snap);
    if (json !== this.lastHudJson) {
      this.lastHudJson = json;
      this.onHud(snap);
    }
  }
}
