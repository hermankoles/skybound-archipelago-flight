// Chase-view renderer: sky, sea, islands, rings, hazards and the aircraft.
// One job: draw the world the simulation describes, nothing else.

import { VIEW } from './config.js';
import { clamp } from './input.js';

const W = VIEW.width;
const H = VIEW.height;

export class Renderer {
  constructor(canvas) {
    this.ctx = canvas.getContext('2d');
    this.time = 0;
  }

  // Project a course position to the screen. z is units ahead of the plane.
  project(world, x, alt01, z) {
    const plane = world.plane;
    const scale = 360 / (Math.max(z, -120) + 360);
    const horizon = H * 0.44 - (plane.alt01 - 0.52) * 90;
    return {
      x: W / 2 + (x - plane.x * 0.74) * scale * 640,
      y: horizon + (0.52 - alt01) * scale * 520 + (1 - scale) * 40,
      scale,
      horizon,
    };
  }

  draw(world, dt) {
    this.time += dt;
    const ctx = this.ctx;
    const stage = world.stage;
    ctx.save();
    if (world.shake > 0) {
      const s = world.shake * 9;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }
    this.drawSky(world);
    this.drawSea(world);
    this.drawRunway(world);
    const far = [...world.scenery].sort((a, b) => b.z - a.z);
    for (const item of far) {
      if (item.kind === 'island') this.drawIsland(world, item);
    }
    const entities = [...world.entities]
      .filter((e) => e.z - world.distance > -60)
      .sort((a, b) => b.z - a.z);
    for (const entity of entities) this.drawEntity(world, entity);
    for (const item of far) {
      if (item.kind === 'cloud') this.drawCloud(world, item, false);
    }
    this.drawParticles(world);
    this.drawPlane(world);
    this.drawFloaters(world);
    ctx.restore();
    if (world.flash > 0) {
      ctx.fillStyle = `rgba(220,235,255,${(world.flash * 0.55).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
    const vignette = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(6,10,24,0.42)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, W, H);
    void stage;
  }

  drawSky(world) {
    const ctx = this.ctx;
    const stage = world.stage;
    const horizon = H * 0.44 - (world.plane.alt01 - 0.52) * 90;
    const grad = ctx.createLinearGradient(0, 0, 0, horizon + 60);
    grad.addColorStop(0, stage.sky[0]);
    grad.addColorStop(0.62, stage.sky[1]);
    grad.addColorStop(1, stage.sky[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, horizon + 2);
    // Sun with a soft halo, drifting against the plane's bank.
    const sunX = W * 0.72 - world.plane.x * 60;
    const sunY = horizon - H * stage.sunHeight * 0.55;
    const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
    halo.addColorStop(0, stage.sun);
    halo.addColorStop(0.25, 'rgba(255,214,140,0.55)');
    halo.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.fillStyle = stage.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
    ctx.fill();
    // Distant island silhouettes on the horizon.
    ctx.fillStyle = 'rgba(30,48,66,0.55)';
    for (let i = 0; i < 7; i++) {
      const bx = ((i * 263 - world.distance * 0.12 - world.plane.x * 90) % (W + 320) + W + 320) % (W + 320) - 160;
      const bw = 150 + (i % 3) * 70;
      const bh = 26 + (i % 4) * 13;
      ctx.beginPath();
      ctx.moveTo(bx - bw / 2, horizon + 2);
      ctx.quadraticCurveTo(bx, horizon - bh, bx + bw / 2, horizon + 2);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawSea(world) {
    const ctx = this.ctx;
    const stage = world.stage;
    const horizon = H * 0.44 - (world.plane.alt01 - 0.52) * 90;
    const grad = ctx.createLinearGradient(0, horizon, 0, H);
    grad.addColorStop(0, stage.seaLight);
    grad.addColorStop(1, stage.sea);
    ctx.fillStyle = grad;
    ctx.fillRect(0, horizon, W, H - horizon);
    // Sun glitter path.
    const glitterX = W * 0.72 - world.plane.x * 120;
    ctx.fillStyle = 'rgba(255,220,150,0.20)';
    ctx.beginPath();
    ctx.moveTo(glitterX - 26, horizon);
    ctx.lineTo(glitterX + 26, horizon);
    ctx.lineTo(glitterX + 150, H);
    ctx.lineTo(glitterX - 150, H);
    ctx.closePath();
    ctx.fill();
    // Perspective wave bands rushing toward the viewer.
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const t = ((i / 14) + (world.distance * 0.0016) % (1 / 14) * 14 / 14) % 1;
      const y = horizon + Math.pow(t, 2.1) * (H - horizon);
      ctx.globalAlpha = 0.25 + t * 0.75;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 64) {
        const yy = y + Math.sin(x * 0.02 + this.time * 2 + i) * 2.2 * t;
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  drawRunway(world) {
    // The departure strip at the start of a stage, the summit strip at the end.
    const nearStart = world.distance < 640;
    const nearEnd = world.stage.length - world.distance < 900;
    if (!nearStart && !nearEnd) return;
    const ctx = this.ctx;
    const plane = world.plane;
    const horizon = H * 0.44 - (plane.alt01 - 0.52) * 90;
    const cx = W / 2 - plane.x * 300;
    const farY = horizon + 26;
    const nearY = H + 40;
    const farHalf = 34;
    const nearHalf = 300;
    ctx.fillStyle = '#3a3f46';
    ctx.beginPath();
    ctx.moveTo(cx - farHalf, farY);
    ctx.lineTo(cx + farHalf, farY);
    ctx.lineTo(cx + nearHalf, nearY);
    ctx.lineTo(cx - nearHalf, nearY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * farHalf, farY);
      ctx.lineTo(cx + side * nearHalf, nearY);
      ctx.stroke();
    }
    // Centreline dashes and threshold markings.
    ctx.fillStyle = '#f4f6f8';
    for (let i = 0; i < 9; i++) {
      const t = ((i / 9) + (world.distance * 0.004) % (1 / 9)) % 1;
      const y = farY + Math.pow(t, 1.8) * (nearY - farY);
      const half = 2 + t * 9;
      const len = 4 + t * 34;
      ctx.fillRect(cx - half, y, half * 2, len);
    }
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      ctx.fillRect(cx + i * 12 - 3, farY + 8, 6, 20);
    }
    // Edge lights.
    ctx.fillStyle = '#ffd34d';
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const y = farY + Math.pow(t, 1.8) * (nearY - farY);
      const half = farHalf + t * (nearHalf - farHalf);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(cx + side * half, y, 2 + t * 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawIsland(world, item) {
    const ctx = this.ctx;
    const stage = world.stage;
    const p = this.project(world, item.x, 0.02, item.z);
    const w = 340 * item.size * p.scale;
    const h = 120 * item.size * p.scale;
    if (w < 6 || p.x < -w || p.x > W + w) return;
    const baseY = p.horizon + (1 - p.scale) * 250 + 30 * p.scale;
    ctx.fillStyle = stage.island;
    ctx.beginPath();
    ctx.moveTo(p.x - w / 2, baseY);
    ctx.quadraticCurveTo(p.x - w * 0.28, baseY - h, p.x, baseY - h * 1.05);
    ctx.quadraticCurveTo(p.x + w * 0.3, baseY - h * 0.9, p.x + w / 2, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = stage.islandTop;
    ctx.beginPath();
    ctx.ellipse(p.x, baseY - h * 0.72, w * 0.3, h * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    // Palm-ish tree cones dotted by the island's seed.
    ctx.fillStyle = 'rgba(24,64,36,0.9)';
    for (let i = 0; i < 7; i++) {
      const tx = p.x + Math.sin(item.seed + i * 2.7) * w * 0.32;
      const ty = baseY - h * (0.55 + ((i * 37) % 10) / 26);
      const ts = (10 + (i % 3) * 5) * p.scale * item.size;
      ctx.beginPath();
      ctx.moveTo(tx - ts * 0.5, ty);
      ctx.lineTo(tx, ty - ts * 1.7);
      ctx.lineTo(tx + ts * 0.5, ty);
      ctx.closePath();
      ctx.fill();
    }
    // Sandy shore line.
    ctx.strokeStyle = 'rgba(246,224,170,0.8)';
    ctx.lineWidth = Math.max(1, 5 * p.scale);
    ctx.beginPath();
    ctx.ellipse(p.x, baseY, w / 2, h * 0.16, 0, 0.15, Math.PI - 0.15);
    ctx.stroke();
    if (item.lighthouse && p.scale > 0.16) {
      const lx = p.x + w * 0.18;
      const ly = baseY - h * 0.8;
      const lh = 74 * p.scale * item.size;
      ctx.fillStyle = '#f2f2f2';
      ctx.fillRect(lx - 5 * p.scale * 2, ly - lh, 10 * p.scale * 2, lh);
      ctx.fillStyle = '#c73e3e';
      ctx.fillRect(lx - 5 * p.scale * 2, ly - lh * 0.72, 10 * p.scale * 2, lh * 0.18);
      ctx.fillRect(lx - 5 * p.scale * 2, ly - lh * 0.38, 10 * p.scale * 2, lh * 0.18);
      const beam = 0.5 + 0.5 * Math.sin(this.time * 1.6 + item.seed);
      ctx.fillStyle = `rgba(255,240,180,${0.25 + beam * 0.5})`;
      ctx.beginPath();
      ctx.arc(lx, ly - lh - 4, 6 * p.scale * 2 + beam * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawCloud(world, item, storm) {
    const ctx = this.ctx;
    const p = this.project(world, item.x, item.alt01 ?? 0.78, item.z);
    const s = (storm ? 150 : 120) * (item.size ?? 1) * p.scale;
    if (s < 5 || p.x < -s * 2 || p.x > W + s * 2) return;
    ctx.fillStyle = storm ? 'rgba(38,44,58,0.94)' : 'rgba(255,255,255,0.88)';
    for (let i = 0; i < 6; i++) {
      const ox = Math.sin((item.seed ?? 0) + i * 1.9) * s * 0.85;
      const oy = Math.cos((item.seed ?? 0) + i * 2.6) * s * 0.22;
      const r = s * (0.42 + ((i * 29) % 10) / 28);
      ctx.beginPath();
      ctx.arc(p.x + ox, p.y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = storm ? 'rgba(20,24,36,0.9)' : 'rgba(210,226,240,0.75)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + s * 0.3, s * 1.15, s * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    if (storm && item.bolt > 0) {
      ctx.strokeStyle = '#ffe97a';
      ctx.lineWidth = Math.max(2, 5 * p.scale);
      ctx.beginPath();
      let bx = p.x;
      let by = p.y + s * 0.4;
      ctx.moveTo(bx, by);
      for (let i = 0; i < 4; i++) {
        bx += (i % 2 === 0 ? 1 : -1) * s * 0.16;
        by += s * 0.42;
        ctx.lineTo(bx, by);
      }
      ctx.stroke();
    }
  }

  drawEntity(world, entity) {
    const z = entity.z - world.distance;
    if (z > 1650) return;
    const ctx = this.ctx;
    if (entity.kind === 'ring') {
      const p = this.project(world, entity.x, entity.alt01, z);
      const r = 118 * p.scale;
      if (r < 3) return;
      const pulse = 1 + Math.sin(this.time * 3 + entity.spin) * 0.04;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(pulse, pulse);
      ctx.shadowColor = 'rgba(255,190,60,0.9)';
      ctx.shadowBlur = 26 * p.scale;
      ctx.strokeStyle = '#ffbe3c';
      ctx.lineWidth = Math.max(2, 17 * p.scale);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fff3c4';
      ctx.lineWidth = Math.max(1, 5 * p.scale);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      // Marker lights around the rim.
      ctx.fillStyle = '#fff8dc';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + this.time * 0.8;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r, Math.sin(a) * r, Math.max(1.4, 6 * p.scale), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (entity.kind === 'storm') {
      this.drawCloud(world, { ...entity, size: 1.25 }, true);
    } else if (entity.kind === 'spire') {
      const base = this.project(world, entity.x, 0.0, z);
      const top = this.project(world, entity.x, entity.height01, z);
      const w = 120 * base.scale;
      if (w < 3) return;
      const baseY = base.horizon + (1 - base.scale) * 250 + 26 * base.scale;
      ctx.fillStyle = '#5a5148';
      ctx.beginPath();
      ctx.moveTo(base.x - w / 2, baseY);
      ctx.lineTo(top.x - w * 0.08, top.y);
      ctx.lineTo(top.x + w * 0.1, top.y + 8 * base.scale);
      ctx.lineTo(base.x + w / 2, baseY);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#776a5c';
      ctx.beginPath();
      ctx.moveTo(base.x - w * 0.1, baseY);
      ctx.lineTo(top.x, top.y);
      ctx.lineTo(base.x + w / 2, baseY);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = Math.max(1, 3 * base.scale);
      ctx.beginPath();
      ctx.ellipse(base.x, baseY, w * 0.62, w * 0.1, 0, 0.2, Math.PI - 0.2);
      ctx.stroke();
    } else {
      // Fuel canister or repair crate, bobbing and spinning slowly.
      const bob = Math.sin(this.time * 2.4 + entity.z) * 0.012;
      const p = this.project(world, entity.x, entity.alt01 + bob, z);
      const s = 54 * p.scale;
      if (s < 3) return;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.sin(this.time * 1.8 + entity.z) * 0.16);
      ctx.shadowColor = 'rgba(120,255,160,0.8)';
      ctx.shadowBlur = 18 * p.scale;
      ctx.fillStyle = entity.kind === 'fuel' ? '#d64541' : '#2e9e6b';
      ctx.fillRect(-s / 2, -s / 2, s, s);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.5, 4 * p.scale);
      ctx.strokeRect(-s / 2, -s / 2, s, s);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.round(s * 0.62)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(entity.kind === 'fuel' ? 'F' : '+', 0, 2);
      ctx.restore();
    }
  }

  drawParticles(world) {
    const ctx = this.ctx;
    for (const p of world.particles) {
      const s = this.project(world, p.x, p.alt01, 30);
      ctx.globalAlpha = clamp(p.life, 0, 1);
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(s.x, s.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Boost speed streaks at the frame edges.
    if (world.speed01 > 0.72) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + this.time * 0.7;
        const r1 = 300 + ((this.time * 900 + i * 97) % 160);
        const x1 = W / 2 + Math.cos(a) * r1;
        const y1 = H / 2 + Math.sin(a) * r1 * 0.62;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 + Math.cos(a) * 46, y1 + Math.sin(a) * 28);
        ctx.stroke();
      }
    }
  }

  drawFloaters(world) {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    for (const f of world.floaters) {
      const p = this.project(world, f.x, f.alt01, 60);
      ctx.globalAlpha = clamp(f.life / 1.2, 0, 1);
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(10,16,30,0.65)';
      ctx.fillText(f.text, p.x + 2, p.y + 2);
      ctx.fillStyle = f.colour;
      ctx.fillText(f.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  // The aircraft, seen from behind and slightly above: fuselage, wings,
  // tail, spinning propeller disc and a scarf that streams with speed.
  drawPlane(world) {
    const ctx = this.ctx;
    const plane = world.plane;
    const cx = W / 2 + plane.bank * 46;
    const cy = H * 0.68 - plane.pitch * 54 + Math.sin(this.time * 2.2) * 3;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(plane.bank * 0.85);
    const s = 1.18;
    ctx.scale(s, s);

    // Soft shadow far below on the sea.
    ctx.fillStyle = 'rgba(8,20,34,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 150 + plane.alt01 * 60, 120, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    // Main wing, swept slightly, red with cream tips.
    const wingGrad = ctx.createLinearGradient(-230, 0, 230, 0);
    wingGrad.addColorStop(0, '#a52a2a');
    wingGrad.addColorStop(0.5, '#d64541');
    wingGrad.addColorStop(1, '#a52a2a');
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(-238, 26);
    ctx.quadraticCurveTo(-120, -6, -34, -2);
    ctx.lineTo(34, -2);
    ctx.quadraticCurveTo(120, -6, 238, 26);
    ctx.quadraticCurveTo(120, 34, 30, 26);
    ctx.lineTo(-30, 26);
    ctx.quadraticCurveTo(-120, 34, -238, 26);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f6ead2';
    ctx.fillRect(-238, 18, 34, 12);
    ctx.fillRect(204, 18, 34, 12);
    // Aileron lines.
    ctx.strokeStyle = 'rgba(90,16,16,0.55)';
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 92, 4);
      ctx.lineTo(side * 200, 20);
      ctx.stroke();
    }
    // Navigation lights: red port, green starboard, both lit.
    for (const [side, colour] of [[-1, '#ff4d4d'], [1, '#3dff7a']]) {
      ctx.fillStyle = colour;
      ctx.shadowColor = colour;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(side * 234, 24, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    // Tailplane and fin.
    ctx.fillStyle = '#b93333';
    ctx.beginPath();
    ctx.moveTo(-86, 74);
    ctx.quadraticCurveTo(0, 58, 86, 74);
    ctx.quadraticCurveTo(0, 88, -86, 74);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d64541';
    ctx.beginPath();
    ctx.moveTo(-7, 82);
    ctx.lineTo(0, 22);
    ctx.quadraticCurveTo(16, 20, 15, 44);
    ctx.lineTo(9, 82);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f6ead2';
    ctx.beginPath();
    ctx.arc(3, 44, 8, 0, Math.PI * 2);
    ctx.fill();

    // Fuselage tapering toward the nose (away from us).
    const bodyGrad = ctx.createLinearGradient(-40, 0, 40, 0);
    bodyGrad.addColorStop(0, '#8f2222');
    bodyGrad.addColorStop(0.5, '#e0554f');
    bodyGrad.addColorStop(1, '#8f2222');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-26, 84);
    ctx.quadraticCurveTo(-40, 6, -17, -58);
    ctx.quadraticCurveTo(0, -74, 17, -58);
    ctx.quadraticCurveTo(40, 6, 26, 84);
    ctx.quadraticCurveTo(0, 96, -26, 84);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f6ead2';
    ctx.fillRect(-27, 34, 54, 9);

    // Canopy glass with a sky reflection and the pilot's helmet.
    const glass = ctx.createLinearGradient(0, -52, 0, 6);
    glass.addColorStop(0, '#bfe6ff');
    glass.addColorStop(1, '#3d6f96');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.ellipse(0, -24, 19, 32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.arc(0, -16, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(-7, -38, 5, 13, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,20,20,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -24, 19, 32, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Scarf streaming in the slipstream.
    ctx.strokeStyle = '#f2c14e';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(6, -6);
    const flap = Math.sin(this.time * 11) * (5 + world.speed01 * 7);
    ctx.quadraticCurveTo(20, 22, 14 + flap, 52);
    ctx.quadraticCurveTo(10 + flap, 70, 20 - flap, 88);
    ctx.stroke();

    // Propeller disc at the nose, blurred by speed.
    ctx.save();
    ctx.translate(0, -66);
    ctx.fillStyle = 'rgba(30,30,36,0.20)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 74, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,36,32,0.75)';
    ctx.lineWidth = 6;
    for (let i = 0; i < 2; i++) {
      const a = plane.propAngle + i * Math.PI;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * -70, Math.sin(a) * -13);
      ctx.lineTo(Math.cos(a) * 70, Math.sin(a) * 13);
      ctx.stroke();
    }
    ctx.fillStyle = '#33383f';
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }
}
