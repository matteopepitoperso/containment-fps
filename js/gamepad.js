// Reads the standard gamepad mapping used by PS5 / Xbox controllers.
export class GamepadInput {
  constructor() {
    this.connected = false;
    this.id = '';
    this.moveX = 0;
    this.moveY = 0;
    this.lookX = 0;
    this.lookY = 0;
    this.fire = false;
    this.ads = false;
    this.sprint = false;
    this.buttons = [];
    this.prevButtons = [];
    this.pad = null;
    this.rumbleOn = true;
    this._lastRumble = 0;
  }

  // Simple rumble through the browser gamepad API. Silently does nothing
  // when the pad or the browser has no vibration support.
  rumble(weak = 0.3, strong = 0.4, ms = 60) {
    if (!this.rumbleOn || !this.pad) return;
    const act = this.pad.vibrationActuator;
    if (!act || typeof act.playEffect !== 'function') return;
    const now = performance.now();
    if (now - this._lastRumble < 45) return;
    this._lastRumble = now;
    try {
      act.playEffect('dual-rumble', {
        startDelay: 0,
        duration: ms,
        weakMagnitude: weak,
        strongMagnitude: strong,
      });
    } catch (err) {
      // not supported on this pad or browser
    }
  }

  poll() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad = null;
    for (const p of pads) {
      if (p && p.connected) {
        pad = p;
        break;
      }
    }

    this.prevButtons = this.buttons;
    this.pad = pad;

    if (!pad) {
      this.connected = false;
      this.moveX = 0;
      this.moveY = 0;
      this.lookX = 0;
      this.lookY = 0;
      this.fire = false;
      this.ads = false;
      this.sprint = false;
      this.buttons = [];
      return;
    }

    this.connected = true;
    this.id = pad.id;

    // Dead zone plus a soft response curve: small stick moves stay slow and
    // precise, full deflection still turns fast.
    const dead = (v) => {
      const a = Math.abs(v);
      if (a < 0.14) return 0;
      const n = Math.min(1, (a - 0.14) / 0.86);
      return Math.sign(v) * (n * 0.62 + n * n * 0.38);
    };

    this.moveX = dead(pad.axes[0] || 0);
    this.moveY = dead(pad.axes[1] || 0);
    this.lookX = dead(pad.axes[2] || 0);
    this.lookY = dead(pad.axes[3] || 0);

    this.buttons = pad.buttons.map((b) => b.pressed || b.value > 0.35);

    const rt = pad.buttons[7] ? pad.buttons[7].value : 0;
    const lt = pad.buttons[6] ? pad.buttons[6].value : 0;
    this.fire = rt > 0.25 || !!this.buttons[7];
    this.ads = lt > 0.25 || !!this.buttons[6];
    this.sprint =
      Math.hypot(this.moveX, this.moveY) > 0.86 ||
      !!this.buttons[10];
  }

  // Edge detection for the current frame. Call poll() once per frame.
  justPressed(index) {
    return !!(this.buttons[index] && !this.prevButtons[index]);
  }
}
