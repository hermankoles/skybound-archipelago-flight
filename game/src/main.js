// Skybound Archipelago — game flow: title, sorties, stage cards, endings.
// One job: own the state machine and wire input, world, render, HUD, sound.

import { STAGES, VIEW } from './config.js';
import { Input } from './input.js';
import { World } from './world.js';
import { Renderer } from './render.js';
import { Hud, roundRect } from './hud.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const demo = params.has('demo');
const startStage = Math.min(Math.max(Number(params.get('stage') ?? 1) - 1, 0), STAGES.length - 1);

const input = new Input(canvas);
const world = new World();
const renderer = new Renderer(canvas);
const hud = new Hud(canvas);
const sound = new SoundBank();

let state = 'title'; // title | intro | flying | paused | stageclear | gameover | victory
let stateTime = 0;
let endReason = '';
let lastBonus = 0;
let best = Number(localStorage.getItem('skybound-best') ?? 0);

if (demo) {
  world.resetRun();
  world.startStage(startStage);
  // Pre-roll the attract flight so an idle screen opens mid-sortie,
  // past the departure runway with the first rings already threaded.
  for (let i = 0; i < 60 * 9; i++) world.step(1 / 60, world.demoIntent());
  state = 'flying';
} else if (params.has('stage')) {
  world.startStage(startStage);
}

function setState(next) {
  state = next;
  stateTime = 0;
}

function beginRun() {
  sound.unlock();
  world.resetRun();
  setState('intro');
}

function handleEvents(events) {
  for (const event of events) {
    if (event === 'ring') sound.ring(world.combo);
    else if (event === 'miss' || event === 'nearMiss') sound.miss();
    else if (event === 'pickup' || event === 'closeShave') sound.pickup();
    else if (event === 'thunder') sound.thunder();
    else if (event === 'stormHit') { sound.thunder(); sound.scrape(); }
    else if (event === 'spireHit') sound.scrape();
    else if (event === 'outOfFuel') endRun('The tank ran dry over the archipelago.');
    else if (event === 'hullGone') endRun('The airframe gave up. The sea is forgiving, mostly.');
    else if (event === 'stageEnd') finishStage();
  }
}

function finishStage() {
  if (state !== 'flying') return;
  lastBonus = world.stageClearBonus();
  world.score += lastBonus;
  if (world.ringsThreaded >= world.stage.ringsNeeded) {
    sound.fanfare();
    if (world.stageIndex >= STAGES.length - 1) {
      saveBest();
      setState('victory');
    } else {
      setState('stageclear');
    }
  } else {
    endRun(`Only ${world.ringsThreaded} of ${world.stage.ringsNeeded} rings threaded.`);
  }
}

function endRun(reason) {
  if (state !== 'flying') return;
  endReason = reason;
  saveBest();
  setState('gameover');
}

function saveBest() {
  if (world.score > best) {
    best = world.score;
    try { localStorage.setItem('skybound-best', String(best)); } catch { /* private mode */ }
  }
}

function update(dt) {
  stateTime += dt;
  if (input.take('mute')) sound.toggleMute();

  if (state === 'title') {
    // Attract mode: the plane cruises behind the title card.
    world.step(dt, world.demoIntent());
    if (input.take('confirm')) beginRun();
  } else if (state === 'intro') {
    world.step(dt, { steer: 0, climb: 0.25, throttle: 0 });
    if (stateTime > 2.6 || input.take('confirm')) setState('flying');
  } else if (state === 'flying') {
    if (input.take('pause') && !demo) setState('paused');
    const intent = demo ? world.demoIntent() : input.intent(world.plane);
    handleEvents(world.step(dt, intent));
    if (demo && state !== 'flying') {
      // Keep the attract loop flying forever for screenshots and idle screens.
      world.startStage(startStage);
      setState('flying');
    }
  } else if (state === 'paused') {
    if (input.take('pause') || input.take('confirm')) setState('flying');
    if (input.take('restart')) beginRun();
  } else if (state === 'stageclear') {
    world.step(dt, world.demoIntent());
    if (stateTime > 3.2 || input.take('confirm')) {
      world.startStage(world.stageIndex + 1);
      setState('intro');
    }
  } else if (state === 'gameover' || state === 'victory') {
    world.step(dt, { steer: 0, climb: state === 'victory' ? 0.2 : -0.25, throttle: -1 });
    if (stateTime > 0.8 && (input.take('confirm') || input.take('restart'))) beginRun();
  }
  sound.setEngine(world.speed01, state === 'flying' || state === 'intro');
}

