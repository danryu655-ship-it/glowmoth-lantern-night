// The staged frames behind ?shot=title|skills|skins|modeselect|character|tips|play|playlumi|playlulu|paused|dawn|victory|over|cutscene3|cutscene6|cutsceneBoss|card3|queen|scorpion|prologue|epilogue.
// the real world object filled with a hand-placed state and the real renderer, not a mock-up: the
// same code that draws a live game paints these frames, so the screenshots show the game's own
// art and HUD.

import { createRandom } from './random.js';
import { burst } from './particles.js';
import {
  SCREEN_CHARACTER, SCREEN_CUTSCENE, SCREEN_DAWN, SCREEN_EPILOGUE, SCREEN_MODE, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_PROLOGUE, SCREEN_SKILLS, SCREEN_SKINS, SCREEN_TITLE, SCREEN_VICTORY,
} from './render.js';
import { SHIELD, TIPS } from './config.js';

function placeMote(x, y, phase) {
  return { x, y, vx: 0, vy: 0, phase, age: 2.2, life: 16, r: 11, alive: true };
}

// ANDROID BUILD ONLY (v1.9.7) — the tip pointer's target for the
// staged 'tips' frame: the mote nearest the staged player, the same
// rule the live game uses in tipTargetPoint().
function nearestMote(state) {
  let best = null;
  let bestDist = Infinity;
  for (const mote of state.motes) {
    const d = Math.hypot(mote.x - state.player.x, mote.y - state.player.y);
    if (d < bestDist) { bestDist = d; best = mote; }
  }
  return best ? { x: best.x, y: best.y } : null;
}

function lightLanterns(state, count) {
  for (let index = 0; index < state.lanterns.length; index += 1) {
    state.lanterns[index].lit = index < count;
    state.lanterns[index].glow = index < count ? 1 : 0;
    state.lanterns[index].pulse = index === count - 1 ? 0.5 : 0;
  }
  state.litCount = count;
}

