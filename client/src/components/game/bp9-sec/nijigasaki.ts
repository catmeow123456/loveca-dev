import {
  type C,
  type P,
  type StageLayout as Layout,
  p,
  box,
  inter,
  lerp,
  quad,
  PI,
  tau,
  sin,
  cos,
  clamp,
  smooth,
  out,
  mix,
  time,
  u,
  max,
  min,
  rng,
  halo,
  gloss,
  stroke,
  withAlpha,
  local,
  card,
  rim,
  glint,
  motes,
  trail,
  beam,
  heart,
  vignette,
  rgba,
  rounded,
  dot,
} from './drawing';
import type { Bp9Cue as Cue } from '@/lib/bp9Sec';

const rose = '#ff8bbd',
  ice = '#8ceeff',
  gold = '#f7cb72',
  warm = '#ffefbd',
  blue = '#67c8ff';
const inks: Record<string, string> = {
  PINK: '#ff579e',
  PURPLE: '#b181ff',
  BLUE: '#57b8ff',
  GREEN: '#75ecac',
  YELLOW: '#ffe362',
  RED: '#ff5758',
  ORANGE: '#ff9e4a',
  GRAY: '#dbdce2',
};
function square(c: C, at: P, s: number, col: string, amt: number) {
  if (amt <= 0 || s <= 0) return;
  c.fillStyle = rgba(col, amt);
  c.fillRect(at.x - s / 2, at.y - s / 2, s, s);
}
// A single public command can include entry into LIVE and its immediate exit.
// Render the two recorded legs in order; never use a hidden hand as the texture.
export function place(c: C, cue: Extract<Cue, { kind: 'place' }>, t: number, l: Layout) {
  const rin = cue.actor === 'rina',
    side = l.side === 'self' ? 1 : -1,
    table = l.slots[cue.slot];
  if (!l.wait.w || !l.live.w || !table.w) return;
  const w = table.w;
  const pile = box(l.wait.x, l.wait.y, min(l.wait.w, l.wait.h * 0.735));
  // PlayerArea draws a portrait texture inside a -90° LIVE wrapper.
  // Anchor the scan, light and rim on its horizontal footprint, then turn back for the pile.
  const width = min(l.live.w / 1.4, l.live.h);
  const slot = box(l.live.x, l.live.y, width * 1.4, width);
  const upright = box(slot.x, slot.y, width);
  const hand = l.origin?.w
    ? l.origin
    : box(
        l.hand.w ? l.hand.x : l.w * 0.5,
        l.hand.w ? l.hand.y : side > 0 ? l.h - 34 : 36,
        min(w * 0.72, 62)
      );
  const from = cue.from === 'HAND' ? hand : pile;
  const returns = cue.toWaiting && t >= 493;
  const a = returns ? upright : from,
    b = returns ? pile : upright;
  const phase = returns ? smooth(t, 493, 917) : smooth(t, 4, 337);
  const crest = sin(phase * PI);
  const bend = p(
    mix(a.x, b.x, 0.5),
    side > 0
      ? min(a.y, b.y) - w * (returns ? 0.69 : 0.29)
      : max(a.y, b.y) + w * (returns ? 0.69 : 0.29)
  );
  if (!rin && !returns) {
    bend.x = side > 0 ? max(14, a.x - w * 0.88) : min(l.w - 14, a.x + w * 0.88);
    bend.y = mix(a.y, b.y, 0.39);
  }
  const pos = quad(a, bend, b, phase),
    dest = inter(a, b, phase);
  const lift = crest * (rin ? 0.27 : 0.21) + 0.092 * time(t, 272, 350, 352, 445);
  const size = dest.w + lift * min(w, 135);
  const print = box(pos.x, pos.y, size);
  const tone = rin ? rose : gold;
  const at = time(t, 155, 299, 518, 753),
    air = time(t, 0, 145, 688, 945);
  const edge = time(t, 732, 901, 905, 975);
  vignette(c, l, slot, rin ? '#19102c' : '#060c2c', 0.27 * air, w * 3.7);
  halo(c, slot.x, slot.y, w * 1.64, w * 1.1, rin ? '#311736' : '#132456', 0.83 * at);
  halo(c, slot.x, slot.y, w * 1.16, w * 0.68, tone, 0.62 * at);
  halo(c, slot.x, slot.y + slot.h * 0.48 * side, w * 0.98, w * 0.084, tone, 0.88 * at);
  if (rin) {
    // A two-tone scan across the actual LIVE slot. Tiny pixel steps linger on
    // the outside of the curve, away from the public print.
    const route = phase + 0.32 * smooth(t, 324, 455) * (returns ? 0 : 1);
    for (let j = 0; j < 20; j++) {
      const v = route - j * 0.023;
      if (v < 0 || v > 1) continue;
      const q = quad(a, bend, b, v),
        amp = 1 - j / 20;
      q.y += side * (rng(j + 7) - 0.5) * w * 0.26;
      square(c, q, (2 + rng(j) * 4.2) * amp, j % 3 === 1 ? ice : rose, amp * air);
    }
    trail(c, a, bend, b, phase, 2.4, ice, 0.83 * crest, 0.42);
    const scan = u(t, 187, 599);
    for (const sideX of [-1, 1]) {
      const x = slot.x + sideX * (slot.w * 0.61 + (1 - at) * 13);
      for (const end of [-1, 1]) {
        const y = slot.y + end * (slot.h * 0.5 + 1);
        c.beginPath();
        c.moveTo(x - sideX * 5, y);
        c.lineTo(x, y);
        c.lineTo(x, y - end * 7);
        stroke(c, end === 1 ? ice : rose, 1.6, at);
      }
    }
    const y = slot.y + slot.h * (scan - 0.5);
    halo(c, slot.x, y, slot.w * 1.35, 9, ice, at * 0.75);
  } else {
    const top = p(slot.x - side * w * 0.77, slot.y - side * w * 2.03);
    beam(
      c,
      top,
      p(slot.x + side * w * 0.1, slot.y + side * w * 0.74),
      3,
      w * 0.68,
      '#ffeac4',
      at,
      true
    );
    beam(c, p(top.x + side * w * 0.97, top.y), slot, 3, w * 0.48, blue, 0.66 * at, true);
    motes(c, slot, w * 1.75, w, 21, t / 975, warm, at, -9 * side, -37 * side);
    trail(c, a, bend, b, phase, 4.6, blue, 0.82 * crest, 0.53);
    trail(c, a, p(bend.x + 12, bend.y + side * w * 0.34), b, phase, 1.63, '#ffeead', crest, 0.49);
    for (let j = 0; j < 7; j++) {
      const v = phase - j * 0.068;
      if (v <= 0) continue;
      const q = quad(a, bend, b, v);
      gloss(
        c,
        q.x,
        q.y + 8 * sin(26 * v),
        2.2 + 3 * rng(22 + j),
        warm,
        crest * (1 - j / 8),
        0.83,
        -0.12
      );
    }
  }
  const dir = Math.sign(b.x - a.x);
  const angle = (-PI / 2) * (returns ? 1 - phase : phase) + dir * crest * 0.105;
  card(
    c,
    print,
    l.images.get(cue.print),
    angle,
    0.81 * crest + 0.06 * at,
    returns ? u(t, 590, 880) : u(t, 204, 487),
    tone,
    dir * 0.21 * crest
  );
  local(c, print.x, print.y, angle, 1, 1, () => {
    rim(c, box(0, 0, print.w, print.h), tone, time(t, 212, 339, 441, 589), side);
  });
  if (rin) {
    const scan = u(t, 187, 599),
      y = slot.y + slot.h * (scan - 0.5);
    halo(c, slot.x, y, slot.w * 0.81, 2.5, '#f2fffe', at * 0.93);
    square(c, p(slot.x + slot.w * 0.61, y), 4.1, '#fffffe', at);
  } else
    gloss(
      c,
      slot.x - 0.42 * slot.w,
      slot.y - 0.45 * slot.h,
      14,
      warm,
      time(t, 212, 324, 339, 509),
      1.51,
      -0.15
    );
  if (returns) {
    rim(c, pile, tone, edge);
    halo(c, pile.x, pile.y, pile.w * 1.22, pile.h * 0.9, tone, edge * 0.27);
    gloss(c, pile.x - 0.28 * pile.w, pile.y + 0.39 * pile.h, 10, tone, edge, 1.2);
  }
}