function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(10,16,30,0.72)';
  roundRect(ctx, x, y, w, h, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,60,0.45)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 20);
  ctx.stroke();
}

function centred(text, y, font, colour) {
  ctx.textAlign = 'center';
  ctx.font = font;
  ctx.fillStyle = colour;
  ctx.fillText(text, VIEW.width / 2, y);
}

function drawTitle() {
  panel(290, 92, 700, 470);
  centred('SKYBOUND', 196, '900 84px system-ui, sans-serif', '#ffe27a');
  centred('ARCHIPELAGO', 268, '900 64px system-ui, sans-serif', '#ffffff');
  centred('Thread the golden rings. Dodge the storms. Mind the fuel.', 314,
    '600 21px system-ui, sans-serif', '#bfe3ff');
  centred('← → or A/D steer      ↑ ↓ or W/S climb & dive', 372,
    '600 20px system-ui, sans-serif', '#ffffff');
  centred('SHIFT boost      SPACE brake      drag to aim', 406,
    '600 20px system-ui, sans-serif', '#ffffff');
  centred('Three sorties: Dawn Coast · Storm Pass · Sunset Summit', 452,
    '600 18px system-ui, sans-serif', '#ffd9a0');
  const pulse = 0.75 + Math.sin(stateTime * 4) * 0.25;
  ctx.globalAlpha = pulse;
  centred('PRESS ENTER OR TAP TO TAKE OFF', 516, 'bold 26px system-ui, sans-serif', '#9fe8a8');
  ctx.globalAlpha = 1;
  if (best > 0) {
    centred(`BEST SCORE ${best}`, 546, '600 16px system-ui, sans-serif', 'rgba(255,255,255,0.75)');
  }
}

function drawIntro() {
  panel(340, 210, 600, 210);
  centred(`STAGE ${world.stageIndex + 1}`, 272, 'bold 22px system-ui, sans-serif', '#bfe3ff');
  centred(world.stage.name, 332, '900 54px system-ui, sans-serif', '#ffe27a');
  centred(world.stage.brief, 376, '600 20px system-ui, sans-serif', '#ffffff');
}

function drawStageClear() {
  panel(340, 200, 600, 240);
  centred('STAGE CLEAR!', 282, '900 52px system-ui, sans-serif', '#9fe8a8');
  centred(`Rings ${world.ringsThreaded}/${world.stage.ringsNeeded} · landing bonus +${lastBonus}`,
    332, '600 21px system-ui, sans-serif', '#ffffff');
  centred(`Score ${world.score} — next sortie coming up`, 372,
    '600 19px system-ui, sans-serif', '#bfe3ff');
}

function drawEnding() {
  panel(300, 176, 680, 320);
  if (state === 'victory') {
    centred('SUMMIT REACHED!', 262, '900 56px system-ui, sans-serif', '#ffe27a');
    centred('Every ring threaded, wheels down on the summit strip.', 312,
      '600 21px system-ui, sans-serif', '#ffffff');
  } else {
    centred('SORTIE OVER', 262, '900 56px system-ui, sans-serif', '#ff9d9d');
    centred(endReason, 312, '600 20px system-ui, sans-serif', '#ffffff');
  }
  centred(`Final score ${world.score} · best combo ×${world.bestCombo}`, 362,
    'bold 24px system-ui, sans-serif', '#bfe3ff');
  centred(`Best score ${best}`, 400, '600 18px system-ui, sans-serif', 'rgba(255,255,255,0.8)');
  centred('PRESS ENTER TO FLY AGAIN', 452, 'bold 24px system-ui, sans-serif', '#9fe8a8');
}

function drawPaused() {
  panel(440, 250, 400, 190);
  centred('PAUSED', 330, '900 48px system-ui, sans-serif', '#ffffff');
  centred('P or tap to resume · R to restart', 382,
    '600 18px system-ui, sans-serif', '#bfe3ff');
}

function draw(dt) {
  renderer.draw(world, dt);
  hud.draw(world, state);
  if (state === 'title') drawTitle();
  else if (state === 'intro') drawIntro();
  else if (state === 'stageclear') drawStageClear();
  else if (state === 'gameover' || state === 'victory') drawEnding();
  else if (state === 'paused') drawPaused();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  update(dt);
  draw(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
