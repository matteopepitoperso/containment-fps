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

    const dead = (v) => {
      const a = Math.abs(v);
      if (a < 0.16) return 0;
      return (Math.sign(v) * (a - 0.16)) / 0.84;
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