// Small black-glass badge, modelled on the soft cat ears on this print.
// Its expression comes from a 23 x 11 light grid with one shared scan.
const eye = (x: number, y: number) => Math.abs(Math.abs(x) - 6) === y - 2 && y <= 4;
function pixels(x: number, y: number, success: boolean, wink: boolean, open: number) {
  const d = Math.abs(x);
  if (!success) return (d === 6 && y >= 3 && y <= 4) || (y === 7 && d < 2) ? 1 : 0;
  if (open < 0.52) return y === 4 && d >= 4 && d <= 8 ? 1 : 0;
  if (d >= 8 && d <= 10 && (y === 6 || y === 7)) return 0.42;
  if (wink && x > 0 && y < 6)
    return (x === 4 + Math.abs(y - 4) * 2 && y >= 2) || (x === 5 + Math.abs(y - 4) * 2 && y >= 2)
      ? 1
      : 0;
  if (eye(x, y) || (eye(x, y - 1) && d > 4 && d < 8)) return 1;
  if ((d === 3 && y === 6) || (d === 0 && y === 6) || ((d === 2 || d === 1) && y === 7)) return 1;
  return 0;
}
function ledPanel(
  c: C,
  mid: P,
  width: number,
  ink: string,
  success: boolean,
  wink: boolean,
  t: number,
  amount: number
) {
  const z = width / 200,
    height = 94;
  const enter = out(u(t, 0, 188)),
    tail = smooth(t, 455, 664);
  const warp = 1 - 0.15 * (1 - enter) - 0.15 * tail;
  const light = time(t, 62, 161, 421, 590);
  const reveal = out(u(t, 32, 226));
  const eyeOn = smooth(t, 110, 207);
  const colored = success ? ink : '#86b5cd';
  withAlpha(c, amount, () =>
    local(c, mid.x, mid.y, 0, warp * z, z * warp * (0.54 + 0.46 * enter), () => {
      c.save();
      // Ears and rubber surround are behind the glass. Keep the ears small
      // so the recognisable features survive downscaling.
      for (const d of [-1, 1]) {
        local(c, d * 69, -32, d * 0.067, d, 1, () => {
          const ear = new Path2D('M-30 -6 L5 -34 Q15 -41 18 -24 L23 1 Z');
          c.fillStyle = '#51536d';
          c.fill(ear);
          c.strokeStyle = '#f2e7fe';
          c.lineWidth = 2.1;
          c.stroke(ear);
          c.fillStyle = colored;
          c.beginPath();
          c.moveTo(-10, -13);
          c.lineTo(9, -28);
          c.lineTo(13, -12);
          c.fill();
          halo(c, 4, -18, 17, 12, colored, 0.62 * light);
        });
      }
      c.shadowBlur = 18;
      c.shadowOffsetY = 9;
      c.shadowColor = '#0a0820da';
      rounded(c, 0, 2, 201, height + 1, 21);
      c.fillStyle = '#242036';
      c.fill();
      c.restore();
      const bevel = c.createLinearGradient(0, -48, 0, 49);
      for (const [j, col] of [
        [0, '#faf8ff'],
        [0.07, '#ccc8e4'],
        [0.17, '#807b97'],
        [0.38, '#b2abc6'],
        [0.78, '#756881'],
        [0.93, '#e5d5f2'],
        [1, '#6b6286'],
      ] as const)
        bevel.addColorStop(j, col);
      rounded(c, 0, 0, 200, height, 20);
      c.fillStyle = bevel;
      c.fill();
      stroke(c, '#eae3ff', 1.14);
      rounded(c, 0, -1, 191, height - 9, 16);
      c.fillStyle = '#1b1832';
      c.fill();
      stroke(c, '#5f5578', 1.7);
      rounded(c, 0, -1, 184, height - 14, 14);
      const glass = c.createLinearGradient(-48, -47, 3, 57);
      glass.addColorStop(0, '#322440');
      glass.addColorStop(0.53, '#0b1024');
      glass.addColorStop(1, '#171227');
      c.fillStyle = glass;
      c.fill();
      stroke(c, colored, 0.8, 0.67);
      c.save();
      c.clip();
      const travel = mix(-119, 139, reveal);
      halo(c, travel, -1, 19, 87, colored, 0.5 * (1 - reveal));
      halo(c, 0, -9, 111, 60, colored, (success ? 0.21 : 0.09) * light);
      for (let x = -11; x <= 11; x++)
        for (let y = 0; y < 11; y++) {
          const q = p(x * 7.35, (y - 5) * 6.87 - 1);
          const isOn = pixels(x, y, success, wink && t > 242, eyeOn);
          const power = light * isOn * smooth(travel, q.x - 32, q.x + 1);
          if (power > 0.01) {
            const col = isOn === 0.42 ? '#ff6f96' : colored;
            halo(c, q.x, q.y, 13, 12, col, 0.76 * power);
            dot(c, q.x, q.y, 3.12, col, power);
            dot(c, q.x - 0.26, q.y - 0.3, 1.95, '#fffafc', power * 0.93);
          } else dot(c, q.x, q.y, 1.65, '#b9a5ce', 0.135);
        }
      const gleam = c.createLinearGradient(-84, -26, -10, 12);
      gleam.addColorStop(0, '#fffaff2b');
      gleam.addColorStop(0.56, '#ffffff07');
      gleam.addColorStop(0.58, '#ffffff13');
      gleam.addColorStop(0.76, '#ffffff00');
      gleam.addColorStop(1, '#ffffff00');
      c.fillStyle = gleam;
      c.fillRect(-91, -43, 182, 90);
      c.restore();
      for (const x of [-74, 74]) {
        dot(c, x, 43, 1.66, '#2b2748');
        dot(c, x - 0.24, 42, 0.77, '#ffffff', 0.68);
      }
      for (let j = -2; j <= 2; j++) dot(c, j * 5, 43, 1.06, j === 0 ? colored : '#4c4459');
      halo(c, -13, -46, 72, 3, '#fffefe', light * 0.71);
      if (success) gloss(c, 78, -38, 11, colored, time(t, 184, 282, 341, 481), 1.14, 0.18);
    })
  );
}

