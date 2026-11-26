// Keyboard and mouse input. Held keys give pitch / roll / throttle; one-shot
// presses (start, pause, mute, mission choice) are queued as bit flags and
// taken once by the loop, so a press between two frames is never lost and
// never counted twice. The mouse steers too: while the pointer is down the
// plane follows it like a stick (left/right = roll, up/down = pitch).

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_MISSION_1 = 8;
export const ACTION_MISSION_2 = 16;
export const ACTION_MISSION_3 = 32;

const PITCH_UP = new Set(['ArrowUp', 'KeyW']);
const PITCH_DOWN = new Set(['ArrowDown', 'KeyS']);
const ROLL_LEFT = new Set(['ArrowLeft', 'KeyA']);
const ROLL_RIGHT = new Set(['ArrowRight', 'KeyD']);
const THROTTLE_UP = new Set(['ShiftLeft', 'ShiftRight', 'KeyE']);
const THROTTLE_DOWN = new Set(['ControlLeft', 'ControlRight', 'KeyQ']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const MISSION_KEYS = new Map([
  ['Digit1', ACTION_MISSION_1],
  ['Digit2', ACTION_MISSION_2],
  ['Digit3', ACTION_MISSION_3],
]);

export function createInput(target) {
  let pitchUp = false;
  let pitchDown = false;
  let rollLeft = false;
  let rollRight = false;
  let throttleUp = false;
  let throttleDown = false;
  let actions = 0;
  // Mouse stick: -1..1 in each axis while the pointer is held down.
  let stick = { x: 0, y: 0, active: false };

  function onKeyDown(event) {
    if (PITCH_UP.has(event.code)) pitchUp = true;
    else if (PITCH_DOWN.has(event.code)) pitchDown = true;
    else if (ROLL_LEFT.has(event.code)) rollLeft = true;
    else if (ROLL_RIGHT.has(event.code)) rollRight = true;
    else if (THROTTLE_UP.has(event.code)) throttleUp = true;
    else if (THROTTLE_DOWN.has(event.code)) throttleDown = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (MISSION_KEYS.has(event.code)) {
      if (!event.repeat) actions |= MISSION_KEYS.get(event.code);
    } else return;
    event.preventDefault();
  }

  function onKeyUp(event) {
    if (PITCH_UP.has(event.code)) pitchUp = false;
    else if (PITCH_DOWN.has(event.code)) pitchDown = false;
    else if (ROLL_LEFT.has(event.code)) rollLeft = false;
    else if (ROLL_RIGHT.has(event.code)) rollRight = false;
    else if (THROTTLE_UP.has(event.code)) throttleUp = false;
    else if (THROTTLE_DOWN.has(event.code)) throttleDown = false;
  }

  function stickFromEvent(event) {
    const rect = target.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    stick.x = Math.max(-1, Math.min(1, x * 2.4));
    stick.y = Math.max(-1, Math.min(1, y * 2.4));
  }

  target.addEventListener('pointerdown', (event) => {
    stick.active = true;
    stickFromEvent(event);
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointermove', (event) => {
    if (stick.active) stickFromEvent(event);
  });
  window.addEventListener('pointerup', () => {
    stick.active = false;
    stick.x = 0;
    stick.y = 0;
  });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  // A key released while the tab is hidden never sends keyup: let go of all.
  window.addEventListener('blur', () => {
    pitchUp = pitchDown = rollLeft = rollRight = false;
    throttleUp = throttleDown = false;
    stick.active = false;
    stick.x = 0;
    stick.y = 0;
  });

  return {
    /** Pitch input: -1 (nose down) .. 1 (nose up). */
    pitch() {
      let value = (pitchUp ? 1 : 0) - (pitchDown ? 1 : 0);
      if (stick.active) value += -stick.y;
      return Math.max(-1, Math.min(1, value));
    },
    /** Roll input: -1 (bank left) .. 1 (bank right). */
    roll() {
      let value = (rollRight ? 1 : 0) - (rollLeft ? 1 : 0);
      if (stick.active) value += stick.x;
      return Math.max(-1, Math.min(1, value));
    },
    /** Throttle input: -1 (idle) .. 1 (full). */
    throttle() {
      return (throttleUp ? 1 : 0) - (throttleDown ? 1 : 0);
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
