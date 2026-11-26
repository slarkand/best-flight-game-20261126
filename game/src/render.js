// Drawing only: the world's state and the current screen in, pixels out.
// A small pseudo-3D chase camera: the world is projected with yaw, pitch and
// a camera roll that follows 30% of the plane's bank, then painted far to
// near — sky, sea, islands, rings, runway, the plane, then the HUD and the
// instruments. The 1280x800 playfield is scaled to fit the window.

import { FIELD, FONT, FUEL, ISLANDS, MISSIONS, PALETTE, RUNWAY, RING_RADIUS, SCORE } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_COMPLETE = 'complete';

const TAU = Math.PI * 2;

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}
function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}
function fmt(n) {
  return Math.round(n).toLocaleString('en-US');
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align = 'left', weight = 400) {
    const key = `${size}/${weight}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function panel(x, y, w, h) {
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.beginPath();
    context.roundRect(x, y, w, h, 10);
    context.fill();
    context.stroke();
  }

  function bar(x, y, w, h, frac, color, bg = 'rgba(255,255,255,0.18)') {
    context.fillStyle = bg;
    context.beginPath();
    context.roundRect(x, y, w, h, h / 2);
    context.fill();
    if (frac > 0) {
      context.fillStyle = color;
      context.beginPath();
      context.roundRect(x, y, Math.max(h, w * clamp(frac, 0, 1)), h, h / 2);
      context.fill();
    }
  }

  // ---- Camera ------------------------------------------------------------
  function makeView(plane, screen) {
    const psi = plane.heading;
    const theta = plane.pitch;
    const camRoll = plane.roll * 0.3;
    const f = FIELD.height * 0.85;
    // Landed (mission complete): lift the camera so the strip, the sea and
    // the sky stay in frame instead of a wall of grass.
    const lift = screen === SCREEN_COMPLETE ? 38 : 0;
    return {
      cx: FIELD.width / 2, cy: FIELD.height / 2, f,
      camX: plane.x - Math.sin(psi) * 13,
      camY: plane.y + 5 + lift,
      camZ: plane.z - Math.cos(psi) * 13,
      sinH: Math.sin(psi), cosH: Math.cos(psi),
      sinT: Math.sin(theta), cosT: Math.cos(theta),
      sinR: Math.sin(camRoll), cosR: Math.cos(camRoll),
      camRoll, theta,
    };
  }

  /** Project a world point to field coordinates; null when behind the camera. */
  function project(v, x, y, z) {
    const dx = x - v.camX;
    const dy = y - v.camY;
    const dz = z - v.camZ;
    const x1 = dx * v.cosH - dz * v.sinH;
    const z1 = dx * v.sinH + dz * v.cosH;
    const y2 = dy * v.cosT - z1 * v.sinT;
    const z2 = dy * v.sinT + z1 * v.cosT;
    if (z2 < 1.5) return null;
    const x3 = x1 * v.cosR - y2 * v.sinR;
    const y3 = x1 * v.sinR + y2 * v.cosR;
    const s = v.f / z2;
    return { x: v.cx + x3 * s, y: v.cy - y3 * s, s, z: z2 };
  }

  function ellipse(x, y, rx, ry, color) {
    if (rx < 0.5 || ry < 0.4) return;
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(x, y, rx, ry, 0, 0, TAU);
    context.fill();
  }

  // ---- Sky, sea, sun, clouds --------------------------------------------
  function drawSkySea(v, state, time) {
    const storm = state.sky === 'storm';
    const horizonY = v.cy + Math.tan(v.theta) * v.f * v.cosR;
    context.save();
    context.translate(v.cx, horizonY);
    context.rotate(-v.camRoll);
    const skyGrad = context.createLinearGradient(0, -700, 0, 0);
    skyGrad.addColorStop(0, storm ? PALETTE.skyTopStorm : PALETTE.skyTopDay);
    skyGrad.addColorStop(0.6, storm ? PALETTE.skyMidStorm : PALETTE.skyMidDay);
    skyGrad.addColorStop(1, storm ? PALETTE.skyHorizonStorm : PALETTE.skyHorizonDay);
    context.fillStyle = skyGrad;
    context.fillRect(-1100, -700, 2200, 700);
    const seaGrad = context.createLinearGradient(0, 0, 0, 900);
    seaGrad.addColorStop(0, PALETTE.seaShallow);
    seaGrad.addColorStop(0.25, PALETTE.seaDeep);
    seaGrad.addColorStop(1, '#07384e');
    context.fillStyle = seaGrad;
    context.fillRect(-1100, 0, 2200, 900);
    context.restore();

    // Sun: a fixed direction in the sky, projected like any point.
    const relAz = 0.55 - state.plane.heading;
    const el = 0.42;
    const D = 4200;
    const sun = project(v,
      v.camX + Math.sin(relAz) * Math.cos(el) * D,
      v.camY + Math.sin(el) * D,
      v.camZ + Math.cos(relAz) * Math.cos(el) * D);
    if (sun) {
      const glow = context.createRadialGradient(sun.x, sun.y, 2, sun.x, sun.y, 90);
      glow.addColorStop(0, 'rgba(255, 243, 196, 0.95)');
      glow.addColorStop(0.35, 'rgba(255, 220, 120, 0.55)');
      glow.addColorStop(1, 'rgba(255, 220, 120, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(sun.x, sun.y, 90, 0, TAU);
      context.fill();
      context.fillStyle = PALETTE.sun;
      context.beginPath();
      context.arc(sun.x, sun.y, 26, 0, TAU);
      context.fill();
    }

    // Clouds, far to near.
    const sorted = state.clouds.slice().sort((a, b) => b.z - a.z);
    for (const c of sorted) {
      const driftX = c.x + Math.sin(time * 0.05 + c.z) * 6 + time * c.drift * 0.4;
      const p = project(v, driftX, c.y, c.z);
      if (!p || p.s < 0.02) continue;
      const r = c.scale * p.s;
      if (r < 2) continue;
      context.fillStyle = storm ? 'rgba(226, 232, 238, 0.75)' : 'rgba(255, 255, 255, 0.92)';
      context.beginPath();
      context.ellipse(p.x - r * 0.55, p.y + r * 0.08, r * 0.55, r * 0.3, 0, 0, TAU);
      context.ellipse(p.x, p.y, r * 0.75, r * 0.42, 0, 0, TAU);
      context.ellipse(p.x + r * 0.6, p.y + r * 0.1, r * 0.5, r * 0.28, 0, 0, TAU);
      context.fill();
    }
  }

  function drawSeaDetails(v, state, time) {
    // Sparkles on the water.
    for (const sp of state.sparkles) {
      const p = project(v, sp.x, 0.4, sp.z);
      if (!p || p.s < 0.25 || p.x < -20 || p.x > FIELD.width + 20 || p.y < 0 || p.y > FIELD.height) continue;
      const a = 0.18 + 0.25 * (0.5 + 0.5 * Math.sin(time * 2.2 + sp.phase));
      context.fillStyle = `rgba(191, 239, 255, ${a.toFixed(2)})`;
      context.fillRect(p.x, p.y, 2.5, 1.5);
    }
    // Boats.
    for (const b of state.boats) {
      const p = project(v, b.x, 0.6, b.z);
      if (!p || p.s < 0.12) continue;
      const s = p.s;
      const hullW = 16 * s;
      const hullH = 5 * s;
      context.save();
      context.translate(p.x, p.y);
      context.rotate(Math.atan2(Math.sin(b.heading - state.plane.heading), Math.cos(b.heading - state.plane.heading)) * 0.4);
      context.fillStyle = '#f4f1e6';
      context.beginPath();
      context.moveTo(-hullW / 2, 0);
      context.lineTo(hullW / 2, 0);
      context.lineTo(hullW / 2 - 2 * s, hullH);
      context.lineTo(-hullW / 2 + 2 * s, hullH);
      context.closePath();
      context.fill();
      if (b.kind === 'sail') {
        context.fillStyle = '#ffffff';
        context.beginPath();
        context.moveTo(0, -16 * s);
        context.lineTo(0, 0);
        context.lineTo(9 * s, 0);
        context.closePath();
        context.fill();
      } else {
        context.fillStyle = '#d95f4b';
        context.fillRect(-hullW / 2 + 2 * s, -7 * s, hullW - 4 * s, 7 * s);
      }
      context.restore();
      // Wake.
      context.strokeStyle = 'rgba(255,255,255,0.35)';
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(p.x - 10 * s, p.y + hullH);
      context.lineTo(p.x - 26 * s, p.y + hullH + 4 * s);
      context.moveTo(p.x + 10 * s, p.y + hullH);
      context.lineTo(p.x + 26 * s, p.y + hullH + 4 * s);
      context.stroke();
    }
  }

  // ---- Islands -------------------------------------------------------------
  function drawIsland(v, isl, state, time) {
    const base = project(v, isl.x, 0, isl.z);
    if (!base || base.s < 0.02) return;
    const s = base.s;
    const rx = isl.radius * s;
    const ry = rx * 0.36;
    if (base.x < -rx * 1.6 || base.x > FIELD.width + rx * 1.6 || base.y < -ry * 2 || base.y > FIELD.height + ry) return;
    // Shallow water, beach, grass.
    ellipse(base.x, base.y, rx * 1.28, ry * 1.28, 'rgba(47, 168, 160, 0.55)');
    ellipse(base.x, base.y, rx, ry, PALETTE.sand);
    ellipse(base.x, base.y - ry * 0.08, rx * 0.74, ry * 0.74, isl.kind === 'volcano' ? '#6e7d5a' : PALETTE.grass);

    if (isl.peak > 20) {
      const apex = project(v, isl.x, isl.peak, isl.z);
      if (apex) {
        const apex2 = isl.kind === 'peaks'
          ? project(v, isl.x + isl.radius * 0.35, isl.peak * 0.82, isl.z + 10) : null;
        const col = isl.kind === 'volcano' ? PALETTE.volcano : PALETTE.rock;
        const col2 = isl.kind === 'volcano' ? '#4a3a34' : PALETTE.rockDark;
        const grad = context.createLinearGradient(apex.x, apex.y, base.x, base.y);
        grad.addColorStop(0, col);
        grad.addColorStop(1, col2);
        context.fillStyle = grad;
        context.beginPath();
        context.moveTo(base.x - rx * 0.5, base.y - ry * 0.1);
        context.lineTo(apex.x, apex.y);
        context.lineTo(base.x + rx * 0.5, base.y - ry * 0.1);
        context.closePath();
        context.fill();
        // Shaded right facet, so the peak reads as a ridge, not a flat card.
        context.fillStyle = 'rgba(0, 0, 0, 0.22)';
        context.beginPath();
        context.moveTo(apex.x, apex.y);
        context.lineTo(base.x + rx * 0.5, base.y - ry * 0.1);
        context.lineTo(base.x + rx * 0.12, base.y - ry * 0.1);
        context.closePath();
        context.fill();
        if (apex2) {
          context.fillStyle = col2;
          context.beginPath();
          context.moveTo(base.x - rx * 0.1, base.y - ry * 0.1);
          context.lineTo(apex2.x, apex2.y);
          context.lineTo(base.x + rx * 0.62, base.y - ry * 0.1);
          context.closePath();
          context.fill();
        }
        // Snow / lava cap.
        if (isl.kind === 'volcano') {
          context.fillStyle = PALETTE.lava;
          context.beginPath();
          context.arc(apex.x, apex.y + 2, Math.max(2, 5 * s), 0, TAU);
          context.fill();
          for (let i = 0; i < 3; i += 1) {
            const rise = ((time * 9 + i * 22) % 70);
            context.fillStyle = `rgba(120, 120, 120, ${Math.max(0, 0.4 - rise / 180).toFixed(2)})`;
            context.beginPath();
            context.arc(apex.x + Math.sin(i * 2.1) * 6 * s, apex.y - rise * s - 6 * s, (5 + rise * 0.25) * s, 0, TAU);
            context.fill();
          }
        } else if (isl.kind === 'peaks') {
          context.fillStyle = '#f4f8fb';
          context.beginPath();
          context.moveTo(apex.x - 9 * s, apex.y + 12 * s);
          context.lineTo(apex.x, apex.y);
          context.lineTo(apex.x + 9 * s, apex.y + 12 * s);
          context.lineTo(apex.x + 4 * s, apex.y + 7 * s);
          context.lineTo(apex.x, apex.y + 11 * s);
          context.lineTo(apex.x - 4 * s, apex.y + 7 * s);
          context.closePath();
          context.fill();
        }
      }
    }

    if (isl.kind === 'town' && s > 0.25) {
      for (const h of state.houses) {
        const p = project(v, h.x, 2, h.z);
        if (!p || p.s < 0.25) continue;
        const w = h.w * p.s;
        const hh = h.h * p.s;
        context.fillStyle = PALETTE.townWall;
        context.fillRect(p.x - w / 2, p.y - hh, w, hh);
        context.fillStyle = PALETTE.townRoof;
        context.beginPath();
        context.moveTo(p.x - w / 2 - 1, p.y - hh);
        context.lineTo(p.x, p.y - hh - w * 0.4);
        context.lineTo(p.x + w / 2 + 1, p.y - hh);
        context.closePath();
        context.fill();
      }
      // Lighthouse on the town's point.
      const lp = project(v, isl.x + isl.radius * 0.55, 0, isl.z + isl.radius * 0.3);
      if (lp && lp.s > 0.2) {
        const w = 9 * lp.s;
        const h = 34 * lp.s;
        context.fillStyle = PALETTE.lighthouse;
        context.fillRect(lp.x - w / 2, lp.y - h, w, h);
        context.fillStyle = '#d95f4b';
        context.fillRect(lp.x - w / 2, lp.y - h * 0.72, w, h * 0.14);
        context.fillRect(lp.x - w / 2, lp.y - h * 0.36, w, h * 0.14);
        context.fillStyle = '#ffd23f';
        context.beginPath();
        context.arc(lp.x, lp.y - h - 3 * lp.s, 3.5 * lp.s, 0, TAU);
        context.fill();
      }
    }

    if (s > 0.3) {
      for (const p of state.palms) {
        if (Math.abs(p.x - isl.x) > isl.radius || Math.abs(p.z - isl.z) > isl.radius) continue;
        const pp = project(v, p.x, 1, p.z);
        if (!pp || pp.s < 0.3) continue;
        const h = p.h * pp.s;
        context.strokeStyle = '#7a5a34';
        context.lineWidth = Math.max(1, 1.6 * pp.s);
        context.beginPath();
        context.moveTo(pp.x, pp.y);
        context.quadraticCurveTo(pp.x + p.lean * h, pp.y - h * 0.6, pp.x + p.lean * h * 1.4, pp.y - h);
        context.stroke();
        context.strokeStyle = PALETTE.grassDark;
        context.lineWidth = Math.max(1, 1.4 * pp.s);
        const tx = pp.x + p.lean * h * 1.4;
        const ty = pp.y - h;
        for (let a = 0; a < 4; a += 1) {
          const ang = -Math.PI * (0.15 + a * 0.22);
          context.beginPath();
          context.moveTo(tx, ty);
          context.quadraticCurveTo(tx + Math.cos(ang) * h * 0.5, ty + Math.sin(ang) * h * 0.5 - h * 0.12, tx + Math.cos(ang) * h * 0.85, ty + Math.sin(ang) * h * 0.85 + h * 0.18);
          context.stroke();
        }
      }
    }
    void time;
  }

  function drawRunway(v, state) {
    const corners = [
      project(v, -RUNWAY.halfWidth, 2.5, RUNWAY.zStart),
      project(v, RUNWAY.halfWidth, 2.5, RUNWAY.zStart),
      project(v, RUNWAY.halfWidth, 2.5, RUNWAY.zEnd),
      project(v, -RUNWAY.halfWidth, 2.5, RUNWAY.zEnd),
    ];
    if (corners.some((c) => c === null)) return;
    context.fillStyle = PALETTE.runway;
    context.beginPath();
    context.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < 4; i += 1) context.lineTo(corners[i].x, corners[i].y);
    context.closePath();
    context.fill();
    // Edge lines.
    context.strokeStyle = PALETTE.runwayLine;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(corners[0].x, corners[0].y);
    context.lineTo(corners[3].x, corners[3].y);
    context.moveTo(corners[1].x, corners[1].y);
    context.lineTo(corners[2].x, corners[2].y);
    context.stroke();
    // Centreline dashes.
    context.lineWidth = 2.5;
    for (let z = RUNWAY.zStart + 20; z < RUNWAY.zEnd - 10; z += 34) {
      const a = project(v, 0, 2.7, z);
      const b = project(v, 0, 2.7, z + 17);
      if (!a || !b) continue;
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.stroke();
    }
    // Threshold bars and the "09" at the approach end.
    for (const z of [RUNWAY.zStart + 6, RUNWAY.zEnd - 6]) {
      for (let i = -2; i <= 2; i += 1) {
        const a = project(v, i * 4.4 - 1.6, 2.7, z);
        const b = project(v, i * 4.4 + 1.6, 2.7, z);
        if (!a || !b) continue;
        context.strokeStyle = PALETTE.runwayLine;
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(a.x, a.y);
        context.lineTo(b.x, b.y);
        context.stroke();
      }
    }
    const num = project(v, 0, 2.7, RUNWAY.zStart + 42);
    if (num && num.s > 0.35) {
      context.save();
      context.translate(num.x, num.y);
      context.rotate(0);
      text('09', 0, 0, Math.max(10, 26 * num.s), PALETTE.runwayLine, 'center', 700);
      context.restore();
    }
    // Windsock and tower beside the strip.
    const sock = project(v, RUNWAY.halfWidth + 16, 2.5, RUNWAY.zStart + 60);
    if (sock && sock.s > 0.25) {
      context.strokeStyle = '#8b93a3';
      context.lineWidth = Math.max(1, 2 * sock.s);
      context.beginPath();
      context.moveTo(sock.x, sock.y);
      context.lineTo(sock.x, sock.y - 16 * sock.s);
      context.stroke();
      context.fillStyle = '#ff7a2a';
      context.beginPath();
      context.moveTo(sock.x, sock.y - 16 * sock.s);
      context.lineTo(sock.x + 13 * sock.s, sock.y - 13 * sock.s);
      context.lineTo(sock.x + 13 * sock.s, sock.y - 9 * sock.s);
      context.lineTo(sock.x, sock.y - 12 * sock.s);
      context.closePath();
      context.fill();
    }
    const tower = project(v, -RUNWAY.halfWidth - 22, 2.5, RUNWAY.zStart + 120);
    if (tower && tower.s > 0.25) {
      const w = 10 * tower.s;
      const h = 30 * tower.s;
      context.fillStyle = '#e8e2d4';
      context.fillRect(tower.x - w / 2, tower.y - h, w, h);
      context.fillStyle = '#123a5c';
      context.fillRect(tower.x - w / 2 - 2, tower.y - h - 6 * tower.s, w + 4, 7 * tower.s);
    }
    void state;
  }

  // ---- Rings and beacons ---------------------------------------------------
  function drawRings(v, state, time) {
    let nextSeen = false;
    for (const r of state.rings) {
      const p = project(v, r.x, r.y, r.z);
      if (!p || p.s < 0.02) continue;
      const rad = RING_RADIUS * p.s;
      if (rad < 2.5) continue;
      const isNext = !r.done && !r.missed && !nextSeen;
      if (isNext) nextSeen = true;
      const pulse = isNext ? 1 + 0.07 * Math.sin(time * 4) : 1;
      const radius = rad * pulse;
      let color = PALETTE.ring;
      let alpha = 0.9;
      if (r.done) { color = PALETTE.ringDone; alpha = 0.55; }
      else if (r.missed) { color = '#8b93a3'; alpha = 0.4; }
      context.save();
      if (isNext) {
        context.shadowColor = PALETTE.ringGlow;
        context.shadowBlur = 18;
      }
      context.globalAlpha = alpha;
      context.strokeStyle = color;
      context.lineWidth = Math.max(2, radius * 0.16);
      context.beginPath();
      context.arc(p.x, p.y, radius, 0, TAU);
      context.stroke();
      context.lineWidth = Math.max(1, radius * 0.05);
      context.strokeStyle = '#fff8e0';
      context.beginPath();
      context.arc(p.x, p.y, radius * 0.72, 0, TAU);
      context.stroke();
      context.restore();
      if (isNext) {
        context.fillStyle = PALETTE.ringGlow;
        context.beginPath();
        context.moveTo(p.x, p.y - radius - 14);
        context.lineTo(p.x - 7, p.y - radius - 26);
        context.lineTo(p.x + 7, p.y - radius - 26);
        context.closePath();
        context.fill();
      }
    }
    for (const b of state.beacons) {
      if (b.done) continue;
      const p = project(v, b.x, b.y, b.z);
      if (!p || p.s < 0.03) continue;
      const r = 16 * p.s * (1 + 0.1 * Math.sin(time * 3));
      if (r < 3) continue;
      context.save();
      context.shadowColor = PALETTE.beacon;
      context.shadowBlur = 16;
      context.fillStyle = PALETTE.beacon;
      context.beginPath();
      context.moveTo(p.x, p.y - r);
      context.lineTo(p.x + r * 0.7, p.y);
      context.lineTo(p.x, p.y + r);
      context.lineTo(p.x - r * 0.7, p.y);
      context.closePath();
      context.fill();
      context.restore();
      context.fillStyle = 'rgba(255, 95, 162, 0.16)';
      context.fillRect(p.x - 2, p.y - 120 * p.s, 4, 120 * p.s);
      if (p.s > 0.5) text(b.name, p.x, p.y - r - 10, 15, '#ffffff', 'center', 600);
    }
  }

  // ---- The plane -----------------------------------------------------------
  function drawPlaneShadow(v, state) {
    const groundY = 0.5;
    const p = project(v, state.plane.x, groundY, state.plane.z + 8);
    if (!p || p.s < 0.05) return;
    context.fillStyle = 'rgba(4, 20, 32, 0.20)';
    context.beginPath();
    context.ellipse(p.x, p.y, 34 * p.s, 9 * p.s, 0, 0, TAU);
    context.fill();
  }

  function drawPlane(state, time) {
    const plane = state.plane;
    const cx = FIELD.width / 2;
    const cy = FIELD.height / 2 + 148;
    const roll = plane.roll;
    context.save();
    context.translate(cx - roll * 26, cy - plane.pitch * 26);
    context.rotate(roll * 0.8);
    const flap = Math.sin(time * 40) * 0.5;
    // Propeller blur at the nose.
    context.fillStyle = 'rgba(255,255,255,0.28)';
    context.beginPath();
    context.ellipse(0, -118, 30 + flap * 4, 5, 0, 0, TAU);
    context.fill();
    context.fillStyle = '#2b2f36';
    context.beginPath();
    context.arc(0, -118, 5, 0, TAU);
    context.fill();
    // Main wings.
    context.fillStyle = PALETTE.planeWing;
    context.strokeStyle = 'rgba(20,30,44,0.55)';
    context.lineWidth = 2;
    for (const side of [-1, 1]) {
      context.beginPath();
      context.moveTo(side * 12, -28);
      context.lineTo(side * 152, 2);
      context.lineTo(side * 148, 16);
      context.lineTo(side * 14, 6);
      context.closePath();
      context.fill();
      context.stroke();
      // Wingtip band.
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.moveTo(side * 132, -1);
      context.lineTo(side * 152, 2);
      context.lineTo(side * 148, 16);
      context.lineTo(side * 130, 12);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.planeWing;
    }
    // Horizontal stabiliser.
    context.fillStyle = PALETTE.planeWing;
    for (const side of [-1, 1]) {
      context.beginPath();
      context.moveTo(side * 8, 52);
      context.lineTo(side * 58, 62);
      context.lineTo(side * 56, 72);
      context.lineTo(side * 9, 66);
      context.closePath();
      context.fill();
      context.stroke();
    }
    // Fuselage.
    const bodyGrad = context.createLinearGradient(-16, 0, 16, 0);
    bodyGrad.addColorStop(0, '#e8542f');
    bodyGrad.addColorStop(0.5, PALETTE.planeBody);
    bodyGrad.addColorStop(1, '#e8542f');
    context.fillStyle = bodyGrad;
    context.beginPath();
    context.moveTo(0, -118);
    context.bezierCurveTo(15, -100, 18, -60, 16, -10);
    context.bezierCurveTo(15, 30, 13, 55, 10, 74);
    context.quadraticCurveTo(0, 82, -10, 74);
    context.bezierCurveTo(-13, 55, -15, 30, -16, -10);
    context.bezierCurveTo(-18, -60, -15, -100, 0, -118);
    context.closePath();
    context.fill();
    context.stroke();
    // White cheatline.
    context.strokeStyle = 'rgba(255,255,255,0.85)';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(-14, -30);
    context.quadraticCurveTo(-15, 10, -11, 55);
    context.moveTo(14, -30);
    context.quadraticCurveTo(15, 10, 11, 55);
    context.stroke();
    // Canopy.
    context.fillStyle = PALETTE.canopy;
    context.beginPath();
    context.ellipse(0, -52, 10, 19, 0, 0, TAU);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.55)';
    context.beginPath();
    context.ellipse(-3, -58, 3.5, 8, -0.3, 0, TAU);
    context.fill();
    // Vertical fin.
    context.fillStyle = PALETTE.planeBody;
    context.beginPath();
    context.moveTo(-11, 72);
    context.lineTo(0, 34);
    context.lineTo(11, 72);
    context.closePath();
    context.fill();
    context.strokeStyle = 'rgba(20,30,44,0.55)';
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.moveTo(-6, 66);
    context.lineTo(0, 48);
    context.lineTo(6, 66);
    context.closePath();
    context.fill();
    // Registration.
    text('CS-01', 0, 62, 10, '#ffffff', 'center', 700);
    // Nav lights: red left, green right, blinking.
    const blink = 0.55 + 0.45 * Math.sin(time * 3.2);
    context.fillStyle = `rgba(255, 70, 60, ${blink.toFixed(2)})`;
    context.beginPath();
    context.arc(-150, 9, 4.5, 0, TAU);
    context.fill();
    context.fillStyle = `rgba(80, 255, 140, ${blink.toFixed(2)})`;
    context.beginPath();
    context.arc(150, 9, 4.5, 0, TAU);
    context.fill();
    context.restore();
  }

  function drawSpeedLines(state) {
    const speed = state.plane.speed;
    if (speed < 58) return;
    const alpha = Math.min(0.22, (speed - 58) * 0.012);
    context.strokeStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
    context.lineWidth = 1.5;
    const cx = FIELD.width / 2;
    const cy = FIELD.height / 2;
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * TAU + 0.31;
      const r0 = 300 + (i % 3) * 40;
      const len = 26 + (speed - 58) * 1.6;
      const x0 = cx + Math.cos(a) * r0;
      const y0 = cy + Math.sin(a) * r0 * 0.78;
      context.beginPath();
      context.moveTo(x0, y0);
      context.lineTo(x0 + Math.cos(a) * len, y0 + Math.sin(a) * len * 0.78);
      context.stroke();
    }
  }

  function drawRain(state, time) {
    if (!state.rain) return;
    context.strokeStyle = 'rgba(200, 220, 240, 0.30)';
    context.lineWidth = 1;
    for (let i = 0; i < 90; i += 1) {
      const x = ((i * 137.5 + time * 260) % 1360) - 40;
      const y = ((i * 89.3 + time * 520) % 860) - 30;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x - 7, y + 22);
      context.stroke();
    }
  }

  // ---- HUD -----------------------------------------------------------------
  function drawCompass(state) {
    const heading = state.plane.heading;
    const cx = FIELD.width / 2;
    const y = 14;
    panel(cx - 190, y, 380, 44);
    context.save();
    context.beginPath();
    context.roundRect(cx - 190, y, 380, 44, 10);
    context.clip();
    const pxPerRad = 380 / (Math.PI * 0.9);
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    for (let d = -180; d <= 180; d += 15) {
      const rel = wrapAngle((d * Math.PI) / 180 - heading);
      const x = cx + rel * pxPerRad;
      if (x < cx - 190 || x > cx + 190) continue;
      const major = d % 45 === 0;
      context.strokeStyle = major ? PALETTE.hudText : PALETTE.hudDim;
      context.lineWidth = major ? 2 : 1;
      context.beginPath();
      context.moveTo(x, y + 8);
      context.lineTo(x, y + (major ? 22 : 16));
      context.stroke();
      if (major) {
        const idx = ((d / 45) % 8 + 8) % 8;
        text(dirs[idx], x, y + 38, 13, PALETTE.hudText, 'center', 600);
      }
    }
    context.restore();
    // Centre caret + heading readout.
    context.fillStyle = PALETTE.hudAmber;
    context.beginPath();
    context.moveTo(cx - 7, y + 2);
    context.lineTo(cx + 7, y + 2);
    context.lineTo(cx, y + 11);
    context.closePath();
    context.fill();
    const deg = ((state.plane.heading * 180) / Math.PI % 360 + 360) % 360;
    text(`${String(Math.round(deg)).padStart(3, '0')}°`, cx, y + 56, 13, PALETTE.hudAmber, 'center', 700);
  }

  function drawFlightPanel(state) {
    const plane = state.plane;
    panel(16, 14, 216, 118);
    text('ALTITUDE', 30, 38, 12, PALETTE.hudDim, 'left', 600);
    text(`${fmt(plane.y / 0.12)} ft`, 218, 40, 22, PALETTE.hudText, 'right', 700);
    text('AIRSPEED', 30, 66, 12, PALETTE.hudDim, 'left', 600);
    text(`${fmt(plane.speed / 0.45)} kt`, 218, 68, 22, PALETTE.hudText, 'right', 700);
    const vs = plane.speed * Math.sin(plane.pitch) / 0.12 / 60;
    text('VERT SPEED', 30, 94, 12, PALETTE.hudDim, 'left', 600);
    text(`${vs >= 0 ? '+' : ''}${fmt(vs)} fpm`, 218, 96, 18, vs >= 0 ? PALETTE.hudGreen : PALETTE.hudAmber, 'right', 600);
    text('THROTTLE', 30, 120, 12, PALETTE.hudDim, 'left', 600);
    text(`${Math.round(plane.throttle * 100)}%`, 218, 122, 18, PALETTE.hudText, 'right', 600);
  }

  function drawScorePanel(state) {
    const total = state.rings.length + state.beacons.length;
    const got = state.ringsHit + state.beaconsHit;
    panel(FIELD.width - 232, 14, 216, 118);
    text('SCORE', FIELD.width - 218, 38, 12, PALETTE.hudDim, 'left', 600);
    text(fmt(state.score), FIELD.width - 30, 40, 22, PALETTE.hudText, 'right', 700);
    text(state.rings.length ? 'RINGS' : 'BEACONS', FIELD.width - 218, 66, 12, PALETTE.hudDim, 'left', 600);
    text(`${got} / ${total}`, FIELD.width - 30, 68, 22, PALETTE.hudText, 'right', 700);
    text('FUEL', FIELD.width - 218, 92, 12, PALETTE.hudDim, 'left', 600);
    bar(FIELD.width - 158, 82, 128, 12, state.plane.fuel / 100, state.plane.fuel < FUEL.lowAt ? PALETTE.hudRed : PALETTE.hudAmber);
    text('HULL', FIELD.width - 218, 120, 12, PALETTE.hudDim, 'left', 600);
    bar(FIELD.width - 158, 110, 128, 12, state.plane.hull / 100, state.plane.hull < 40 ? PALETTE.hudRed : PALETTE.hudGreen);
  }

  function drawAttitude(state) {
    const plane = state.plane;
    const cx = 108;
    const cy = FIELD.height - 108;
    const r = 54;
    panel(cx - 72, cy - 72, 144, 144);
    context.save();
    context.beginPath();
    context.arc(cx, cy, r, 0, TAU);
    context.clip();
    context.translate(cx, cy);
    context.rotate(-plane.roll);
    context.translate(0, plane.pitch * 130);
    context.fillStyle = '#3f8fd2';
    context.fillRect(-r - 4, -r - 140, (r + 4) * 2, r + 140);
    context.fillStyle = '#7a5a34';
    context.fillRect(-r - 4, 0, (r + 4) * 2, r + 140);
    context.strokeStyle = '#ffffff';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(-r, 0);
    context.lineTo(r, 0);
    context.stroke();
    context.lineWidth = 1.5;
    for (const off of [-24, 24]) {
      context.beginPath();
      context.moveTo(-14, off);
      context.lineTo(14, off);
      context.stroke();
    }
    context.restore();
    // Fixed aircraft symbol.
    context.strokeStyle = PALETTE.hudAmber;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(cx - 26, cy + 4);
    context.lineTo(cx - 8, cy - 2);
    context.lineTo(cx, cy + 4);
    context.lineTo(cx + 8, cy - 2);
    context.lineTo(cx + 26, cy + 4);
    context.stroke();
    // Rim and bank ticks.
    context.strokeStyle = PALETTE.hudText;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(cx, cy, r, 0, TAU);
    context.stroke();
    for (const deg of [-45, -20, 0, 20, 45]) {
      const a = (deg * Math.PI) / 180 - Math.PI / 2;
      context.beginPath();
      context.moveTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
      context.lineTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
      context.stroke();
    }
    // Bank pointer follows the roll.
    const pa = -plane.roll - Math.PI / 2;
    context.fillStyle = PALETTE.hudAmber;
    context.beginPath();
    context.moveTo(cx + Math.cos(pa) * (r - 13), cy + Math.sin(pa) * (r - 13));
    context.lineTo(cx + Math.cos(pa - 0.12) * (r - 4), cy + Math.sin(pa - 0.12) * (r - 4));
    context.lineTo(cx + Math.cos(pa + 0.12) * (r - 4), cy + Math.sin(pa + 0.12) * (r - 4));
    context.closePath();
    context.fill();
    text('ATTITUDE', cx, cy + r + 20, 11, PALETTE.hudDim, 'center', 600);
  }

  function drawThrottleGauge(state) {
    const plane = state.plane;
    const x = FIELD.width - 108;
    const cy = FIELD.height - 108;
    panel(x - 72, cy - 72, 144, 144);
    // Throttle lever.
    context.fillStyle = 'rgba(255,255,255,0.14)';
    context.fillRect(x - 34, cy - 48, 10, 96);
    const ty = cy + 48 - plane.throttle * 96;
    context.fillStyle = PALETTE.hudAmber;
    context.beginPath();
    context.roundRect(x - 40, ty - 5, 22, 10, 4);
    context.fill();
    text('THR', x - 29, cy + 66, 11, PALETTE.hudDim, 'center', 600);
    // Fuel gauge.
    text('FUEL', x + 30, cy - 40, 11, PALETTE.hudDim, 'center', 600);
    bar(x + 2, cy - 30, 58, 12, plane.fuel / 100, plane.fuel < FUEL.lowAt ? PALETTE.hudRed : PALETTE.hudAmber);
    text(`${Math.round(plane.fuel)}%`, x + 31, cy - 4, 14, PALETTE.hudText, 'center', 700);
    // Lives as little planes.
    for (let i = 0; i < 3; i += 1) {
      const lx = x + 4 + i * 22;
      const ly = cy + 26;
      context.fillStyle = i < plane.lives ? PALETTE.hudText : 'rgba(255,255,255,0.2)';
      context.beginPath();
      context.moveTo(lx, ly - 7);
      context.lineTo(lx + 8, ly + 5);
      context.lineTo(lx, ly + 2);
      context.lineTo(lx - 8, ly + 5);
      context.closePath();
      context.fill();
    }
    text('PLANES', x + 31, cy + 50, 11, PALETTE.hudDim, 'center', 600);
  }

  function drawTargetMarker(v, state) {
    const target = nextTargetOf(state);
    if (!target) return;
    const p = project(v, target.x, target.y, target.z);
    const plane = state.plane;
    const dx = target.x - plane.x;
    const dz = target.z - plane.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const label = target.kind === 'runway' ? 'RUNWAY' : target.kind === 'ring' ? 'NEXT RING' : target.name.toUpperCase();
    if (p && p.x > 30 && p.x < FIELD.width - 30 && p.y > 70 && p.y < FIELD.height - 90 && p.z > 0) {
      context.save();
      context.translate(p.x, p.y);
      context.rotate(Math.PI / 4);
      context.strokeStyle = PALETTE.ringGlow;
      context.lineWidth = 2.5;
      context.strokeRect(-11, -11, 22, 22);
      context.restore();
      text(`${label} · ${fmt(dist * 10)} m`, p.x, p.y - 20, 13, PALETTE.ringGlow, 'center', 700);
    } else {
      // Off-screen: an edge arrow pointing at the bearing.
      const bearing = Math.atan2(dx, dz);
      const rel = wrapAngle(bearing - plane.heading);
      const ang = Math.atan2(Math.sin(rel), Math.cos(rel));
      const ex = FIELD.width / 2 + Math.sin(ang) * 300;
      const ey = FIELD.height / 2 - 40 + -Math.cos(ang) * 220;
      const cx = clamp(ex, 60, FIELD.width - 60);
      const cy = clamp(ey, 90, FIELD.height - 160);
      context.save();
      context.translate(cx, cy);
      context.rotate(ang);
      context.fillStyle = PALETTE.ringGlow;
      context.beginPath();
      context.moveTo(0, -14);
      context.lineTo(10, 8);
      context.lineTo(-10, 8);
      context.closePath();
      context.fill();
      context.restore();
      text(`${label} · ${fmt(dist * 10)} m`, cx, cy + 26, 12, PALETTE.ringGlow, 'center', 700);
    }
  }

  function nextTargetOf(state) {
    for (const r of state.rings) if (!r.done && !r.missed) return { kind: 'ring', x: r.x, y: r.y, z: r.z };
    for (const b of state.beacons) if (!b.done) return { kind: 'beacon', name: b.name, x: b.x, y: b.y, z: b.z };
    return { kind: 'runway', x: RUNWAY.x, y: 8, z: (RUNWAY.zStart + RUNWAY.zEnd) / 2 };
  }

  function drawMessages(state, time) {
    let y = 190;
    for (const m of state.messages) {
      const alpha = clamp(m.ttl / 0.6, 0, 1);
      const color = m.kind === 'good' ? PALETTE.hudGreen : m.kind === 'bad' ? PALETTE.hudRed : PALETTE.hudAmber;
      context.globalAlpha = alpha;
      text(m.text, FIELD.width / 2, y, 26, color, 'center', 700);
      context.globalAlpha = 1;
      y += 34;
    }
    void time;
  }

  function drawWarnings(state, time) {
    const blink = Math.sin(time * 6) > 0;
    if (state.stall && blink) {
      text('STALL — PUSH THE NOSE DOWN', FIELD.width / 2, 130, 24, PALETTE.hudRed, 'center', 800);
    }
    if (state.lowFuel && blink) {
      text('LOW FUEL', FIELD.width - 124, 150, 18, PALETTE.hudRed, 'center', 800);
    }
    const plane = state.plane;
    if (!state.complete && plane.z > RUNWAY.zStart - 700 && plane.z < RUNWAY.zStart && plane.y < 90) {
      text('RUNWAY AHEAD — SLOW DOWN & DESCEND', FIELD.width / 2, 160, 20, PALETTE.hudGreen, 'center', 700);
    }
  }

  function drawMissionTag(state) {
    text(state.mission.name.toUpperCase(), FIELD.width / 2, FIELD.height - 22, 13, PALETTE.hudDim, 'center', 700);
    const t = state.elapsed;
    const mm = String(Math.floor(t / 60)).padStart(1, '0');
    const ss = String(Math.floor(t % 60)).padStart(2, '0');
    text(`${mm}:${ss}`, FIELD.width / 2, FIELD.height - 44, 13, PALETTE.hudDim, 'center', 600);
  }

  function drawVignette() {
    const grad = context.createRadialGradient(
      FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.42,
      FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.95,
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(2, 12, 24, 0.30)');
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  // ---- Screens ---------------------------------------------------------------
  function drawTitle(state, best, selectedMission, time) {
    context.fillStyle = 'rgba(4, 16, 28, 0.42)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('CORAL SKIES', FIELD.width / 2, 150, 72, '#ffffff', 'center', 800);
    text('— ISLAND HOPPER —', FIELD.width / 2, 186, 22, PALETTE.ringGlow, 'center', 600);
    text('Fly the island chain. Thread the rings. Bring her home.', FIELD.width / 2, 216, 18, PALETTE.hudText, 'center', 400);
    const cardW = 300;
    const cardH = 132;
    const gap = 24;
    const totalW = cardW * 3 + gap * 2;
    const x0 = (FIELD.width - totalW) / 2;
    const y0 = 268;
    MISSIONS.forEach((m, i) => {
      const x = x0 + i * (cardW + gap);
      const selected = i === selectedMission;
      context.fillStyle = selected ? 'rgba(255, 176, 32, 0.16)' : PALETTE.panel;
      context.strokeStyle = selected ? PALETTE.ringGlow : PALETTE.panelEdge;
      context.lineWidth = selected ? 2.5 : 1;
      context.beginPath();
      context.roundRect(x, y0, cardW, cardH, 12);
      context.fill();
      context.stroke();
      text(`${i + 1} · ${m.name.toUpperCase()}`, x + 20, y0 + 34, 20, '#ffffff', 'left', 700);
      // Tag wraps to at most two lines so it never runs past the card edge.
      const tagLines = [''];
      for (const word of m.tag.split(' ')) {
        const cur = tagLines[tagLines.length - 1];
        if (cur && (cur + ' ' + word).length > 30) tagLines.push(word);
        else tagLines[tagLines.length - 1] = cur ? cur + ' ' + word : word;
      }
      tagLines.slice(0, 2).forEach((line, li) => {
        text(line, x + 20, y0 + 62 + li * 18, 14, PALETTE.hudDim, 'left', 400);
      });
      const detail = m.id === 'ring-run' ? '8 rings · full tank' : m.id === 'island-tour' ? '4 beacons · low & slow' : '6 rings · gusts · half tank';
      text(detail, x + 20, y0 + 104, 14, PALETTE.hudText, 'left', 600);
      text(selected ? 'SELECTED' : 'PRESS ' + (i + 1), x + 20, y0 + 122, 12, selected ? PALETTE.ringGlow : PALETTE.hudDim, 'left', 700);
    });
    text('CONTROLS', FIELD.width / 2, 470, 16, PALETTE.hudDim, 'center', 700);
    text('↑ ↓ pitch      ← → bank & turn      SHIFT / CTRL throttle      Mouse: hold & steer', FIELD.width / 2, 496, 17, PALETTE.hudText, 'center', 400);
    text('SPACE start · P pause · M mute', FIELD.width / 2, 522, 17, PALETTE.hudText, 'center', 400);
    const pulse = 0.65 + 0.35 * Math.sin(time * 3);
    context.globalAlpha = pulse;
    text('PRESS SPACE OR CLICK TO FLY', FIELD.width / 2, 586, 24, PALETTE.ringGlow, 'center', 800);
    context.globalAlpha = 1;
    if (best > 0) text(`Best score: ${fmt(best)}`, FIELD.width / 2, 622, 16, PALETTE.hudDim, 'center', 600);
    text('A game of throttle and turn discipline — mind the fuel, mind the mountains.', FIELD.width / 2, 700, 14, PALETTE.hudDim, 'center', 400);
  }

  function drawPanelScreen(title, lines, prompt, accent) {
    context.fillStyle = 'rgba(4, 16, 28, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const w = 620;
    const h = 150 + lines.length * 36;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    panel(x, y, w, h);
    text(title, FIELD.width / 2, y + 72, 44, accent, 'center', 800);
    lines.forEach((line, i) => {
      text(line, FIELD.width / 2, y + 118 + i * 36, 20, PALETTE.hudText, 'center', 400);
    });
    text(prompt, FIELD.width / 2, y + h - 36, 20, PALETTE.ringGlow, 'center', 700);
  }

  // ---- Main draw -------------------------------------------------------------
  function draw(state, screen, best, opts) {
    const time = opts.time ?? 0;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#0b1c2c';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    const v = makeView(state.plane, screen);
    drawSkySea(v, state, time);
    drawSeaDetails(v, state, time);
    const sortedIslands = ISLANDS.slice().sort((a, b) => b.z - a.z);
    for (const isl of sortedIslands) drawIsland(v, isl, state, time);
    drawRunway(v, state);
    drawRings(v, state, time);

    if (screen === SCREEN_TITLE) {
      drawVignette();
      drawTitle(state, best, opts.selectedMission ?? 0, time);
      return;
    }
    drawPlaneShadow(v, state);
    drawPlane(state, time);
    drawSpeedLines(state);
    drawRain(state, time);
    drawVignette();

    drawCompass(state);
    drawFlightPanel(state);
    drawScorePanel(state);
    drawAttitude(state);
    drawThrottleGauge(state);
    if (screen === SCREEN_PLAY) drawTargetMarker(v, state);
    drawMessages(state, time);
    drawWarnings(state, time);
    drawMissionTag(state);
    if (screen === SCREEN_PAUSED) {
      drawPanelScreen('PAUSED', ['The islands will wait for you.'], 'Press P to resume', PALETTE.hudText);
    } else if (screen === SCREEN_OVER) {
      drawPanelScreen('OUT OF PLANES', [`Score ${fmt(state.score)}`, `Best ${fmt(best)}`], 'Press Space to fly again', PALETTE.hudRed);
    } else if (screen === SCREEN_COMPLETE) {
      const lines = [
        `Rings & beacons  ${fmt(state.score - SCORE.land - state.finalFuelBonus - state.finalTimeBonus)}`,
        `Landing  +${SCORE.land}`,
        `Fuel left  +${fmt(state.finalFuelBonus)}`,
        `Time bonus  +${fmt(state.finalTimeBonus)}`,
        `TOTAL  ${fmt(state.finalScore)}   ·   Best ${fmt(best)}`,
      ];
      drawPanelScreen('MISSION COMPLETE', lines, 'Press Space to fly again · 1 / 2 / 3 for another mission', PALETTE.hudGreen);
    }
  }

  /** Convert client (pointer) coordinates to playfield coordinates. */
  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * FIELD.width,
      y: ((clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField };
}
