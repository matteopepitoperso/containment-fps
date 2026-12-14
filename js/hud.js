const $ = (id) => document.getElementById(id);

export class HUD {
  constructor() {
    this.el = {
      hud: $('hud'),
      score: $('score'),
      wave: $('wave'),
      hostiles: $('hostiles'),
      killfeed: $('killfeed'),
      hitmarker: $('hitmarker'),
      crosshair: $('crosshair'),
      streak: $('streak'),
      streakTitle: $('streak-title'),
      streakSub: $('streak-sub'),
      banner: $('wave-banner'),
      bannerMain: $('wave-banner-main'),
      bannerSub: $('wave-banner-sub'),
      healthNum: $('health-num'),
      healthFill: $('health-fill'),
      healthStatus: $('health-status'),
      radar: $('radar'),
      radarLabel: $('radar-label'),
      weaponName: $('weapon-name'),
      ammoMag: $('ammo-mag'),
      ammoReserve: $('ammo-reserve'),
      fireMode: $('fire-mode'),
      reloadHint: $('reload-hint'),
      scope: $('scope'),
      damageFlash: $('damage-flash'),
      lowHealth: $('low-health'),
      screenStart: $('screen-start'),
      screenPause: $('screen-pause'),
      screenOver: $('screen-over'),
      pauseScore: $('pause-score'),
      pauseWave: $('pause-wave'),
      statScore: $('stat-score'),
      statWave: $('stat-wave'),
      statKills: $('stat-kills'),
      statHeadshots: $('stat-headshots'),
      statStreak: $('stat-streak'),
      statAccuracy: $('stat-accuracy'),
    };

    // pool of hit direction markers around the screen edge
    this.dirPool = [];
    const dirWrap = $('hit-dirs');
    if (dirWrap) {
      for (let i = 0; i < 6; i++) {
        const d = document.createElement('div');
        d.className = 'hit-dir';
        dirWrap.appendChild(d);
        this.dirPool.push(d);
      }
    }
    this.dirIndex = 0;

    this.rctx = $('radar').getContext('2d');
    this.hitTimer = 0;
    this.damageTimer = 0;
    this.sweep = 0;
    this._streakTO = null;
    this._bannerTO = null;
  }

  showScreen(name) {
    this.el.screenStart.classList.toggle('hidden', name !== 'start');
    this.el.screenPause.classList.toggle('hidden', name !== 'pause');
    this.el.screenOver.classList.toggle('hidden', name !== 'over');
    this.el.hud.classList.toggle('hidden', name === 'start' || name === 'over');
  }

  setScope(on) {
    this.el.scope.classList.toggle('hidden', !on);
    this.el.crosshair.classList.toggle('hidden', on);
    this.el.hud.classList.toggle('scoped', on);
  }

  showHitmarker(headshot) {
    this.el.hitmarker.classList.remove('head');
    if (headshot) this.el.hitmarker.classList.add('head');
    this.el.hitmarker.classList.add('show');
    this.hitTimer = 0.16;
  }

  damageFlash() {
    this.el.damageFlash.classList.add('on');
    this.damageTimer = 0.16;
  }

  // angle in degrees: 0 is straight ahead, 90 is to the right
  showHitDirection(angle) {
    if (!this.dirPool.length) return;
    const el = this.dirPool[this.dirIndex % this.dirPool.length];
    this.dirIndex += 1;
    el.style.transform = `rotate(${angle.toFixed(1)}deg)`;
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
    clearTimeout(el._hideTO);
    el._hideTO = setTimeout(() => el.classList.remove('on'), 1100);
  }

  addKillfeed(weaponName, headshot, points) {
    const item = document.createElement('div');
    item.className = `kf-item${headshot ? ' head' : ''}`;
    item.innerHTML = `<b>${headshot ? 'HEADSHOT' : 'ELIMINATED'}</b> HOSTILE · ${weaponName} · +${points}`;
    this.el.killfeed.prepend(item);
    while (this.el.killfeed.children.length > 4) {
      this.el.killfeed.lastElementChild.remove();
    }
    setTimeout(() => item.remove(), 3800);
  }

  showStreak(title, sub, duration = 3) {
    this.el.streakTitle.textContent = title;
    this.el.streakSub.textContent = sub;
    this.el.streak.classList.remove('hidden');
    this.el.streak.style.animation = 'none';
    void this.el.streak.offsetWidth;
    this.el.streak.style.animation = '';
    clearTimeout(this._streakTO);
    this._streakTO = setTimeout(() => this.el.streak.classList.add('hidden'), duration * 1000);
  }

  showBanner(main, sub, duration = 2.2) {
    this.el.bannerMain.textContent = main;
    this.el.bannerSub.textContent = sub;
    this.el.banner.classList.remove('hidden');
    this.el.banner.style.animation = 'none';
    void this.el.banner.offsetWidth;
    this.el.banner.style.animation = '';
    clearTimeout(this._bannerTO);
    this._bannerTO = setTimeout(() => this.el.banner.classList.add('hidden'), duration * 1000);
  }

  setBannerSub(text) {
    this.el.bannerSub.textContent = text;
  }

  showPickup(text) {
    const el = $('pickup-toast');
    if (!el) return;
    el.textContent = text;
    el.classList.remove('hidden');
    clearTimeout(this._pickupTO);
    this._pickupTO = setTimeout(() => el.classList.add('hidden'), 1500);
  }