export function color(c: C, cue: Extract<Cue, { kind: 'color' }>, t: number, l: Layout) {
  const b = l.slots[cue.slot];
  if (!b.w) return;
  const w = b.w,
    dir = l.side === 'self' ? 1 : -1;
  // Lengthen the stable expression, keeping the initial scan and fall snappy.
  t -= min(103, max(0, t - 291) * 0.48);
  const ink = inks[cue.color] ?? '#f9fbff';
  const width = clamp(w * 1.69, 90, 178);
  const fade = time(t, 0, 146, 488, 806),
    amt = time(t, 0, 112, 477, 666);
  const marker = p(b.x, b.y - dir * (0.5 * b.h + width * 0.274 + 5));
  const mid = p(
    marker.x,
    marker.y + dir * w * (0.28 * (1 - out(u(t, 0, 201))) + 0.22 * smooth(t, 465, 665))
  );
  const tone = cue.earned ? ink : '#5884ac';
  const energy = cue.earned ? 1 : 0.41;
  vignette(c, l, mid, '#080d2b', fade * (cue.earned ? 0.32 : 0.16), w * 4.7);
  halo(c, mid.x, mid.y, width * 1.54, width * 0.68, '#110f31', fade * 0.9);
  halo(c, mid.x, mid.y, width * 0.86, width * 0.69, tone, 0.76 * fade * energy);
  halo(c, mid.x, mid.y + dir * width * 0.246, width * 0.63, 8, tone, fade * 0.69);
  rim(c, b, tone, time(t, 43, 251, 534, 793) * energy, -1);
  const sweep = u(t, 16, 244);
  for (const d of [-1, 1]) {
    const anchor = p(b.x + d * w * 0.421, b.y - dir * b.h * 0.49);
    const end = p(mid.x + d * width * 0.31, mid.y + dir * width * 0.145);
    for (let j = 0; j < 5; j++) {
      const q = sweep * 1.47 - j * 0.086;
      if (q > 1 || q < 0) continue;
      square(c, lerp(anchor, end, q), 3.75 - j * 0.39, tone, amt * (1 - j / 6));
    }
  }
  ledPanel(c, mid, width, ink, cue.earned, cue.color === 'PURPLE', t, amt);
  if (!cue.earned) return;
  const dest = p(b.x - w * 0.51 - 12, b.y - b.h * 0.5 + 13);
  const bend = p(b.x - 0.65 * w, mid.y - dir * 0.19 * w);
  const k = smooth(t, 493, 742);
  const a = time(t, 462, 534, 726, 813);
  const burst = time(t, 584, 702, 729, 818);
  if (a > 0) {
    const here = quad(marker, bend, dest, k);
    for (let j = 0; j < 17; j++) {
      const phase = u(t, 422 + j * 0.91, 566 + j * 0.65);
      const off = p(
        mid.x + width * (rng(j + 11) - 0.5) * 0.78,
        mid.y + width * (rng(j + 52) - 0.5) * 0.32
      );
      square(c, lerp(off, here, phase), 3 + 2 * rng(j), ink, sin(phase * PI));
    }
    trail(c, marker, bend, dest, k, 3.3, ink, a, 0.58);
    halo(c, here.x, here.y, w * 0.52, w * 0.43, ink, 0.71 * a);
    heart(c, here.x, here.y, max(12, w * 0.142) * (1 + 0.13 * sin(k * PI) - 0.46 * k), ink, a);
    gloss(c, here.x - w * 0.121, here.y - 8, 8, '#ffedde', a, 1.18, -0.1);
    gloss(c, dest.x, dest.y, 17, '#ffffea', burst, 1.45, 0.07);
  }
  glint(c, b, u(t, 440, 805), ink, 0.44);
}

