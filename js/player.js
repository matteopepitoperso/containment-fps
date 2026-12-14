import * as THREE from 'three';

const MOVE_CODES = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ShiftLeft', 'ShiftRight', 'Space',
]);

export class Player {
  constructor(camera, world, audio, hud, canvas, gamepad) {
    this.camera = camera;
    this.world = world;
    this.audio = audio;
    this.hud = hud;
    this.canvas = canvas;
    this.gamepad = gamepad;

    this.position = new THREE.Vector3(0, 0, 12);
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.radius = 0.42;
    this.height = 1.78;
    this.eyeHeight = 1.64;

    this.maxHealth = 100;
    this.health = 100;
    this.dead = false;
    this.onDeath = null;

    this.keys = Object.create(null);
    this.onGround = true;
    this.adsAmount = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.shake = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.lean = 0;
    this.leanTarget = 0;
    this.bobTime = 0;
    this.stepTimer = 0;
    this.timeSinceDamage = 99;
    this.sensitivity = 0.0022;

    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._wish = new THREE.Vector3();

    this.camera.rotation.order = 'YXZ';

    this._bind();
    this.reset();
  }

  _bind() {
    window.addEventListener('keydown', (e) => {
      if (!MOVE_CODES.has(e.code)) return;
      if (e.code === 'Space') e.preventDefault();
      this.keys[e.code] = true;
    });

    window.addEventListener('keyup', (e) => {
      if (!MOVE_CODES.has(e.code)) return;
      this.keys[e.code] = false;
    });

    window.addEventListener('blur', () => this.clearInput());

    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== this.canvas || this.dead) return;
      const sens = this.sensitivity * (1 - 0.45 * this.adsAmount);
      this.yaw -= e.movementX * sens;
      this.pitch -= e.movementY * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.46, 1.46);

      this.swayX = THREE.MathUtils.clamp(this.swayX - e.movementX * 0.00035, -0.05, 0.05);
      this.swayY = THREE.MathUtils.clamp(this.swayY - e.movementY * 0.00035, -0.05, 0.05);
    });
  }

  clearInput() {
    this.keys = Object.create(null);
  }

  reset() {
    this.position.set(0, 0, 12);
    this.velocity.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.health = this.maxHealth;
    this.dead = false;
    this.onGround = true;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.shake = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.lean = 0;
    this.bobTime = 0;
    this.stepTimer = 0;
    this.timeSinceDamage = 99;
    this.adsAmount = 0;
    this.clearInput();
    this._applyCamera(0.016);
  }

  addRecoil(pitch, yaw) {
    this.recoilPitch = Math.min(0.35, this.recoilPitch + pitch);
    this.recoilYaw += yaw;
  }

  damage(amount) {
    if (this.dead) return;
    this.health = Math.max(0, this.health - amount);
    this.timeSinceDamage = 0;
    this.shake = Math.min(1.3, this.shake + 0.75);
    this.audio.damage();
    if (this.hud) this.hud.damageFlash();
    if (this.health <= 0) {
      this.dead = true;
      this.velocity.set(0, 0, 0);
      this.audio.death();
      if (this.onDeath) this.onDeath();
    }
  }

  update(dt) {
    if (this.dead) {
      this._applyCamera(dt);
      return;
    }

    this.timeSinceDamage += dt;
    if (this.timeSinceDamage > 5 && this.health < this.maxHealth) {
      this.health = Math.min(this.maxHealth, this.health + 13 * dt);
    }

    const gp = this.gamepad;
    if (gp && gp.connected) {
      const rate = 2.5 * (1 - 0.45 * this.adsAmount) * dt;
      if (gp.lookX || gp.lookY) {
        this.yaw -= gp.lookX * rate;
        this.pitch -= gp.lookY * rate;
        this.pitch = THREE.MathUtils.clamp(this.pitch, -1.46, 1.46);
        this.swayX = THREE.MathUtils.clamp(this.swayX - gp.lookX * 0.0045, -0.05, 0.05);
        this.swayY = THREE.MathUtils.clamp(this.swayY - gp.lookY * 0.0045, -0.05, 0.05);
      }
    }

    const sprinting = !!(this.keys.ShiftLeft || this.keys.ShiftRight || (gp && gp.connected && gp.sprint));
    const ads = this.adsAmount;
    const maxSpeed = ads > 0.35 ? 3.3 : (sprinting ? 8.5 : 5.5);

    this._forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this._right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this._wish.set(0, 0, 0);

    let forwardInput = 0;
    let rightInput = 0;
    if (this.keys.KeyW) { this._wish.add(this._forward); forwardInput += 1; }
    if (this.keys.KeyS) { this._wish.sub(this._forward); forwardInput -= 1; }
    if (this.keys.KeyD) { this._wish.add(this._right); rightInput += 1; }
    if (this.keys.KeyA) { this._wish.sub(this._right); rightInput -= 1; }

    let padMag = 1;
    let padMoving = false;
    if (gp && gp.connected && (gp.moveX || gp.moveY)) {
      padMoving = true;
      padMag = Math.min(1, Math.hypot(gp.moveX, gp.moveY));
      this._wish.addScaledVector(this._right, gp.moveX);
      this._wish.addScaledVector(this._forward, -gp.moveY);
      rightInput += gp.moveX;
      forwardInput -= gp.moveY;
    }

    if (this._wish.lengthSq() > 0) this._wish.normalize();

    const jumpPressed = this.keys.Space || (gp && gp.connected && gp.justPressed(0));
    if (jumpPressed && this.onGround) {
      this.velocity.y = 7.25;
      this.onGround = false;
    }

    const speedTarget = maxSpeed * (padMoving ? Math.max(0.35, padMag) : 1);
    const accel = this.onGround ? 15 : 4.5;
    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, this._wish.x * speedTarget, accel, dt);
    this.velocity.z = THREE.MathUtils.damp(this.velocity.z, this._wish.z * speedTarget, accel, dt);

    this.velocity.y -= 22 * dt;

    const feetY = this.position.y;
    const headY = feetY + this.height;
    this.world.moveCircle(
      this.position,
      this.velocity.x * dt,
      this.velocity.z * dt,
      this.radius,
      feetY,
      headY,
    );

    const prevY = this.position.y;
    this.position.y += this.velocity.y * dt;
    const support = this.world.supportHeightAt(
      this.position.x,
      this.position.z,
      Math.max(prevY, this.position.y) + 0.1,
    );

    if (this.position.y <= support && this.velocity.y <= 0) {
      if (this.velocity.y < -7.5) {
        this.shake = Math.min(0.7, this.shake + 0.18);
        this.audio.footstep();
      }
      this.position.y = support;
      this.velocity.y = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }

    if (this.position.y < -4) {
      this.position.set(0, 0, 12);
      this.velocity.set(0, 0, 0);
    }

    this.leanTarget = -rightInput * 0.016;

    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.onGround && speed > 0.6) {
      this.stepTimer -= dt * (speed / 4.6);
      if (this.stepTimer <= 0) {
        this.audio.footstep();
        this.stepTimer = sprinting ? 0.34 : 0.46;
      }
    }

    this.swayX = THREE.MathUtils.damp(this.swayX, 0, 7, dt);
    this.swayY = THREE.MathUtils.damp(this.swayY, 0, 7, dt);

    this._applyCamera(dt);
  }

  _applyCamera(dt) {
    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 8, dt);
    this.recoilYaw = THREE.MathUtils.damp(this.recoilYaw, 0, 8, dt);
    this.shake = Math.max(0, this.shake - dt * 2.6);
    this.lean = THREE.MathUtils.damp(this.lean, this.leanTarget, 9, dt);

    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.onGround && speed > 0.2) this.bobTime += dt * (2 + speed * 1.45);
    else this.bobTime += dt * 0.8;

    const bob = this.onGround ? Math.min(speed / 6, 1.25) * 0.026 * (1 - this.adsAmount * 0.8) : 0;
    const bobY = Math.sin(this.bobTime * 2.1) * bob;
    const bobX = Math.cos(this.bobTime * 1.05) * bob * 0.6;

    const shakeAmt = this.shake * this.shake * 0.012;

    this.camera.position.set(
      this.position.x + bobX * Math.cos(this.yaw),
      this.position.y + this.eyeHeight + bobY,
      this.position.z - bobX * Math.sin(this.yaw),
    );

    if (shakeAmt > 0.0005) {
      this.camera.position.x += (Math.random() - 0.5) * shakeAmt;
      this.camera.position.y += (Math.random() - 0.5) * shakeAmt;
      this.camera.position.z += (Math.random() - 0.5) * shakeAmt;
    }

    this.camera.rotation.set(
      this.pitch + this.recoilPitch,
      this.yaw + this.recoilYaw,
      this.lean + this.swayX * 0.5 + (shakeAmt > 0 ? (Math.random() - 0.5) * shakeAmt : 0),
      'YXZ',
    );
  }
}
