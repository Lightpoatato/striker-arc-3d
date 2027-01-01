import { PLAYER_SKINS, SKILL_MOVES, getSkillMove } from '../game/constants';
import { GameEngine } from '../game/engine';
import { GameMode, HudSnapshot, ReplayCamera, TimeOfDay } from '../game/types';

export class HudController {
  private root: HTMLElement;
  private engine: GameEngine;
  private shopTab: 'skills' | 'skins' | 'stats' = 'skills';
  private selectedSlot = 0;
  private shopOpen = false;
  private bannerTimeout = 0;
  private lastBannerText = '';

  // Cached DOM refs
  private scoreEl!: HTMLElement;
  private bestEl!: HTMLElement;
  private coinsEl!: HTMLElement;
  private roundEl!: HTMLElement;
  private bannerEl!: HTMLElement;
  private bannerTitle!: HTMLElement;
  private bannerSub!: HTMLElement;
  private fkPanel!: HTMLElement;
  private fkRight!: HTMLElement;
  private dribbleLeft!: HTMLElement;
  private dribbleRight!: HTMLElement;
  private replayBar!: HTMLElement;
  private powerFill!: HTMLElement;
  private shootBtns: NodeListOf<HTMLButtonElement>;
  private strikeDot!: HTMLElement;
  private curveVal!: HTMLElement;
  private curveInput!: HTMLInputElement;
  private skillBtns: HTMLButtonElement[] = [];
  private skillCds: HTMLElement[] = [];
  private sprintBtn!: HTMLButtonElement;
  private staminaRing!: SVGCircleElement;
  private slotPicker!: HTMLElement;
  private gameoverOverlay!: HTMLElement;
  private goScore!: HTMLElement;
  private goBest!: HTMLElement;
  private modalBackdrop!: HTMLElement;
  private shopGrid!: HTMLElement;
  private modeButtons = new Map<GameMode, HTMLButtonElement>();

  constructor(root: HTMLElement, engine: GameEngine) {
    this.root = root;
    this.engine = engine;
    this.renderSkeleton();
    this.shootBtns = this.root.querySelectorAll('.shoot-btn');
    this.bindEvents();
  }