// The single sweep picks out the clock markings on Shizuku's print.
// Lamps correspond to the projected increase, not to placement attempts.
function footLamp(c: C, base: P, z: number, k: number, lit: number, slant: number) {
  withAlpha(c, k, () =>
    local(c, base.x, base.y, slant, z, z, () => {
      const body = c.createLinearGradient(-13, 0, 13, 2);
      body.addColorStop(0, '#ad8052');
      body.addColorStop(0.24, '#62412e');
      body.addColorStop(0.62, '#172846');
      body.addColorStop(1, '#c48845');
      c.beginPath();
      c.moveTo(-12, 0);
      c.lineTo(-9, 8);
      c.quadraticCurveTo(0, 11, 9, 8);
      c.lineTo(12, 0);
      c.fillStyle = body;
      c.fill();
      stroke(c, gold, 0.94, 0.95);
      c.beginPath();
      c.ellipse(0, 0, 12, 6.4, 0, 0, tau);
      c.fillStyle = '#222640';
      c.fill();
      stroke(c, warm, 1.11, 0.92);
      c.beginPath();
      c.ellipse(0, 0, 9.1, 4.7, 0, 0, tau);
      c.fillStyle = rgba('#fff1a3', 0.27 + 0.73 * lit);
      c.fill();
      halo(c, 0, -1, 28, 24, '#ffbf60', lit * 0.97);
      halo(c, 0, -1, 27, 3.68, '#fffde7', lit);
      gloss(c, 0, -1, 10, warm, lit, 1.66);
    })
  );
}
function dial(c: C, mid: P, w: number, sign: number, t: number, amount: number) {
  const start = PI * 1.232,
    end = PI * 1.768,
    r = w * 1.183,
    step = (end - start) / 20;
  const turn = out(u(t, 64, 542)),
    a = mix(start, end, turn);
  withAlpha(c, amount, () =>
    local(c, mid.x, mid.y, 0, 1, sign, () => {
      const grad = c.createLinearGradient(-w, 0, w, 0);
      grad.addColorStop(0, '#74bde300');
      grad.addColorStop(0.21, '#9bd8ff');
      grad.addColorStop(0.54, '#ffffff');
      grad.addColorStop(0.77, '#fcd588');
      grad.addColorStop(1, '#fad99300');
      c.beginPath();
      c.arc(0, 0, r + 0.1 * w, start, end);
      c.arc(0, 0, r - 0.14 * w, end, start, true);
      c.closePath();
      c.fillStyle = rgba('#132452', 0.72);
      c.fill();
      stroke(c, grad, 0.94, 0.89);
      c.beginPath();
      c.arc(0, 0, r + 0.056 * w, start, end);
      stroke(c, grad, 1.6, 0.79);
      c.beginPath();
      c.arc(0, 0, r - 0.101 * w, start, a);
      stroke(c, '#ffe6a2', 1.74, 0.94);
      for (let j = 0; j <= 20; j++) {
        const axis = start + step * j,
          q = cos(axis),
          v = sin(axis);
        const r1 = r + w * 0.026,
          r2 = r1 - w * (j % 5 === 0 ? 0.127 : j % 2 === 0 ? 0.083 : 0.045);
        const passed = axis <= a;
        c.beginPath();
        c.moveTo(r1 * q, r1 * v);
        c.lineTo(r2 * q, r2 * v);
        stroke(c, passed ? warm : '#9fcef2', j % 5 === 0 ? 2 : 1.04, passed ? 1 : 0.57);
        if (j % 5 === 0)
          dot(c, (r2 - 0.044 * w) * q, (r2 - 0.044 * w) * v, 1.5, passed ? gold : blue);
      }
      const k = time(t, 39, 126, 451, 588);
      const x = r * cos(a),
        y = r * sin(a);
      c.beginPath();
      c.moveTo(x * 0.48, y * 0.48);
      c.lineTo(x * 1.029, y * 1.029);
      stroke(c, warm, 1.9, k);
      halo(c, x, y, 0.31 * w, 0.16 * w, '#ffbe40', k);
      gloss(c, x, y, w * 0.123, warm, k, 1.44, -0.15);
    })
  );
}
export function footlights(c: C, cue: Extract<Cue, { kind: 'blade' }>, t: number, l: Layout) {
  const b = l.slots[cue.slot];
  if (!b.w || !cue.n) return;
  const dir = l.side === 'self' ? 1 : -1;
  const w = b.w,
    count = cue.n;
  const base = p(b.x, b.y + dir * (0.5 * b.h + 0.029 * w));
  const blueIn = time(t, 0, 146, 485, 847),
    edge = time(t, 115, 301, 565, 863);
  const glow = time(t, 125, 378, 494, 860);
  const hand = time(t, 0, 158, 483, 703);
  const n = count;
  const focus = p(b.x, b.y - dir * 0.46 * w);
  vignette(c, l, focus, '#060f2c', 0.47 * blueIn, w * 4.51);
  halo(c, focus.x, focus.y, w * 2.32, w * 1.94, '#123a68', blueIn * 0.86);
  halo(c, b.x, b.y, w * 1.5, w * 1.58, '#19326c', blueIn * 0.8);
  // Cross light from the wings; the blue stays at the edge of the stage.
  for (const d of [-1, 1]) {
    const top = p(b.x + d * w * 1.82, b.y - dir * w * 2.43),
      bottom = p(b.x - d * w * 0.26, b.y + dir * w * 1.14);
    beam(c, top, bottom, 0.049 * w, 0.86 * w, blue, blueIn * 0.71, true);
    beam(
      c,
      p(top.x + d * 0.18 * w, top.y),
      p(bottom.x + d * 0.44 * w, bottom.y),
      0.03 * w,
      0.33 * w,
      '#b4ecff',
      blueIn * 0.44,
      true
    );
    halo(
      c,
      b.x + d * w * 0.86,
      b.y + dir * w * 0.3,
      w * 0.98,
      w * 0.14,
      blue,
      0.52 * edge,
      -d * dir * 1.21
    );
    const adjacent = Object.values(l.slots).find(
      (el) => el.w && Math.sign(el.x - b.x) === d && Math.abs(el.x - b.x) < w * 1.85
    );
    if (adjacent?.w) rim(c, adjacent, '#9fc7ff', edge * 0.54, adjacent.x < b.x ? 1 : -1);
  }
  dial(c, p(b.x, b.y + dir * w * 0.025), w, dir, t, hand);
  const hit = p(b.x, b.y - dir * 0.49 * w);
  const footY = base.y - dir * w * 0.025;
  halo(c, b.x, footY, w * 1.32, w * 0.36, '#f8a040', glow * 0.83);
  halo(c, b.x, footY, w * 1.08, w * 0.048, warm, glow * 0.92);
  for (let i = 0; i < n; i++) {
    const d = (i - (n - 1) * 0.5) * min(0.48, 1.28 / n);
    const at = 127 + (n === 1 ? 66 : i * min(91, 256 / (n - 1)));
    const strength = time(t, at, at + 103, max(563, at + 112), 824);
    const punch = time(t, at, at + 69, at + 91, at + 204);
    const curr = p(base.x + w * d, footY + dir * w * (d * d * 0.17));
    const top = p(hit.x + w * d * 1.39, hit.y - dir * w * 0.93);
    beam(c, curr, top, w * 0.036, w * 0.501, '#ffdc91', strength * 0.86);
    beam(c, curr, lerp(top, hit, 0.54), w * 0.02, w * 0.17, '#fffbda', strength * 0.86);
    halo(c, curr.x, curr.y, w * 0.49, w * 0.47, '#ff9e41', strength * 0.85);
    halo(
      c,
      curr.x,
      curr.y - dir * w * 0.33,
      w * 0.29,
      w * 0.74,
      '#fff29c',
      strength * 0.43,
      -d * dir * 0.36
    );
    footLamp(
      c,
      curr,
      clamp(w / 103, 0.64, 1.25),
      edge,
      strength,
      PI * (dir === 1 ? 0 : 1) - d * 0.27 * dir
    );
    gloss(c, curr.x, curr.y, 20, warm, punch, 1.45, 0.18);
    const k = u(t, at, at + 402);
    const high = p(curr.x + d * w * 0.56, curr.y - dir * w * (1.45 + k * 0.28));
    trail(
      c,
      curr,
      p(curr.x + d * w * 0.65, curr.y - dir * w * 0.8),
      high,
      k,
      0.93,
      warm,
      sin(k * PI) * 0.82,
      0.37
    );
  }
  // Shadow keeps the artwork legible in the cross lights, while leaving
  // the kerbs and the gold edge of the sleeve lit.
  c.save();
  c.globalCompositeOperation = 'destination-out';
  const mask = c.createRadialGradient(
    b.x,
    b.y - dir * 0.16 * w,
    w * 0.1,
    b.x,
    b.y - dir * 0.16 * w,
    w * 0.67
  );
  mask.addColorStop(0, '#000000fa');
  mask.addColorStop(0.66, '#000000ad');
  mask.addColorStop(1, '#00000000');
  rounded(c, b.x, b.y, b.w, b.h, b.w * 0.056, b.frame);
  c.fillStyle = mask;
  c.fill();
  c.restore();
  rim(c, b, gold, edge, -1);
  glint(c, b, u(t, 314, 702), warm, 0.43);
  motes(
    c,
    p(b.x, b.y + 0.21 * w * dir),
    w * 1.91,
    w * 1.63,
    37,
    u(t, 116, 863),
    warm,
    glow,
    7,
    -dir * 0.55 * w
  );
  gloss(
    c,
    b.x - 0.46 * w,
    b.y - dir * 0.633 * w,
    w * 0.19,
    warm,
    time(t, 288, 441, 463, 758),
    1.52,
    -0.17
  );
}
