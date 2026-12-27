// The painter: a cached night meadow, the living things, the HUD and the screens. It knows
// nothing about the rules; it reads a world state and draws it. All art is vector and gradient
// work on one canvas, with no image or font file anywhere.

import {
  BACK_BUTTON, BOSS, BOSS_KINDS, CHARACTER_CARDS, CHARACTER_PALETTES, CHARACTERS, CUTSCENE, CUTSCENES, FIELD, HUD_BUTTONS, LANTERN, MODE_CARDS, MODES, PALETTE as C, PAUSE_BUTTONS, RUN, SHIELD, SKILL_BUTTON, SKILL_GUIDE, BADGE_GUIDE, START_BUTTON, STRINGS, SKIN_BUTTON, SKIN_CARDS, SKINS, SKIN_PALETTES, bossKind,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_SKILLS = 'skills';
export const SCREEN_SKINS = 'skins';
export const SCREEN_MODE = 'mode';
export const SCREEN_CHARACTER = 'character';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_DAWN = 'dawn';
export const SCREEN_CUTSCENE = 'cutscene';
export const SCREEN_PROLOGUE = 'prologue';
export const SCREEN_EPILOGUE = 'epilogue';
export const SCREEN_OVER = 'over';
export const SCREEN_VICTORY = 'victory';

const W = FIELD.width;
const H = FIELD.height;
const TITLE_FONT = "'P052', 'DejaVu Serif', Georgia, serif";
const BODY_FONT = "'DejaVu Sans', system-ui, sans-serif";
const MONO_FONT = "'DejaVu Sans Mono', ui-monospace, monospace";

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

// ANDROID BUILD ONLY (v1.5.0) — '#rrggbb' + alpha to an rgba() string, for
// the skill guide's per-skill glow and ring colours.
function hexA(hex, alpha) {
  const r = Number.parseInt(hex.slice(1, 3), 16);
  const g = Number.parseInt(hex.slice(3, 5), 16);
  const b = Number.parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function label(ctx, text, x, y, options = {}) {
  const {
    font = `600 16px ${BODY_FONT}`,
    color = C.text,
    align = 'left',
    baseline = 'alphabetic',
    spacing = 0,
    alpha = 1,
    glow = 0,
    glowColor = C.amber,
  } = options;
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.globalAlpha = alpha;
  try {
    ctx.letterSpacing = `${spacing}px`;
  } catch {
    // Older engines ignore letter spacing and draw the text normally.
  }
  if (glow > 0) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = glow;
  }
  ctx.fillText(text, x, y);
  ctx.restore();
}

function backgroundLayer() {
  const layer = document.createElement('canvas');
  layer.width = W;
  layer.height = H;
  const ctx = layer.getContext('2d');

  // ANDROID BUILD ONLY (v1.6.0) — the sky, the stars and the moon live in
  // the parallax SVG layers now (drawn in drawField); this cached layer
  // holds only the ground, so the layers show through above the hills.
  // The scatter below still feeds the grass blades.
  let seed = 20261117;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // Three receding hill lines, each darker than the one behind it.
  const hills = [
    { base: 512, colour: '#0a1a2d', amp: 34, waves: [[0.0031, 18], [0.0077, 9]] },
    { base: 548, colour: C.hillNear, amp: 26, waves: [[0.0044, 14], [0.011, 6]] },
    { base: 582, colour: '#0c2233', amp: 18, waves: [[0.0062, 9], [0.015, 4]] },
  ];
  for (const hill of hills) {
    ctx.fillStyle = hill.colour;
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, hill.base);
    for (let x = 0; x <= W; x += 8) {
      let y = hill.base;
      for (const [frequency, amplitude] of hill.waves) y += Math.sin(x * frequency + hill.base) * amplitude;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
  }

  // The meadow floor and a field of grass blades.
  const meadow = ctx.createLinearGradient(0, 560, 0, H);
  meadow.addColorStop(0, C.meadow);
  meadow.addColorStop(1, C.meadowLow);
  ctx.fillStyle = meadow;
  ctx.fillRect(0, 566, W, H - 566);

  const blades = 150;
  for (let index = 0; index < blades; index += 1) {
    const x = (index / blades) * (W + 40) - 20 + random() * 14;
    const ground = 568 + random() * 30;
    const height = 22 + random() * 86;
    const lean = (random() - 0.5) * 46;
    const lit = random() < 0.22;
    ctx.strokeStyle = lit ? C.grassLit : C.grass;
    ctx.lineWidth = 1 + random() * 2.1;
    ctx.beginPath();
    ctx.moveTo(x, ground);
    ctx.quadraticCurveTo(x + lean * 0.3, ground - height * 0.6, x + lean, ground - height);
    ctx.stroke();
  }
  for (let index = 0; index < 26; index += 1) {
    const x = random() * W;
    const y = 596 + random() * 110;
    ctx.fillStyle = `rgba(143, 240, 208, ${(0.05 + random() * 0.1).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 30 + random() * 60, 4 + random() * 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // v1.9.9 — Rule Game Rias, procedural geometry/variation + a 2D
  // PBR-style material pass. Everything in this cached layer is baked
  // once: no two stones, reeds or flowers share a silhouette, and each
  // material gets its own roughness cue (matte stone, waxy petals,
  // fibrous reeds) through highlight placement rather than flat fills.
  for (let index = 0; index < 34; index += 1) {
    const x = random() * W;
    const y = 604 + random() * 104;
    const rx = 7 + random() * 24;
    const ry = rx * (0.28 + random() * 0.22);
    const shade = 0.72 + random() * 0.5;
    ctx.fillStyle = `rgba(${Math.round(16 * shade)}, ${Math.round(34 * shade)}, ${Math.round(48 * shade)}, 0.88)`;
    ctx.beginPath();
    ctx.moveTo(x - rx, y);
    for (let point = 1; point <= 7; point += 1) {
      const angle = Math.PI - (point / 7) * Math.PI;
      const wobble = 0.82 + random() * 0.36;
      ctx.lineTo(x + Math.cos(angle) * rx * wobble, y - Math.sin(angle) * ry * wobble);
    }
    ctx.lineTo(x + rx, y + ry * 0.35);
    ctx.lineTo(x - rx, y + ry * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = `rgba(190, 226, 238, ${(0.10 + random() * 0.14).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(x - rx * 0.18, y - ry * 0.42, rx * 0.58, ry * 0.34, -0.08, Math.PI * 1.08, Math.PI * 1.82);
    ctx.stroke();
  }
  for (let index = 0; index < 58; index += 1) {
    const x = random() * W;
    const ground = 594 + random() * 118;
    const height = 18 + random() * 54;
    const lean = (random() - 0.5) * 30;
    const flower = random() < 0.42;
    ctx.strokeStyle = flower ? 'rgba(74, 132, 116, 0.72)' : 'rgba(48, 104, 96, 0.66)';
    ctx.lineWidth = 1 + random() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, ground);
    ctx.quadraticCurveTo(x + lean * 0.25, ground - height * 0.58, x + lean, ground - height);
    ctx.stroke();
    if (flower) {
      const petals = 4 + Math.floor(random() * 3);
      const size = 2.2 + random() * 3.4;
      const warm = random() < 0.55;
      for (let petal = 0; petal < petals; petal += 1) {
        const angle = (petal / petals) * Math.PI * 2 + random() * 0.35;
        ctx.fillStyle = warm ? 'rgba(255, 213, 132, 0.58)' : 'rgba(190, 225, 255, 0.52)';
        ctx.beginPath();
        ctx.ellipse(
          x + lean + Math.cos(angle) * size,
          ground - height + Math.sin(angle) * size * 0.72,
          size,
          size * 0.48,
          angle,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255, 248, 214, 0.82)';
      ctx.beginPath();
      ctx.arc(x + lean, ground - height, Math.max(1, size * 0.36), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Fine mineral/soil grain: baked once, so the meadow reads as a rough
  // material instead of a smooth colour ramp.
  for (let index = 0; index < 520; index += 1) {
    const x = random() * W;
    const y = 574 + random() * (H - 574);
    const light = random() < 0.42;
    ctx.fillStyle = light ? 'rgba(190, 235, 220, 0.055)' : 'rgba(0, 0, 0, 0.10)';
    ctx.fillRect(x, y, 1 + random() * 2.4, 1);
  }
  return layer;
}

// ANDROID BUILD ONLY (v1.3.1) — character portraits drawn by the user.
function loadImage(src) {
  if (typeof Image === 'undefined') return null;
  const img = new Image();
  img.src = src;
  return img;
}

function portraitReady(img) {
  return img !== null && img !== undefined && img.complete && img.naturalWidth > 0;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const portraits = {
    luma: loadImage('characters/luma.jpg'),
    lumi: loadImage('characters/lumi.jpg'),
    lulu: loadImage('characters/lulu.jpg'),
    // ANDROID BUILD ONLY (v1.9.8) — the user's new hero art: Koko and
    // Zephyr finally have portraits of their own (before this their
    // cards used the companion SVGs).
    koko: loadImage('characters/koko.jpg'),
    zephyr: loadImage('characters/zephyr.jpg'),
    darkPekat: loadImage('characters/dark-pekat.jpg'),
    titleLegends: loadImage('title-legends.jpg'),
    // ANDROID BUILD ONLY (v1.5.0) — the user's skill icons and badges.
    skillFlare: loadImage('skills/icon-flare.svg'),
    skillMagnet: loadImage('skills/icon-magnet.svg'),
    skillShield: loadImage('skills/icon-shield.svg'),
    skillDew: loadImage('skills/icon-dewdrop.svg'),
    badgeLumi: loadImage('skills/badge-lumi.svg'),
    badgeLulu: loadImage('skills/badge-lulu.svg'),
    badgePekat: loadImage('skills/badge-pekat.svg'),
    // ANDROID BUILD ONLY (v1.6.0) — parallax backgrounds, the second boss,
    // the scorpion, the new companions, the cutscene cards and the skins.
    bgParallax1: loadImage('backgrounds/bg-parallax-1.svg'),
    bgParallax2: loadImage('backgrounds/bg-parallax-2.svg'),
    bgBossObsidian: loadImage('backgrounds/bg-boss-obsidian.svg'),
    bossRatu: loadImage('bosses/boss-ratu-laba-laba.svg'),
    enemyScorpion: loadImage('enemies/enemy-kalajengking-void.svg'),
    companionKoko: loadImage('companions/companion-koko.svg'),
    companionZephyr: loadImage('companions/companion-zephyr.svg'),
    cardNight3: loadImage('cutscenes/cutscene-night-3.svg'),
    cardNight6: loadImage('cutscenes/cutscene-night-6.svg'),
    cardEnding: loadImage('cutscenes/cutscene-ending.svg'),
    skinGolden: loadImage('skins/skin-luma-golden.svg'),
    skinCyber: loadImage('skins/skin-luma-cyber.svg'),
  };
  const base = backgroundLayer();
  // ANDROID BUILD ONLY (v1.6.0) — the active skin, set by draw() from
  // main.js; drawMoth reads it when no skin is passed in the options.
  let skin = 'luma';
  // ANDROID BUILD ONLY (v1.9.2) — the run's chosen character, set by
  // draw() from state.character the same way the skin is set; drawMoth
  // reads it so the player moth flies in its own colours.
  let character = 'luma';

  // v1.9.9 — Rule Game Rias. Canvas has no literal GPU-particle or
  // volumetric renderer, so the expensive-looking parts are cached
  // sprites composited additively by the browser/GPU: one soft puff for
  // clouds/mist, one glow dot for fireflies, ambient dust and burst
  // particles. This replaces dozens of per-frame radial gradients.
  function makeSoftSprite(size, stops) {
    const sprite = document.createElement('canvas');
    sprite.width = size;
    sprite.height = size;
    const sctx = sprite.getContext('2d');
    const gradient = sctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [at, colour] of stops) gradient.addColorStop(at, colour);
    sctx.fillStyle = gradient;
    sctx.fillRect(0, 0, size, size);
    return sprite;
  }
  const cloudSprite = makeSoftSprite(128, [
    [0, 'rgba(226, 240, 255, 0.72)'],
    [0.42, 'rgba(178, 205, 238, 0.34)'],
    [0.78, 'rgba(126, 160, 214, 0.12)'],
    [1, 'rgba(126, 160, 214, 0)'],
  ]);
  const glowSprite = makeSoftSprite(64, [
    [0, 'rgba(255, 255, 244, 1)'],
    [0.24, 'rgba(255, 238, 190, 0.72)'],
    [0.62, 'rgba(143, 240, 208, 0.20)'],
    [1, 'rgba(143, 240, 208, 0)'],
  ]);
  // Deterministic procedural variation: cloud puffs and ambient dust
  // are generated once from a seed, so the sky has authored-looking
  // variety without storing image assets or changing game state.
  let fxSeed = 20261227;
  const fxRandom = () => {
    fxSeed = (fxSeed * 1664525 + 1013904223) >>> 0;
    return fxSeed / 4294967296;
  };
  const cloudBanks = Array.from({ length: 6 }, (_, bank) => ({
    x: fxRandom() * (W + 420) - 210,
    y: 104 + bank * 24 + fxRandom() * 54,
    depth: bank % 3,
    speed: 3.2 + fxRandom() * 5.4,
    puffs: Array.from({ length: 7 }, () => ({
      dx: (fxRandom() - 0.5) * 250,
      dy: (fxRandom() - 0.5) * 34,
      size: 92 + fxRandom() * 150,
      alpha: 0.34 + fxRandom() * 0.42,
    })),
  }));
  const ambientDust = Array.from({ length: 46 }, () => ({
    x: fxRandom() * W,
    y: 96 + fxRandom() * 520,
    phase: fxRandom() * Math.PI * 2,
    drift: 5 + fxRandom() * 13,
    size: 3.5 + fxRandom() * 8.5,
    alpha: 0.10 + fxRandom() * 0.30,
  }));

  function resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    const scale = Math.min(width / W, height / H);
    canvas.__scale = scale;
    canvas.__offsetX = (width - W * scale) / 2;
    canvas.__offsetY = (height - H * scale) / 2;
  }

  resize();
  window.addEventListener('resize', resize);

  function begin() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.width / ratio;
    const height = canvas.height / ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, width, height);
    const scale = Math.min(width / W, height / H);
    ctx.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * ((width - W * scale) / 2), ratio * ((height - H * scale) / 2));
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();
  }

  function end() {
    ctx.restore();
  }

  function drawFireflies(state, time) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let index = 0; index < 22; index += 1) {
      const speed = 0.16 + (index % 5) * 0.045;
      const x = 80 + ((index * 173 + Math.sin(time * speed + index) * 120) % (W - 160) + (W - 160)) % (W - 160);
      const y = 130 + ((index * 97 + Math.cos(time * speed * 0.8 + index * 1.7) * 90) % 420 + 420) % 420;
      const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * (1.2 + (index % 3) * 0.4) + index));
      const diameter = (12 + (index % 3) * 5) * (0.82 + pulse * 0.28);
      ctx.globalAlpha = 0.52 * pulse;
      ctx.drawImage(glowSprite, x - diameter / 2, y - diameter / 2, diameter, diameter);
      ctx.globalAlpha = 0.72 * pulse;
      ctx.fillStyle = '#e8fff7';
      ctx.beginPath();
      ctx.arc(x, y, 1.05, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    void state;
  }

  // Atmospheric scattering, translated for a 2D night scene: a cool
  // vertical air gradient, a warmer horizon band, and two very faint
  // moonlight shafts. Alpha stays low so hazards and motes remain the
  // brightest readable objects.
  function drawAtmosphere(state, time) {
    const air = ctx.createLinearGradient(0, 0, 0, H);
    air.addColorStop(0, 'rgba(70, 116, 190, 0.10)');
    air.addColorStop(0.42, 'rgba(52, 96, 150, 0.045)');
    air.addColorStop(0.74, 'rgba(255, 196, 116, 0.035)');
    air.addColorStop(1, 'rgba(8, 24, 42, 0.16)');
    ctx.fillStyle = air;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const sway = Math.sin(time * 0.11) * 18 + (state.player.x - W / 2) * -0.018;
    for (const shaft of [{ x: 350, width: 190, alpha: 0.045 }, { x: 820, width: 260, alpha: 0.032 }]) {
      const beam = ctx.createLinearGradient(shaft.x + sway, 0, shaft.x + sway + 150, H);
      beam.addColorStop(0, `rgba(190, 222, 255, ${shaft.alpha})`);
      beam.addColorStop(0.72, `rgba(143, 240, 208, ${shaft.alpha * 0.42})`);
      beam.addColorStop(1, 'rgba(143, 240, 208, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(shaft.x + sway, -20);
      ctx.lineTo(shaft.x + sway + shaft.width, -20);
      ctx.lineTo(shaft.x + sway + shaft.width + 170, H);
      ctx.lineTo(shaft.x + sway + 80, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Volumetric clouds, 2D edition: overlapping soft puffs at three
  // depths drift and parallax independently, giving the banks internal
  // density instead of one flat translucent ellipse. Foreground mist
  // uses the same sprite stretched along the meadow.
  function drawVolumetricClouds(state, time, foreground = false) {
    ctx.save();
    ctx.globalCompositeOperation = foreground ? 'screen' : 'source-over';
    if (foreground) {
      for (let index = 0; index < 5; index += 1) {
        const width = 430 + index * 74;
        const travel = W + width;
        const x = ((index * 337 + time * (7 + index * 2.2)) % travel) - width / 2;
        const y = 548 + index * 25 + Math.sin(time * 0.18 + index * 1.7) * 7;
        ctx.globalAlpha = 0.055 + index * 0.012;
        ctx.drawImage(cloudSprite, x - width / 2, y - 34, width, 68 + index * 7);
      }
      ctx.restore();
      return;
    }
    const playerDrift = state.player.x - W / 2;
    for (const bank of cloudBanks) {
      const depthScale = [0.72, 0.92, 1.14][bank.depth];
      const travel = W + 620;
      const baseX = ((bank.x + time * bank.speed) % travel + travel) % travel - 310
        - playerDrift * (0.012 + bank.depth * 0.014);
      for (const puff of bank.puffs) {
        const size = puff.size * depthScale;
        ctx.globalAlpha = puff.alpha * [0.30, 0.42, 0.55][bank.depth];
        ctx.drawImage(
          cloudSprite,
          baseX + puff.dx * depthScale - size / 2,
          bank.y + puff.dy * depthScale - size * 0.23,
          size,
          size * 0.46,
        );
      }
    }
    ctx.restore();
  }

  // GPU-particle look without gameplay state: deterministic ambient
  // dust/spores drift through the light. Sprites keep this to 46 cheap
  // drawImage calls; the burst system below uses the same glow sprite.
  function drawAmbientParticles(state, time) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const playerDrift = (state.player.x - W / 2) * -0.008;
    for (const dust of ambientDust) {
      const x = (dust.x + Math.sin(time * 0.22 + dust.phase) * dust.drift + playerDrift + W) % W;
      const y = dust.y + Math.cos(time * 0.17 + dust.phase * 1.31) * 13;
      const pulse = 0.55 + 0.45 * Math.sin(time * 0.9 + dust.phase * 2.7);
      ctx.globalAlpha = dust.alpha * pulse;
      ctx.drawImage(glowSprite, x - dust.size / 2, y - dust.size / 2, dust.size, dust.size);
    }
    ctx.restore();
  }

  function drawLanterns(state, time, sparse = false) {
    for (let index = 0; index < LANTERN.positions.length; index += 1) {
      if (sparse && index !== 0 && index !== LANTERN.positions.length - 1) continue;
      const spot = LANTERN.positions[index];
      const lantern = state.lanterns[index];
      const glow = lantern?.glow ?? 0;
      const pulse = lantern?.pulse ?? 0;
      const sway = Math.sin(time * 0.8 + index * 1.3) * 1.6;
      ctx.save();
      ctx.translate(spot.x + sway, spot.y);
      if (glow > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        // 3-layer bloom/glow
        for (let i = 0; i < 3; i++) {
          const opacity = [0.7, 0.4, 0.2][i];
          const radiusMult = [1, 1.5, 2][i];
          const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, (190 + pulse * 45) * radiusMult);
          halo.addColorStop(0, `rgba(255, 213, 79, ${(0.32 * glow * opacity).toFixed(3)})`);
          halo.addColorStop(0.4, `rgba(255, 196, 96, ${(0.13 * glow * opacity).toFixed(3)})`);
          halo.addColorStop(1, 'rgba(255, 196, 96, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(0, 0, (210 + pulse * 45) * radiusMult, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      // Post and foot.
      ctx.strokeStyle = '#0a111c';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 30);
      ctx.lineTo(0, 172);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(120, 150, 170, 0.14)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-2, 38);
      ctx.lineTo(-2, 168);
      ctx.stroke();
      // PBR-style roughness cue: the post is brushed, weathered metal,
      // so its highlight breaks into short deterministic scratches
      // instead of one perfectly smooth CG stripe.
      ctx.lineWidth = 0.8;
      for (let scratch = 0; scratch < 7; scratch += 1) {
        const y = 48 + scratch * 17 + ((index * 13 + scratch * 7) % 9);
        ctx.strokeStyle = scratch % 2 ? 'rgba(190, 220, 235, 0.13)' : 'rgba(0, 0, 0, 0.24)';
        ctx.beginPath();
        ctx.moveTo(-2.6 + (scratch % 3), y);
        ctx.lineTo(1.8 - (scratch % 2), y + 5 + (scratch % 4));
        ctx.stroke();
      }
      ctx.fillStyle = '#081019';
      ctx.beginPath();
      ctx.ellipse(0, 174, 16, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Crown and hexagonal glass.
      ctx.fillStyle = '#101a28';
      ctx.beginPath();
      ctx.moveTo(-24, -34);
      ctx.lineTo(0, -49);
      ctx.lineTo(24, -34);
      ctx.lineTo(0, -26);
      ctx.closePath();
      ctx.fill();
      const glass = ctx.createLinearGradient(0, -30, 0, 30);
      if (glow > 0.01) {
        glass.addColorStop(0, `rgba(255, 245, 205, ${0.45 + 0.5 * glow})`);
        glass.addColorStop(0.55, `rgba(255, 207, 107, ${0.55 + 0.4 * glow})`);
        glass.addColorStop(1, 'rgba(255, 160, 74, 0.82)');
      } else {
        glass.addColorStop(0, '#1a2836');
        glass.addColorStop(0.6, '#101b28');
        glass.addColorStop(1, '#0b1520');
      }
      ctx.fillStyle = glass;
      ctx.beginPath();
      ctx.moveTo(-21, -28);
      ctx.lineTo(21, -28);
      ctx.lineTo(17, 32);
      ctx.lineTo(-17, 32);
      ctx.closePath();
      ctx.fill();
      // Glass/paper material response: a narrow fresnel edge and a
      // diagonal specular streak make the pane feel glossy when lit
      // and merely satin when dark, without changing its silhouette.
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-21, -28);
      ctx.lineTo(21, -28);
      ctx.lineTo(17, 32);
      ctx.lineTo(-17, 32);
      ctx.closePath();
      ctx.clip();
      const sheen = ctx.createLinearGradient(-24, -30, 18, 34);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
      sheen.addColorStop(0.42, `rgba(255, 255, 255, ${(0.05 + glow * 0.13).toFixed(3)})`);
      sheen.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
      sheen.addColorStop(1, 'rgba(0, 0, 0, 0.13)');
      ctx.fillStyle = sheen;
      ctx.fillRect(-24, -32, 48, 68);
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.10 + glow * 0.20).toFixed(3)})`;
      ctx.fillRect(-19, -27, 2, 57);
      ctx.restore();
      if (glow > 0.01) {
        ctx.fillStyle = `rgba(255, 249, 220, ${(0.55 + 0.4 * glow).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(0, -12 - 4 * Math.sin(time * 7 + index));
        ctx.bezierCurveTo(11, -2, 7, 13, 0, 20);
        ctx.bezierCurveTo(-7, 13, -11, -2, 0, -12 - 4 * Math.sin(time * 7 + index));
        ctx.fill();
      }
      ctx.strokeStyle = glow > 0.5 ? 'rgba(255, 228, 160, 0.5)' : 'rgba(120, 160, 180, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.lineTo(0, 32);
      ctx.moveTo(-21, -28);
      ctx.lineTo(-17, 32);
      ctx.moveTo(21, -28);
      ctx.lineTo(17, 32);
      ctx.stroke();
      // Base plate.
      ctx.fillStyle = '#0d1722';
      ctx.beginPath();
      ctx.moveTo(-23, 32);
      ctx.lineTo(23, 32);
      ctx.lineTo(19, 40);
      ctx.lineTo(-19, 40);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawDew(state, time) {
    const dew = state.dew;
    if (dew === null) return;
    const fade = dew.age > dew.life - 2 ? Math.max(0, (dew.life - dew.age) / 2) : 1;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.globalCompositeOperation = 'lighter';
    const bob = Math.sin(time * 2.4 + dew.phase) * 4;
    const halo = ctx.createRadialGradient(dew.x, dew.y + bob, 2, dew.x, dew.y + bob, 46);
    halo.addColorStop(0, 'rgba(196, 255, 230, 0.9)');
    halo.addColorStop(0.3, 'rgba(143, 240, 208, 0.35)');
    halo.addColorStop(1, 'rgba(143, 240, 208, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(dew.x, dew.y + bob, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(216, 255, 243, 0.95)';
    ctx.beginPath();
    ctx.moveTo(dew.x, dew.y + bob - 18);
    ctx.bezierCurveTo(dew.x + 12, dew.y + bob - 2, dew.x + 10, dew.y + bob + 13, dew.x, dew.y + bob + 16);
    ctx.bezierCurveTo(dew.x - 10, dew.y + bob + 13, dew.x - 12, dew.y + bob - 2, dew.x, dew.y + bob - 18);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath();
    ctx.ellipse(dew.x - 3, dew.y + bob, 2.2, 4.5, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawMotes(state, time) {
    for (const mote of state.motes) {
      const fadeIn = Math.min(1, mote.age / 0.5);
      const fadeOut = mote.life - mote.age < 2.2 ? Math.max(0, (mote.life - mote.age) / 2.2) : 1;
      const alpha = Math.min(fadeIn, fadeOut);
      if (alpha <= 0.01) continue;
      const pulse = 0.86 + 0.14 * Math.sin(time * 3 + mote.phase);
      const radius = mote.r * 3.05 * pulse;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(mote.x, mote.y, 0, mote.x, mote.y, radius);
      glow.addColorStop(0, 'rgba(255, 252, 235, 1)');
      glow.addColorStop(0.24, 'rgba(255, 221, 138, 0.78)');
      glow.addColorStop(0.66, 'rgba(255, 176, 82, 0.2)');
      glow.addColorStop(1, 'rgba(255, 176, 82, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(mote.x, mote.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 240, 190, ${(0.7 * pulse).toFixed(3)})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(mote.x, mote.y, mote.r + 4 + Math.sin(time * 2 + mote.phase) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fff9e2';
      ctx.beginPath();
      ctx.arc(mote.x, mote.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawShade(hazard, time) {
    const wobble = Math.sin(time * 3.2 + hazard.phase) * 2.4;
    ctx.save();
    ctx.translate(hazard.x, hazard.y + wobble);
    ctx.rotate(Math.sin(time * 0.6 + hazard.phase) * 0.12);
    const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, hazard.r * 2.6);
    halo.addColorStop(0, 'rgba(169, 139, 255, 0.24)');
    halo.addColorStop(1, 'rgba(169, 139, 255, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, hazard.r * 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hazard.stun > 0 ? '#2b2350' : '#171029';
    ctx.beginPath();
    const petals = 7;
    for (let index = 0; index <= petals; index += 1) {
      const angle = (index / petals) * Math.PI * 2;
      const radius = hazard.r * (1 + 0.13 * Math.sin(time * 4 + index * 2.1 + hazard.phase));
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (index === 0) ctx.moveTo(x, y);
      else {
        const previous = ((index - 1) / petals) * Math.PI * 2;
        const cx = Math.cos(previous + 0.45) * radius * 1.45;
        const cy = Math.sin(previous + 0.45) * radius * 1.45;
        ctx.quadraticCurveTo(cx, cy, x, y);
      }
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(169, 139, 255, 0.4)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Two pale eyes, tilted inward.
    ctx.fillStyle = hazard.stun > 0 ? 'rgba(143, 240, 208, 0.55)' : 'rgba(255, 236, 196, 0.9)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * 7.5, -2.5, 3.3, 5.2, side * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(23, 16, 41, 0.9)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * 7.6, -1.4, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawDart(hazard, time) {
    ctx.save();
    if (hazard.mode === 'aim') {
      const length = 760;
      ctx.strokeStyle = `rgba(255, 111, 138, ${0.18 + 0.1 * Math.sin(time * 12)})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([9, 11]);
      ctx.beginPath();
      ctx.moveTo(hazard.x, hazard.y);
      ctx.lineTo(hazard.x + Math.cos(hazard.angle) * length, hazard.y + Math.sin(hazard.angle) * length);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.translate(hazard.x, hazard.y);
      ctx.rotate(hazard.angle);
      ctx.fillStyle = `rgba(255, 111, 138, ${0.5 + 0.3 * Math.sin(time * 12)})`;
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-10, -7);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-10, 7);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.translate(hazard.x, hazard.y);
      ctx.rotate(hazard.angle);
      const tail = ctx.createLinearGradient(-90, 0, 12, 0);
      tail.addColorStop(0, 'rgba(169, 139, 255, 0)');
      tail.addColorStop(0.6, 'rgba(169, 139, 255, 0.22)');
      tail.addColorStop(1, 'rgba(169, 139, 255, 0.55)');
      ctx.fillStyle = tail;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-92, -7);
      ctx.lineTo(-92, 7);
      ctx.closePath();
      ctx.fill();
      const body = ctx.createLinearGradient(-12, 0, 16, 0);
      body.addColorStop(0, '#241a45');
      body.addColorStop(0.6, '#4d3a85');
      body.addColorStop(1, '#d9ccff');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.lineTo(-4, -8);
      ctx.lineTo(-12, 0);
      ctx.lineTo(-4, 8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(217, 204, 255, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  // ANDROID BUILD ONLY (v1.3.0) — companions and the boss.
  function drawCompanion(companion, time) {
    const palette = {
      lumi: { core: 'rgba(143, 240, 208, 0.95)', wing: 'rgba(210, 255, 238, 0.85)', glow: 'rgba(143, 240, 208, 0.28)' },
      lulu: { core: 'rgba(142, 203, 255, 0.95)', wing: 'rgba(214, 235, 255, 0.85)', glow: 'rgba(142, 203, 255, 0.28)' },
      koko: { core: 'rgba(251, 146, 60, 0.95)', wing: 'rgba(254, 215, 170, 0.85)', glow: 'rgba(251, 146, 60, 0.28)' },
      zephyr: { core: 'rgba(192, 132, 252, 0.95)', wing: 'rgba(233, 213, 255, 0.85)', glow: 'rgba(192, 132, 252, 0.28)' },
    }[companion.color] || { core: 'rgba(143, 240, 208, 0.95)', wing: 'rgba(210, 255, 238, 0.85)', glow: 'rgba(143, 240, 208, 0.28)' };
    const core = palette.core;
    const wing = palette.wing;
    const flap = Math.sin(companion.flap);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(companion.x, companion.y, 0, companion.x, companion.y, 26);
    glow.addColorStop(0, core);
    glow.addColorStop(0.4, palette.glow);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(companion.x, companion.y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.translate(companion.x, companion.y);
    ctx.rotate(Math.sin(time * 2 + companion.phase) * 0.2);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.rotate(-0.3 * flap * side);
      ctx.fillStyle = wing;
      ctx.beginPath();
      ctx.ellipse(5, -3, 7, 3.4, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  // v1.9.10 preview — Ratu Laba-laba baru. The old queen was a flat SVG
  // clipped inside a circle, so her legs were cut off and she read as a
  // badge instead of a boss. She is now drawn procedurally at full
  // silhouette: animated jointed legs, a segmented abdomen, armoured
  // cephalothorax, crown, eight ruby eyes and dripping fangs, hanging
  // in her own silk web. Visual only — hitbox/behaviour unchanged.
  function drawSpiderQueen(boss, time) {
    const sway = Math.sin(time * 1.15 + boss.phase) * 4;
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.1 + boss.phase);

    // Silk web behind her: radial threads + sagging concentric rings,
    // with dew beads catching the light.
    ctx.save();
    ctx.translate(sway * 0.35, Math.sin(time * 0.8 + boss.phase) * 2);
    ctx.strokeStyle = 'rgba(216, 180, 254, 0.30)';
    ctx.lineWidth = 1;
    for (let spoke = 0; spoke < 12; spoke += 1) {
      const angle = (spoke / 12) * Math.PI * 2 + 0.18;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * 34, Math.sin(angle) * 28);
      ctx.lineTo(Math.cos(angle) * 178, Math.sin(angle) * 142);
      ctx.stroke();
    }
    for (const ring of [58, 92, 128, 164]) {
      ctx.strokeStyle = `rgba(192, 132, 252, ${0.25 - ring / 1100})`;
      ctx.beginPath();
      for (let point = 0; point <= 24; point += 1) {
        const angle = (point / 24) * Math.PI * 2 + 0.18;
        const sag = 1 - 0.045 * Math.abs(Math.sin(angle * 6));
        const x = Math.cos(angle) * ring * sag;
        const y = Math.sin(angle) * ring * 0.8 * sag;
        if (point === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(232, 222, 255, 0.55)';
    for (let bead = 0; bead < 18; bead += 1) {
      const angle = bead * 2.39996;
      const radius = 62 + (bead % 5) * 24;
      const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(time * 1.7 + bead * 1.31));
      ctx.globalAlpha = twinkle;
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * radius, Math.sin(angle) * radius * 0.8, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // Eight jointed legs. Each leg walks in place with its own phase;
    // segments taper toward the claw and carry a violet rim highlight
    // so the chitin reads glossy instead of flat black.
    const legPoses = [
      { hip: [-24, -34], knee: [-88, -92], ankle: [-142, -66], foot: [-158, -6] },
      { hip: [-30, -14], knee: [-104, -42], ankle: [-152, 2], foot: [-160, 58] },
      { hip: [-30, 10], knee: [-100, 28], ankle: [-140, 78], foot: [-138, 128] },
      { hip: [-22, 34], knee: [-76, 82], ankle: [-104, 126], foot: [-92, 168] },
    ];
    for (const side of [-1, 1]) {
      legPoses.forEach((leg, index) => {
        const step = Math.sin(time * 2.35 + boss.phase + index * 1.65 + (side > 0 ? Math.PI : 0));
        const lift = Math.max(0, step) * 7;
        const points = [
          [leg.hip[0] * side, leg.hip[1]],
          [leg.knee[0] * side, leg.knee[1] - lift],
          [(leg.ankle[0] + step * 5) * side, leg.ankle[1] - lift * 0.45],
          [(leg.foot[0] + step * 8) * side, leg.foot[1] - lift * 0.18],
        ];
        const widths = [13, 9.5, 6];
        for (let segment = 0; segment < 3; segment += 1) {
          ctx.strokeStyle = '#150a26';
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.lineWidth = widths[segment];
          ctx.beginPath();
          ctx.moveTo(points[segment][0], points[segment][1]);
          ctx.lineTo(points[segment + 1][0], points[segment + 1][1]);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(192, 132, 252, 0.42)';
          ctx.lineWidth = Math.max(1.2, widths[segment] * 0.22);
          ctx.beginPath();
          ctx.moveTo(points[segment][0], points[segment][1] - widths[segment] * 0.24);
          ctx.lineTo(points[segment + 1][0], points[segment + 1][1] - widths[segment] * 0.24);
          ctx.stroke();
        }
        // Glowing joint + claw.
        for (const joint of [points[1], points[2]]) {
          ctx.fillStyle = '#2a1450';
          ctx.beginPath();
          ctx.arc(joint[0], joint[1], 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(216, 180, 254, ${0.55 + pulse * 0.3})`;
          ctx.beginPath();
          ctx.arc(joint[0] - 1.5, joint[1] - 1.5, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = '#e9d5ff';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(points[3][0], points[3][1]);
        ctx.lineTo(points[3][0] + side * 7, points[3][1] + 9);
        ctx.stroke();
      });
    }

    // Segmented abdomen: glossy obsidian-violet, banded plates and a
    // glowing royal sigil down the centre.
    const abdomen = ctx.createRadialGradient(-18, 28, 8, 0, 62, 92);
    abdomen.addColorStop(0, '#4c1d95');
    abdomen.addColorStop(0.42, '#24103f');
    abdomen.addColorStop(0.82, '#0d0518');
    abdomen.addColorStop(1, '#05020a');
    ctx.fillStyle = abdomen;
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.72)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.bezierCurveTo(48, 2, 58, 48, 42, 92);
    ctx.bezierCurveTo(30, 126, 12, 140, 0, 142);
    ctx.bezierCurveTo(-12, 140, -30, 126, -42, 92);
    ctx.bezierCurveTo(-58, 48, -48, 2, 0, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.clip();
    for (let band = 0; band < 5; band += 1) {
      const y = 24 + band * 24;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, y, 52 - band * 3, 17, 0, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(216, 180, 254, 0.20)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, y + 4, 52 - band * 3, 17, 0, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
    }
    const abdomenSheen = ctx.createLinearGradient(-52, 0, 30, 130);
    abdomenSheen.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
    abdomenSheen.addColorStop(0.38, 'rgba(255, 255, 255, 0)');
    abdomenSheen.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
    ctx.fillStyle = abdomenSheen;
    ctx.fillRect(-60, -10, 120, 155);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(232, 121, 249, ${0.55 + pulse * 0.35})`;
    ctx.beginPath();
    ctx.moveTo(0, 34);
    ctx.lineTo(13, 56);
    ctx.lineTo(0, 72);
    ctx.lineTo(-13, 56);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 94, 7, 0, Math.PI * 2);
    ctx.arc(-13, 114, 4, 0, Math.PI * 2);
    ctx.arc(13, 114, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Armoured cephalothorax with crown spikes and a forehead jewel.
    const thorax = ctx.createRadialGradient(-14, -52, 6, 0, -24, 72);
    thorax.addColorStop(0, '#5b21b6');
    thorax.addColorStop(0.45, '#2a1450');
    thorax.addColorStop(1, '#0a0514');
    ctx.fillStyle = '#381c5a';
    ctx.strokeStyle = 'rgba(216, 180, 254, 0.8)';
    ctx.lineWidth = 2;
    for (const spike of [[-34, -58, -52, -96, -18, -70], [-12, -72, -14, -112, 2, -76], [12, -72, 16, -110, 28, -70], [34, -58, 54, -92, 44, -52]]) {
      ctx.beginPath();
      ctx.moveTo(spike[0], spike[1]);
      ctx.lineTo(spike[2], spike[3]);
      ctx.lineTo(spike[4], spike[5]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = thorax;
    ctx.strokeStyle = 'rgba(216, 180, 254, 0.9)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, -78);
    ctx.bezierCurveTo(38, -74, 50, -42, 42, -8);
    ctx.bezierCurveTo(36, 18, 18, 30, 0, 30);
    ctx.bezierCurveTo(-18, 30, -36, 18, -42, -8);
    ctx.bezierCurveTo(-50, -42, -38, -74, 0, -78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(216, 180, 254, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-34, -38);
    ctx.quadraticCurveTo(0, -22, 34, -38);
    ctx.moveTo(-30, -6);
    ctx.quadraticCurveTo(0, 8, 30, -6);
    ctx.stroke();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(232, 121, 249, ${0.7 + pulse * 0.3})`;
    ctx.beginPath();
    ctx.moveTo(0, -72);
    ctx.lineTo(8, -58);
    ctx.lineTo(0, -46);
    ctx.lineTo(-8, -58);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Eight ruby eyes under angry brow ridges.
    ctx.strokeStyle = '#0a0514';
    ctx.lineCap = 'round';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-30, -42);
    ctx.lineTo(-7, -34);
    ctx.moveTo(30, -42);
    ctx.lineTo(7, -34);
    ctx.stroke();
    const eyes = [
      [-14, -26, 7.5, 10.5], [14, -26, 7.5, 10.5],
      [-28, -30, 4.6, 5.6], [28, -30, 4.6, 5.6],
      [-25, -14, 3.6, 4.4], [25, -14, 3.6, 4.4],
      [-8, -11, 3.2, 4], [8, -11, 3.2, 4],
    ];
    for (const [x, y, rx, ry] of eyes) {
      const eye = ctx.createRadialGradient(x - rx * 0.3, y - ry * 0.35, 0.5, x, y, ry);
      eye.addColorStop(0, '#fecdd3');
      eye.addColorStop(0.32, '#f43f5e');
      eye.addColorStop(1, '#881337');
      ctx.fillStyle = eye;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, x < 0 ? -0.14 : 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#16030a';
      ctx.beginPath();
      ctx.ellipse(x, y + 1, rx * 0.34, ry * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.beginPath();
      ctx.arc(x - rx * 0.32, y - ry * 0.38, Math.max(1, rx * 0.22), 0, Math.PI * 2);
      ctx.fill();
    }

    // Pedipalps + curved ivory fangs with venom beads.
    for (const side of [-1, 1]) {
      const palpWave = Math.sin(time * 3.1 + boss.phase + (side > 0 ? 1.4 : 0)) * 3;
      ctx.strokeStyle = '#1d0b36';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(side * 24, 8);
      ctx.quadraticCurveTo(side * 42, 22 + palpWave, side * 34, 42 + palpWave);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(216, 180, 254, 0.5)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(side * 24, 5);
      ctx.quadraticCurveTo(side * 42, 19 + palpWave, side * 34, 39 + palpWave);
      ctx.stroke();

      const fang = ctx.createLinearGradient(side * 10, 8, side * 24, 52);
      fang.addColorStop(0, '#ffffff');
      fang.addColorStop(0.65, '#e9d5ff');
      fang.addColorStop(1, '#a855f7');
      ctx.fillStyle = fang;
      ctx.strokeStyle = 'rgba(88, 28, 135, 0.75)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(side * 7, 10);
      ctx.quadraticCurveTo(side * 22, 22, side * 25, 50);
      ctx.quadraticCurveTo(side * 14, 38, side * 13, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      const drip = (time * 0.55 + (side > 0 ? 0.45 : 0)) % 1;
      ctx.fillStyle = `rgba(192, 132, 252, ${0.85 - drip * 0.55})`;
      ctx.beginPath();
      ctx.ellipse(side * 25, 54 + drip * 18, 2.6 - drip * 0.7, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (boss.flash > 0) {
      ctx.globalAlpha = boss.flash * 0.42;
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath();
      ctx.ellipse(0, 18, 92, 118, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // v1.9.10 preview — Dark Pekat, bos malam 10/30/50, gets the same
  // full-silhouette treatment as the Spider Queen. His painted artwork
  // stays on dawn/cutscene cards; in play he is now the armoured shadow
  // moth himself: flapping torn wings, flowing cape, clawed arms,
  // dripping darkness, horned mask and a grinning violet-eyed face.
  // Visual only — hitbox/behaviour unchanged.
  function drawDarkPekat(boss, time) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.3 + boss.phase);
    const flap = Math.sin(time * 2.6 + boss.phase);

    // Orbiting shadow shards and smoke motes.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let shard = 0; shard < 14; shard += 1) {
      const angle = time * 0.35 + shard * 2.39996;
      const radius = 118 + (shard % 4) * 18;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius * 0.72 + 12;
      ctx.globalAlpha = 0.25 + 0.45 * Math.abs(Math.sin(time * 1.4 + shard));
      ctx.fillStyle = shard % 3 ? '#a855f7' : '#e9d5ff';
      ctx.beginPath();
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x + 3.5, y + 3);
      ctx.lineTo(x - 3.5, y + 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Torn shadow-moth wings, flapping from the shoulders.
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.rotate(-0.06 - flap * 0.075);
      const wing = ctx.createLinearGradient(18, -70, 178, 58);
      wing.addColorStop(0, 'rgba(88, 28, 135, 0.96)');
      wing.addColorStop(0.48, 'rgba(42, 16, 76, 0.94)');
      wing.addColorStop(1, 'rgba(10, 4, 22, 0.92)');
      ctx.fillStyle = wing;
      ctx.strokeStyle = 'rgba(216, 180, 254, 0.72)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(24, -48);
      ctx.bezierCurveTo(76, -104, 142, -128, 184, -118);
      ctx.bezierCurveTo(158, -82, 166, -48, 146, -18);
      ctx.bezierCurveTo(164, 4, 150, 34, 118, 42);
      ctx.bezierCurveTo(126, 68, 96, 88, 66, 72);
      ctx.bezierCurveTo(44, 48, 30, 4, 24, -48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Membrane veins + glowing tears.
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.38)';
      ctx.lineWidth = 1.6;
      for (const vein of [[30, -42, 168, -108], [34, -24, 142, -28], [38, 2, 116, 38], [42, 28, 72, 66]]) {
        ctx.beginPath();
        ctx.moveTo(vein[0], vein[1]);
        ctx.quadraticCurveTo((vein[0] + vein[2]) / 2, vein[1] - 18, vein[2], vein[3]);
        ctx.stroke();
      }
      ctx.fillStyle = `rgba(192, 132, 252, ${0.20 + pulse * 0.16})`;
      ctx.beginPath();
      ctx.ellipse(104, -48, 34, 17, -0.45, 0, Math.PI * 2);
      ctx.ellipse(82, 18, 24, 12, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Flowing cape behind the legs.
    const capeWave = Math.sin(time * 2.1 + boss.phase) * 8;
    const cape = ctx.createLinearGradient(0, -30, 0, 150);
    cape.addColorStop(0, '#2a1450');
    cape.addColorStop(0.55, '#150a26');
    cape.addColorStop(1, '#05020a');
    ctx.fillStyle = cape;
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-38, -34);
    ctx.bezierCurveTo(-70, 28, -58 + capeWave, 96, -34, 148);
    ctx.bezierCurveTo(-12, 118, 8, 132, 24, 152);
    ctx.bezierCurveTo(58, 104, 66 - capeWave, 30, 42, -36);
    ctx.bezierCurveTo(16, -18, -16, -18, -38, -34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Armoured legs in a hovering crouch, clawed feet.
    for (const side of [-1, 1]) {
      const kick = Math.sin(time * 2.2 + boss.phase + (side > 0 ? Math.PI : 0)) * 5;
      ctx.strokeStyle = '#120722';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 21;
      ctx.beginPath();
      ctx.moveTo(side * 18, 48);
      ctx.lineTo(side * 48, 88 + kick * 0.3);
      ctx.lineTo(side * 38, 132 + kick);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.48)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(side * 14, 48);
      ctx.lineTo(side * 43, 86 + kick * 0.3);
      ctx.lineTo(side * 34, 128 + kick);
      ctx.stroke();
      // Knee plate + claws.
      ctx.fillStyle = '#2a1450';
      ctx.strokeStyle = 'rgba(216, 180, 254, 0.75)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(side * 48, 72 + kick * 0.3);
      ctx.lineTo(side * 64, 92 + kick * 0.3);
      ctx.lineTo(side * 46, 104 + kick * 0.3);
      ctx.lineTo(side * 34, 88 + kick * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#e9d5ff';
      ctx.lineWidth = 3;
      for (const toe of [-9, 0, 9]) {
        ctx.beginPath();
        ctx.moveTo(side * 38 + toe * 0.5, 136 + kick);
        ctx.lineTo(side * 44 + toe, 150 + kick);
        ctx.stroke();
      }
    }

    // Segmented armoured torso with a glowing cracked core.
    const torso = ctx.createRadialGradient(-14, -34, 8, 0, 16, 82);
    torso.addColorStop(0, '#4c1d95');
    torso.addColorStop(0.45, '#21103d');
    torso.addColorStop(1, '#07030f');
    ctx.fillStyle = torso;
    ctx.strokeStyle = 'rgba(216, 180, 254, 0.82)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-42, -42);
    ctx.bezierCurveTo(-22, -58, 22, -58, 42, -42);
    ctx.bezierCurveTo(50, -4, 38, 42, 18, 66);
    ctx.bezierCurveTo(6, 76, -6, 76, -18, 66);
    ctx.bezierCurveTo(-38, 42, -50, -4, -42, -42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(216, 180, 254, 0.30)';
    ctx.lineWidth = 1.6;
    for (const y of [-22, 2, 26, 48]) {
      ctx.beginPath();
      ctx.moveTo(-38 + Math.abs(y) * 0.18, y);
      ctx.quadraticCurveTo(0, y + 12, 38 - Math.abs(y) * 0.18, y);
      ctx.stroke();
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(232, 121, 249, ${0.62 + pulse * 0.34})`;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(11, 4);
    ctx.lineTo(0, 28);
    ctx.lineTo(-11, 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = `rgba(232, 121, 249, ${0.45 + pulse * 0.3})`;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(-18, -34);
    ctx.moveTo(11, 4);
    ctx.lineTo(30, -4);
    ctx.moveTo(0, 28);
    ctx.lineTo(-14, 48);
    ctx.stroke();
    ctx.restore();

    // Pauldrons, arms and dripping claw hands.
    for (const side of [-1, 1]) {
      const reach = Math.sin(time * 1.9 + boss.phase + (side > 0 ? 1.2 : 0)) * 6;
      ctx.strokeStyle = '#120722';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 19;
      ctx.beginPath();
      ctx.moveTo(side * 40, -34);
      ctx.lineTo(side * 76, -8 + reach * 0.4);
      ctx.lineTo(side * 96, 34 + reach);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.5)';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(side * 38, -40);
      ctx.lineTo(side * 73, -14 + reach * 0.4);
      ctx.lineTo(side * 93, 29 + reach);
      ctx.stroke();
      // Spiked pauldron.
      ctx.fillStyle = '#2a1450';
      ctx.strokeStyle = 'rgba(216, 180, 254, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(side * 28, -58);
      ctx.lineTo(side * 62, -66);
      ctx.lineTo(side * 76, -42);
      ctx.lineTo(side * 58, -18);
      ctx.lineTo(side * 32, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(side * 58, -62);
      ctx.lineTo(side * 76, -88);
      ctx.lineTo(side * 70, -48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Claws + dripping darkness.
      ctx.strokeStyle = '#e9d5ff';
      ctx.lineWidth = 3.4;
      for (const claw of [-14, -4, 7, 17]) {
        ctx.beginPath();
        ctx.moveTo(side * 96 + claw * 0.45, 38 + reach);
        ctx.quadraticCurveTo(side * 104 + claw, 54 + reach, side * 98 + claw, 70 + reach);
        ctx.stroke();
      }
      const drip = (time * 0.5 + (side > 0 ? 0.4 : 0)) % 1;
      ctx.strokeStyle = `rgba(88, 28, 135, ${0.85 - drip * 0.5})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(side * 98, 66 + reach);
      ctx.lineTo(side * 98, 82 + reach + drip * 22);
      ctx.stroke();
      ctx.fillStyle = `rgba(168, 85, 247, ${0.8 - drip * 0.45})`;
      ctx.beginPath();
      ctx.ellipse(side * 98, 86 + reach + drip * 22, 2.6, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Horned mask, antennae, violet eyes and a toothy grin.
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#1d0b36';
      ctx.lineCap = 'round';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(side * 12, -82);
      ctx.quadraticCurveTo(side * 34, -112, side * 58, -118 + Math.sin(time * 3 + side) * 3);
      ctx.stroke();
      ctx.fillStyle = '#381c5a';
      ctx.strokeStyle = 'rgba(216, 180, 254, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(side * 24, -72);
      ctx.lineTo(side * 48, -108);
      ctx.lineTo(side * 42, -58);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    const head = ctx.createRadialGradient(-10, -72, 5, 0, -48, 52);
    head.addColorStop(0, '#5b21b6');
    head.addColorStop(0.5, '#24103f');
    head.addColorStop(1, '#07030f');
    ctx.fillStyle = head;
    ctx.strokeStyle = 'rgba(216, 180, 254, 0.92)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, -88);
    ctx.bezierCurveTo(30, -84, 40, -58, 32, -34);
    ctx.bezierCurveTo(24, -14, 10, -6, 0, -6);
    ctx.bezierCurveTo(-10, -6, -24, -14, -32, -34);
    ctx.bezierCurveTo(-40, -58, -30, -84, 0, -88);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const side of [-1, 1]) {
      const eye = ctx.createRadialGradient(side * 14, -52, 1, side * 14, -50, 12);
      eye.addColorStop(0, '#ffffff');
      eye.addColorStop(0.35, '#e879f9');
      eye.addColorStop(1, 'rgba(168, 85, 247, 0)');
      ctx.fillStyle = eye;
      ctx.beginPath();
      ctx.ellipse(side * 14, -50, 9, 6, side * -0.32, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Grin with fangs.
    ctx.fillStyle = '#fff7d6';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-17, -28);
    ctx.quadraticCurveTo(0, -16, 17, -28);
    ctx.quadraticCurveTo(10, -12, 0, -12);
    ctx.quadraticCurveTo(-10, -12, -17, -28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(88, 28, 135, 0.75)';
    for (const tooth of [-10, -3, 4, 11]) {
      ctx.beginPath();
      ctx.moveTo(tooth, -24 + Math.abs(tooth) * 0.18);
      ctx.lineTo(tooth + 1, -16);
      ctx.stroke();
    }

    if (boss.flash > 0) {
      ctx.globalAlpha = boss.flash * 0.42;
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath();
      ctx.ellipse(0, 8, 112, 128, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function drawBoss(boss, state, time) {
    // One HP segment per lantern left to light.
    const hp = Math.max(0, LANTERN.count - state.litCount);
    ctx.save();
    ctx.translate(boss.x, boss.y + Math.sin(time * 1.4 + boss.phase) * 18);
    // ANDROID BUILD ONLY (v1.6.2) — the boss portrait was frozen: only a
    // 3px bob moved, so it read as stiff. It now sways and its aura
    // breathes; the HP bar below stays level (drawn outside the sway).
    ctx.save();
    ctx.rotate(Math.sin(time * 0.9 + boss.phase) * 0.045);
    // ANDROID BUILD ONLY (v1.6.2) — round 2: a scale pulse reads even on a
    // circle (rotation alone is invisible on a round portrait).
    const breathe = 1 + 0.04 * Math.sin(time * 2 + boss.phase);
    ctx.scale(breathe, breathe);
    const aura = ctx.createRadialGradient(0, 0, 10, 0, 0, boss.r * 2.4);
    aura.addColorStop(0, `rgba(36, 26, 69, ${0.55 + 0.25 * Math.sin(time * 2 + boss.phase)})`);
    aura.addColorStop(1, 'rgba(36, 26, 69, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, boss.r * 2.4, 0, Math.PI * 2);
    ctx.fill();
    // v1.9.10 preview — both bosses are full animated silhouettes in
    // play, scaled/shifted so crowns and horns clear the centred boss
    // HUD even at the top of the bob. Their painted/SVG art remains on
    // dawn and cutscene cards.
    const isRatu = boss.kind === 'ratu';
    ctx.save();
    if (isRatu) {
      ctx.translate(0, 52);
      ctx.scale(0.78, 0.78);
      drawSpiderQueen(boss, time);
    } else {
      // Dark Pekat's wingtips reach higher, so he sits a touch lower.
      ctx.translate(0, 58);
      ctx.scale(0.76, 0.76);
      drawDarkPekat(boss, time);
    }
    ctx.restore();
    ctx.restore();
    // HP bar under the boss (below the portrait when it is shown).
    const barW = 110;
    const barX = -barW / 2;
    const barY = 174 + 16;
    ctx.fillStyle = 'rgba(7, 14, 27, 0.7)';
    ctx.fillRect(barX - 3, barY - 3, barW + 6, 12);
    for (let index = 0; index < LANTERN.count; index += 1) {
      ctx.fillStyle = index < hp ? '#ff5a5a' : 'rgba(169, 183, 201, 0.25)';
      ctx.fillRect(barX + index * (barW / LANTERN.count) + 1.5, barY, barW / LANTERN.count - 3, 6);
    }
    ctx.restore();
  }

  function drawBeam(state) {
    if (!state.beam || !state.boss) return;
    const alpha = Math.max(0, 1 - state.beam.age / 0.5);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = 'rgba(255, 213, 79, 0.9)';
    ctx.lineWidth = 7;
    ctx.shadowColor = 'rgba(255, 213, 79, 0.9)';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.moveTo(state.beam.x, state.beam.y);
    ctx.lineTo(state.boss.x, state.boss.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(state.beam.x, state.beam.y);
    ctx.lineTo(state.boss.x, state.boss.y);
    ctx.stroke();
    ctx.restore();
  }

  // ANDROID BUILD ONLY (v1.3.1) — circular character portrait with glow + ring.
  function drawPortrait(img, x, y, diameter, glowRgba, ringRgba = 'rgba(255, 213, 79, 0.95)') {
    const r = diameter / 2;
    ctx.save();
    const glow = ctx.createRadialGradient(x, y, r * 0.35, x, y, r * 1.55);
    glow.addColorStop(0, glowRgba);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(img, x - r, y - r, diameter, diameter);
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = ringRgba;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  function wrapLines(value, maxWidth, font) {
    ctx.save();
    ctx.font = font;
    const words = value.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const trial = line ? `${line} ${word}` : word;
      if (ctx.measureText(trial).width <= maxWidth) line = trial;
      else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
    ctx.restore();
    return lines;
  }

  function drawMoth(player, time, options = {}) {
    const { scale = 1, alpha = 1, noFlicker = false } = options;
    const flicker = noFlicker ? 1 : player.invuln > 0 ? 0.45 + 0.55 * Math.abs(Math.sin(time * 18)) : 1;
    const flap = Math.sin(player.flap);
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.face + Math.PI / 2);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha * flicker;

    // ANDROID BUILD ONLY (v1.6.0) — the active skin swaps the moth's
    // colours; the default skin (luma) keeps the old stops exactly.
    // ANDROID BUILD ONLY (v1.9.2) — the chosen character wins over the
    // skin: Luma's palette is null, so she keeps the skin behaviour;
    // Lumi / Lulu / Koko / Zephyr fly in their own colours.
    const pal = CHARACTER_PALETTES[character] ?? SKIN_PALETTES[options.skin ?? skin] ?? null;
    const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, 54);
    aura.addColorStop(0, pal ? pal.aura[0] : 'rgba(255, 243, 201, 0.35)');
    aura.addColorStop(0.45, pal ? pal.aura[1] : 'rgba(200, 255, 235, 0.12)');
    aura.addColorStop(1, pal ? pal.aura[2] : 'rgba(143, 240, 208, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 54, 0, Math.PI * 2);
    ctx.fill();

    const spread = 0.55 + 0.45 * Math.abs(flap);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.rotate(-0.18 * flap * side);
      // Upper wing.
      const upper = ctx.createLinearGradient(2, -18, 30, 8);
      upper.addColorStop(0, pal ? pal.upper[0] : 'rgba(255, 246, 223, 0.92)');
      upper.addColorStop(0.55, pal ? pal.upper[1] : 'rgba(201, 245, 227, 0.72)');
      upper.addColorStop(1, pal ? pal.upper[2] : 'rgba(143, 240, 208, 0.18)');
      ctx.fillStyle = upper;
      ctx.beginPath();
      ctx.moveTo(2, -7);
      ctx.bezierCurveTo(13 * spread, -31, 35 * spread, -30, 30 * spread, -7);
      ctx.bezierCurveTo(27 * spread, 4, 12, 4, 2, -2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal ? pal.wingStroke : 'rgba(255, 249, 228, 0.42)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      // Lower wing.
      const lower = ctx.createLinearGradient(2, 2, 24, 24);
      lower.addColorStop(0, pal ? pal.lower[0] : 'rgba(255, 243, 201, 0.72)');
      lower.addColorStop(1, pal ? pal.lower[1] : 'rgba(255, 207, 107, 0.12)');
      ctx.fillStyle = lower;
      ctx.beginPath();
      ctx.moveTo(2, 2);
      ctx.bezierCurveTo(22 * spread, 10, 24 * spread, 27, 9, 24);
      ctx.bezierCurveTo(3, 22, 1, 10, 2, 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 249, 228, 0.3)';
      ctx.stroke();
      // Iridescent wing material: fine veins plus a moving specular
      // band, the 2D equivalent of a low-roughness PBR surface. The
      // band follows the flap phase so the sheen feels attached to
      // the wing instead of painted on the screen.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.20)';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(3, -5);
      ctx.quadraticCurveTo(17 * spread, -17, 29 * spread, -9);
      ctx.moveTo(3, -2);
      ctx.quadraticCurveTo(15 * spread, -6, 26 * spread, -2);
      ctx.moveTo(3, 4);
      ctx.quadraticCurveTo(13 * spread, 11, 19 * spread, 21);
      ctx.stroke();
      const sheenX = 8 + (0.5 + 0.5 * flap) * 17 * spread;
      const wingSheen = ctx.createLinearGradient(sheenX - 7, -24, sheenX + 7, 18);
      wingSheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
      wingSheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.16)');
      wingSheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = wingSheen;
      ctx.beginPath();
      ctx.ellipse(sheenX, -4, 5.5, 22, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Body, head, antennae.
    const body = ctx.createLinearGradient(0, -14, 0, 18);
    body.addColorStop(0, pal ? pal.body[0] : '#fff8e4');
    body.addColorStop(0.55, pal ? pal.body[1] : '#ffe4a3');
    body.addColorStop(1, pal ? pal.body[2] : '#c98d45');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 3, 5.2, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal ? pal.head : '#fff3c9';
    ctx.beginPath();
    ctx.arc(0, -12, 5.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal ? pal.antenna : 'rgba(255, 243, 201, 0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-2.5, -16);
    ctx.quadraticCurveTo(-12, -29, -17, -27);
    ctx.moveTo(2.5, -16);
    ctx.quadraticCurveTo(12, -29, 17, -27);
    ctx.stroke();
    ctx.fillStyle = '#3a2b1e';
    ctx.beginPath();
    ctx.arc(-2, -12.5, 1.15, 0, Math.PI * 2);
    ctx.arc(2, -12.5, 1.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ANDROID BUILD ONLY (v1.6.0) — the Void Scorpion, drawn with the user's
  // own SVG in a circle like the boss portrait; the vector ring stands in
  // until the image loads.
  function drawScorpion(hazard, time) {
    ctx.save();
    // ANDROID BUILD ONLY (v1.6.2) — the scorpion only bobbed 2px and read
    // as stiff. It now bobs 5px, leans into its walk, and stretches
    // (squash & stretch) while lunging.
    const lunging = hazard.mode === 'lunge';
    ctx.translate(hazard.x, hazard.y + Math.sin(time * 2 + hazard.phase) * 10);
    ctx.rotate(Math.sin(time * 2 + hazard.phase) * 0.15);
    if (lunging) ctx.scale(1.3, 0.7);
    const img = portraits.enemyScorpion;
    if (portraitReady(img)) {
      drawPortrait(img, 0, 0, 64, 'rgba(192, 132, 252, 0.30)', 'rgba(216, 180, 254, 0.95)');
    } else {
      // ANDROID BUILD ONLY (v1.6.0) — while the SVG is still loading, draw
      // a simple vector scorpion so the hazard never reads as an empty
      // disc (caught on a cold-cache load in the browser re-check).
      ctx.fillStyle = 'rgba(23, 16, 41, 0.95)';
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.8)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(192, 132, 252, 0.9)';
      ctx.beginPath();
      ctx.ellipse(0, 5, 9, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -3, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(-2, -4, 1.4, 0, Math.PI * 2);
      ctx.arc(2, -4, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const tailWag = Math.sin(time * 5 + hazard.phase) * 4;
      ctx.moveTo(6, 2);
      ctx.quadraticCurveTo(14, -8, 10 + tailWag, -16);
      ctx.stroke();
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.arc(10 + tailWag, -17, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.9)';
      ctx.beginPath();
      const wiggle = Math.sin(time * 6 + hazard.phase) * 3;
      ctx.moveTo(-8, 4);
      ctx.lineTo(-15, -2 + wiggle);
      ctx.moveTo(8, 4);
      ctx.lineTo(15, -2 - wiggle);
      ctx.stroke();
    }
    // ANDROID BUILD ONLY (v1.6.2) — round 4: dark band hugging the ring's
    // outer edge, drawn AFTER the portrait so nothing covers it.
    const scorShadow = ctx.createRadialGradient(0, 6, 0, 0, 6, 48);
    scorShadow.addColorStop(0, 'rgba(0, 0, 0, 0)');
    scorShadow.addColorStop(0.66, 'rgba(0, 0, 0, 0)');
    scorShadow.addColorStop(0.75, 'rgba(0, 0, 0, 0.5)');
    scorShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = scorShadow;
    ctx.beginPath();
    ctx.arc(0, 6, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawParticles(state) {    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const particle of state.particles) {
      const alpha = clamp(particle.life / Math.max(0.001, particle.maxLife), 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.color;
      if (particle.shape === 'petal') {
        ctx.save();
        ctx.translate(particle.x, particle.y);
        ctx.rotate(particle.angle);
        ctx.beginPath();
        ctx.ellipse(0, 0, particle.size * 1.7, particle.size * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (particle.shape === 'streak') {
        // Motion-blurred spark: a tapered velocity streak, brighter at
        // the head and transparent at the tail.
        const tailX = particle.x - particle.vx * 0.055;
        const tailY = particle.y - particle.vy * 0.055;
        const streak = ctx.createLinearGradient(tailX, tailY, particle.x, particle.y);
        streak.addColorStop(0, 'rgba(255, 255, 255, 0)');
        streak.addColorStop(1, particle.color);
        ctx.strokeStyle = streak;
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(0.7, particle.size * 0.72);
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(particle.x, particle.y);
        ctx.stroke();
      } else {
        // Cached additive glow sprite: the GPU-particle look (soft
        // falloff, bright core) at drawImage cost. The particle's own
        // colour still tints the small core on top.
        const diameter = Math.max(4, particle.size * (3.2 + alpha * 2.2));
        ctx.globalAlpha = alpha * 0.78;
        ctx.drawImage(glowSprite, particle.x - diameter / 2, particle.y - diameter / 2, diameter, diameter);
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, Math.max(0.5, particle.size * alpha * 0.72), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Floating score numbers: small, warm and rising, so a collected mote reads as a reward.
  function drawPops(state) {
    if (!state.pops || state.pops.length === 0) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    for (const pop of state.pops) {
      const t = clamp(pop.age / pop.life, 0, 1);
      const alpha = t < 0.7 ? 1 : Math.max(0, (1 - t) / 0.3);
      const rise = 26 * (1 - (1 - t) ** 2);
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${pop.big ? 22 : 16}px ${MONO_FONT}`;
      ctx.fillStyle = pop.big ? 'rgba(255, 248, 224, 0.98)' : 'rgba(255, 213, 79, 0.95)';
      ctx.shadowColor = 'rgba(255, 207, 107, 0.7)';
      ctx.shadowBlur = pop.big ? 14 : 8;
      ctx.fillText(pop.text, pop.x, pop.y - rise);
    }
    ctx.restore();
  }

  function drawFlare(state) {
    const flare = state.flare;
    if (flare === null) return;
    const t = clamp(flare.age / 0.42, 0, 1);
    const radius = 30 + (FLARE_RADIUS - 30) * (1 - (1 - t) ** 2);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (1 - t) * 0.9;
    const ring = ctx.createRadialGradient(flare.x, flare.y, radius * 0.72, flare.x, flare.y, radius);
    ring.addColorStop(0, 'rgba(143, 240, 208, 0)');
    ring.addColorStop(0.72, 'rgba(143, 240, 208, 0.22)');
    ring.addColorStop(0.9, 'rgba(216, 255, 243, 0.65)');
    ring.addColorStop(1, 'rgba(143, 240, 208, 0)');
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(flare.x, flare.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(216, 255, 243, ${(1 - t) * 0.8})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(flare.x, flare.y, radius * 0.92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const FLARE_RADIUS = 255;

  // ANDROID BUILD ONLY (v1.4.0) — Lulu's shield: pulsing blue bubble
  // around the moth while it holds, expanding ring when it shatters.
  function drawShield(state, time) {
    const player = state.player;
    const pulse = 0.75 + 0.25 * Math.sin(time * 5);
    const radius = SHIELD.radius * (1 + 0.03 * Math.sin(time * 5));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(player.x, player.y, radius * 0.4, player.x, player.y, radius * 1.35);
    glow.addColorStop(0, 'rgba(142, 203, 255, 0)');
    glow.addColorStop(0.7, `rgba(142, 203, 255, ${(0.10 * pulse).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(142, 203, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(player.x, player.y, radius * 1.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(142, 203, 255, ${(0.10 * pulse).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(player.x, player.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(216, 239, 255, ${(0.85 * pulse).toFixed(3)})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(player.x, player.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawShieldPop(state) {
    const t = 1 - state.shieldPop / SHIELD.popLife;
    const radius = SHIELD.radius + t * 55;
    ctx.save();
    ctx.strokeStyle = `rgba(142, 203, 255, ${((1 - t) * 0.9).toFixed(3)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(state.player.x, state.player.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawField(state, time, hideMoth = false, sparse = false) {
    if (state.boss) {
      // ANDROID BUILD ONLY (v1.6.0) — boss nights fight in the obsidian nest.
      if (portraitReady(portraits.bgBossObsidian)) ctx.drawImage(portraits.bgBossObsidian, 0, 0);
      else ctx.drawImage(base, 0, 0);
    } else {
      // ANDROID BUILD ONLY (v1.6.0) — parallax: the sky and the crystal
      // forest drift with the moth; the procedural meadow stays in front.
      const drift = state.player.x - FIELD.width / 2;
      if (portraitReady(portraits.bgParallax1)) {
        ctx.drawImage(portraits.bgParallax1, -30 + drift * 0.03, -17, 1340, 754);
      }
      if (portraitReady(portraits.bgParallax2)) {
        ctx.drawImage(portraits.bgParallax2, -60 + drift * 0.08, -34, 1400, 788);
      }
      ctx.drawImage(base, 0, 0);
    }
    drawAtmosphere(state, time);
    drawVolumetricClouds(state, time);
    drawAmbientParticles(state, time);
    drawFireflies(state, time);
    drawLanterns(state, time, sparse);
    drawDew(state, time);
    drawMotes(state, time);
    for (const hazard of state.hazards) {
      if (hazard.kind === 'shade') drawShade(hazard, time);
      else if (hazard.kind === 'scorpion') drawScorpion(hazard, time);
      else drawDart(hazard, time);
    }
    if (state.boss) drawBoss(state.boss, state, time);
    drawBeam(state);
    drawFlare(state);
    if (!hideMoth) {
      // Motion blur: three fading afterimages along the velocity
      // vector, only once the moth is genuinely fast. This is a
      // render-only trail — position, collision and speed are
      // untouched, and slow flight stays perfectly crisp.
      const speed = Math.hypot(state.player.vx ?? 0, state.player.vy ?? 0);
      if (speed > 170) {
        const strength = clamp((speed - 170) / 260, 0, 1);
        for (let ghost = 3; ghost >= 1; ghost -= 1) {
          const lag = ghost * 0.018;
          drawMoth({
            ...state.player,
            x: state.player.x - state.player.vx * lag,
            y: state.player.y - state.player.vy * lag,
            flap: state.player.flap - ghost * 0.55,
            invuln: 0,
          }, time, { scale: 1.1, alpha: (0.16 - ghost * 0.035) * strength, noFlicker: true });
        }
      }
      drawMoth(state.player, time, { scale: 1.1 });
    }
    if (!hideMoth) {
      if (state.lumi && state.lumiPos) drawCompanion(state.lumiPos, time);
      if (state.lulu && state.luluPos) drawCompanion(state.luluPos, time);
      if (state.koko && state.kokoPos) drawCompanion(state.kokoPos, time);
      if (state.zephyr && state.zephyrPos) drawCompanion(state.zephyrPos, time);
    }
    if (!hideMoth && state.shield) drawShield(state, time);
    if (!hideMoth && state.shieldPop > 0) drawShieldPop(state);
    drawParticles(state);
    drawVolumetricClouds(state, time, true);
    const vignette = ctx.createRadialGradient(W / 2, H / 2, 240, W / 2, H / 2, 760);
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(0.72, 'rgba(0, 0, 0, 0.18)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, W, H);
    drawPops(state);
  }

  function drawWingIcon(x, y, filled) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(0.44, 0.44);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.fillStyle = filled ? 'rgba(255, 207, 107, 0.92)' : 'rgba(169, 183, 201, 0.16)';
      ctx.beginPath();
      ctx.moveTo(2, -6);
      ctx.bezierCurveTo(15, -34, 38, -30, 31, -7);
      ctx.bezierCurveTo(27, 6, 12, 5, 2, -1);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = filled ? '#fff3c9' : 'rgba(169, 183, 201, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.6, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawLanternLifeIcon(x, y, filled) {
    ctx.save();
    ctx.translate(x, y);
    // The little lantern reads as a life: amber and lit while it holds, dim red once lost.
    if (filled) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 16);
      glow.addColorStop(0, 'rgba(255, 226, 158, 0.6)');
      glow.addColorStop(1, 'rgba(255, 207, 107, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = filled ? 'rgba(255, 236, 196, 0.9)' : 'rgba(198, 40, 40, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(0, -10);
    ctx.stroke();
    ctx.fillStyle = filled ? '#33241a' : 'rgba(28, 24, 32, 0.85)';
    ctx.beginPath();
    ctx.moveTo(-8, -10);
    ctx.lineTo(0, -14);
    ctx.lineTo(8, -10);
    ctx.lineTo(0, -6);
    ctx.closePath();
    ctx.fill();
    const glass = ctx.createLinearGradient(0, -8, 0, 9);
    if (filled) {
      glass.addColorStop(0, '#fff6d6');
      glass.addColorStop(0.5, '#ffd873');
      glass.addColorStop(1, '#e59a3c');
    } else {
      glass.addColorStop(0, 'rgba(198, 40, 40, 0.34)');
      glass.addColorStop(1, 'rgba(120, 24, 28, 0.28)');
    }
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(-6.5, -6);
    ctx.lineTo(6.5, -6);
    ctx.lineTo(5, 10);
    ctx.lineTo(-5, 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = filled ? 'rgba(255, 244, 214, 0.85)' : 'rgba(198, 40, 40, 0.5)';
    ctx.stroke();
    ctx.fillStyle = filled ? 'rgba(255, 255, 255, 0.95)' : 'rgba(198, 40, 40, 0.4)';
    ctx.beginPath();
    ctx.arc(0, 1, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ANDROID BUILD ONLY (v1.4.0) — small shield icon for the HUD.
  function drawShieldIcon(x, y, filled) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(9, -7);
    ctx.lineTo(9, 1);
    ctx.quadraticCurveTo(9, 8, 0, 12);
    ctx.quadraticCurveTo(-9, 8, -9, 1);
    ctx.lineTo(-9, -7);
    ctx.closePath();
    ctx.fillStyle = filled ? 'rgba(142, 203, 255, 0.95)' : 'rgba(142, 203, 255, 0.18)';
    ctx.fill();
    if (filled) {
      ctx.strokeStyle = 'rgba(216, 239, 255, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSparkIcon(x, y, filled) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = filled ? 'rgba(143, 240, 208, 0.95)' : 'rgba(169, 183, 201, 0.16)';
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(6, 0);
    ctx.lineTo(0, 10);
    ctx.lineTo(-6, 0);
    ctx.closePath();
    ctx.fill();
    if (filled) {
      ctx.strokeStyle = 'rgba(216, 255, 243, 0.8)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHud(state, time) {
    ctx.save();
    roundedRect(ctx, 22, 16, W - 44, 74, 14);
    const panel = ctx.createLinearGradient(0, 16, 0, 90);
    panel.addColorStop(0, 'rgba(7, 14, 27, 0.4)');
    panel.addColorStop(1, 'rgba(7, 14, 27, 0.2)');
    ctx.fillStyle = panel;
    ctx.fill();
    ctx.strokeStyle = 'rgba(74, 20, 140, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    label(ctx, 'SCORE', 44, 38, { font: `600 12px ${MONO_FONT}`, color: C.textDim, spacing: 3 });
    label(ctx, state.score.toLocaleString('en-US'), 44, 70, { font: `700 24px ${MONO_FONT}`, color: C.amber, glow: 10, glowColor: 'rgba(255, 213, 79, 0.45)' });
    // Combo lives at the bottom centre, fading in while the chain holds and out when it breaks.
    if (state.combo > 1) {
      const fade = clamp(state.comboTimer / 0.5, 0, 1);
      const pulse = 0.86 + 0.14 * Math.sin(time * 9);
      const cx = W / 2;
      const cy = H - 78;
      ctx.save();
      ctx.globalAlpha = fade;
      roundedRect(ctx, cx - 92, cy - 31, 184, 46, 23);
      ctx.fillStyle = 'rgba(7, 14, 27, 0.55)';
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 213, 79, ${(0.3 + 0.3 * pulse).toFixed(3)})`;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      label(ctx, `COMBO ×${state.combo}`, cx, cy + 2, {
        font: `700 21px ${MONO_FONT}`, color: C.amber, align: 'center', spacing: 2, glow: 12, glowColor: 'rgba(255, 213, 79, 0.55)',
      });
      ctx.restore();
    }

    // ANDROID BUILD ONLY (v1.6.0) — the top-centre HUD sits on the
    // parallax moon (layer 1, cx 640 cy 220 r 135): pale yellow on pale
    // yellow, the lantern count unreadable. A dark pill behind the whole
    // cluster keeps it legible over any background.
    ctx.save();
    roundedRect(ctx, W / 2 - 150, 26, 300, 72, 16);
    ctx.fillStyle = 'rgba(7, 14, 27, 0.55)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 213, 79, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
    const bossNight = state.night % BOSS.every === 0;
    // ANDROID BUILD ONLY (v1.6.0) — past the original 3-night goal the
    // counter reads "NIGHT 5 / 3", which looks broken in endless mode.
    const nightLabel = bossNight ? `NIGHT ${state.night} — BOSS`
      : state.night <= RUN.nightsToWin ? `NIGHT ${state.night} / ${RUN.nightsToWin}` : `NIGHT ${state.night}`;
    label(ctx, nightLabel, W / 2, 40, { font: `700 15px ${MONO_FONT}`, color: bossNight ? C.coral : C.mint, align: 'center', spacing: 3 });
    for (let index = 0; index < LANTERN.count; index += 1) {
      const x = W / 2 - (LANTERN.count - 1) * 24 + index * 48;
      const lit = state.lanterns[index]?.lit ?? false;
      const progress = index === state.litCount && !lit ? state.progress / LANTERN.motesEach : 0;
      ctx.save();
      ctx.translate(x, 66);
      ctx.strokeStyle = lit ? 'rgba(255, 213, 79, 0.95)' : 'rgba(255, 213, 79, 0.28)';
      ctx.fillStyle = lit ? 'rgba(255, 213, 79, 0.9)' : 'rgba(255, 213, 79, 0.08)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-8, -7);
      ctx.lineTo(8, -7);
      ctx.lineTo(6, 9);
      ctx.lineTo(-6, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 9);
      ctx.lineTo(0, 14);
      ctx.stroke();
      if (lit) {
        ctx.shadowColor = C.amber;
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, 1, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (progress > 0) {
        ctx.strokeStyle = C.amber;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 1, 12, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    label(ctx, `${state.litCount} / ${LANTERN.count} LIT`, W / 2, 87, { font: `600 10px ${MONO_FONT}`, color: C.textDim, align: 'center', spacing: 2 });

    const maxLives = state.maxLives ?? RUN.lives;
    for (let index = 0; index < maxLives; index += 1) {
      drawLanternLifeIcon(W - 196 - (maxLives - RUN.lives) * 34 + index * 34, 50, index < state.lives);
    }
    label(ctx, 'LIVES', W - 196, 84, { font: `600 10px ${MONO_FONT}`, color: C.textDim, spacing: 2 });
    // ANDROID BUILD ONLY (v1.4.0) — Lulu's shield status.
    // ANDROID BUILD ONLY (v1.9.2) — the cluster also shows when the
    // player IS Lulu: before this, an Endless run as Lulu showed no
    // countdown and no AKTIF at all (state.lulu only turns true when
    // she JOINS in Quest mode), so the skill looked dead.
    if (state.lulu || state.character === 'lulu') {
      drawShieldIcon(292, 50, state.shield);
      label(ctx, 'SHIELD', 312, 42, { font: `600 10px ${MONO_FONT}`, color: C.textDim, spacing: 2 });
      label(ctx, state.shield ? 'AKTIF' : `${Math.ceil(state.shieldTimer)}s`, 312, 70, { font: `700 20px ${MONO_FONT}`, color: state.shield ? C.lulu : C.textDim });
    }
    for (let index = 0; index < RUN.maxSparks; index += 1) {
      drawSparkIcon(W - 84 + index * 24, 50, index < state.sparks);
    }
    label(ctx, 'FLARE', W - 90, 84, { font: `600 10px ${MONO_FONT}`, color: C.textDim, spacing: 2 });

    // ANDROID BUILD ONLY (v1.9.1) — JEDA / ULANG / MENU, right under the
    // top bar below the LIVES / FLARE cluster. Small dark pills with a
    // gold edge, like the KEMBALI button; the game field shows through
    // below them, so they sit over the meadow, not over the HUD bar.
    for (const [text, rect] of [['MENU', HUD_BUTTONS.menu], ['ULANG', HUD_BUTTONS.restart], ['JEDA', HUD_BUTTONS.pause]]) {
      ctx.save();
      roundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 17);
      ctx.fillStyle = 'rgba(5, 8, 14, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 207, 107, 0.5)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
      label(ctx, text, rect.x + rect.w / 2, rect.y + rect.h / 2 + 5, { font: `700 13px ${MONO_FONT}`, color: C.cream, align: 'center', spacing: 1 });
    }

    label(ctx, 'LEFT THUMB: JOYSTICK TO FLY   ·   TAP TO FLARE', W / 2, H - 14, {
      font: `500 12px ${MONO_FONT}`,
      color: 'rgba(169, 183, 201, 0.6)',
      align: 'center',
      spacing: 1,
    });
    ctx.restore();
  }

  function overlay(alpha = 0.62) {
    const shade = ctx.createRadialGradient(W / 2, 320, 90, W / 2, 360, 760);
    shade.addColorStop(0, `rgba(4, 7, 16, ${alpha * 0.62})`);
    shade.addColorStop(1, `rgba(2, 4, 10, ${alpha})`);
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);
  }

  function drawTitle(state, best, time, demo = false) {
    overlay(0.48);
    // ANDROID BUILD ONLY (v1.4.3) — the user's GLOWMOTH LEGENDS artwork as
    // the title background (entry screen only; the app icon logo is
    // unchanged). When it is loaded, the big title text and the Luma
    // portrait are skipped — both are already in the artwork.
    const titleArt = portraitReady(portraits.titleLegends);
    if (titleArt) {
      ctx.drawImage(portraits.titleLegends, 0, 0, W, H);
      const shade = ctx.createLinearGradient(0, 500, 0, H);
      shade.addColorStop(0, 'rgba(5, 8, 14, 0)');
      shade.addColorStop(1, 'rgba(5, 8, 14, 0.75)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 500, W, H - 500);
    }
    // Two lit lanterns frame the title; the world's decorative moth hovers below it.
    if (!titleArt) {
    const titleY = 178;
    ctx.save();
    const grad = ctx.createLinearGradient(0, titleY - 90, 0, titleY + 20);
    grad.addColorStop(0, '#fff9e4');
    grad.addColorStop(0.55, '#ffe1a0');
    grad.addColorStop(1, '#f0a94f');
    ctx.font = `700 104px ${TITLE_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    try { ctx.letterSpacing = '13px'; } catch { /* no letter spacing */ }
    ctx.shadowColor = 'rgba(255, 207, 107, 0.35)';
    ctx.shadowBlur = 38;
    ctx.fillStyle = grad;
    ctx.fillText(STRINGS.title, W / 2, titleY);
    ctx.shadowBlur = 0;
    ctx.restore();

    label(ctx, STRINGS.subtitle, W / 2, 226, { font: `600 18px ${MONO_FONT}`, color: C.mint, align: 'center', spacing: 12 });
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 207, 107, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 170, 252);
    ctx.lineTo(W / 2 - 18, 252);
    ctx.moveTo(W / 2 + 18, 252);
    ctx.lineTo(W / 2 + 170, 252);
    ctx.stroke();
    ctx.fillStyle = C.amber;
    ctx.beginPath();
    ctx.moveTo(W / 2, 246);
    ctx.lineTo(W / 2 + 6, 252);
    ctx.lineTo(W / 2, 258);
    ctx.lineTo(W / 2 - 6, 252);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    label(ctx, STRINGS.tagline, W / 2, 300, { font: `italic 500 24px ${TITLE_FONT}`, color: 'rgba(247, 241, 220, 0.9)', align: 'center' });

    if (state !== null) {
      if (portraitReady(portraits.luma)) {
        drawPortrait(portraits.luma, W / 2, 405, 180, 'rgba(255, 213, 79, 0.30)');
      } else {
        drawMoth({ ...state.player, x: W / 2, y: 418, face: -Math.PI / 2, invuln: 0, flap: time * 10 }, time, { scale: 1.55, noFlicker: true });
      }
    }
    }

    const buttonY = 528;
    const glow = 0.55 + 0.45 * Math.sin(time * 2.6);
    roundedRect(ctx, W / 2 - 224, buttonY - 30, 448, 58, 29);
    ctx.fillStyle = `rgba(255, 207, 107, ${0.08 + 0.05 * glow})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 207, 107, ${0.45 + 0.3 * glow})`;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    label(ctx, demo ? 'AUTOPILOT DEMO — THE MOTH FLIES ITSELF' : STRINGS.begin, W / 2, buttonY + 7, { font: `700 17px ${MONO_FONT}`, color: C.cream, align: 'center', spacing: 2, glow: 10, glowColor: 'rgba(255, 207, 107, 0.5)' });

    label(ctx, STRINGS.goal, W / 2, 604, { font: `500 17px ${BODY_FONT}`, color: 'rgba(247, 241, 220, 0.78)', align: 'center' });
    label(ctx, demo ? 'RECORDED LIVE FROM THE GAME · AUTOPILOT ON' : STRINGS.controls, W / 2, 662, { font: `500 12px ${MONO_FONT}`, color: 'rgba(169, 183, 201, 0.72)', align: 'center', spacing: 0.5 });
    label(ctx, best > 0 ? `BEST  ${best.toLocaleString('en-US')}` : 'AN ORIGINAL ARCADE GAME', 36, H - 26, { font: `600 12px ${MONO_FONT}`, color: 'rgba(255, 207, 107, 0.75)', spacing: 2 });
    label(ctx, 'THREE NIGHTS · THREE LIVES · FOUR LANTERNS', W - 36, H - 26, { font: `600 12px ${MONO_FONT}`, color: 'rgba(169, 183, 201, 0.6)', align: 'right', spacing: 2 });

    // ANDROID BUILD ONLY (v1.5.0) — the Skill screen opens from here
    // (tap the button, or press K). A tap anywhere else starts the run.
    ctx.save();
    roundedRect(ctx, SKILL_BUTTON.x, SKILL_BUTTON.y, SKILL_BUTTON.w, SKILL_BUTTON.h, 20);
    ctx.fillStyle = 'rgba(5, 8, 14, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 207, 107, 0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    const skillCy = SKILL_BUTTON.y + SKILL_BUTTON.h / 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(SKILL_BUTTON.x + 10, skillCy);
    ctx.lineTo(SKILL_BUTTON.x + 18, skillCy - 8);
    ctx.lineTo(SKILL_BUTTON.x + 26, skillCy);
    ctx.lineTo(SKILL_BUTTON.x + 18, skillCy + 8);
    ctx.closePath();
    ctx.fillStyle = C.amber;
    ctx.fill();
    ctx.restore();
    label(ctx, 'SKILL', SKILL_BUTTON.x + 80, skillCy + 5, { font: `700 16px ${MONO_FONT}`, color: C.cream, align: 'center' });

    // ANDROID BUILD ONLY (v1.6.0) — the SKIN button, same style, left of SKILL.
    ctx.save();
    roundedRect(ctx, SKIN_BUTTON.x, SKIN_BUTTON.y, SKIN_BUTTON.w, SKIN_BUTTON.h, 20);
    ctx.fillStyle = 'rgba(5, 8, 14, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 207, 107, 0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    const skinCy = SKIN_BUTTON.y + SKIN_BUTTON.h / 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(SKIN_BUTTON.x + 10, skinCy);
    ctx.lineTo(SKIN_BUTTON.x + 18, skinCy - 8);
    ctx.lineTo(SKIN_BUTTON.x + 26, skinCy);
    ctx.lineTo(SKIN_BUTTON.x + 18, skinCy + 8);
    ctx.closePath();
    ctx.fillStyle = C.amber;
    ctx.fill();
    ctx.restore();
    label(ctx, 'SKIN', SKIN_BUTTON.x + 80, skinCy + 5, { font: `700 16px ${MONO_FONT}`, color: C.cream, align: 'center' });
  }

  // ANDROID BUILD ONLY (v1.5.0) — the Skill & Badge guide. Display only:
  // the skills are buffs, nothing here is clicked except KEMBALI. Each icon
  // is the user's own SVG; until it loads, a coloured ring + letter stands
  // in. Badges unlock when their night is cleared (night 3 Lumi, night 6
  // Lulu, night 10 Dark Pekat, night 20 Ratu Laba-laba) and stay earned in
  // localStorage.
  function drawSkills(state, badges, time) {
    overlay(0.58);
    ctx.save();
    roundedRect(ctx, 40, 28, 1200, 668, 18);
    ctx.fillStyle = C.panel;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 207, 107, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    label(ctx, 'SKILL & BADGE', W / 2, 62, { font: `700 42px ${TITLE_FONT}`, color: C.amber, align: 'center', spacing: 4, glow: 22, glowColor: 'rgba(255, 207, 107, 0.5)' });
    label(ctx, 'Kekuatan cahaya Luma, Lumi, Lulu, Koko & Zephyr', W / 2, 100, { font: `italic 500 19px ${TITLE_FONT}`, color: 'rgba(247, 241, 220, 0.92)', align: 'center' });

    // ANDROID BUILD ONLY (v1.6.0) — six skills now, in two columns of three.
    const colX = [70, 660];
    SKILL_GUIDE.forEach((skill, index) => {
      const col = index % 2;
      const row = Math.floor(index / 2);
      const y = 132 + row * 92;
      const cy = y + 32;
      const iconCx = colX[col] + 48;
      const textX = colX[col] + 96;
      const img = portraits[skill.portrait];
      if (portraitReady(img)) {
        drawPortrait(img, iconCx, cy, 64, hexA(skill.color, 0.30), hexA(skill.color, 0.95));
      } else {
        ctx.save();
        ctx.beginPath();
        ctx.arc(iconCx, cy, 32, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(12, 18, 28, 1)';
        ctx.fill();
        ctx.strokeStyle = skill.color;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
        label(ctx, skill.letter, iconCx, cy + 1, { font: `700 30px ${BODY_FONT}`, color: skill.color, align: 'center', baseline: 'middle' });
      }
      label(ctx, skill.name, textX, y + 12, { font: `700 19px ${MONO_FONT}`, color: C.cream, align: 'left' });
      ctx.save();
      ctx.font = `700 19px ${MONO_FONT}`;
      const nameWidth = ctx.measureText(skill.name).width;
      ctx.restore();
      label(ctx, `—  ${skill.tag}`, textX + nameWidth + 14, y + 12, { font: `700 12px ${MONO_FONT}`, color: skill.color, align: 'left' });
      const descLines = wrapLines(skill.desc, 440, `500 15px ${BODY_FONT}`);
      let lineY = y + 40;
      for (const line of descLines) {
        label(ctx, line, textX, lineY, { font: `500 15px ${BODY_FONT}`, color: 'rgba(220, 228, 238, 0.95)', align: 'left' });
        lineY += 20;
      }
    });

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 207, 107, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(120, 440);
    ctx.lineTo(W - 120, 440);
    ctx.stroke();
    ctx.restore();
    label(ctx, 'BADGE  —  DIDAPAT SAAT MENAMATKAN MALAM', W / 2, 462, { font: `700 12px ${MONO_FONT}`, color: C.textDim, align: 'center', spacing: 2 });

    BADGE_GUIDE.forEach((badge, index) => {
      const cx = 340 + index * 200;
      const cy = 520;
      const earned = badges[badge.id] === true;
      const img = portraits[badge.portrait];
      if (earned && portraitReady(img)) {
        drawPortrait(img, cx, cy, 72, hexA(badge.color, 0.30), hexA(badge.color, 0.95));
      } else if (earned) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, 36, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(12, 18, 28, 1)';
        ctx.fill();
        ctx.strokeStyle = badge.color;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
        label(ctx, String(badge.night), cx, cy + 1, { font: `700 26px ${BODY_FONT}`, color: badge.color, align: 'center', baseline: 'middle' });
      } else {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, 36, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(40, 48, 64, 1)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(90, 100, 120, 1)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
        label(ctx, String(badge.night), cx, cy + 1, { font: `700 26px ${BODY_FONT}`, color: 'rgba(120, 130, 150, 1)', align: 'center', baseline: 'middle' });
      }
      label(ctx, badge.name, cx, 572, { font: `700 13px ${MONO_FONT}`, color: earned ? C.cream : C.textDim, align: 'center', spacing: 1 });
      label(ctx, earned ? 'DIDAPAT' : 'TERKUNCI', cx, 590, { font: `700 11px ${MONO_FONT}`, color: earned ? C.mint : C.textDim, align: 'center', spacing: 1 });
    });

    ctx.save();
    roundedRect(ctx, BACK_BUTTON.x, BACK_BUTTON.y, BACK_BUTTON.w, BACK_BUTTON.h, 19);
    ctx.fillStyle = 'rgba(5, 8, 14, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 207, 107, 0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
    const backCx = BACK_BUTTON.x + BACK_BUTTON.w / 2;
    const backCy = BACK_BUTTON.y + BACK_BUTTON.h / 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(backCx - 38, backCy);
    ctx.lineTo(backCx - 28, backCy - 7);
    ctx.lineTo(backCx - 28, backCy + 7);
    ctx.closePath();
    ctx.fillStyle = C.cream;
    ctx.fill();
    ctx.restore();
    label(ctx, 'KEMBALI', backCx + 10, backCy + 5, { font: `700 14px ${MONO_FONT}`, color: C.cream, align: 'center' });
    void state;
    void time;
  }

  // ANDROID BUILD ONLY (v1.7.0) — the how-to-play tutorial, shown once
  // before the first run and replayable from the title. Display only:
  // Enter, Esc or a tap on the button returns (to night 1 on a first run,
  // to the title otherwise).
  // ANDROID BUILD ONLY (v1.6.0) — pick the moth's skin. Tap a card to
  // choose it (saved at once); KEMBALI returns to the title. The in-flight
  // moth is drawn procedurally — the skin only swaps its colours.
  function drawSkinScreen(state, skin, time) {
    overlay(0.58);
    ctx.save();
    roundedRect(ctx, 40, 28, 1200, 668, 18);
    ctx.fillStyle = C.panel;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 207, 107, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    label(ctx, 'PILIH SKIN', W / 2, 62, { font: `700 42px ${TITLE_FONT}`, color: C.amber, align: 'center', spacing: 4, glow: 22, glowColor: 'rgba(255, 207, 107, 0.5)' });
    label(ctx, 'Warna sayap Luma di dalam game', W / 2, 100, { font: `italic 500 19px ${TITLE_FONT}`, color: 'rgba(247, 241, 220, 0.92)', align: 'center' });
    for (const option of SKINS) {
      const card = SKIN_CARDS.find((entry) => entry.id === option.id);
      const cx = card.x + card.w / 2;
      const selected = skin === option.id;
      ctx.save();
      roundedRect(ctx, card.x, card.y, card.w, card.h, 18);
      ctx.fillStyle = selected ? 'rgba(255, 207, 107, 0.14)' : 'rgba(5, 8, 14, 0.5)';
      ctx.fill();
      ctx.strokeStyle = selected ? 'rgba(255, 207, 107, 0.95)' : 'rgba(169, 183, 201, 0.35)';
      ctx.lineWidth = selected ? 2.5 : 1.4;
      ctx.stroke();
      ctx.restore();
      const img = portraits[option.portrait];
      if (portraitReady(img)) {
        drawPortrait(img, cx, 310, 200, hexA(option.color, 0.30), hexA(option.color, 0.95));
      } else {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, 310, 100, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(12, 18, 28, 1)';
        ctx.fill();
        ctx.strokeStyle = option.color;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
        label(ctx, option.name[0], cx, 311, { font: `700 64px ${BODY_FONT}`, color: option.color, align: 'center', baseline: 'middle' });
      }
      label(ctx, option.name, cx, 460, { font: `700 20px ${MONO_FONT}`, color: C.cream, align: 'center', spacing: 1 });
      label(ctx, option.tag, cx, 486, { font: `700 12px ${MONO_FONT}`, color: option.color, align: 'center', spacing: 1 });
      const descLines = wrapLines(option.desc, 300, `500 14px ${BODY_FONT}`);
      let lineY = 512;
      for (const line of descLines) {
        label(ctx, line, cx, lineY, { font: `500 14px ${BODY_FONT}`, color: 'rgba(220, 228, 238, 0.95)', align: 'center' });
        lineY += 19;
      }
      if (selected) {
        label(ctx, 'DIPILIH', cx, 556, { font: `700 14px ${MONO_FONT}`, color: C.amber, align: 'center', spacing: 2 });
      }
    }
    ctx.save();
    roundedRect(ctx, BACK_BUTTON.x, BACK_BUTTON.y, BACK_BUTTON.w, BACK_BUTTON.h, 19);
    ctx.fillStyle = 'rgba(5, 8, 14, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 207, 107, 0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
    const backCx = BACK_BUTTON.x + BACK_BUTTON.w / 2;
    const backCy = BACK_BUTTON.y + BACK_BUTTON.h / 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(backCx - 38, backCy);
    ctx.lineTo(backCx - 28, backCy - 7);
    ctx.lineTo(backCx - 28, backCy + 7);
    ctx.closePath();
    ctx.fillStyle = C.cream;
    ctx.fill();
    ctx.restore();
    label(ctx, 'KEMBALI', backCx + 10, backCy + 5, { font: `700 14px ${MONO_FONT}`, color: C.cream, align: 'center' });
    void state;
    void time;
  }

  // ANDROID BUILD ONLY (v1.9.0 round 2) — pick a mode first. A tap on
  // a card acts at once: QUEST starts the run as Luma (the story as it
  // is now); TANPA AKHIR goes to the character picker. Enter uses the
  // remembered mode; Esc returns to the title. The gold badge marks the
  // last mode played.
  function drawModeScreen(state, selection, time) {
    overlay(0.58);
    ctx.save();
    roundedRect(ctx, 40, 28, 1200, 668, 18);
    ctx.fillStyle = C.panel;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 207, 107, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    label(ctx, 'PILIH MODE', W / 2, 120, { font: `700 42px ${TITLE_FONT}`, color: C.amber, align: 'center', spacing: 4, glow: 22, glowColor: 'rgba(255, 207, 107, 0.5)' });
    label(ctx, 'Dua cara main — ikuti alur cerita, atau main sampai bosan', W / 2, 158, { font: `italic 500 19px ${TITLE_FONT}`, color: 'rgba(247, 241, 220, 0.92)', align: 'center' });

    for (const mode of MODES) {
      const card = MODE_CARDS.find((entry) => entry.id === mode.id);
      const cx = card.x + card.w / 2;
      const selected = selection.mode === mode.id;
      ctx.save();
      roundedRect(ctx, card.x, card.y, card.w, card.h, 18);
      ctx.fillStyle = selected ? 'rgba(255, 207, 107, 0.14)' : 'rgba(5, 8, 14, 0.5)';
      ctx.fill();
      ctx.strokeStyle = selected ? 'rgba(255, 207, 107, 0.95)' : 'rgba(169, 183, 201, 0.35)';
      ctx.lineWidth = selected ? 2.5 : 1.4;
      ctx.stroke();
      ctx.restore();
      label(ctx, mode.name, cx, card.y + 62, { font: `700 26px ${MONO_FONT}`, color: C.cream, align: 'center', spacing: 1 });
      label(ctx, mode.tag, cx, card.y + 90, { font: `700 12px ${MONO_FONT}`, color: mode.color, align: 'center', spacing: 1 });
      const descLines = wrapLines(mode.desc, 420, `500 15px ${BODY_FONT}`);
      let lineY = card.y + 128;
      for (const line of descLines) {
        label(ctx, line, cx, lineY, { font: `500 15px ${BODY_FONT}`, color: 'rgba(220, 228, 238, 0.95)', align: 'center' });
        lineY += 20;
      }
      label(ctx, mode.feat, cx, card.y + 188, { font: `700 12px ${MONO_FONT}`, color: C.textDim, align: 'center', spacing: 1 });
      if (selected) drawCheckBadge(card.x + card.w - 26, card.y + 26);
    }

    label(ctx, 'Ketuk QUEST untuk langsung main sebagai Luma  ·  ketuk TANPA AKHIR untuk pilih karakter', W / 2, 500, { font: `500 15px ${BODY_FONT}`, color: 'rgba(247, 241, 220, 0.85)', align: 'center' });
    const lastMode = MODES.find((m) => m.id === selection.mode) ?? MODES[0];
    const lastChar = CHARACTERS.find((c) => c.id === selection.character) ?? CHARACTERS[0];
    label(ctx, `Terakhir dimainkan: ${lastMode.name} · ${lastChar.name}`, W / 2, 540, { font: `700 13px ${MONO_FONT}`, color: C.textDim, align: 'center', spacing: 1 });

    ctx.save();
    roundedRect(ctx, BACK_BUTTON.x, BACK_BUTTON.y, BACK_BUTTON.w, BACK_BUTTON.h, 19);
    ctx.fillStyle = 'rgba(5, 8, 14, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 207, 107, 0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
    const backCx = BACK_BUTTON.x + BACK_BUTTON.w / 2;
    const backCy = BACK_BUTTON.y + BACK_BUTTON.h / 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(backCx - 38, backCy);
    ctx.lineTo(backCx - 28, backCy - 7);
    ctx.lineTo(backCx - 28, backCy + 7);
    ctx.closePath();
    ctx.fillStyle = C.cream;
    ctx.fill();
    ctx.restore();
    label(ctx, 'KEMBALI', backCx + 10, backCy + 5, { font: `700 14px ${MONO_FONT}`, color: C.cream, align: 'center' });
    void state;
    void time;
  }

  // ANDROID BUILD ONLY (v1.9.0 round 2) — the Endless character picker:
  // five moths, Flare for everyone, the passive is what differs. Tap a
  // card to choose it (saved at once); MULAI MAIN or Enter starts the
  // run, KEMBALI or Esc returns to the mode picker. The cards are tall
  // with big portraits (Ø150) and a skill-name row, so the name sits
  // clear of the portrait ring and the card bottom is not empty.
  function drawCharacterScreen(state, selection, time) {
    overlay(0.58);
    ctx.save();
    roundedRect(ctx, 40, 28, 1200, 668, 18);
    ctx.fillStyle = C.panel;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 207, 107, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    label(ctx, 'PILIH KARAKTER', W / 2, 62, { font: `700 42px ${TITLE_FONT}`, color: C.amber, align: 'center', spacing: 4, glow: 22, glowColor: 'rgba(255, 207, 107, 0.5)' });
    label(ctx, 'Flare tetap untuk semua — yang beda pasifnya', W / 2, 100, { font: `italic 500 19px ${TITLE_FONT}`, color: 'rgba(247, 241, 220, 0.92)', align: 'center' });

    for (const option of CHARACTERS) {
      const card = CHARACTER_CARDS.find((entry) => entry.id === option.id);
      const cx = card.x + card.w / 2;
      const selected = selection.character === option.id;
      ctx.save();
      roundedRect(ctx, card.x, card.y, card.w, card.h, 18);
      ctx.fillStyle = selected ? 'rgba(255, 207, 107, 0.14)' : 'rgba(5, 8, 14, 0.5)';
      ctx.fill();
      ctx.strokeStyle = selected ? 'rgba(255, 207, 107, 0.95)' : 'rgba(169, 183, 201, 0.35)';
      ctx.lineWidth = selected ? 2.5 : 1.4;
      ctx.stroke();
      ctx.restore();
      const img = portraits[option.portrait];
      if (portraitReady(img)) {
        drawPortrait(img, cx, 280, 150, hexA(option.color, 0.30), hexA(option.color, 0.95));
      } else {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, 280, 75, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(12, 18, 28, 1)';
        ctx.fill();
        ctx.strokeStyle = option.color;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
        label(ctx, option.name[0], cx, 281, { font: `700 56px ${BODY_FONT}`, color: option.color, align: 'center', baseline: 'middle' });
      }
      label(ctx, option.name, cx, 386, { font: `700 19px ${MONO_FONT}`, color: C.cream, align: 'center', spacing: 1 });
      label(ctx, option.tag, cx, 410, { font: `700 12px ${MONO_FONT}`, color: option.color, align: 'center', spacing: 1 });
      label(ctx, option.skill, cx, 440, { font: `700 14px ${MONO_FONT}`, color: option.color, align: 'center', spacing: 1 });
      const descLines = wrapLines(option.desc, 190, `500 13px ${BODY_FONT}`);
      let lineY = 466;
      for (const line of descLines) {
        label(ctx, line, cx, lineY, { font: `500 13px ${BODY_FONT}`, color: 'rgba(220, 228, 238, 0.95)', align: 'center' });
        lineY += 17;
      }
      // ANDROID BUILD ONLY (v1.9.3) — stat bars under the description:
      // HP and Kecepatan, five segments each, filled in the hero's own
      // colour. They sit in the band that was empty under the text.
      let statY = 512;
      for (const [statLabel, value] of [['HP', option.hp], ['KEC', option.speed]]) {
        label(ctx, statLabel, card.x + 14, statY, { font: `700 11px ${MONO_FONT}`, color: C.textDim, spacing: 1 });
        for (let seg = 0; seg < 5; seg += 1) {
          const segX = card.x + 58 + seg * 28;
          ctx.save();
          roundedRect(ctx, segX, statY - 9, 24, 9, 4);
          if (seg < value) {
            ctx.fillStyle = option.color;
            ctx.fill();
          } else {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(169, 183, 201, 0.35)';
            ctx.lineWidth = 1;
            ctx.stroke();
          }
          ctx.restore();
        }
        statY += 20;
      }
      if (selected) drawCheckBadge(card.x + card.w - 26, card.y + 26);
    }

    ctx.save();
    roundedRect(ctx, START_BUTTON.x, START_BUTTON.y, START_BUTTON.w, START_BUTTON.h, 22);
    ctx.fillStyle = 'rgba(255, 207, 107, 0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 207, 107, 0.95)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    label(ctx, 'MULAI MAIN', START_BUTTON.x + START_BUTTON.w / 2, START_BUTTON.y + START_BUTTON.h / 2 + 6, { font: `700 18px ${MONO_FONT}`, color: C.cream, align: 'center', spacing: 2 });

    ctx.save();
    roundedRect(ctx, BACK_BUTTON.x, BACK_BUTTON.y, BACK_BUTTON.w, BACK_BUTTON.h, 19);
    ctx.fillStyle = 'rgba(5, 8, 14, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 207, 107, 0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
    const backCx = BACK_BUTTON.x + BACK_BUTTON.w / 2;
    const backCy = BACK_BUTTON.y + BACK_BUTTON.h / 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(backCx - 38, backCy);
    ctx.lineTo(backCx - 28, backCy - 7);
    ctx.lineTo(backCx - 28, backCy + 7);
    ctx.closePath();
    ctx.fillStyle = C.cream;
    ctx.fill();
    ctx.restore();
    label(ctx, 'KEMBALI', backCx + 10, backCy + 5, { font: `700 14px ${MONO_FONT}`, color: C.cream, align: 'center' });
    void state;
    void time;
  }

  // Gold circle with a check mark, marking the selected card.
  function drawCheckBadge(x, y) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.fillStyle = C.amber;
    ctx.fill();
    ctx.strokeStyle = 'rgba(5, 8, 14, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 5, y);
    ctx.lineTo(x - 1, y + 4);
    ctx.lineTo(x + 6, y - 4);
    ctx.stroke();
    ctx.restore();
  }

  function drawButton(text, y) {
    roundedRect(ctx, W / 2 - 260, y - 28, 520, 54, 27);
    ctx.fillStyle = 'rgba(255, 207, 107, 0.09)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 207, 107, 0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    label(ctx, text, W / 2, y + 7, { font: `700 15px ${MONO_FONT}`, color: C.cream, align: 'center', spacing: 1 });
  }

  function drawEndScreen(state, screen, best, time) {
    overlay(0.7);
    const victory = screen === SCREEN_VICTORY;
    if (victory) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const dawn = ctx.createRadialGradient(W / 2, 690, 40, W / 2, 690, 620);
      dawn.addColorStop(0, 'rgba(255, 190, 98, 0.22)');
      dawn.addColorStop(0.5, 'rgba(255, 160, 80, 0.08)');
      dawn.addColorStop(1, 'rgba(255, 160, 80, 0)');
      ctx.fillStyle = dawn;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    const heading = victory ? STRINGS.victory : STRINGS.over;
    const sub = victory ? STRINGS.victorySub : STRINGS.overSub;
    const colour = victory ? C.amber : C.coral;
    ctx.save();
    ctx.font = `700 58px ${TITLE_FONT}`;
    try { ctx.letterSpacing = '6px'; } catch { /* no letter spacing */ }
    ctx.textAlign = 'center';
    ctx.fillStyle = colour;
    ctx.shadowColor = colour;
    ctx.shadowBlur = 28;
    ctx.fillText(heading, W / 2, 214);
    ctx.restore();
    label(ctx, sub, W / 2, 262, { font: `italic 500 23px ${TITLE_FONT}`, color: 'rgba(247, 241, 220, 0.88)', align: 'center' });
    label(ctx, 'FINAL SCORE', W / 2, 340, { font: `600 13px ${MONO_FONT}`, color: C.textDim, align: 'center', spacing: 4 });
    label(ctx, state.score.toLocaleString('en-US'), W / 2, 408, { font: `700 68px ${MONO_FONT}`, color: C.cream, align: 'center', glow: 18, glowColor: 'rgba(255, 207, 107, 0.4)' });
    label(ctx, `BEST  ${Math.max(best, state.score).toLocaleString('en-US')}`, W / 2, 448, { font: `600 17px ${MONO_FONT}`, color: C.amber, align: 'center', spacing: 2 });
    const stats = `NIGHT ${state.night}   ·   ${state.litCount} LANTERNS   ·   ${state.motesCollected ?? 0} MOTES`;
    label(ctx, stats, W / 2, 492, { font: `600 13px ${MONO_FONT}`, color: C.textDim, align: 'center', spacing: 1.5 });
    drawButton(STRINGS.again, 566);
    label(ctx, victory ? 'A new run starts again at Night 1.' : 'The meadow gives you another night.', W / 2, 632, { font: `500 15px ${BODY_FONT}`, color: 'rgba(169, 183, 201, 0.68)', align: 'center' });
    void time;
  }

  // ANDROID BUILD ONLY (v1.4.4) — dawn cutscene: the freed companion thanks
  // Luma in a short dialogue before the dawn card. The moths fly above the
  // speech bubble; the speaker's portrait sits at the bubble's left. If a
  // portrait image is missing, a glowing initial stands in for it.
  function drawCutsceneScreen(state, cutscene, time) {
    const scene = cutscene && cutscene.boss ? CUTSCENES.boss
      : cutscene && CUTSCENES[cutscene.night] ? CUTSCENES[cutscene.night] : CUTSCENES[3];
    const beats = scene.beats;
    const beat = cutscene ? Math.min(cutscene.beat, beats.length - 1) : 0;
    const line = beats[beat];
    // ANDROID BUILD ONLY (v1.6.0) — the illustration card comes first: the
    // user's own full-screen scene, with its own text baked in. Tap/Enter
    // moves on to the dialogue beats.
    if (cutscene && cutscene.card && !cutscene.cardDone) {
      const cardImg = portraits[cutscene.card];
      if (portraitReady(cardImg)) {
        ctx.drawImage(cardImg, 0, 0, W, H);
      } else {
        overlay(0.58);
        label(ctx, scene.title, W / 2, 300, { font: `700 54px ${TITLE_FONT}`, color: C.amber, align: 'center', spacing: 6 });
      }
      // ANDROID BUILD ONLY (v1.6.0) — the hint sat exactly on the card's
      // dialogue-box edge (y 690) and read as cut off; the first fix put
      // it inside the box, but the dialogue's second line sits at y 663
      // (the SVG splits the text into 2 lines via tspans, dy 25) and the
      // chip covered it. It now rides in the strip below the box (box
      // ends 690, field ends 720) as a docked bar on a dark chip.
      ctx.save();
      roundedRect(ctx, W / 2 - 110, 698, 220, 22, 11);
      ctx.fillStyle = 'rgba(7, 14, 27, 0.6)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(247, 241, 220, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
      label(ctx, 'KETUK UNTUK LANJUT', W / 2, 712, { font: `700 13px ${MONO_FONT}`, color: 'rgba(247, 241, 220, 0.85)', align: 'center', spacing: 2 });
      return;
    }
    const speakers = {
      luma: { name: 'LUMA', color: C.amber, img: portraits.luma, glow: 'rgba(255, 213, 79, 0.30)' },
      lumi: { name: 'LUMI', color: C.lumi, img: portraits.lumi, glow: 'rgba(143, 240, 208, 0.30)' },
      lulu: { name: 'LULU', color: C.lulu, img: portraits.lulu, glow: 'rgba(142, 203, 255, 0.30)' },
      darkPekat: { name: 'DARK PEKAT', color: '#a98bff', img: portraits.darkPekat, glow: 'rgba(128, 60, 220, 0.30)' },
    };
    const speaker = speakers[line.who] || speakers.luma;
    const isBoss = !!(cutscene && cutscene.boss);
    overlay(0.58);
    label(ctx, scene.title, W / 2, 92, { font: `700 54px ${TITLE_FONT}`, color: isBoss ? '#a98bff' : C.amber, align: 'center', spacing: 6, glow: 26, glowColor: isBoss ? 'rgba(169, 139, 255, 0.5)' : 'rgba(255, 207, 107, 0.5)' });
    // ANDROID BUILD ONLY (v1.4.4) — boss intro: Dark Pekat looms above while
    // the three moths face it from below.
    if (isBoss) {
      if (portraitReady(portraits.darkPekat)) {
        drawPortrait(portraits.darkPekat, W / 2, 218, 170, 'rgba(128, 60, 220, 0.30)', 'rgba(169, 139, 255, 0.95)');
      } else {
        ctx.save();
        const glow = ctx.createRadialGradient(W / 2, 218, 20, W / 2, 218, 130);
        glow.addColorStop(0, 'rgba(128, 60, 220, 0.30)');
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(W / 2, 218, 130, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(W / 2, 218, 85, 0, Math.PI * 2);
        ctx.fillStyle = '#241a45';
        ctx.fill();
        ctx.restore();
        label(ctx, 'D', W / 2, 234, { font: `700 64px ${TITLE_FONT}`, color: '#a98bff', align: 'center' });
      }
    }
    // The freed friends fly with Luma above the bubble.
    const mothY = isBoss ? 356 : 268;
    const flyers = isBoss
      ? [
        { kind: 'luma', x: 480 },
        { kind: 'lumi', x: 640 },
        { kind: 'lulu', x: 800 },
      ]
      : cutscene && cutscene.night === 6
        ? [
          { kind: 'luma', x: 480 },
          { kind: 'lumi', x: 640 },
          { kind: 'lulu', x: 800 },
        ]
        : [
          { kind: 'luma', x: 560 },
          { kind: 'lumi', x: 720 },
        ];
    for (const [index, flyer] of flyers.entries()) {
      const bob = Math.sin(time * 2 + index * 1.7) * 12;
      if (flyer.kind === 'luma') {
        drawMoth({ ...state.player, x: flyer.x, y: mothY + bob, face: -Math.PI / 2, invuln: 0, flap: time * 10 }, time, { scale: 1.35, noFlicker: true });
      } else {
        drawCompanion({ x: flyer.x, y: mothY + bob, color: flyer.kind, flap: time * 10 }, time);
      }
    }
    // Speech bubble: portrait left, name + wrapped text right.
    const bubbleX = 190;
    const bubbleY = 420;
    const bubbleW = 900;
    const bubbleH = 160;
    ctx.save();
    roundedRect(ctx, bubbleX, bubbleY, bubbleW, bubbleH, 22);
    ctx.fillStyle = C.panel;
    ctx.fill();
    ctx.strokeStyle = speaker.color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    const portraitX = bubbleX + 78;
    const portraitY = bubbleY + bubbleH / 2;
    if (portraitReady(speaker.img)) {
      drawPortrait(speaker.img, portraitX, portraitY, 110, speaker.glow, speaker.color);
    } else {
      ctx.save();
      const glow = ctx.createRadialGradient(portraitX, portraitY, 10, portraitX, portraitY, 80);
      glow.addColorStop(0, speaker.glow);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(portraitX, portraitY, 80, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(portraitX, portraitY, 55, 0, Math.PI * 2);
      ctx.fillStyle = speaker.color;
      ctx.fill();
      ctx.restore();
      label(ctx, speaker.name[0], portraitX, portraitY + 16, { font: `700 44px ${TITLE_FONT}`, color: C.ink, align: 'center' });
    }
    label(ctx, speaker.name.split('').join(' '), bubbleX + 158, bubbleY + 42, { font: `700 18px ${MONO_FONT}`, color: speaker.color, spacing: 3 });
    const textLines = wrapLines(line.text, 660, `italic 500 21px ${TITLE_FONT}`);
    let textY = bubbleY + 82;
    for (const textLine of textLines) {
      label(ctx, textLine, bubbleX + 158, textY, { font: `italic 500 21px ${TITLE_FONT}`, color: 'rgba(247, 241, 220, 0.95)' });
      textY += 30;
    }
    // Beat dots + tap hint.
    for (let index = 0; index < beats.length; index += 1) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(W / 2 + (index - (beats.length - 1) / 2) * 28, 622, index === beat ? 7 : 5, 0, Math.PI * 2);
      ctx.fillStyle = index === beat ? C.amber : 'rgba(169, 183, 201, 0.5)';
      ctx.fill();
      ctx.restore();
    }
    label(ctx, 'KETUK UNTUK LANJUT', W / 2, 662, { font: `600 13px ${MONO_FONT}`, color: C.textDim, align: 'center', spacing: 3 });
    void time;
  }

  // ANDROID BUILD ONLY (v1.4.5) — prologue: the story of Luminaria, shown
  // once before the first run, in two pages: the world, then Dark Pekat's
  // tragedy. Epilogue: the dawn of victory, shown once when the boss
  // first falls.
  function drawPrologueScreen(state, page, time) {
    const pages = STRINGS.prologue;
    const pageIndex = Math.max(0, Math.min(page ?? 0, pages.length - 1));
    const isLast = pageIndex >= pages.length - 1;
    const title = pageIndex === 0 ? STRINGS.prologueTitle : 'DARK PEKAT';
    const titleColor = pageIndex === 0 ? C.amber : '#a98bff';
    const titleGlow = pageIndex === 0 ? 'rgba(255, 207, 107, 0.5)' : 'rgba(169, 139, 255, 0.5)';
    overlay(0.58);
    label(ctx, 'PROLOG', W / 2, 92, { font: `700 18px ${MONO_FONT}`, color: C.textDim, align: 'center', spacing: 6 });
    const titleLines = wrapLines(title, 1080, `700 44px ${TITLE_FONT}`);
    let titleY = 140;
    for (const line of titleLines) {
      label(ctx, line, W / 2, titleY, { font: `700 44px ${TITLE_FONT}`, color: titleColor, align: 'center', spacing: 4, glow: 22, glowColor: titleGlow });
      titleY += 54;
    }
    // Story panel: the long text sits on a dark panel so the lanterns
    // behind it never strike through the lines.
    ctx.save();
    roundedRect(ctx, 140, 190, 1000, 390, 22);
    ctx.fillStyle = C.panel;
    ctx.fill();
    ctx.restore();
    let y = 222;
    for (const paragraph of pages[pageIndex]) {
      const lines = wrapLines(paragraph, 920, `italic 500 19px ${TITLE_FONT}`);
      for (const line of lines) {
        label(ctx, line, W / 2, y, { font: `italic 500 19px ${TITLE_FONT}`, color: 'rgba(247, 241, 220, 0.92)', align: 'center' });
        y += 27;
      }
      y += 14;
    }
    for (let index = 0; index < pages.length; index += 1) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(W / 2 + (index - (pages.length - 1) / 2) * 28, 600, index === pageIndex ? 7 : 5, 0, Math.PI * 2);
      ctx.fillStyle = index === pageIndex ? C.amber : 'rgba(169, 183, 201, 0.5)';
      ctx.fill();
      ctx.restore();
    }
    drawButton(isLast ? STRINGS.prologueBegin : STRINGS.prologueNext, 650);
    void state;
    void time;
  }

  function drawEpilogueScreen(state, page, time, card = false) {
    // ANDROID BUILD ONLY (v1.6.0) — the ending illustration comes first:
    // the user's own dawn scene, with its own text baked in.
    if (card) {
      const cardImg = portraits.cardEnding;
      if (portraitReady(cardImg)) {
        ctx.drawImage(cardImg, 0, 0, W, H);
      } else {
        overlay(0.58);
        label(ctx, STRINGS.epilogueTitle, W / 2, 300, { font: `700 54px ${TITLE_FONT}`, color: C.amber, align: 'center', spacing: 6 });
      }
      // ANDROID BUILD ONLY (v1.6.0) — same docked bar as the cutscene
      // cards (see above): the dialogue's second line sits at y 663, so
      // the chip must stay out of the box entirely.
      ctx.save();
      roundedRect(ctx, W / 2 - 110, 698, 220, 22, 11);
      ctx.fillStyle = 'rgba(7, 14, 27, 0.6)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(247, 241, 220, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
      label(ctx, 'KETUK UNTUK LANJUT', W / 2, 712, { font: `700 13px ${MONO_FONT}`, color: 'rgba(247, 241, 220, 0.85)', align: 'center', spacing: 2 });
      return;
    }
    const pages = [STRINGS.epilogue.slice(0, 2), STRINGS.epilogue.slice(2)];
    const pageIndex = Math.max(0, Math.min(page ?? 0, pages.length - 1));
    const isLast = pageIndex >= pages.length - 1;
    overlay(0.58);
    label(ctx, STRINGS.epilogueTitle, W / 2, 132, { font: `700 54px ${TITLE_FONT}`, color: C.amber, align: 'center', spacing: 6, glow: 26, glowColor: 'rgba(255, 207, 107, 0.5)' });
    // Story panel, same as the prologue: the long text never collides with
    // the lanterns behind it.
    ctx.save();
    roundedRect(ctx, 140, 190, 1000, 390, 22);
    ctx.fillStyle = C.panel;
    ctx.fill();
    ctx.restore();
    let y = 222;
    for (const paragraph of pages[pageIndex]) {
      const lines = wrapLines(paragraph, 920, `italic 500 19px ${TITLE_FONT}`);
      for (const line of lines) {
        label(ctx, line, W / 2, y, { font: `italic 500 19px ${TITLE_FONT}`, color: 'rgba(247, 241, 220, 0.92)', align: 'center' });
        y += 27;
      }
      y += 14;
    }
    if (isLast) {
      label(ctx, `SCORE  ${state.score.toLocaleString('en-US')}`, W / 2, y + 20, { font: `700 18px ${MONO_FONT}`, color: C.cream, align: 'center', spacing: 1.5 });
    }
    for (let index = 0; index < pages.length; index += 1) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(W / 2 + (index - (pages.length - 1) / 2) * 28, 600, index === pageIndex ? 7 : 5, 0, Math.PI * 2);
      ctx.fillStyle = index === pageIndex ? C.amber : 'rgba(169, 183, 201, 0.5)';
      ctx.fill();
      ctx.restore();
    }
    drawButton(isLast ? STRINGS.next : STRINGS.prologueNext, 650);
    void time;
  }

  function drawDawnScreen(state, time, demo = false) {
    overlay(0.58);
    // ANDROID BUILD ONLY (v1.3.1) — on the nights Lumi (3) and Lulu (6) join,
    // their portrait takes centre stage, like the approved preview.
    // ANDROID BUILD ONLY (v1.9.0) — the chosen moth never "joins" on
    // its night: it is already the player, so no portrait card here.
    const join = state.night === 3 && state.character !== 'lumi'
      ? { img: portraits.lumi, name: 'LUMI', glow: 'rgba(143, 240, 208, 0.30)' }
      : state.night === 6 && state.character !== 'lulu'
        ? { img: portraits.lulu, name: 'LULU', glow: 'rgba(142, 203, 255, 0.30)' }
        : state.night === 9 && state.character !== 'koko'
          ? { img: portraits.koko, name: 'KOKO', glow: 'rgba(251, 146, 60, 0.30)' }
          : state.night === 12 && state.character !== 'zephyr'
            ? { img: portraits.zephyr, name: 'ZEPHYR', glow: 'rgba(192, 132, 252, 0.30)' }
            : null;
    if (join !== null && portraitReady(join.img)) {
      const dawnStory = STRINGS.dawnStory[state.night - 1];
      label(ctx, STRINGS.dawn, W / 2, 132, { font: `700 54px ${TITLE_FONT}`, color: C.amber, align: 'center', spacing: 6, glow: 26, glowColor: 'rgba(255, 207, 107, 0.5)' });
      drawPortrait(join.img, W / 2, 268, 150, join.glow);
      label(ctx, join.name.split('').join(' '), W / 2, 362, { font: `700 18px ${MONO_FONT}`, color: C.amber, align: 'center', spacing: 3 });
      const storyLines = wrapLines(dawnStory, 920, `italic 500 21px ${TITLE_FONT}`);
      let storyY = 402;
      for (const line of storyLines) {
        label(ctx, line, W / 2, storyY, { font: `italic 500 21px ${TITLE_FONT}`, color: 'rgba(247, 241, 220, 0.9)', align: 'center' });
        storyY += 30;
      }
      label(ctx, `NIGHT ${state.night} COMPLETE`, W / 2, 470, { font: `600 13px ${MONO_FONT}`, color: C.textDim, align: 'center', spacing: 4 });
      label(ctx, `+${state.bonus.toLocaleString('en-US')}`, W / 2, 512, { font: `700 44px ${MONO_FONT}`, color: C.mint, align: 'center', glow: 16, glowColor: 'rgba(143, 240, 208, 0.5)' });
      label(ctx, 'NIGHT BONUS', W / 2, 540, { font: `600 12px ${MONO_FONT}`, color: C.textDim, align: 'center', spacing: 3 });
      label(ctx, `SCORE  ${state.score.toLocaleString('en-US')}`, W / 2, 572, { font: `700 18px ${MONO_FONT}`, color: C.cream, align: 'center', spacing: 1.5 });
      // ANDROID BUILD ONLY (v1.6.0) — Koko joins on night 9, the night
      // before a boss night, so the warning must show here too: the join
      // branch returns early and the boss-warning branch below never runs.
      // The boss portrait rides small beside the warning line.
      const warnsBoss = (state.night + 1) % BOSS.every === 0;
      if (warnsBoss) {
        const warnKind = bossKind(state.night + 1);
        const warnImg = warnKind === 'ratu' ? portraits.bossRatu : portraits.darkPekat;
        if (portraitReady(warnImg)) {
          drawPortrait(warnImg, W / 2 - 250, 598, 30, warnKind === 'ratu' ? 'rgba(192, 132, 252, 0.30)' : 'rgba(128, 60, 220, 0.30)', warnKind === 'ratu' ? 'rgba(216, 180, 254, 0.95)' : 'rgba(169, 139, 255, 0.95)');
        }
        label(ctx, `MALAM ${state.night + 1} — ${BOSS_KINDS[warnKind].name} MENANTI`, W / 2, 600, { font: `700 16px ${MONO_FONT}`, color: C.coral, align: 'center', spacing: 3 });
      }
      drawButton(demo ? 'THE MOTH FLIES ON…' : STRINGS.next, warnsBoss ? 662 : 632);
      void time;
      return;
    }
    // ANDROID BUILD ONLY (v1.4.2) — the night before a boss night, Dark
    // Pekat's portrait warns the player, like the approved preview.
    const nextNight = state.night + 1;
    // ANDROID BUILD ONLY (v1.6.0) — the warning wears the next boss's face:
    // Dark Pekat, or the Spider Queen on nights 20, 40, ...
    const nextKind = bossKind(nextNight);
    const nextBossImg = nextKind === 'ratu' ? portraits.bossRatu : portraits.darkPekat;
    const nextBossName = BOSS_KINDS[nextKind].name;
    if (nextNight % BOSS.every === 0 && portraitReady(nextBossImg)) {
      label(ctx, `MALAM ${nextNight}`, W / 2, 96, { font: `700 54px ${TITLE_FONT}`, color: C.cream, align: 'center', spacing: 6, glow: 26, glowColor: 'rgba(169, 139, 255, 0.5)' });
      drawPortrait(nextBossImg, W / 2, 232, 150, nextKind === 'ratu' ? 'rgba(192, 132, 252, 0.30)' : 'rgba(128, 60, 220, 0.30)', nextKind === 'ratu' ? 'rgba(216, 180, 254, 0.95)' : 'rgba(169, 139, 255, 0.95)');
      label(ctx, nextBossName.split('').join(' '), W / 2, 322, { font: `700 18px ${MONO_FONT}`, color: nextKind === 'ratu' ? '#c084fc' : '#a98bff', align: 'center', spacing: 3 });
      // v1.4.6: the night's own story line, not the generic hint — the hint
      // is already in the boss cutscene (Lumi's last beat), and without this
      // the night-9 Kronik line never appeared anywhere.
      // ANDROID BUILD ONLY (v1.9.0) — Endless shows the generic boss
      // line, never the Kronik line.
      const bossStory = state.mode === 'endless' || state.night > STRINGS.dawnStory.length
        ? nextKind === 'ratu'
          ? 'Jaring bayangan menutupi langit. Nyalakan keempat lampion — setiap cahaya yang menyala membakar jaring sang Ratu.'
          : 'Kegelapan pekat turun dari langit. Nyalakan keempat lampion — setiap cahaya yang menyala melukai Dark Pekat.'
        : STRINGS.dawnStory[state.night - 1];
      const bossLines = wrapLines(bossStory, 920, `italic 500 21px ${TITLE_FONT}`);
      let bossY = 356;
      for (const line of bossLines) {
        label(ctx, line, W / 2, bossY, { font: `italic 500 21px ${TITLE_FONT}`, color: 'rgba(247, 241, 220, 0.9)', align: 'center' });
        bossY += 30;
      }
      label(ctx, `MALAM ${nextNight} — ${nextBossName} MENANTI`, W / 2, bossY + 14, { font: `700 16px ${MONO_FONT}`, color: C.coral, align: 'center', spacing: 3 });
      label(ctx, `NIGHT ${state.night} COMPLETE`, W / 2, bossY + 48, { font: `600 13px ${MONO_FONT}`, color: C.textDim, align: 'center', spacing: 4 });
      label(ctx, `+${state.bonus.toLocaleString('en-US')}`, W / 2, bossY + 90, { font: `700 44px ${MONO_FONT}`, color: C.mint, align: 'center', glow: 16, glowColor: 'rgba(143, 240, 208, 0.5)' });
      label(ctx, 'NIGHT BONUS', W / 2, bossY + 118, { font: `600 12px ${MONO_FONT}`, color: C.textDim, align: 'center', spacing: 3 });
      label(ctx, `SCORE  ${state.score.toLocaleString('en-US')}`, W / 2, bossY + 150, { font: `700 18px ${MONO_FONT}`, color: C.cream, align: 'center', spacing: 1.5 });
      drawButton(demo ? 'THE MOTH FLIES ON…' : STRINGS.next, bossY + 210);
      void time;
      return;
    }
    label(ctx, STRINGS.dawn, W / 2, 208, { font: `700 62px ${TITLE_FONT}`, color: C.amber, align: 'center', spacing: 6, glow: 26, glowColor: 'rgba(255, 207, 107, 0.5)' });
    // ANDROID BUILD ONLY — story line for the night just survived. After night 3
    // (endless mode) Lumi and Lulu are free and guard the garden with Luma.
    // v1.4.6: the line is WRAPPED — the Kronik lines are long, and a single
    // unwrapped line ran off both edges of the screen (reported 18 Nov).
    // Everything below the story shifts down with the line count.
    // ANDROID BUILD ONLY (v1.9.0) — Endless shows a neutral line, never
    // the Kronik line (it would name rescues that never happened).
    const dawnStory = state.mode === 'endless'
      ? `Malam ${state.night} berlalu. Taman kembali tenang — untuk sesaat.`
      : state.night <= STRINGS.dawnStory.length
        ? STRINGS.dawnStory[state.night - 1]
        : `Malam ${state.night} berlalu. Luma, Lumi, dan Lulu menjaga taman bersama.`;
    const storyLines = wrapLines(dawnStory, 920, `italic 500 22px ${TITLE_FONT}`);
    let storyY = 260;
    for (const line of storyLines) {
      label(ctx, line, W / 2, storyY, { font: `italic 500 22px ${TITLE_FONT}`, color: 'rgba(247, 241, 220, 0.9)', align: 'center' });
      storyY += 30;
    }
    const shift = (storyLines.length - 1) * 30;
    if ((state.night + 1) % BOSS.every === 0) {
      label(ctx, `MALAM ${state.night + 1} — ${BOSS_KINDS[bossKind(state.night + 1)].name} MENANTI`, W / 2, 296 + shift, { font: `700 16px ${MONO_FONT}`, color: C.coral, align: 'center', spacing: 3 });
    }
    label(ctx, `NIGHT ${state.night} COMPLETE`, W / 2, 330 + shift, { font: `600 13px ${MONO_FONT}`, color: C.textDim, align: 'center', spacing: 4 });
    label(ctx, `+${state.bonus.toLocaleString('en-US')}`, W / 2, 390 + shift, { font: `700 52px ${MONO_FONT}`, color: C.mint, align: 'center', glow: 16, glowColor: 'rgba(143, 240, 208, 0.5)' });
    label(ctx, 'NIGHT BONUS', W / 2, 420 + shift, { font: `600 12px ${MONO_FONT}`, color: C.textDim, align: 'center', spacing: 3 });
    label(ctx, `SCORE  ${state.score.toLocaleString('en-US')}`, W / 2, 478 + shift, { font: `700 20px ${MONO_FONT}`, color: C.cream, align: 'center', spacing: 1.5 });
    drawButton(demo ? 'THE MOTH FLIES ON…' : STRINGS.next, 558 + shift);
    void time;
  }

  // ANDROID BUILD ONLY (v1.9.1) — the pause screen has real buttons
  // now (before, only P / Enter resumed, and there was no way to restart
  // or quit mid-run on a phone). LANJUTKAN is the gold one; a tap anywhere
  // else on the screen still resumes, as before.
  function drawPaused(state) {
    overlay(0.66);
    label(ctx, 'PAUSED', W / 2, 300, { font: `700 58px ${TITLE_FONT}`, color: C.mint, align: 'center', spacing: 8 });
    label(ctx, 'The meadow holds its breath.', W / 2, 346, { font: `italic 500 22px ${TITLE_FONT}`, color: 'rgba(247, 241, 220, 0.85)', align: 'center' });
    for (const [text, rect, primary] of [['LANJUTKAN', PAUSE_BUTTONS.resume, true], ['ULANGI', PAUSE_BUTTONS.restart, false], ['MENU UTAMA', PAUSE_BUTTONS.menu, false]]) {
      ctx.save();
      roundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 22);
      ctx.fillStyle = primary ? 'rgba(255, 207, 107, 0.16)' : 'rgba(5, 8, 14, 0.72)';
      ctx.fill();
      ctx.strokeStyle = primary ? 'rgba(255, 207, 107, 0.95)' : 'rgba(255, 207, 107, 0.5)';
      ctx.lineWidth = primary ? 2 : 1.4;
      ctx.stroke();
      ctx.restore();
      label(ctx, text, rect.x + rect.w / 2, rect.y + rect.h / 2 + 6, { font: `700 16px ${MONO_FONT}`, color: C.cream, align: 'center', spacing: 2 });
    }
    label(ctx, 'P / ENTER — LANJUTKAN', W / 2, 420, { font: `600 13px ${MONO_FONT}`, color: C.textDim, align: 'center', spacing: 2 });
    void state;
  }

  // ANDROID BUILD ONLY (v1.8.0) — one in-game tip at a time: a pill under
  // the HUD bar (the HUD ends at y 98), centred, fading out in its last
  // 0.6 s. The game never pauses for a tip.
  // ANDROID BUILD ONLY (v1.9.7) — a pulsing gold ring + arrow on the
  // thing the tip is about (target), so the player sees WHERE to go,
  // not just what to do. The chevron flips below the ring when the
  // target sits near the top of the screen (HUD targets).
  function drawTip(text, alpha, target, time) {
    const font = `500 16px ${BODY_FONT}`;
    const lines = wrapLines(text, 860, font);
    const lineH = 22;
    let widest = 0;
    ctx.save();
    ctx.font = font;
    for (const line of lines) widest = Math.max(widest, ctx.measureText(line).width);
    ctx.restore();
    const w = Math.min(920, widest + 56);
    const h = lines.length * lineH + 24;
    const x = W / 2 - w / 2;
    const y = 108;
    ctx.save();
    ctx.globalAlpha = alpha;
    roundedRect(ctx, x, y, w, h, h / 2);
    ctx.fillStyle = 'rgba(5, 8, 14, 0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 207, 107, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    lines.forEach((line, index) => {
      label(ctx, line, W / 2, y + 26 + index * lineH, { font, color: C.cream, align: 'center' });
    });
    ctx.restore();
    if (target) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 4);
      const r = 26 + pulse * 6;
      ctx.save();
      ctx.globalAlpha = alpha * (0.55 + 0.45 * pulse);
      ctx.strokeStyle = 'rgba(255, 213, 79, 0.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(target.x, target.y, r, 0, Math.PI * 2);
      ctx.stroke();
      const flip = target.y - r - 24 <= 0;
      const cy = flip ? target.y + r + 14 + pulse * 4 : target.y - r - 14 - pulse * 4;
      ctx.fillStyle = 'rgba(255, 213, 79, 0.95)';
      ctx.beginPath();
      if (flip) {
        ctx.moveTo(target.x, cy - 10);
        ctx.lineTo(target.x - 9, cy + 4);
        ctx.lineTo(target.x + 9, cy + 4);
      } else {
        ctx.moveTo(target.x, cy + 10);
        ctx.lineTo(target.x - 9, cy - 4);
        ctx.lineTo(target.x + 9, cy - 4);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function draw(state, screen, best, extra = {}) {
    begin();
    skin = extra.skin ?? 'luma';
    character = state.character ?? 'luma';
    const time = state.time + (extra.timeOffset ?? 0);
    const shake = state.shake;
    ctx.save();
    if (shake > 0.1) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }
    drawField(state, time, screen !== SCREEN_PLAY && screen !== SCREEN_PAUSED, screen !== SCREEN_PLAY && screen !== SCREEN_PAUSED);
    ctx.restore();
    if (screen === SCREEN_TITLE) drawTitle(state, best, time, extra.demo === true);
    else if (screen === SCREEN_SKILLS) drawSkills(state, extra.badges ?? {}, time);
    else if (screen === SCREEN_SKINS) drawSkinScreen(state, extra.skin ?? 'luma', time);
    else if (screen === SCREEN_MODE) drawModeScreen(state, extra.selection ?? { mode: 'quest', character: 'luma' }, time);
    else if (screen === SCREEN_CHARACTER) drawCharacterScreen(state, extra.selection ?? { mode: 'endless', character: 'luma' }, time);
    else if (screen === SCREEN_PROLOGUE) drawPrologueScreen(state, extra.prologuePage ?? 0, time);
    else if (screen === SCREEN_EPILOGUE) drawEpilogueScreen(state, extra.epiloguePage ?? 0, time, extra.epilogueCard === true);
    else if (screen === SCREEN_CUTSCENE) {
      if (extra.cutscene) drawCutsceneScreen(state, extra.cutscene, time);
      else drawDawnScreen(state, time, extra.demo === true);
    } else if (screen === SCREEN_DAWN) {
      drawDawnScreen(state, time, extra.demo === true);
    } else if (screen === SCREEN_OVER || screen === SCREEN_VICTORY) {
      drawEndScreen(state, screen, best, time);
    } else {
      drawHud(state, time);
      if (screen === SCREEN_PLAY && extra.tip) drawTip(extra.tip, extra.tipAlpha ?? 1, extra.tipTarget ?? null, time);
      if (screen === SCREEN_PAUSED) drawPaused(state);
    }
    if (state.whiteFlash > 0) {
      // A two-frame white kiss on the flare: the meadow blinks, then the ring expands.
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.5, state.whiteFlash * 7).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (state.flash > 0) {
      ctx.fillStyle = `rgba(255, 111, 138, ${(state.flash * 0.3).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
    end();
  }

  return { draw };
}
