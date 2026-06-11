// ============ keyboard + mouse, unified as "codes" ============

class Input {
  constructor() {
    this.keys = new Set();        // codes currently held
    this.pressed = new Set();     // codes pressed since last endFrame()
    this.anyCallback = null;      // one-shot "press anything" hook
  }

  init(target) {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.pressed.add(e.code);
      this._fireAny();
      if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); });

    target.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousedown', (e) => {
      const code = 'Mouse' + e.button;
      this.keys.add(code);
      this.pressed.add(code);
      this._fireAny();
    });
    window.addEventListener('mouseup', (e) => this.keys.delete('Mouse' + e.button));
    // synthetic .click() (tests, accessibility tools) never emits mousedown
    window.addEventListener('click', () => this._fireAny());
  }

  _fireAny() {
    if (this.anyCallback) { const cb = this.anyCallback; this.anyCallback = null; cb(); }
  }

  onAny(cb) { this.anyCallback = cb; }

  held(...codes) { return codes.some((c) => this.keys.has(c)); }
  hit(...codes) { return codes.some((c) => this.pressed.has(c)); }

  // battle command, world-space move dir derived from camera yaw
  command(camYaw) {
    let x = 0, z = 0;
    if (this.held('KeyW', 'ArrowUp')) z += 1;
    if (this.held('KeyS', 'ArrowDown')) z -= 1;
    if (this.held('KeyA', 'ArrowLeft')) x -= 1;
    if (this.held('KeyD', 'ArrowRight')) x += 1;
    const len = Math.hypot(x, z);
    if (len > 0) { x /= len; z /= len; }
    // rotate by camera yaw: W = camera forward on XZ, D = screen-right
    const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
    const wx = z * sin - x * cos;
    const wz = z * cos + x * sin;
    return {
      move: { x: wx, z: wz },
      jump: this.hit('Space'),
      dash: this.hit('ShiftLeft', 'ShiftRight'),
      fire: this.held('KeyH', 'Mouse0'),   // gun  — H (or LMB)
      bomb: this.hit('KeyJ', 'Mouse2'),    // bomb — J (or RMB)
      pod: this.hit('KeyK', 'KeyE'),       // pod  — K (E kept as alt)
    };
  }

  endFrame() { this.pressed.clear(); }
}

export const input = new Input();
