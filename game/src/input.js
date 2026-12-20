// Keyboard, mouse and touch input, normalised into one pilot intent.
// One job: turn devices into { steer, climb, throttle } plus button events.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pointer = null;      // { x, y } in canvas fractions while dragging
    this.pressed = new Set(); // one-shot actions consumed by the game
    this.canvas = canvas;
    this.bindKeyboard();
    this.bindPointer();
  }

  bindKeyboard() {
    addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        event.preventDefault();
      }
      if (!event.repeat) {
        if (key === 'enter') this.pressed.add('confirm');
        if (key === 'p' || key === 'escape') this.pressed.add('pause');
        if (key === 'r') this.pressed.add('restart');
        if (key === 'm') this.pressed.add('mute');
      }
      this.keys.add(key);
    });
    addEventListener('keyup', (event) => this.keys.delete(event.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());
  }

  bindPointer() {
    const toFraction = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left) / rect.width,
        y: (event.clientY - rect.top) / rect.height,
      };
    };
    this.canvas.addEventListener('pointerdown', (event) => {
      this.pointer = toFraction(event);
      this.pressed.add('confirm');
      this.canvas.setPointerCapture(event.pointerId);
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (this.pointer) this.pointer = toFraction(event);
    });
    const release = () => { this.pointer = null; };
    this.canvas.addEventListener('pointerup', release);
    this.canvas.addEventListener('pointercancel', release);
  }

  // Continuous intent for this frame. steer/climb are -1..1, throttle -1..1.
  intent(plane) {
    let steer = 0;
    let climb = 0;
    let throttle = 0;
    if (this.keys.has('arrowleft') || this.keys.has('a')) steer -= 1;
    if (this.keys.has('arrowright') || this.keys.has('d')) steer += 1;
    if (this.keys.has('arrowup') || this.keys.has('w')) climb += 1;
    if (this.keys.has('arrowdown') || this.keys.has('s')) climb -= 1;
    if (this.keys.has('shift')) throttle += 1;
    if (this.keys.has(' ')) throttle -= 1;
    if (this.pointer && plane) {
      // Dragging aims the plane at a point on the screen.
      steer += clamp((this.pointer.x - 0.5) * 2.4 - plane.x * 0.55, -1, 1);
      climb += clamp((0.55 - this.pointer.y) * 2.2 - (plane.alt01 - 0.5) * 0.8, -1, 1);
    }
    return { steer: clamp(steer, -1, 1), climb: clamp(climb, -1, 1), throttle };
  }

  take(action) {
    if (!this.pressed.has(action)) return false;
    this.pressed.delete(action);
    return true;
  }
}

export function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}
