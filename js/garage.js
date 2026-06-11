// ============ garage: part selection UI ============
import { CATS, computeStats, DIFFICULTY } from './config.js';

const $ = (id) => document.getElementById(id);

const STAT_HINTS = {
  body: (c) => `ARMOR ${c.hp} · SPD ${c.speed} · AIR-DASH ×${c.airDashes}`,
  gun: (c) => `DMG ${c.dmg}${c.shots > 1 ? '×' + c.shots : ''} · CD ${c.cd}s`,
  bomb: (c) => `DMG ${c.dmg} · BLAST ${c.radius}m · CD ${c.cd}s`,
  pod: (c) => c.type === 'turret' ? `${c.shots}×${c.shotDmg} DMG · CD ${c.cd}s` : `DMG ${c.dmg}${c.count > 1 ? '×' + c.count : ''} · CD ${c.cd}s`,
  legs: (c) => [c.speedMul !== 1 ? `SPD ×${c.speedMul}` : '', c.jumpMul !== 1 ? `JUMP ×${c.jumpMul}` : '', c.kbResist !== 1 ? 'STABLE' : ''].filter(Boolean).join(' · ') || '—',
};

export class Garage {
  constructor(G, { onChange, onLaunch }) {
    this.G = G;
    this.onChange = onChange;
    this.onLaunch = onLaunch;
    this.cat = 'body';

    for (const tab of document.querySelectorAll('#tabs .tab')) {
      tab.addEventListener('click', () => {
        this.cat = tab.dataset.cat;
        for (const t of document.querySelectorAll('#tabs .tab')) t.classList.toggle('sel', t === tab);
        G.audio.ui();
        this.renderList();
      });
    }
    for (const db of document.querySelectorAll('#difficulty .diff-btn')) {
      db.addEventListener('click', () => {
        G.difficulty = db.dataset.d;
        for (const b of document.querySelectorAll('#difficulty .diff-btn')) b.classList.toggle('sel', b === db);
        G.audio.ui();
        this.save();
      });
    }
    $('btn-launch').addEventListener('click', () => { G.audio.go(); this.onLaunch(); });
  }

  open() {
    // restore difficulty highlight
    for (const b of document.querySelectorAll('#difficulty .diff-btn')) {
      b.classList.toggle('sel', b.dataset.d === this.G.difficulty);
    }
    this.renderList();
    this.renderStats();
  }

  renderList() {
    const G = this.G;
    const list = $('part-list');
    list.innerHTML = '';
    const cat = CATS[this.cat];
    for (const key of Object.keys(cat)) {
      const cfg = cat[key];
      const item = document.createElement('div');
      item.className = 'part-item' + (G.loadout[this.cat] === key ? ' sel' : '');
      item.innerHTML = `<span class="pn">${cfg.name}</span><span class="pt">${cfg.kind}</span>`;
      item.addEventListener('mouseenter', () => this.renderInfo(cfg));
      item.addEventListener('click', () => {
        G.loadout[this.cat] = key;
        G.audio.equip();
        this.save();
        this.renderList();
        this.renderStats();
        this.onChange();
      });
      list.appendChild(item);
    }
    this.renderInfo(cat[G.loadout[this.cat]]);
  }

  renderInfo(cfg) {
    $('part-info').innerHTML = `<b>${cfg.name}</b> — ${cfg.blurb}<br><span style="opacity:.65">${STAT_HINTS[this.cat](cfg)}</span>`;
  }

  renderStats() {
    const s = computeStats(this.G.loadout);
    $('st-hp').style.width = `${s.hp * 100}%`;
    $('st-speed').style.width = `${s.speed * 100}%`;
    $('st-air').style.width = `${s.air * 100}%`;
    $('st-atk').style.width = `${s.atk * 100}%`;
    $('st-down').style.width = `${s.down * 100}%`;
  }

  save() {
    try {
      localStorage.setItem('roboRev', JSON.stringify({ loadout: this.G.loadout, difficulty: this.G.difficulty }));
    } catch (e) { /* private mode */ }
  }

  static load() {
    try {
      const d = JSON.parse(localStorage.getItem('roboRev'));
      if (d && d.loadout && DIFFICULTY[d.difficulty]) return d;
    } catch (e) { /* ignore */ }
    return null;
  }
}
