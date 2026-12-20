// Lit cockpit instruments and mission readouts drawn over the chase view.
// One job: altitude, airspeed, heading, fuel, hull, score and ring progress.

import { VIEW } from './config.js';
import { clamp } from './input.js';

const W = VIEW.width;
const H = VIEW.height;

export class Hud {
  constructor(canvas) {
    this.ctx = canvas.getContext('2d');
  }

  draw(world, state) {
    const ctx = this.ctx;
    this.drawCompass(world);
    this.drawScore(world, state);
    this.drawPanel(world);
    if (world.plane.fuel < 22 && state === 'flying') {
      this.warning('LOW FUEL — FIND A RED CANISTER', '#ffb347');
    } else if (world.plane.hull < 30 && state === 'flying') {
      this.warning('HULL CRITICAL — FIND A REPAIR CRATE', '#ff8a8a');
    }
  }

  // Heading tape across the top: N E S W sliding past a fixed marker.
  drawCompass(world) {
    const ctx = this.ctx;
    const heading = world.plane.heading;
    const cx = W / 2;
    ctx.fillStyle = 'rgba(10,16,28,0.55)';
    roundRect(ctx, cx - 210, 14, 420, 40, 10);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - 200, 16, 400, 36);
    ctx.clip();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let deg = -90; deg <= 90; deg += 15) {
      const shown = ((Math.round(heading / 15) * 15 + deg) % 360 + 360) % 360;
      const x = cx + (deg - (heading % 15)) * 2.1;
      const label = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[shown];
      ctx.fillStyle = label ? '#ffe27a' : 'rgba(255,255,255,0.55)';
      ctx.font = label ? 'bold 19px system-ui, sans-serif' : '13px system-ui, sans-serif';
      // Aviation tapes label every 30 degrees by its tens: 3, 6, 12, 15...
      const tape = label ?? (shown % 30 === 0 ? String(shown / 10) : '·');
      ctx.fillText(tape, x, 35);
    }
    ctx.restore();
    ctx.fillStyle = '#ffbe3c';
    ctx.beginPath();
    ctx.moveTo(cx - 7, 56);
    ctx.lineTo(cx + 7, 56);
    ctx.lineTo(cx, 66);
    ctx.closePath();
    ctx.fill();
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`HDG ${String(Math.round(heading)).padStart(3, '0')}°`, cx, 82);
  }

  drawScore(world, state) {
    const ctx = this.ctx;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(10,16,28,0.55)';
    roundRect(ctx, 18, 14, 252, 96, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(String(world.score).padStart(6, '0'), 34, 52);
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillStyle = '#bfe3ff';
    ctx.fillText(`STAGE ${world.stageIndex + 1} · ${world.stage.name.toUpperCase()}`, 34, 76);
    if (world.combo > 1) {
      ctx.fillStyle = '#ffe27a';
      ctx.font = 'bold 19px system-ui, sans-serif';
      ctx.fillText(`COMBO ×${world.combo}`, 34, 100);
    }
    // Ring progress pips, top right.
    const needed = world.stage.ringsNeeded;
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(10,16,28,0.55)';
    roundRect(ctx, W - 286, 14, 268, 64, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText(`RINGS ${world.ringsThreaded}/${needed}`, W - 34, 38);
    for (let i = 0; i < needed; i++) {
      const x = W - 34 - i * 15;
      ctx.strokeStyle = i < world.ringsThreaded ? '#ffbe3c' : 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, 60, 5.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    void state;
  }

  // Bottom instrument panel: three lit gauges plus fuel and hull bars.
  drawPanel(world) {
    const ctx = this.ctx;
    const plane = world.plane;
    ctx.fillStyle = 'rgba(12,17,28,0.78)';
    roundRect(ctx, 120, H - 132, W - 240, 118, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,60,0.35)';
    ctx.lineWidth = 2;
    roundRect(ctx, 120, H - 132, W - 240, 118, 18);
    ctx.stroke();

    this.gauge(232, H - 73, 46, 'ALT', `${world.altitudeFeet}`, 'FEET',
      plane.alt01, '#7fd4ff');
    this.gauge(392, H - 73, 46, 'SPD', `${Math.round(plane.speed)}`, 'KNOTS',
      world.speed01, '#9fe8a8');
    this.gauge(552, H - 73, 46, 'HDG', `${String(Math.round(plane.heading)).padStart(3, '0')}°`, 'HEADING',
      plane.heading / 360, '#ffe27a', true);

    this.bar(680, H - 112, 330, 'FUEL', plane.fuel / 100,
      plane.fuel < 22 ? '#ff8a5c' : '#ffb347', `${Math.round(plane.fuel)}`);
    this.bar(680, H - 66, 330, 'HULL', plane.hull / 100,
      plane.hull < 30 ? '#ff6b6b' : '#5cc8ff', `${Math.round(plane.hull)}`);

    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText('←→ STEER · ↑↓ CLIMB/DIVE', 680, H - 30);
    ctx.fillText('SHIFT BOOST · SPACE BRAKE · P PAUSE', 880, H - 30);
  }

  gauge(cx, cy, r, label, value, unit, fraction, colour, compass = false) {
    const ctx = this.ctx;
    ctx.fillStyle = '#141c2c';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Tick marks, lit arc and needle.
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = i % 5 === 0 ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
      ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
      ctx.stroke();
    }
    const angle = compass
      ? -Math.PI / 2 + fraction * Math.PI * 2
      : Math.PI * 0.75 + clamp(fraction, 0, 1) * Math.PI * 1.5;
    ctx.strokeStyle = colour;
    ctx.shadowColor = colour;
    ctx.shadowBlur = 9;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 6, Math.PI * 0.75, compass ? angle : angle);
    if (!compass) ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(angle) * (r - 14), cy + Math.sin(angle) * (r - 14));
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = colour;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(label, cx, cy - r + 17);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.fillText(value, cx, cy + r - 16);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '600 9px system-ui, sans-serif';
    ctx.fillText(unit, cx, cy + r - 5);
  }

  bar(x, y, width, label, fraction, colour, value) {
    const ctx = this.ctx;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(label, x, y + 5);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundRect(ctx, x + 58, y - 8, width - 58, 17, 8);
    ctx.fill();
    ctx.fillStyle = colour;
    ctx.shadowColor = colour;
    ctx.shadowBlur = 8;
    const filled = Math.max(0, (width - 58) * clamp(fraction, 0, 1));
    if (filled > 4) {
      roundRect(ctx, x + 58, y - 8, filled, 17, 8);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(value, x + width + 10, y + 5);
  }

  warning(text, colour) {
    const ctx = this.ctx;
    const blink = Math.floor(performance.now() / 420) % 2 === 0;
    if (!blink) return;
    ctx.textAlign = 'center';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(10,16,28,0.7)';
    const w = ctx.measureText(text).width + 44;
    roundRect(ctx, W / 2 - w / 2, 104, w, 42, 10);
    ctx.fill();
    ctx.fillStyle = colour;
    ctx.fillText(text, W / 2, 133);
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
