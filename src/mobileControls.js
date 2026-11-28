// Roblox-style Tablet & Mobile Touch Controls:
// - Left-half Dynamic Thumbstick (auto-sprint at >82% outer rim)
// - Right-half Free-Drag Camera Look (multi-touch safe)
// - Bottom-right Jump + Contextual Action Cluster (Fire, Interact, Weld/Reload, Stow/Drop, Crouch)

import { sound } from './audio.js';

const TOUCH_PREF_KEY = 'cinderline_touch_mode_v1';
const JOY_MAX_RADIUS = 54;

export function createMobileControls(playerCtrl, callbacks) {
  const root = document.getElementById('mobile-controls');
  const joyBase = document.getElementById('joy-base');
  const joyKnob = document.getElementById('joy-knob');

  const btnJump = document.getElementById('mbtn-jump');
  const btnFire = document.getElementById('mbtn-fire');
  const btnInteract = document.getElementById('mbtn-interact');
  const btnThrottleDown = document.getElementById('mbtn-throttle-down');
  const btnWeld = document.getElementById('mbtn-weld');
  const btnRotate = document.getElementById('mbtn-rotate');
  const btnStow = document.getElementById('mbtn-stow');
  const btnCrouch = document.getElementById('mbtn-crouch');
  const btnPause = document.getElementById('mbtn-pause');
  const btnCrew = document.getElementById('mbtn-crew');

  let mode = loadMode(); // 'auto' | 'on' | 'off'
  let moveTouchId = null;
  let lookTouchId = null;
  let joyOriginX = 0;
  let joyOriginY = 0;
  let lastLookX = 0;
  let lastLookY = 0;

  function loadMode() {
    try {
      const v = localStorage.getItem(TOUCH_PREF_KEY);
      if (v === 'on' || v === 'off' || v === 'auto') return v;
    } catch {
      // ignore
    }
    return 'auto';
  }

  function saveMode(next) {
    mode = next === 'on' || next === 'off' ? next : 'auto';
    try {
      localStorage.setItem(TOUCH_PREF_KEY, mode);
    } catch {
      // ignore
    }
  }

  function isTouchDevice() {
    return (
      'ontouchstart' in window ||
      (navigator.maxTouchPoints || 0) > 0 ||
      window.matchMedia?.('(pointer: coarse)').matches
    );
  }

  function isEnabled() {
    if (mode === 'on') return true;
    if (mode === 'off') return false;
    return isTouchDevice();
  }

  function resetJoystick() {
    moveTouchId = null;
    if (joyBase) joyBase.classList.add('hidden');
    if (joyKnob) joyKnob.style.transform = 'translate(-50%, -50%)';
    playerCtrl.setTouchMove(0, 0, false);
  }

  function bindHoldButton(el, onDown, onUp) {
    if (!el) return;
    const start = (e) => {
      e.preventDefault();
      e.stopPropagation();
      sound.ensureInit();
      el.classList.add('pressed');
      onDown();
    };
    const end = (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.classList.remove('pressed');
      onUp?.();
    };
    el.addEventListener('touchstart', start, { passive: false });
    el.addEventListener('touchend', end, { passive: false });
    el.addEventListener('touchcancel', end, { passive: false });
    el.addEventListener('mousedown', start);
    el.addEventListener('mouseup', end);
    el.addEventListener('mouseleave', () => {
      if (el.classList.contains('pressed')) {
        el.classList.remove('pressed');
        onUp?.();
      }
    });
  }

  function bindTapButton(el, onTap) {
    if (!el) return;
    const tap = (e) => {
      e.preventDefault();
      e.stopPropagation();
      sound.ensureInit();
      onTap();
    };
    el.addEventListener('touchstart', tap, { passive: false });
    el.addEventListener('click', tap);
  }

  function bindEvents(getState) {
    bindHoldButton(
      btnJump,
      () => playerCtrl.setTouchJump(true),
      () => playerCtrl.setTouchJump(false)
    );

    bindHoldButton(
      btnFire,
      () => {
        const st = getState();
        if (!st || !st.running || st.modalOpen || st.paused) return;
        if (playerCtrl.player.carriedItem) {
          playerCtrl.dropCarriedItem(7.5, st);
        } else {
          playerCtrl.setTouchFire(true);
          st.combat?.tryUseActiveItem(st, true);
        }
      },
      () => playerCtrl.setTouchFire(false)
    );

    bindTapButton(btnInteract, () => {
      const st = getState();
      if (st) playerCtrl.handleInteract(st, false);
    });

    bindTapButton(btnThrottleDown, () => {
      const st = getState();
      if (st) playerCtrl.handleInteract(st, true);
    });

    bindTapButton(btnWeld, () => {
      const st = getState();
      if (st) playerCtrl.handleWeldOrReload(st);
    });

    bindTapButton(btnRotate, () => {
      if (playerCtrl.player.carriedItem?.def.weldable) {
        playerCtrl.player.carryRotY += Math.PI / 4;
        sound.playThrottleClick();
      }
    });

    bindTapButton(btnStow, () => {
      const st = getState();
      if (!st) return;
      if (playerCtrl.player.carriedItem) {
        if (playerCtrl.player.carriedItem.def.size === 'small') {
          playerCtrl.handleStowSack(st);
        } else {
          playerCtrl.dropCarriedItem(4.0, st);
        }
      } else {
        playerCtrl.handleStowSack(st);
      }
    });

    bindTapButton(btnCrouch, () => {
      playerCtrl.player.crouching = !playerCtrl.player.crouching;
      btnCrouch?.classList.toggle('active-toggle', playerCtrl.player.crouching);
    });

    bindTapButton(btnPause, () => {
      const st = getState();
      if (st) st.ui?.togglePause(st);
    });

    bindTapButton(btnCrew, () => {
      const st = getState();
      st?.toggleCrewStance?.();
    });

    // Multi-touch surface handlers on the touch layer (Left = Dynamic Thumbstick, Right = Camera Look)
    if (!root) return;

    root.addEventListener(
      'touchstart',
      (e) => {
        const st = getState();
        if (!st || !st.running || st.modalOpen || st.paused || !isEnabled()) return;
        if (e.target.closest('button')) return;
        e.preventDefault();
        sound.ensureInit();

        const halfW = window.innerWidth * 0.48;
        for (const t of Array.from(e.changedTouches)) {
          if (t.clientX < halfW && moveTouchId === null) {
            moveTouchId = t.identifier;
            joyOriginX = t.clientX;
            joyOriginY = t.clientY;
            if (joyBase) {
              joyBase.style.left = `${joyOriginX}px`;
              joyBase.style.top = `${joyOriginY}px`;
              joyBase.classList.remove('hidden');
            }
            if (joyKnob) joyKnob.style.transform = 'translate(-50%, -50%)';
          } else if (t.clientX >= halfW && lookTouchId === null) {
            lookTouchId = t.identifier;
            lastLookX = t.clientX;
            lastLookY = t.clientY;
          }
        }
      },
      { passive: false }
    );

    root.addEventListener(
      'touchmove',
      (e) => {
        const st = getState();
        if (!st || !st.running || st.modalOpen || st.paused) return;
        e.preventDefault();

        for (const t of Array.from(e.changedTouches)) {
          if (t.identifier === moveTouchId) {
            const dx = t.clientX - joyOriginX;
            const dy = t.clientY - joyOriginY;
            const dist = Math.hypot(dx, dy);
            const clamped = Math.min(JOY_MAX_RADIUS, dist);
            const angle = Math.atan2(dy, dx);
            const kx = Math.cos(angle) * clamped;
            const ky = Math.sin(angle) * clamped;

            if (joyKnob) {
              joyKnob.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;
            }

            const normMag = clamped / JOY_MAX_RADIUS;
            if (normMag > 0.14) {
              const strafe = kx / JOY_MAX_RADIUS;
              const fwd = -ky / JOY_MAX_RADIUS;
              playerCtrl.setTouchMove(fwd, strafe, normMag > 0.82);
            } else {
              playerCtrl.setTouchMove(0, 0, false);
            }
          } else if (t.identifier === lookTouchId) {
            const dx = t.clientX - lastLookX;
            const dy = t.clientY - lastLookY;
            lastLookX = t.clientX;
            lastLookY = t.clientY;
            playerCtrl.addLookDelta(dx, dy);
          }
        }
      },
      { passive: false }
    );

    const endTouch = (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === moveTouchId) {
          resetJoystick();
        } else if (t.identifier === lookTouchId) {
          lookTouchId = null;
        }
      }
    };

    root.addEventListener('touchend', endTouch, { passive: false });
    root.addEventListener('touchcancel', endTouch, { passive: false });
  }

  function update(state) {
    if (!root) return;
    const show = !!(state && state.running && !state.paused && !state.modalOpen && state.player.alive && isEnabled());
    root.classList.toggle('hidden', !show);
    if (!show) {
      if (moveTouchId !== null) resetJoystick();
      lookTouchId = null;
      playerCtrl.setTouchJump(false);
      playerCtrl.setTouchFire(false);
      return;
    }

    const player = state.player;
    const hit = player.hoveredTarget;

    // Context-aware Interact button label
    let interactLabel = 'USE';
    let showThrottleDown = false;
    if (player.mountedTurret) {
      interactLabel = 'EXIT';
    } else if (state.net?.findNearbyDownedTeammate(player)) {
      interactLabel = 'REVIVE';
    } else if (hit?.kind === 'cab') {
      if (hit.data.id === 'throttle') {
        interactLabel = 'SPD +';
        showThrottleDown = true;
      } else if (hit.data.id === 'firebox') {
        interactLabel = 'STOKE';
      } else if (hit.data.id === 'brake') {
        interactLabel = 'BRAKE';
      } else if (hit.data.id === 'whistle') {
        interactLabel = 'WHISTLE';
      }
    } else if (hit?.kind === 'world_interactable') {
      interactLabel = hit.data.type === 'loot_container' ? 'LOOT' : hit.data.type === 'finale_winch' ? 'CRANK' : 'SHOP';
    } else if (hit?.kind === 'ore') {
      interactLabel = 'MINE';
    } else if (hit?.kind === 'item') {
      interactLabel = hit.item.defId === 'gatling_turret' && hit.item.isWelded ? 'MOUNT' : 'GRAB';
    }

    if (btnInteract) btnInteract.textContent = interactLabel;
    if (btnThrottleDown) btnThrottleDown.classList.toggle('hidden', !showThrottleDown);

    // Context-aware Weld / Reload / Rotate / Stow labels
    if (player.carriedItem) {
      if (btnFire) btnFire.textContent = 'TOSS';
      if (btnWeld) btnWeld.textContent = player.carriedItem.def.weldable ? 'WELD' : '—';
      if (btnRotate) btnRotate.classList.toggle('hidden', !player.carriedItem.def.weldable);
      if (btnStow) btnStow.textContent = player.carriedItem.def.size === 'small' ? 'STOW' : 'DROP';
    } else {
      if (btnFire) btnFire.textContent = 'FIRE';
      if (btnWeld) btnWeld.textContent = hit?.kind === 'item' && hit.item.isWelded ? 'UNWELD' : 'RELOAD';
      if (btnRotate) btnRotate.classList.add('hidden');
      if (btnStow) btnStow.textContent = 'STOW';
    }
  }

  return {
    get mode() {
      return mode;
    },
    setMode(next) {
      saveMode(next);
      callbacks?.onModeChanged?.(mode);
    },
    isEnabled,
    bindEvents,
    update,
  };
}
