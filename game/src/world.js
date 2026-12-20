// The flight model and everything that shares the sky with the plane.
// One job: advance the world one step and report what happened.

import { FLIGHT, SCORE, stageAt } from './config.js';
import { clamp, lerp } from './input.js';

// Deterministic little generator so a stage lays out the same every run.
export function makeRng(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export class World {
  constructor() {
    this.resetRun();
  }

  resetRun() {
    this.score = 0;
    this.bestCombo = 0;
    this.stageIndex = 0;
    this.startStage(0);
  }

  startStage(index) {
    this.stageIndex = index;
    this.stage = stageAt(index);
    this.distance = 0;
    this.ringsThreaded = 0;
    this.combo = 0;
    this.entities = [];
    this.particles = [];
    this.floaters = [];
    this.spawnCursor = 420; // first obstacle a little way out
    this.rng = makeRng(1234 + index * 777);
    this.shake = 0;
    this.flash = 0;
    this.plane = {
      x: 0,               // lateral offset from the course line, -1..1
      alt01: 0.52,        // normalised altitude
      bank: 0,            // visual roll, radians
      pitch: 0,
      speed: FLIGHT.cruiseSpeed,
      heading: 90,        // degrees, drifts as you steer
      fuel: FLIGHT.startFuel,
      hull: FLIGHT.startHull,
      propAngle: 0,
    };
    this.seedScenery();
  }

  // Islands and clouds that are pure scenery, recycled as they pass.
  seedScenery() {
    this.scenery = [];
    for (let i = 0; i < 26; i++) {
      this.scenery.push(this.makeScenery(200 + i * 170));
    }
  }

  makeScenery(z) {
    const kind = this.rng() < 0.55 ? 'island' : 'cloud';
    return {
      kind,
      z,
      x: (this.rng() * 2 - 1) * 2.6,
      size: 0.7 + this.rng() * 1.5,
      seed: this.rng() * 1000,
      lighthouse: kind === 'island' && this.rng() < 0.22,
    };
  }

  spawnAhead() {
    while (this.spawnCursor < this.distance + 2400 && this.spawnCursor < this.stage.length) {
      const z = this.spawnCursor;
      const roll = this.rng();
      const ringX = (this.rng() * 2 - 1) * 0.72;
      const ringAlt = 0.3 + this.rng() * 0.5;
      this.entities.push({ kind: 'ring', z, x: ringX, alt01: ringAlt, done: false, spin: this.rng() * 6 });
      if (roll < this.stage.stormChance) {
        this.entities.push({
          kind: 'storm', z: z + 70, x: clamp(ringX + (this.rng() * 2 - 1) * 0.9, -1, 1),
          alt01: clamp(ringAlt + (this.rng() * 2 - 1) * 0.35, 0.25, 0.9), done: false,
          seed: this.rng() * 1000, bolt: 0,
        });
      } else if (roll < this.stage.stormChance + this.stage.spireChance) {
        this.entities.push({
          kind: 'spire', z: z + 60, x: clamp(ringX + (this.rng() * 2 - 1) * 1.1, -1.1, 1.1),
          height01: 0.35 + this.rng() * 0.45, done: false, seed: this.rng() * 1000,
        });
      }
      if (this.rng() < 0.3) {
        this.entities.push({
          kind: this.rng() < 0.65 ? 'fuel' : 'repair', z: z + 110,
          x: (this.rng() * 2 - 1) * 0.8, alt01: 0.3 + this.rng() * 0.5, done: false, spin: 0,
        });
      }
      this.spawnCursor += this.stage.spawnEvery * (0.85 + this.rng() * 0.4);
    }
  }

  get speed01() {
    return (this.plane.speed - FLIGHT.minSpeed) / (FLIGHT.maxSpeed - FLIGHT.minSpeed);
  }

  get altitudeFeet() {
    return Math.round(FLIGHT.minAltitude + this.plane.alt01 * (FLIGHT.maxAltitude - FLIGHT.minAltitude));
  }

  // Advance one frame. Returns a list of event names for sound and banners.
  step(dt, intent) {
    const events = [];
    const plane = this.plane;
    this.spawnAhead();

    // Throttle: boost and brake move the target speed, the plane eases to it.
    const target = intent.throttle > 0 ? FLIGHT.maxSpeed
      : intent.throttle < 0 ? FLIGHT.minSpeed : FLIGHT.cruiseSpeed;
    plane.speed = lerp(plane.speed, target, Math.min(1, dt * 0.9));
    plane.propAngle += dt * (14 + this.speed01 * 46);

    // Steering banks the plane; altitude answers climb with a little lag.
    plane.x = clamp(plane.x + intent.steer * dt * (0.55 + this.speed01 * 0.5),
      -FLIGHT.lateralLimit, FLIGHT.lateralLimit);
    plane.alt01 = clamp(plane.alt01 + intent.climb * dt * 0.42, 0.06, 0.96);
    plane.bank = lerp(plane.bank, intent.steer * 0.44, Math.min(1, dt * 6));
    plane.pitch = lerp(plane.pitch, intent.climb * 0.3, Math.min(1, dt * 5));
    plane.heading = (plane.heading + intent.steer * dt * 14 + 360) % 360;

    const advance = plane.speed * dt * 1.55;
    const previousDistance = this.distance;
    this.distance += advance;

    // Fuel: boost gulps, cruise sips, braking sips least.
    const drain = intent.throttle > 0 ? FLIGHT.fuelDrainBoost
      : intent.throttle < 0 ? FLIGHT.fuelDrainCruise * 0.55 : FLIGHT.fuelDrainCruise;
    plane.fuel = Math.max(0, plane.fuel - drain * dt);
    if (plane.fuel <= 0) events.push('outOfFuel');

    for (const item of this.scenery) {
      item.z -= advance;
      if (item.z < -160) Object.assign(item, this.makeScenery(item.z + 4400));
    }

    for (const entity of this.entities) {
      // Entities sit on the course; the plane's distance moves past them.
      const before = entity.z - previousDistance;
      const after = entity.z - this.distance;
      if (entity.kind === 'storm' && after < 900 && this.rng() < dt * 0.7) {
        entity.bolt = 0.14;
        if (after < 420) { this.flash = Math.max(this.flash, 0.35); events.push('thunder'); }
      }
      if (entity.bolt > 0) entity.bolt -= dt;
      if (!entity.done && before > 0 && after <= 0) {
        entity.done = true;
        this.resolve(entity, events);
      }
    }
    this.entities = this.entities.filter((e) => e.z - this.distance > -220);

    this.updateParticles(dt);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    this.flash = Math.max(0, this.flash - dt * 1.8);
    if (plane.hull <= 0) events.push('hullGone');
    if (this.distance >= this.stage.length) events.push('stageEnd');
    return events;
  }

  resolve(entity, events) {
    const plane = this.plane;
    const dx = Math.abs(entity.x - plane.x);
    if (entity.kind === 'ring') {
      const dy = Math.abs(entity.alt01 - plane.alt01);
      const miss = Math.hypot(dx, dy * 1.25);
      if (miss < 0.30) {
        this.combo = Math.min(this.combo + 1, SCORE.maxCombo);
        this.bestCombo = Math.max(this.bestCombo, this.combo);
        const gained = SCORE.ring * this.combo;
        this.score += gained;
        this.ringsThreaded += 1;
        plane.fuel = Math.min(FLIGHT.startFuel, plane.fuel + FLIGHT.ringFuelSip);
        this.burst(entity.x, entity.alt01, '#ffd34d', 26);
        this.floatText(`+${gained}`, entity.x, entity.alt01, '#ffe27a');
        events.push('ring');
      } else {
        if (miss < 0.48) {
          this.score += SCORE.nearMiss;
          this.floatText('NEAR MISS +' + SCORE.nearMiss, entity.x, entity.alt01, '#bfe3ff');
          events.push('nearMiss');
        } else {
          events.push('miss');
        }
        this.combo = 0;
      }
    } else if (entity.kind === 'storm') {
      const dy = Math.abs(entity.alt01 - plane.alt01);
      if (dx < 0.42 && dy < 0.34) {
        plane.hull = Math.max(0, plane.hull - 16);
        plane.speed = Math.max(FLIGHT.minSpeed, plane.speed * 0.72);
        this.combo = 0;
        this.shake = 1;
        this.flash = 0.8;
        this.burst(plane.x, plane.alt01, '#cfe8ff', 30);
        this.floatText('LIGHTNING! HULL -16', plane.x, plane.alt01 + 0.16, '#ff9d9d');
        events.push('stormHit');
      }
    } else if (entity.kind === 'spire') {
      if (dx < 0.20 && plane.alt01 < entity.height01) {
        plane.hull = Math.max(0, plane.hull - 22);
        this.combo = 0;
        this.shake = 1.2;
        this.burst(plane.x, plane.alt01, '#ffb27a', 34);
        this.floatText('ROCK STRIKE! HULL -22', plane.x, plane.alt01 + 0.16, '#ff9d9d');
        events.push('spireHit');
      } else if (dx < 0.34 && plane.alt01 < entity.height01 + 0.12) {
        this.score += SCORE.closeShave;
        this.floatText('CLOSE SHAVE +' + SCORE.closeShave, entity.x, plane.alt01 + 0.1, '#bfe3ff');
        events.push('closeShave');
      }
    } else if (entity.kind === 'fuel' || entity.kind === 'repair') {
      const dy = Math.abs(entity.alt01 - plane.alt01);
      if (dx < 0.34 && dy < 0.3) {
        if (entity.kind === 'fuel') {
          plane.fuel = Math.min(FLIGHT.startFuel, plane.fuel + 34);
          this.floatText('FUEL +34', entity.x, entity.alt01, '#9fe8a8');
        } else {
          plane.hull = Math.min(FLIGHT.startHull, plane.hull + 30);
          this.floatText('REPAIR +30', entity.x, entity.alt01, '#9fe8a8');
        }
        this.score += SCORE.fuelPickup;
        this.burst(entity.x, entity.alt01, '#9fe8a8', 18);
        events.push('pickup');
      }
    }
  }

  burst(x, alt01, colour, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.25 + Math.random() * 0.9;
      this.particles.push({
        x, alt01, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        life: 0.7 + Math.random() * 0.5, colour, size: 2 + Math.random() * 4,
      });
    }
  }

  floatText(text, x, alt01, colour) {
    this.floaters.push({ text, x, alt01, colour, life: 1.5 });
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt * 0.4;
      p.alt01 += p.vy * dt * 0.3;
      p.vy -= dt * 0.5;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const f of this.floaters) {
      f.alt01 += dt * 0.09;
      f.life -= dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }

  stageClearBonus() {
    return Math.round(this.plane.fuel * SCORE.stageClearFuelBonus
      + this.plane.hull * SCORE.stageClearHullBonus);
  }

  // Autopilot for the attract/demo mode: aim at the next ring, dodge storms.
  demoIntent() {
    const ahead = this.entities
      .filter((e) => !e.done && e.z - this.distance > 0)
      .sort((a, b) => a.z - b.z);
    const ring = ahead.find((e) => e.kind === 'ring');
    let steer = 0;
    let climb = 0;
    if (ring) {
      steer = clamp((ring.x - this.plane.x) * 2.6, -1, 1);
      climb = clamp((ring.alt01 - this.plane.alt01) * 3.2, -1, 1);
    }
    const danger = ahead.find((e) => (e.kind === 'storm' || e.kind === 'spire')
      && e.z - this.distance < 260);
    if (danger) {
      if (danger.kind === 'storm' && Math.abs(danger.x - this.plane.x) < 0.45) {
        steer += danger.x > this.plane.x ? -0.9 : 0.9;
      }
      if (danger.kind === 'spire' && this.plane.alt01 < danger.height01 + 0.1) climb = 1;
    }
    return { steer: clamp(steer, -1, 1), climb: clamp(climb, -1, 1), throttle: 0 };
  }
}