  private renderSkeleton(): void {
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="mode-tabs">
          <button class="btn active" data-mode="gauntlet">Gauntlet</button>
          <button class="btn" data-mode="target_blitz">Target Blitz</button>
          <button class="btn" data-mode="keeper_duel">Keeper Duel</button>
          <button class="btn" data-mode="dribble_shoot">Dribble & Shoot</button>
        </div>
        <div class="stats-bar">
          <div class="pill">Score <strong id="hud-score">0</strong></div>
          <div class="pill">Best <strong id="hud-best">0</strong></div>
          <div class="pill">Coins <strong id="hud-coins">200</strong></div>
          <div class="pill" id="hud-round">Rd <strong>1/7</strong></div>
        </div>
        <div class="util-bar">
          <button class="btn" id="btn-locker">Locker</button>
          <button class="btn" id="btn-gkpov">GK POV</button>
          <button class="btn" id="btn-gkray">GK RAY</button>
          <button class="btn" id="btn-sky">Sky</button>
          <button class="btn" id="btn-replay">Replay</button>
          <button class="btn" id="btn-sound">SFX</button>
          <button class="btn" id="btn-hand">Hand</button>
          <button class="btn" id="btn-pause">Pause</button>
        </div>
      </div>

      <div class="banner" id="hud-banner">
        <div class="banner-title" id="banner-title"></div>
        <div class="banner-sub" id="banner-sub"></div>
      </div>

      <div class="hud-bottom">
        <div class="fk-panel" id="fk-panel">
          <div class="strike-pad" id="strike-pad"><div class="strike-dot" id="strike-dot"></div></div>
          <div class="curve-col">
            <label>CURVE <span id="curve-val">0%</span></label>
            <input type="range" id="curve-input" min="-100" max="100" value="0" />
            <div class="preset-row">
              <button class="btn" data-preset="under">UNDER</button>
              <button class="btn" data-preset="flat">FLAT</button>
              <button class="btn" data-preset="dip">DIP</button>
            </div>
          </div>
        </div>

        <div class="power-wrap" id="fk-right">
          <div class="power-bar"><div class="power-sweet"></div><div class="power-fill" id="power-fill"></div></div>
          <button class="shoot-btn" data-shoot="1">SHOOT</button>
        </div>

        <div class="dribble-left hidden" id="dribble-left">
          <div class="joystick-base" id="joystick-base">
            <div class="joystick-knob" id="joystick-knob"></div>
          </div>
        </div>

        <div class="dribble-right hidden" id="dribble-right">
          <div class="skill-grid" id="skill-grid">
            ${[0, 1, 2, 3]
              .map(
                (i) => `
              <button class="skill-btn" data-skill="${i}">
                <span class="skill-label">Skill ${i + 1}</span>
                <div class="skill-cd" style="transform:scaleY(0)"></div>
              </button>`
              )
              .join('')}
          </div>
          <div class="dribble-actions">
            <div class="sprint-wrap">
              <svg class="stamina-svg" viewBox="0 0 68 68">
                <circle class="stamina-track" cx="34" cy="34" r="30" />
                <circle class="stamina-ring" id="stamina-ring" cx="34" cy="34" r="30" stroke-dasharray="188.5" stroke-dashoffset="0" />
              </svg>
              <button class="sprint-btn" id="sprint-btn">SPRINT</button>
            </div>
            <button class="shoot-btn" data-shoot="1">SHOOT</button>
          </div>
        </div>
      </div>

      <div class="replay-bar hidden" id="replay-bar">
        <button class="btn" data-rcam="broadcast">Broadcast</button>
        <button class="btn" data-rcam="follow">Follow</button>
        <button class="btn" data-rcam="behind_goal">Behind Goal</button>
        <button class="btn" data-rcam="gk_stretch">GK Stretch</button>
        <button class="btn active" id="btn-exit-replay">Exit</button>
      </div>

      <div class="gameover-overlay hidden" id="gameover-overlay">
        <div class="gameover-card">
          <h2>ROUND COMPLETE</h2>
          <div class="gameover-stats">
            <div>Score: <strong id="go-score" style="color:#4ade80">0</strong></div>
            <div>Best: <strong id="go-best" style="color:#facc15">0</strong></div>
          </div>
          <button class="btn active" id="btn-play-again" style="padding:10px;font-size:14px">PLAY AGAIN</button>
          <div class="gameover-modes">
            <button class="btn" data-go-mode="gauntlet">Gauntlet</button>
            <button class="btn" data-go-mode="target_blitz">Target Blitz</button>
            <button class="btn" data-go-mode="keeper_duel">Keeper Duel</button>
            <button class="btn" data-go-mode="dribble_shoot">Dribble & Shoot</button>
          </div>
        </div>
      </div>

      <div class="gameover-overlay hidden" id="pause-overlay">
        <div class="gameover-card">
          <h2>PAUSED</h2>
          <button class="btn active" id="btn-resume" style="padding:10px;font-size:14px">RESUME</button>
          <button class="btn" id="btn-pause-restart" style="padding:10px;font-size:14px">RESTART</button>
        </div>
      </div>

      <div class="modal-backdrop" id="locker-modal">
        <div class="modal">
          <div class="modal-header">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <strong style="font-size:16px">LOCKER & SHOP</strong>
              <button class="btn active" id="tab-skills">Skill Moves</button>
              <button class="btn" id="tab-skins">Player Skins</button>
              <button class="btn" id="tab-stats">Stats</button>
            </div>
            <button class="btn" id="btn-close-locker">Close</button>
          </div>
          <div class="slot-picker" id="slot-picker">
            <span>Equip into:</span>
            ${[0, 1, 2, 3].map((i) => `<button class="btn ${i === 0 ? 'active' : ''}" data-slot="${i}">Slot ${i + 1}</button>`).join('')}
          </div>
          <div class="shop-grid" id="shop-grid"></div>
        </div>
      </div>
    `;

    this.scoreEl = this.root.querySelector('#hud-score')!;
    this.bestEl = this.root.querySelector('#hud-best')!;
    this.coinsEl = this.root.querySelector('#hud-coins')!;
    this.roundEl = this.root.querySelector('#hud-round')!;
    this.bannerEl = this.root.querySelector('#hud-banner')!;
    this.bannerTitle = this.root.querySelector('#banner-title')!;
    this.bannerSub = this.root.querySelector('#banner-sub')!;
    this.fkPanel = this.root.querySelector('#fk-panel')!;
    this.fkRight = this.root.querySelector('#fk-right')!;
    this.dribbleLeft = this.root.querySelector('#dribble-left')!;
    this.dribbleRight = this.root.querySelector('#dribble-right')!;
    this.replayBar = this.root.querySelector('#replay-bar')!;
    this.powerFill = this.root.querySelector('#power-fill')!;
    this.strikeDot = this.root.querySelector('#strike-dot')!;
    this.curveVal = this.root.querySelector('#curve-val')!;
    this.curveInput = this.root.querySelector('#curve-input')!;
    this.sprintBtn = this.root.querySelector('#sprint-btn')!;
    this.staminaRing = this.root.querySelector('#stamina-ring')!;
    this.slotPicker = this.root.querySelector('#slot-picker')!;
    this.gameoverOverlay = this.root.querySelector('#gameover-overlay')!;
    this.goScore = this.root.querySelector('#go-score')!;
    this.goBest = this.root.querySelector('#go-best')!;
    this.modalBackdrop = this.root.querySelector('#locker-modal')!;
    this.shopGrid = this.root.querySelector('#shop-grid')!;

    this.root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      this.modeButtons.set(btn.dataset.mode as GameMode, btn);
    });
    this.root.querySelectorAll<HTMLButtonElement>('.skill-btn').forEach((btn) => {
      this.skillBtns.push(btn);
      this.skillCds.push(btn.querySelector('.skill-cd')!);
    });
  }

  private bindEvents(): void {
    // Mode buttons
    this.modeButtons.forEach((btn, mode) => {
      btn.addEventListener('click', () => this.engine.startMode(mode));
    });

    // Utility buttons
    this.root.querySelector('#btn-locker')!.addEventListener('click', () => this.openLocker());
    this.root.querySelector('#btn-close-locker')!.addEventListener('click', () => this.closeLocker());
    this.root.querySelector('#btn-gkpov')!.addEventListener('click', () => this.engine.toggleGkPov());
    this.root.querySelector('#btn-gkray')!.addEventListener('click', () => this.engine.toggleGkRay());
    this.root.querySelector('#btn-replay')!.addEventListener('click', () => this.engine.startReplay());
    this.root.querySelector('#btn-exit-replay')!.addEventListener('click', () => this.engine.stopReplay());
    this.root.querySelector('#btn-sound')!.addEventListener('click', () => this.engine.toggleSound());
    this.root.querySelector('#btn-hand')!.addEventListener('click', () => {
      this.engine.toggleLeftHanded();
      this.root.querySelector('.hud-bottom')!.classList.toggle('left-handed', this.engine.save.leftHanded);
    });
    const pauseOverlay = this.root.querySelector('#pause-overlay')!;
    const syncPause = () => {
      this.engine.togglePause();
      pauseOverlay.classList.toggle('hidden', !this.engine.isPaused());
    };
    this.root.querySelector('#btn-pause')!.addEventListener('click', syncPause);
    this.root.querySelector('#btn-resume')!.addEventListener('click', syncPause);
    this.root.querySelector('#btn-pause-restart')!.addEventListener('click', () => {
      if (this.engine.isPaused()) this.engine.togglePause();
      pauseOverlay.classList.add('hidden');
      this.engine.restartCurrentMode();
    });
    this.root.querySelector('.hud-bottom')!.classList.toggle('left-handed', this.engine.save.leftHanded);

    const skyOrder: TimeOfDay[] = ['night', 'dusk', 'day'];
    this.root.querySelector('#btn-sky')!.addEventListener('click', () => {
      const idx = skyOrder.indexOf(this.engine.save.timeOfDay);
      this.engine.setTimeOfDay(skyOrder[(idx + 1) % skyOrder.length]);
    });

    // Replay cams
    this.root.querySelectorAll<HTMLButtonElement>('[data-rcam]').forEach((btn) => {
      btn.addEventListener('click', () => this.engine.setReplayCam(btn.dataset.rcam as ReplayCamera));
    });

    // Spin presets
    this.root.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = btn.dataset.preset as 'under' | 'flat' | 'dip';
        this.engine.applySpinPreset(p);
        const y = p === 'under' ? 0.65 : p === 'dip' ? -0.7 : 0;
        this.strikeDot.style.left = '50%';
        this.strikeDot.style.top = `${50 - y * 36}%`;
      });
    });

    // Curve slider
    this.curveInput.addEventListener('input', () => {
      const val = Number(this.curveInput.value) / 100;
      this.engine.setCurve(val);
      this.curveVal.textContent = `${this.curveInput.value}%`;
    });

    // Strike pad drag
    const pad = this.root.querySelector('#strike-pad') as HTMLElement;
    let padActive = false;
    const updatePad = (ev: PointerEvent) => {
      const r = pad.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, ((ev.clientX - r.left) / r.width) * 2 - 1));
      const ny = Math.max(-1, Math.min(1, -(((ev.clientY - r.top) / r.height) * 2 - 1)));
      this.strikeDot.style.left = `${50 + nx * 36}%`;
      this.strikeDot.style.top = `${50 - ny * 36}%`;
      this.engine.setStrikePoint(nx, ny);
      this.curveInput.value = String(Math.round(-nx * 90));
      this.curveVal.textContent = `${this.curveInput.value}%`;
    };
    pad.addEventListener('pointerdown', (e) => {
      padActive = true;
      pad.setPointerCapture(e.pointerId);
      updatePad(e);
    });
    pad.addEventListener('pointermove', (e) => padActive && updatePad(e));
    pad.addEventListener('pointerup', () => (padActive = false));

    // Shoot buttons
    this.shootBtns.forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.engine.beginCharge();
      });
      btn.addEventListener('pointerup', () => this.engine.releaseCharge());
      btn.addEventListener('pointerleave', () => this.engine.releaseCharge());
    });

    // Sprint button
    this.sprintBtn.addEventListener('pointerdown', () => this.engine.setSprinting(true));
    this.sprintBtn.addEventListener('pointerup', () => this.engine.setSprinting(false));
    this.sprintBtn.addEventListener('pointercancel', () => this.engine.setSprinting(false));

    // Skill buttons
    this.skillBtns.forEach((btn, i) => {
      btn.addEventListener('click', () => this.engine.triggerSkill(i));
    });

    // Virtual Joystick
    const joyBase = this.root.querySelector('#joystick-base') as HTMLElement;
    const joyKnob = this.root.querySelector('#joystick-knob') as HTMLElement;
    let joyActive = false;
    const updateJoy = (ev: PointerEvent) => {
      const r = joyBase.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const maxR = r.width * 0.36;
      const dx = ev.clientX - cx;
      const dy = ev.clientY - cy;
      const dist = Math.hypot(dx, dy);
      const scale = dist > maxR ? maxR / dist : 1;
      const ox = dx * scale;
      const oy = dy * scale;
      joyKnob.style.transform = `translate(calc(-50% + ${ox}px), calc(-50% + ${oy}px))`;
      this.engine.setMoveInput(ox / maxR, -oy / maxR);
    };
    joyBase.addEventListener('pointerdown', (e) => {
      joyActive = true;
      joyBase.setPointerCapture(e.pointerId);
      updateJoy(e);
    });
    joyBase.addEventListener('pointermove', (e) => joyActive && updateJoy(e));
    const resetJoy = () => {
      joyActive = false;
      joyKnob.style.transform = 'translate(-50%, -50%)';
      this.engine.setMoveInput(0, 0);
    };
    joyBase.addEventListener('pointerup', resetJoy);
    joyBase.addEventListener('pointercancel', resetJoy);

    // Game over controls
    this.root.querySelector('#btn-play-again')!.addEventListener('click', () => this.engine.restartCurrentMode());
    this.root.querySelectorAll<HTMLButtonElement>('[data-go-mode]').forEach((b) => {
      b.addEventListener('click', () => this.engine.startMode(b.dataset.goMode as GameMode));
    });

    // Slot picker buttons in Locker
    this.root.querySelectorAll<HTMLButtonElement>('[data-slot]').forEach((b) => {
      b.addEventListener('click', () => {
        this.selectedSlot = Number(b.dataset.slot);
        this.root.querySelectorAll('[data-slot]').forEach((el) => el.classList.remove('active'));
        b.classList.add('active');
        this.renderShop();
      });
    });

    // Shop tabs
    const tabSkills = this.root.querySelector('#tab-skills') as HTMLButtonElement;
    const tabSkins = this.root.querySelector('#tab-skins') as HTMLButtonElement;
    const tabStats = this.root.querySelector('#tab-stats') as HTMLButtonElement;
    const setTab = (tab: 'skills' | 'skins' | 'stats') => {
      this.shopTab = tab;
      tabSkills.classList.toggle('active', tab === 'skills');
      tabSkins.classList.toggle('active', tab === 'skins');
      tabStats.classList.toggle('active', tab === 'stats');
      this.slotPicker.classList.toggle('hidden', tab !== 'skills');
      this.renderShop();
    };
    tabSkills.addEventListener('click', () => setTab('skills'));
    tabSkins.addEventListener('click', () => setTab('skins'));
    tabStats.addEventListener('click', () => setTab('stats'));

    // Pointer aim on canvas
    const canvas = document.getElementById('game-canvas')!;
    canvas.addEventListener('pointermove', (e) => this.engine.setAimFromClientPoint(e.clientX, e.clientY));
    canvas.addEventListener('pointerdown', (e) => this.engine.setAimFromClientPoint(e.clientX, e.clientY));

    // Keyboard controls
    const keys = new Set<string>();
    const syncKeys = () => {
      let x = 0;
      let y = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y -= 1;
      this.engine.setMoveInput(x, y);
      this.engine.setSprinting(keys.has('ShiftLeft') || keys.has('ShiftRight'));
    };

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) this.engine.beginCharge();
      } else if (e.code === 'KeyC') {
        this.engine.toggleGkPov();
      } else if (e.code === 'KeyV') {
        this.engine.toggleGkRay();
      } else if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
        this.engine.triggerSkill(Number(e.code.slice(-1)) - 1);
      } else {
        keys.add(e.code);
        syncKeys();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        this.engine.releaseCharge();
      } else {
        keys.delete(e.code);
        syncKeys();
      }
    });
  }

  private openLocker(): void {
    this.shopOpen = true;
    this.modalBackdrop.classList.add('open');
    this.renderShop();
  }

  private closeLocker(): void {
    this.shopOpen = false;
    this.modalBackdrop.classList.remove('open');
  }

  private renderShop(): void {
    const save = this.engine.save;
    if (this.shopTab === 'skills') {
      this.shopGrid.innerHTML = SKILL_MOVES.map((m) => {
        const owned = save.unlockedSkills.includes(m.id);
        const equippedIdx = save.equippedSkills.indexOf(m.id);
        return `
          <div class="shop-card">
            <h4>${m.name} ${m.badge ? `<span style="color:#facc15">${m.badge}</span>` : ''}</h4>
            <p>${m.description}</p>
            <button class="btn ${equippedIdx >= 0 ? 'active' : ''}" data-buy-skill="${m.id}">
              ${owned ? (equippedIdx === this.selectedSlot ? `Equipped (Slot ${this.selectedSlot + 1})` : `Equip Slot ${this.selectedSlot + 1}`) : `Buy · ${m.cost}c`}
            </button>
          </div>`;
      }).join('');
      this.shopGrid.querySelectorAll<HTMLButtonElement>('[data-buy-skill]').forEach((b) => {
        b.addEventListener('click', () => {
          this.engine.buyOrEquipSkill(b.dataset.buySkill as Parameters<GameEngine['buyOrEquipSkill']>[0], this.selectedSlot);
          this.renderShop();
        });
      });
    } else if (this.shopTab === 'skins') {
      this.shopGrid.innerHTML = PLAYER_SKINS.map((s) => {
        const owned = save.unlockedSkins.includes(s.id);
        const active = save.equippedSkin === s.id;
        return `
          <div class="shop-card">
            <div class="swatch-row">
              <span class="swatch" style="background:${s.jerseyPrimary}" title="Jersey"></span>
              <span class="swatch" style="background:${s.jerseySecondary}" title="Accent"></span>
              <span class="swatch" style="background:${s.shortsColor}" title="Shorts"></span>
              <span class="swatch" style="background:${s.bootColor}" title="Boots"></span>
            </div>
            <h4>${s.name} #${s.number}</h4>
            <p>${s.celebrationName}</p>
            <button class="btn ${active ? 'active' : ''}" data-buy-skin="${s.id}">
              ${owned ? (active ? 'Equipped' : 'Equip') : `Buy · ${s.cost}c`}
            </button>
          </div>`;
      }).join('');
      this.shopGrid.querySelectorAll<HTMLButtonElement>('[data-buy-skin]').forEach((b) => {
        b.addEventListener('click', () => {
          this.engine.buyOrEquipSkin(b.dataset.buySkin!);
          this.renderShop();
        });
      });
    } else {
      const st = save.stats;
      const acc = st.shots > 0 ? `${Math.round((st.goals / st.shots) * 100)}%` : '0%';
      const rows = [
        ['Goals Scored', st.goals],
        ['Shots Taken', st.shots],
        ['Shot Accuracy', acc],
        ['Top Bins', st.topBins],
        ['Ankle Breakers', st.ankleBreakers],
        ['Best Streak', st.bestStreak],
        ['Max Shot Speed', `${st.maxShotKmh} km/h`],
        ['Saves Against', st.savesAgainst],
      ];
      this.shopGrid.innerHTML = rows
        .map(
          ([label, val]) => `
          <div class="shop-card">
            <p>${label}</p>
            <div class="stat-value">${val}</div>
          </div>`
        )
        .join('');
    }
  }

  public update(snap: HudSnapshot): void {
    this.scoreEl.textContent = String(snap.score);
    this.bestEl.textContent = String(snap.bestScore);
    this.coinsEl.textContent = String(snap.coins);
    this.roundEl.innerHTML =
      snap.mode === 'target_blitz'
        ? `Time <strong>${Math.ceil(snap.timeLeft)}s</strong>`
        : `Rd <strong>${snap.round}/${snap.maxRounds}</strong>`;

    this.modeButtons.forEach((btn, m) => btn.classList.toggle('active', m === snap.mode));

    const isDribble = snap.mode === 'dribble_shoot';
    const isReplay = snap.phase === 'replay';
    this.fkPanel.classList.toggle('hidden', isDribble || isReplay);
    this.fkRight.classList.toggle('hidden', isDribble || isReplay);
    this.dribbleLeft.classList.toggle('hidden', !isDribble || isReplay);
    this.dribbleRight.classList.toggle('hidden', !isDribble || isReplay);
    this.replayBar.classList.toggle('hidden', !isReplay);

    this.powerFill.style.height = `${Math.round(snap.power * 100)}%`;
    this.shootBtns.forEach((b) => b.classList.toggle('sweet', snap.sweetSpot && snap.isCharging));

    this.skillBtns.forEach((btn, i) => {
      const def = getSkillMove(snap.equippedSkills[i]);
      btn.querySelector('.skill-label')!.textContent = def.name;
      this.skillCds[i].style.transform = `scaleY(${snap.skillCooldowns[i].toFixed(2)})`;
    });

    // Radial stamina ring (circumference = 2 * pi * 30 = 188.5)
    const circ = 188.5;
    this.staminaRing.setAttribute('stroke-dashoffset', String((circ * (1 - snap.stamina)).toFixed(1)));
    this.staminaRing.style.stroke = snap.stamina < 0.25 ? '#f43f5e' : '#38bdf8';

    // Game over overlay
    const isOver = snap.phase === 'gameover';
    this.gameoverOverlay.classList.toggle('hidden', !isOver);
    if (isOver) {
      this.goScore.textContent = String(snap.score);
      this.goBest.textContent = String(snap.bestScore);
    }

    if (snap.bannerText && snap.bannerText !== this.lastBannerText) {
      this.lastBannerText = snap.bannerText;
      this.bannerTitle.textContent = snap.bannerText;
      this.bannerSub.textContent = snap.bannerSub;
      this.bannerEl.className = `banner show ${snap.bannerTone}`;
      window.clearTimeout(this.bannerTimeout);
      this.bannerTimeout = window.setTimeout(() => this.bannerEl.classList.remove('show'), 1800);
    }

    if (this.shopOpen) {
      this.root.querySelector('#hud-coins')!.textContent = String(snap.coins);
    }
  }
}
