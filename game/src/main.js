// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// play, paused, game over and mission complete.
//
// ?seed=N fixes the world's random pattern. ?shot=start|play|approach|end
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, MISSIONS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_COMPLETE, EVENT_CRASH, EVENT_LAND, EVENT_LOW_FUEL, EVENT_OVER, EVENT_RING, EVENT_BEACON, EVENT_STALL } from './world.js';
import {
  ACTION_CONFIRM, ACTION_MISSION_1, ACTION_MISSION_2, ACTION_MISSION_3,
  ACTION_MUTE, ACTION_PAUSE, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, { time: 3.2, selectedMission: 0 });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let selectedMission = 0;
  let accumulator = 0;
  let last = performance.now();

  // The title screen's mission cards: same geometry as the renderer draws.
  const CARD = { w: 300, h: 132, gap: 24, y: 268 };
  const cardsX = (1280 - (CARD.w * 3 + CARD.gap * 2)) / 2;

  function announce(message) {
    status.textContent = message;
  }

  function startGame(missionIndex) {
    world.reset(missionIndex);
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.click();
    announce(`Flying ${MISSIONS[missionIndex].name}. ${MISSIONS[missionIndex].tag}.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Out of planes. Score ${world.state.score}. Best ${best}.`);
  }

  function finishMission() {
    screen = SCREEN_COMPLETE;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Mission complete. Score ${world.state.score}. Best ${best}.`);
  }

  // Clicking a mission card on the title screen picks it (and eats the
  // confirm the click would otherwise send); anywhere else starts the game.
  canvas.addEventListener('pointerdown', (event) => {
    if (screen !== SCREEN_TITLE) return;
    const field = renderer.toField(event.clientX, event.clientY);
    if (!field) return;
    for (let i = 0; i < 3; i += 1) {
      const x = cardsX + i * (CARD.w + CARD.gap);
      if (field.x >= x && field.x <= x + CARD.w && field.y >= CARD.y && field.y <= CARD.y + CARD.h) {
        selectedMission = i;
        input.takeActions(); // eat the confirm this click queued
        audio.unlock();
        audio.click();
        announce(`${MISSIONS[i].name} selected.`);
        return;
      }
    }
  });

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_MISSION_1) selectedMission = 0;
    if (actions & ACTION_MISSION_2) selectedMission = 1;
    if (actions & ACTION_MISSION_3) selectedMission = 2;
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_COMPLETE) {
        startGame(selectedMission);
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Flying.');
      }
    }
  }

  function step() {
    if (screen !== SCREEN_PLAY) return;
    const events = world.step(STEP, input);
    if (events & EVENT_RING) audio.ring();
    if (events & EVENT_BEACON) audio.beacon();
    if (events & EVENT_CRASH) audio.crash();
    if (events & EVENT_LAND) audio.land();
    if (events & EVENT_LOW_FUEL) audio.warning();
    if (events & EVENT_STALL) audio.warning();
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_COMPLETE) finishMission();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    audio.engine(world.state.plane.throttle, screen === SCREEN_PLAY);
    renderer.draw(world.state, screen, best, {
      time: now / 1000,
      selectedMission,
    });
  }

  // Leaving the tab pauses a running game rather than letting it fly unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Coral Skies, Island Hopper. Press Space or click to fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