  setPauseStats(score, wave) {
    this.el.pauseScore.textContent = score;
    this.el.pauseWave.textContent = wave;
  }

  setGameOverStats({ score, wave, kills, headshots, bestStreak, accuracy }) {
    this.el.statScore.textContent = score;
    this.el.statWave.textContent = wave;
    this.el.statKills.textContent = kills;
    this.el.statHeadshots.textContent = headshots;
    this.el.statStreak.textContent = bestStreak;
    this.el.statAccuracy.textContent = `${Math.round(accuracy * 100)}%`;
  }

  update(dt, { player, weapons, enemies, game }) {
    this.sweep += dt * 1.5;

    // vitals
    const hp = Math.max(0, Math.round(player.health));
    this.el.healthNum.textContent = hp;
    this.el.healthFill.style.width = `${(hp / player.maxHealth) * 100}%`;
    this.el.healthFill.classList.toggle('warn', hp <= 60 && hp > 30);
    this.el.healthFill.classList.toggle('crit', hp <= 30);
    this.el.healthStatus.textContent = hp > 60 ? 'STABLE' : hp > 30 ? 'WOUNDED' : 'CRITICAL';
    this.el.lowHealth.classList.toggle('on', hp < 35 && !player.dead);

    // score / wave
    this.el.score.textContent = game.score;
    this.el.wave.textContent = game.wave;
    this.el.hostiles.textContent = enemies.aliveCount + game.waveQueue;

    // weapon
    const def = weapons.def;
    this.el.weaponName.textContent = def.name;
    this.el.fireMode.textContent = def.mode;
    this.el.ammoMag.textContent = weapons.mag;
    this.el.ammoMag.classList.toggle('low', weapons.mag <= Math.ceil(def.mag * 0.2));
    this.el.ammoReserve.textContent = weapons.reserve;
    this.el.reloadHint.classList.toggle('hidden', !weapons.reloading);

    // crosshair
    this.el.crosshair.style.setProperty('--gap', `${weapons.crosshairGap.toFixed(1)}px`);

    // timers
    if (this.hitTimer > 0) {
      this.hitTimer -= dt;
      if (this.hitTimer <= 0) this.el.hitmarker.classList.remove('show', 'head');
    }
    if (this.damageTimer > 0) {
      this.damageTimer -= dt;
      if (this.damageTimer <= 0) this.el.damageFlash.classList.remove('on');
    }

    this._drawRadar(player, enemies, game);
  }

  _drawRadar(player, enemies, game) {
    const ctx = this.rctx;
    const S = 180;
    const C = 90;
    const R = 84;
    const uav = game.uavUntil > game.time;

    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath();
    ctx.arc(C, C, R, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = 'rgba(7, 18, 13, 0.74)';
    ctx.fillRect(0, 0, S, S);

    ctx.strokeStyle = 'rgba(150, 220, 170, 0.13)';
    ctx.lineWidth = 1;
    for (let r = 28; r <= R; r += 28) {
      ctx.beginPath();
      ctx.arc(C, C, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.moveTo(C, 6);
    ctx.lineTo(C, 174);
    ctx.moveTo(6, C);
    ctx.lineTo(174, C);
    ctx.stroke();

    // rotating sweep wedge
    ctx.save();
    ctx.translate(C, C);
    ctx.rotate(this.sweep);
    const sweepGrad = ctx.createLinearGradient(0, 0, R, 0);
    sweepGrad.addColorStop(0, uav ? 'rgba(120,255,175,0.3)' : 'rgba(120,255,175,0.1)');
    sweepGrad.addColorStop(1, 'rgba(120,255,175,0)');
    ctx.fillStyle = sweepGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, R, -0.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // UAV pulse
    if (uav) {
      const p = (game.time % 1.8) / 1.8;
      ctx.strokeStyle = `rgba(140,255,180,${((1 - p) * 0.45).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(C, C, p * R, 0, Math.PI * 2);
      ctx.stroke();
    }

    // hostiles (radar rotates with the operator)
    ctx.save();
    ctx.translate(C, C);
    ctx.rotate(player.yaw);
    const scale = R / 45;

    for (const e of enemies.enemies) {
      if (e.dead) continue;
      const visible = uav || e.revealUntil > game.time || e.position.distanceTo(player.position) < 16;
      if (!visible) continue;
      const ex = (e.position.x - player.position.x) * scale;
      const ez = (e.position.z - player.position.z) * scale;
      if (Math.hypot(ex, ez) > R - 4) continue;

      ctx.save();
      ctx.translate(ex, ez);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = e.typeKey === 'sniper' ? '#ffb35c' : '#ff5340';
      ctx.shadowColor = '#ff5340';
      ctx.shadowBlur = 6;
      ctx.fillRect(-2.8, -2.8, 5.6, 5.6);
      ctx.restore();
    }
    ctx.restore();

    // player arrow
    ctx.fillStyle = '#dcefc6';
    ctx.beginPath();
    ctx.moveTo(C, C - 7);
    ctx.lineTo(C + 5, C + 5);
    ctx.lineTo(C, C + 2);
    ctx.lineTo(C - 5, C + 5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    ctx.strokeStyle = uav ? 'rgba(160,255,190,0.6)' : 'rgba(160,200,170,0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(C, C, R, 0, Math.PI * 2);
    ctx.stroke();

    this.el.radarLabel.textContent = uav ? 'RECON · UAV ONLINE' : 'RECON · PASSIVE';
    this.el.radarLabel.classList.toggle('alert', uav);
  }
}