export function stageShot(name, world, best) {
  world.reset();
  const state = world.state;
  const rand = createRandom(9001);
  state.time = 12.4;
  state.player.x = 468;
  state.player.y = 342;
  state.player.vx = 145;
  state.player.vy = -38;
  state.player.face = -0.35;
  state.player.flap = 2.1;
  state.player.invuln = 0;
  state.motes = [
    placeMote(212, 224, 0.4),
    placeMote(704, 176, 1.9),
    placeMote(928, 350, 3.1),
    placeMote(596, 452, 2.4),
    placeMote(312, 468, 0.9),
    placeMote(1050, 252, 4.2),
  ];
  state.dew = { x: 948, y: 486, phase: 1.2, age: 3, life: 15, r: 17 };

  if (name === 'title') {
    state.motes = [
      placeMote(336, 236, 0.4),
      placeMote(914, 208, 1.9),
      placeMote(252, 388, 3.1),
      placeMote(996, 402, 2.4),
    ];
    lightLanterns(state, 2);
    state.lanterns[0].glow = 1;
    state.lanterns[3].lit = true;
    state.lanterns[3].glow = 1;
    state.litCount = 2;
    state.dew = null;
    state.hazards = [];
    state.particles = [];
    return { screen: SCREEN_TITLE, best };
  }

  if (name === 'skills') {
    state.hazards = [];
    state.particles = [];
    return { screen: SCREEN_SKILLS, best };
  }

  // ANDROID BUILD ONLY (v1.9.0 preview round 2) — the mode picker,
  // Quest remembered (the game as it is now).
  if (name === 'modeselect') {
    state.hazards = [];
    state.particles = [];
    state.dew = null;
    return { screen: SCREEN_MODE, best, selection: { mode: 'quest', character: 'luma' } };
  }

  // ANDROID BUILD ONLY (v1.9.0 preview round 2) — the Endless character
  // picker, Lumi selected (not the default, so the badge is exercised).
  if (name === 'character') {
    state.hazards = [];
    state.particles = [];
    state.dew = null;
    return { screen: SCREEN_CHARACTER, best, selection: { mode: 'endless', character: 'lumi' } };
  }

  // ANDROID BUILD ONLY (v1.8.0) — night 1 with the first tip visible:
  // the moth flies toward the first motes while a shade hunts nearby.
  if (name === 'tips') {
    state.night = 1;
    state.score = 0;
    state.lives = 4;
    state.maxLives = 4;
    state.progress = 2;
    state.motesCollected = 2;
    lightLanterns(state, 0);
    state.hazards = [
      { kind: 'shade', x: 806, y: 292, vx: -18, vy: 10, r: 21, speed: 84, phase: 0.8, age: 4, stun: 0, mode: 'hunt', angle: 0 },
    ];
    state.dew = null;
    state.particles = [];
    return { screen: SCREEN_PLAY, best, tip: TIPS[0].text, tipTarget: nearestMote(state) };
  }

  // ANDROID BUILD ONLY (v1.6.0) — the skin picker, Golden Sun selected.
  if (name === 'skins') {
    state.hazards = [];
    state.particles = [];
    return { screen: SCREEN_SKINS, best, skin: 'golden' };
  }

  // v1.9.10 preview — night 10: Dark Pekat full silhouette, two
  // lanterns lit, Lumi/Lulu/Koko flying with Luma.
  if (name === 'boss10') {
    state.night = 10;
    state.score = 9200;
    state.lives = 5;
    state.maxLives = 5;
    state.progress = 2;
    state.motesCollected = 160;
    state.lumi = true;
    state.lumiPos = { x: 700, y: 300, color: 'lumi', flap: 2 };
    state.lulu = true;
    state.luluPos = { x: 800, y: 300, color: 'lulu', flap: 2 };
    state.koko = true;
    state.kokoPos = { x: 620, y: 340, color: 'koko', flap: 2 };
    state.boss = { kind: 'pekat', x: 640, y: 168, r: 55, phase: 0.5, flash: 0, stun: 0, vx: 0, vy: 0 };
    lightLanterns(state, 2);
    state.hazards = [
      { kind: 'shade', x: 300, y: 420, vx: 24, vy: -8, r: 21, speed: 84, phase: 0.8, age: 4, stun: 0, mode: 'hunt', angle: 0 },
    ];
    state.dew = null;
    state.player.invuln = 1.2;
    state.particles = [];
    return { screen: SCREEN_PLAY, best };
  }

  // ANDROID BUILD ONLY (v1.6.0) — night 20: the Spider Queen in her
  // obsidian nest, two lanterns lit, Koko and Zephyr flying with Luma.
  if (name === 'queen') {
    state.night = 20;
    state.score = 18400;
    state.lives = 5;
    state.maxLives = 5;
    state.progress = 2;
    state.motesCollected = 320;
    state.lumi = true;
    state.lumiPos = { x: 700, y: 300, color: 'lumi', flap: 2 };
    state.lulu = true;
    state.luluPos = { x: 800, y: 300, color: 'lulu', flap: 2 };
    state.koko = true;
    state.kokoPos = { x: 620, y: 340, color: 'koko', flap: 2 };
    state.zephyr = true;
    state.zephyrPos = { x: 880, y: 340, color: 'zephyr', flap: 2 };
    state.boss = { kind: 'ratu', x: 640, y: 168, r: 55, phase: 0.5, flash: 0, stun: 0, vx: 0, vy: 0 };
    lightLanterns(state, 2);
    state.hazards = [
      { kind: 'scorpion', x: 300, y: 532, vx: 68, vy: 0, r: 22, speed: 88, phase: 0.5, age: 3, stun: 0, mode: 'hunt', lungeTimer: 0, lungeStart: 0, angle: 0 },
    ];
    state.dew = null;
    state.player.invuln = 1.2;
    state.particles = [];
    return { screen: SCREEN_PLAY, best };
  }

  // ANDROID BUILD ONLY (v1.6.0) — night 5: a Void Scorpion crawls the floor.
  if (name === 'scorpion') {
    state.night = 5;
    state.score = 4200;
    state.lives = 3;
    state.maxLives = 4;
    state.progress = 3;
    state.motesCollected = 80;
    state.lumi = true;
    state.lumiPos = { x: 700, y: 300, color: 'lumi', flap: 2 };
    lightLanterns(state, 1);
    state.hazards = [
      { kind: 'scorpion', x: 300, y: 532, vx: 68, vy: 0, r: 22, speed: 88, phase: 0.5, age: 3, stun: 0, mode: 'hunt', lungeTimer: 0, lungeStart: 0, angle: 0 },
      { kind: 'shade', x: 900, y: 200, vx: -18, vy: 10, r: 21, speed: 84, phase: 0.8, age: 4, stun: 0, mode: 'hunt', angle: 0 },
    ];
    state.dew = null;
    state.player.invuln = 1.2;
    state.particles = [];
    return { screen: SCREEN_PLAY, best };
  }

  // ANDROID BUILD ONLY (v1.6.0) — the night-3 illustration card, shown
  // before the Lumi cutscene beats.
  if (name === 'card3') {
    state.night = 3;
    state.score = 2100;
    state.bonus = 450;
    state.lives = 3;
    state.maxLives = 4;
    state.progress = 0;
    state.motesCollected = 48;
    state.lumi = true;
    state.lumiPos = { x: 700, y: 300, color: 'lumi', flap: 2 };
    lightLanterns(state, 4);
    state.motes = [placeMote(368, 226, 0.8), placeMote(884, 186, 2.2)];
    state.hazards = [];
    state.dew = null;
    state.player.invuln = 1.2;
    state.particles = [];
    return { screen: SCREEN_CUTSCENE, best, cutscene: { night: 3, beat: 0, beatTime: 0, card: 'cardNight3', cardDone: false } };
  }

  if (name === 'play') {
    state.night = 2;
    state.score = 1480;
    state.lives = 2;
    state.maxLives = 4;
    state.sparks = 1;
    state.sparkCharge = 3;
    state.chain = 7;
    state.combo = 2;
    state.comboTimer = 2.1;
    state.progress = 4;
    state.motesCollected = 19;
    state.peakCombo = 3;
    lightLanterns(state, 2);
    state.lanterns[0].pulse = 0;
    state.lanterns[1].pulse = 0;
    state.hazards = [
      { kind: 'shade', x: 806, y: 292, vx: -18, vy: 10, r: 21, speed: 84, phase: 0.8, age: 4, stun: 0, mode: 'hunt', angle: 0 },
      { kind: 'shade', x: 250, y: 180, vx: 12, vy: 16, r: 21, speed: 84, phase: 2.4, age: 2, stun: 0, mode: 'hunt', angle: 0 },
      { kind: 'dart', x: 1148, y: 418, vx: -680, vy: 0, r: 11, speed: 680, phase: 0.2, age: 2.4, stun: 0, mode: 'dash', angle: Math.PI, targetAngle: Math.PI },
      { kind: 'dart', x: 160, y: 96, vx: 0, vy: 0, r: 11, speed: 680, phase: 1.2, age: 0.4, stun: 0, mode: 'aim', aim: 0.5, angle: 0.72, targetAngle: 0.72 },
    ];
    burst(state, rand, 596, 452, { count: 12, colors: ['#ffcf6b', '#fff3c9', '#8ff0d0'], speed: 130, life: 0.66, size: 2.6, gravity: 18 });
    burst(state, rand, 520, 340, { count: 10, colors: ['rgba(143, 240, 208, 0.8)', 'rgba(255, 243, 201, 0.7)'], speed: 80, life: 0.8, size: 2, gravity: -10 });
    return { screen: SCREEN_PLAY, best };
  }

  // ANDROID BUILD ONLY (v1.9.2 preview) — the same night-2 frame as
  // ?shot=play, but played as Lumi (mint moth, 3 hearts) or Lulu (blue
  // moth, 2 hearts, shield ready with AKTIF in the HUD). The character
  // palette and the shield cluster are what these two shots exist to
  // show.
  if (name === 'playlumi' || name === 'playlulu') {
    const asLulu = name === 'playlulu';
    state.night = 2;
    state.score = 1480;
    state.character = asLulu ? 'lulu' : 'lumi';
    state.lives = asLulu ? 2 : 3;
    state.maxLives = asLulu ? 2 : 3;
    state.sparks = 1;
    state.sparkCharge = 3;
    state.chain = 7;
    state.combo = 2;
    state.comboTimer = 2.1;
    state.progress = 4;
    state.motesCollected = 19;
    state.peakCombo = 3;
    lightLanterns(state, 2);
    state.lanterns[0].pulse = 0;
    state.lanterns[1].pulse = 0;
    state.shield = asLulu;
    state.shieldTimer = SHIELD.interval;
    state.hazards = [
      { kind: 'shade', x: 806, y: 292, vx: -18, vy: 10, r: 21, speed: 84, phase: 0.8, age: 4, stun: 0, mode: 'hunt', angle: 0 },
      { kind: 'shade', x: 250, y: 180, vx: 12, vy: 16, r: 21, speed: 84, phase: 2.4, age: 2, stun: 0, mode: 'hunt', angle: 0 },
    ];
    return { screen: SCREEN_PLAY, best };
  }

  // ANDROID BUILD ONLY (v1.9.1 preview) — the pause screen, staged on the
  // same night-2 state as ?shot=play so the HUD shows behind it.
  if (name === 'paused') {
    state.night = 2;
    state.score = 1480;
    state.lives = 2;
    state.maxLives = 4;
    state.sparks = 1;
    state.sparkCharge = 3;
    state.chain = 7;
    state.combo = 2;
    state.comboTimer = 2.1;
    state.progress = 4;
    state.motesCollected = 19;
    state.peakCombo = 3;
    lightLanterns(state, 2);
    state.lanterns[0].pulse = 0;
    state.lanterns[1].pulse = 0;
    state.hazards = [];
    state.particles = [];
    state.dew = null;
    return { screen: SCREEN_PAUSED, best };
  }

  if (name === 'dawn') {
    state.night = 1;
    state.score = 1320;
    state.bonus = 450;
    state.lives = 2;
    state.maxLives = 4;
    state.progress = 0;
    state.motesCollected = 24;
    lightLanterns(state, 4);
    state.motes = [placeMote(368, 226, 0.8), placeMote(884, 186, 2.2), placeMote(1004, 356, 4.2)];
    state.hazards = [];
    state.dew = null;
    state.player.invuln = 1.2;
    state.particles = [];
    return { screen: SCREEN_DAWN, best };
  }

  // ANDROID BUILD ONLY (v1.4.4) — dawn cutscene frames: night 3 (Lumi freed,
  // Luma + Lumi) and night 6 (Lulu freed, all three together).
  if (name === 'cutscene3' || name === 'cutscene6') {
    const night = name === 'cutscene3' ? 3 : 6;
    state.night = night;
    state.score = night === 3 ? 2100 : 5200;
    state.bonus = 450;
    state.lives = night === 3 ? 3 : 5;
    state.maxLives = night === 3 ? 4 : 5;
    state.progress = 0;
    state.motesCollected = night === 3 ? 48 : 96;
    state.lumi = true;
    state.lumiPos = { x: 700, y: 300, color: 'lumi', flap: 2 };
    if (night === 6) {
      state.lulu = true;
      state.luluPos = { x: 800, y: 300, color: 'lulu', flap: 2 };
    }
    lightLanterns(state, 4);
    state.motes = [placeMote(368, 226, 0.8), placeMote(884, 186, 2.2)];
    state.hazards = [];
    state.dew = null;
    state.player.invuln = 1.2;
    state.particles = [];
    return { screen: SCREEN_CUTSCENE, best, cutscene: { night, beat: 0, beatTime: 0 } };
  }

  // ANDROID BUILD ONLY (v1.4.4) — boss intro frame: night 10, Dark Pekat
  // looms above the three moths.
  if (name === 'cutsceneBoss') {
    state.night = 10;
    state.score = 8400;
    state.bonus = 450;
    state.lives = 5;
    state.maxLives = 5;
    state.progress = 0;
    state.motesCollected = 160;
    state.lumi = true;
    state.lumiPos = { x: 700, y: 300, color: 'lumi', flap: 2 };
    state.lulu = true;
    state.luluPos = { x: 800, y: 300, color: 'lulu', flap: 2 };
    lightLanterns(state, 4);
    state.motes = [placeMote(368, 226, 0.8), placeMote(884, 186, 2.2)];
    state.hazards = [];
    state.dew = null;
    state.player.invuln = 1.2;
    state.particles = [];
    return { screen: SCREEN_CUTSCENE, best, cutscene: { night: 10, boss: true, beat: 0, beatTime: 0 } };
  }

  // ANDROID BUILD ONLY (v1.4.5) — prologue (page 1: Luminaria and the four
  // ancient lanterns) and epilogue (the dawn of victory after night 10).
  if (name === 'prologue') {
    state.night = 1;
    state.score = 0;
    state.lives = 4;
    state.maxLives = 4;
    lightLanterns(state, 0);
    state.motes = [];
    state.hazards = [];
    state.dew = null;
    state.particles = [];
    return { screen: SCREEN_PROLOGUE, best, prologuePage: 0 };
  }

  if (name === 'epilogue') {
    state.night = 10;
    state.score = 8400;
    state.bonus = 1000;
    state.lives = 5;
    state.maxLives = 5;
    lightLanterns(state, 4);
    state.motes = [];
    state.hazards = [];
    state.dew = null;
    state.player.invuln = 1.2;
    state.particles = [];
    return { screen: SCREEN_EPILOGUE, best, epiloguePage: 0 };
  }

  if (name === 'victory') {
    state.night = 3;
    state.score = 4860;
    state.lives = 2;
    state.maxLives = 4;
    state.progress = 0;
    state.motesCollected = 71;
    state.peakCombo = 5;
    lightLanterns(state, 4);
    state.motes = [];
    state.hazards = [];
    state.dew = null;
    state.particles = [];
    state.player.x = 430;
    state.player.y = 322;
    state.player.face = -Math.PI / 2;
    breakNight(state, rand);
    return { screen: SCREEN_VICTORY, best: Math.max(best, 4860) };
  }

  // Game over: three lanterns lit, the fourth dark, the moth caught at the edge of the meadow.
  state.night = 2;
  state.score = 2140;
  state.lives = 0;
  state.maxLives = 4;
  state.sparks = 0;
  state.progress = 3;
  state.motesCollected = 38;
  state.peakCombo = 3;
  lightLanterns(state, 3);
  state.player.x = 424;
  state.player.y = 418;
  state.player.vx = 0;
  state.player.vy = 0;
  state.player.face = 2.15;
  state.player.invuln = 0.7;
  state.hazards = [
    { kind: 'shade', x: 480, y: 426, vx: 0, vy: 0, r: 21, speed: 84, phase: 1.1, age: 6, stun: 0, mode: 'hunt', angle: 0 },
    { kind: 'shade', x: 928, y: 452, vx: -8, vy: 12, r: 21, speed: 84, phase: 3.2, age: 3, stun: 0, mode: 'hunt', angle: 0 },
    { kind: 'dart', x: 1040, y: 330, vx: -680, vy: 60, r: 11, speed: 680, phase: 0.4, age: 2.4, stun: 0, mode: 'dash', angle: 2.9, targetAngle: 2.9 },
  ];
  state.flash = 0.12;
  state.motes = [];
  state.dew = null;
  burst(state, rand, 424, 418, { count: 22, colors: ['#ff6f8a', '#a98bff', '#f7f1dc'], speed: 230, life: 0.9, size: 3.2, gravity: 60 });
  return { screen: SCREEN_OVER, best: Math.max(best, 3240) };
}

function breakNight(state, rand) {
  for (const spot of [[330, 440], [820, 440]]) {
    burst(state, rand, spot[0], spot[1], { count: 14, colors: ['#ffcf6b', '#fff3c9'], speed: 140, life: 1, size: 2.6, gravity: -20 });
  }
}
