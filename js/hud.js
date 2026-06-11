// ============ DOM HUD: bars, cooldowns, announcements ============
import { GUNS, BOMBS, PODS } from './config.js';

const $ = (id) => document.getElementById(id);

export class HUD {
  constructor() {
    this.el = {
      hud: $('hud'),
      nameL: $('name-l'), nameR: $('name-r'),
      hpL: $('hp-l-fill'), hpR: $('hp-r-fill'),
      ghostL: $('hp-l-ghost'), ghostR: $('hp-r-ghost'),
      downL: $('down-l'), downR: $('down-r'),
      ringGun: $('ring-gun'), ringBomb: $('ring-bomb'), ringPod: $('ring-pod'), ringDash: $('ring-dash'),
      chipGun: $('chip-gun'), chipBomb: $('chip-bomb'), chipPod: $('chip-pod'), chipDash: $('chip-dash'),
      lblGun: $('lbl-gun'), lblBomb: $('lbl-bomb'), lblPod: $('lbl-pod'),
      announce: $('announce'),
      flash: $('damage-flash'),
      title: $('title'), garage: $('garage'), pause: $('pause'), result: $('result'),
      verdict: $('r-verdict'), rstats: $('r-stats'),
      letterbox: $('letterbox'),
      fps: $('fps'),
    };
    this.ghostLv = 1; this.ghostRv = 1;
    this.flashV = 0;
    this._annT = null;
  }

  setNames(l, r) { this.el.nameL.textContent = l; this.el.nameR.textContent = r; }

  setLoadoutLabels(lo) {
    this.el.lblGun.textContent = GUNS[lo.gun].name.split(' ')[0];
    this.el.lblBomb.textContent = BOMBS[lo.bomb].name.split(' ')[0];
    this.el.lblPod.textContent = PODS[lo.pod].name.split(' ')[0];
  }

  showPanel(name) {
    for (const k of ['title', 'garage', 'pause', 'result', 'hud']) {
      this.el[k].classList.toggle('hidden', k !== name && !(name === 'pause' && k === 'hud'));
    }
    if (!name) for (const k of ['title', 'garage', 'pause', 'result', 'hud']) this.el[k].classList.add('hidden');
  }
  showHud(v) { this.el.hud.classList.toggle('hidden', !v); }
  letterbox(v) { this.el.letterbox.classList.toggle('hidden', !v); }

  announce(text, cls = '', hold = 900) {
    const a = this.el.announce;
    clearTimeout(this._annT);
    a.textContent = text;
    a.className = '';
    void a.offsetWidth; // restart animation
    a.classList.add('show');
    if (cls) a.classList.add(cls);
    this._annT = setTimeout(() => {
      a.classList.remove('show');
      a.classList.add('fade');
    }, hold);
  }
  clearAnnounce() { this.el.announce.className = ''; this.el.announce.textContent = ''; }

  damageFlash() { this.flashV = 1; }

  ring(el, frac, chip) {
    // dark wedge covers the remaining cooldown fraction
    const p = Math.round(Math.max(0, Math.min(1, frac)) * 100);
    el.style.background = frac <= 0
      ? 'none'
      : `conic-gradient(rgba(10,16,30,0.88) ${p}%, transparent ${p}%)`;
    chip.classList.toggle('ready', frac <= 0);
  }

  update(G, dt) {
    const p = G.player, e = G.enemy;
    if (!p || !e) return;
    const pl = p.hp / p.maxHp, el_ = e.hp / e.maxHp;
    this.ghostLv += (pl - this.ghostLv) * Math.min(1, dt * 2.2);
    this.ghostRv += (el_ - this.ghostRv) * Math.min(1, dt * 2.2);
    if (this.ghostLv < pl) this.ghostLv = pl;
    if (this.ghostRv < el_) this.ghostRv = el_;
    this.el.hpL.style.transform = `scaleX(${pl})`;
    this.el.hpR.style.transform = `scaleX(${el_})`;
    this.el.ghostL.style.transform = `scaleX(${this.ghostLv})`;
    this.el.ghostR.style.transform = `scaleX(${this.ghostRv})`;
    this.el.downL.style.width = `${Math.min(100, p.downGauge)}%`;
    this.el.downR.style.width = `${Math.min(100, e.downGauge)}%`;

    const gunCd = GUNS[p.loadout.gun].cd, bombCd = BOMBS[p.loadout.bomb].cd, podCd = PODS[p.loadout.pod].cd;
    this.ring(this.el.ringGun, p.cd.gun / gunCd, this.el.chipGun);
    this.ring(this.el.ringBomb, p.cd.bomb / bombCd, this.el.chipBomb);
    this.ring(this.el.ringPod, p.cd.pod / podCd, this.el.chipPod);
    this.ring(this.el.ringDash, p.cd.dash / p.dashCd, this.el.chipDash);

    this.flashV = Math.max(0, this.flashV - dt * 3);
    this.el.flash.style.opacity = this.flashV * 0.85;
  }

  result(win, lines) {
    this.el.verdict.textContent = win ? 'YOU WIN!' : 'YOU LOSE…';
    this.el.verdict.className = 'r-verdict ' + (win ? 'win' : 'lose');
    this.el.rstats.textContent = lines.join('\n');
  }

  setFps(v) {
    this.el.fps.textContent = v;
  }
}
