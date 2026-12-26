import { black, ivory, glow, kit, seed, glyph, tau } from './ink';
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ramp = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const smooth = (x: number) => x * x * (3 - 2 * x);
const ease = (x: number) => 1 - (1 - x) ** 3;
const lerp = (a: number, b: number, f: number) => a + (b - a) * f;
const wave = (a: number, f = 1) => Math.sin(a * tau * f);
const contacts = [
  [348, 286, -0.29, 1.18],
  [694, 338, 0.4, 1.24],
  [74, 566, 0.35, 1.17],
  [850, 85, -0.24, 1.18],
  [471, 62, 0.12, 1.15],
  [214, 175, -0.5, 1.26],
  [960, 410, 0.28, 1.29],
  [415, 610, 0.23, 1.19],
  [81, 246, -0.2, 1.27],
  [716, 530, -0.31, 1.39],
  [515, 317, 0.17, 1.21],
  [491, 257, -0.12, 1.84],
];

const beats = [3.37, 3.69, 3.9, 4.03, 4.14, 4.24, 4.33, 4.4, 4.46, 4.52, 4.58, 5.27];
export const MAX_PROJECTILES = beats.length;
export const CANNON_DURATION_MS = 4050;

// The full list stays in the normal timed reveal. A short volley samples at most 12
// temporary faces and reserves the last one for the delayed close-up.
export function createCannonScene(
  c: CanvasRenderingContext2D,
  receiver: boolean,
  background: HTMLImageElement,
  setsuna: HTMLImageElement,
  shizuku: HTMLImageElement | undefined,
  energy: HTMLImageElement[]
) {
  const hits = [...beats.slice(0, energy.length - 1), beats[beats.length - 1]];
  const shots = hits.map((v) => v - 0.48);
  const stack = [...contacts.slice(0, energy.length - 1), contacts[contacts.length - 1]];
  const { at, end, fade, poly, box, oval, sparkle, grad } = kit(c);
  const text = glyph.bind(null, c);
  function vista(t: number, zoom = 1, pan = 0) {
    at(500, 320, 0, zoom);
    c.drawImage(background, -600 + pan + 8 * wave(t * 0.12), -410, 1200, 800);
    end();
    // Two layers of drifting light motes.
    for (let i = 0; i < 46; i++) {
      const x = ((90 + seed(i + 1) * 1170 + t * (11 + seed(i + 60) * 23)) % 1170) - 70;
      const y = ((1000 + seed(i + 321) * 740 - t * 24) % 740) - 20;
      fade(0.62 + 0.35 * wave(t * 0.52 + i));
      if (i % 9 === 2) sparkle(x, y, 5 + seed(i) * 9, ivory);
      else oval(x, y, 1 + seed(i) * 2, 1 + seed(i) * 2, '#fff5d7d6');
      end();
    }
  }
  function sheet(
    img: HTMLImageElement,
    x: number,
    y: number,
    angle: number,
    s: number,
    h = s,
    light: number | null = null
  ) {
    at(x, y, angle, s, h);
    if (light !== null) {
      box(-145, -195, 300, 420, 15, '#100d284f');
    }
    c.save();
    c.beginPath();
    c.roundRect(-148, -209, 296, 418, 13);
    c.clip();
    c.drawImage(img, -148, -209, 296, 418);
    c.restore();
    box(-148, -209, 296, 418, 13, null, ivory, 1.8);
    if (light !== null && light > 0 && light < 1) {
      c.save();
      c.beginPath();
      c.roundRect(-148, -209, 296, 418, 12);
      c.clip();
      const u = light * 630 - 320;
      box(
        -150,
        -210,
        300,
        420,
        0,
        grad(
          u - 58,
          -48,
          u + 58,
          18,
          '#ffffff00',
          '#e7f7ff23',
          '#fff8da95',
          '#dbf5ff32',
          '#ffffff00'
        )
      );
      c.restore();
    }
    end();
  }
  function focus(x: number, y: number, t: number, strength: number, ink = black, inner = 295) {
    if (strength <= 0) return;
    fade(strength);
    at(x, y);
    for (let i = 0; i < 164; i++) {
      const a = tau * seed(i * 0.51),
        u = (t * 0.92 + seed(i * 17)) % 1;
      const d = inner * (0.6 + 0.75 * seed(i + 12)) + 141 * (1 - u),
        w = 0.65 + seed(i * 17 + 93) ** 6 * 8;
      at(0, 0, a);
      poly([d, 0, d + 896, w, d + 987, -w * 0.8], ink);
      if (i % 4 === 0) poly([d + 34, 3, d + 945, 8, d + 925, 5], ink);
      end();
    }
    end();
    end();
  }
  function brush(x: number, y: number, a: number, w: number, h: number, col: string, key: number) {
    at(x, y, a, w / 1000, h / 100);
    const points = [];
    for (let i = 0; i <= 55; i++)
      points.push(
        -500 + i * 18.2 + seed(i) * 16,
        -40 - seed(i + key) * 9 - 12 * Math.sin(i * 0.11)
      );
    for (let i = 55; i >= 0; i--)
      points.push(
        -499 + i * 18.2 + seed(i + 9) * 21,
        34 + seed(i * 6 + key) * 15 + 9 * Math.sin(i * 0.08)
      );
    poly(points, col);
    for (let i = 0; i < 60; i++) {
      const d = i % 2 ? -1 : 1,
        xf = 380 + seed(i) * 145,
        yf = seed(i * 7) * 105 - 50;
      poly(
        [
          d * (xf - 110),
          yf,
          d * (xf + seed(i) * 72),
          yf + seed(i) * 7,
          d * (xf - 40),
          yf + seed(i) * 6,
        ],
        col
      );
    }
    end();
  }
  function panel() {
    box(6, 6, 988, 628, 0, null, '#fffdf8', 14);
    box(13, 13, 974, 614, 0, null, black, 3);
  }
  function pair(x: number, y: number, a: number, s: number, t: number, offset = 1) {
    at(x, y, a, s);
    if (shizuku) sheet(shizuku, 47 * offset, 91, 0.136 * offset, 0.86, 0.86, (t * 0.71 + 0.2) % 1);
    sheet(setsuna, -28 * offset, -39, -0.064 * offset, 0.92, 0.92, (t * 0.53) % 1);
    end();
  }
  function opening(t: number) {
    const dir = receiver ? -1 : 1,
      u = smooth(ramp(t, 0.43, 0.875));
    const age = Math.abs(t - 0.84);
    vista(t, 1.03 + u * 0.14);
    if (!shizuku) {
      sheet(setsuna, 500, 320, -0.08, 1 + u * 0.13, 1 + u * 0.13, u);
      panel();
      return;
    }
    const middle = 500 + dir * 33 * (1 - u);
    if (u < 0.98) {
      fade(1 - u);
      poly([0, 0, middle + 82, 0, middle - 82, 640, 0, 640], dir > 0 ? '#ba2f4e70' : '#2476be6b');
      poly(
        [middle + 82, 0, 1000, 0, 1000, 640, middle - 82, 640],
        dir > 0 ? '#2476be6b' : '#ba2f4e70'
      );
      poly([middle + 82, 0, middle - 82, 640], null, black, 24);
      poly([middle + 82, 0, middle - 82, 640], null, ivory, 17);
      end();
    }
    focus(500, 340, t, 0.48 * Math.max(0, 1 - age * 3.5), ivory, 138);
    for (const d of [1, -1]) {
      const a = dir * d;
      const x = lerp(
        500 + a * (225 + 132 * (1 - ease(ramp(t, 0, 0.3)))),
        500 + dir * (d === 1 ? 48 : -28),
        u
      );
      const y =
        lerp(321 + d * 18, d === 1 ? 393 : 269, u) - (d > 0 ? 109 : -28) * Math.sin(u * Math.PI);
      const s = lerp(1.08, d === 1 ? 0.86 : 0.92, u) * (1 - d * 0.26 * Math.sin(u * Math.PI));
      sheet(d === 1 ? shizuku : setsuna, x, y, a * (0.105 + 0.032 * u), s, s, ramp(t, 0.04, 0.67));
    }
    if (t > 0.8) {
      const v = ramp(t, 0.8, 1.24);
      fade(1 - v);
      glow(c, 569, 268, 260, ivory + 'c2');
      glow(c, 569, 268, 627, ivory, 7);
      oval(569, 268, v * 516, v * 516, null, ivory, 1.8);
      end();
    }
    panel();
  }
  function orbit(
    t: number,
    x: number,
    y: number,
    rx: number,
    ry: number,
    sc: number,
    departure = false
  ) {
    for (let i = 0; i < hits.length; i++) {
      const theta = ((i + 0.5) * tau) / hits.length - 0.82 + t * 0.069;
      const a = departure ? smooth(ramp(t, shots[i] - 0.24, shots[i])) : 0;
      if (a >= 1) continue;
      const w = (0.76 + 0.24 * Math.sin(theta)) * sc;
      const u = lerp(x + rx * Math.cos(theta), x, a),
        v = lerp(y + ry * Math.sin(theta), y, a);
      fade((1 - a * 0.95) * ramp(t, 1.24 + i * 0.026, 1.48 + i * 0.026));
      sheet(
        energy[i],
        u,
        v,
        0.25 * Math.cos(theta) + a * 0.81,
        w * (1 - 0.79 * a),
        w * (1 - 0.55 * a),
        (t * 0.75 + i * 0.13) % 1
      );
      end();
    }
  }
  function declare(t: number) {
    const u = ramp(t, 1.22, 2.37);
    vista(t, 1.09 + 0.08 * u);
    pair(500, 294, 0, 0.8, t, receiver ? -1 : 1);
    orbit(t, 500, 310, 382, 232, 0.51);
    focus(500, 325, t, 0.47, black, 333);
    const age = t - 1.22;
    const intro = ease(ramp(age, 0, 0.28));
    at(500, 341, -0.112, 0.93 + u * 0.08);
    fade(intro);
    brush(0, -4, 0, 1050, 214, ivory, 6);
    brush(-12, 122, -0.018, 852, 6, black, 3);
    end();
    const words = '雪雫加农炮';
    for (let i = 0; i < 5; i++) {
      const p = ease(ramp(age, 0.046 * i, 0.24 + i * 0.046));
      if (!p) continue;
      at((i - 2) * 146 - 44, -9 + (1 - p) * 100, (i - 2) * 0.024, 0.83 + p * 0.17);
      c.transform(1, 0, -0.126, 1.09, 0, 0);
      const shade = i === 0 ? '#bb243c' : i === 1 ? '#136498' : black;
      fade(p);
      text(words[i], 0, 0, 152, shade, 900, shade, 3.3);
      end();
      end();
    }
    if (age > 0.27) {
      const f = ease(ramp(age, 0.27, 0.48));
      at(386, 0, 0.19, 0.88 * f, f);
      for (const x of [-38, 0, 38]) {
        poly([x - 14, -76, x + 13, -84, x + 3, 28, x - 3, 31], black);
        oval(x, 55, 10, 14, black);
      }
      end();
    }
    if (age > 0.38) {
      fade(ease(ramp(age, 0.38, 0.6)));
      brush(-6, -135, 0, 386, 46, black, 20);
      text('せつしずキャノン', -5, -136, 32, ivory);
      end();
    }
    end();
    panel();
  }
  // A beam drawn straight from the stacked cards. Its sweep is seen end-on by the other camera.
  function light(t: number, x: number, y: number, angle: number, power: number) {
    if (power <= 0) return;
    at(x, y, angle);
    fade(power);
    poly(
      [-22, -8, 1110, -211, 1110, 205, -21, 8],
      grad(0, -151, 0, 148, '#d21f5400', '#f13a62cd', '#fffaf4ed', '#1684dbcd', '#48d4ff00')
    );
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 24; i++) {
        const u = (t * 2 + seed(i * 7 + j)) % 1,
          d = 960 * u;
        const shift = (j === 1 ? 1 : -1) * (7 + seed(i + 9) * 0.159 * d);
        poly(
          [d, shift, d + 258, shift * 1.31 + 4, d + 499, shift * 1.68],
          j === 1 ? '#cdeaffb0' : '#ffdcdfad'
        );
      }
    }
    poly([-17, 0, 1100, -48, 1100, 64], ivory);
    for (let i = 0; i < 4; i++) {
      const u = (i * 0.25 + t * 1.12) % 1;
      fade(1 - u);
      oval(u * 944, 0, 18 + 58 * u, 76 + u * 149, null, ivory, 2.2 + 7 * (1 - u), 0.04);
      end();
    }
    end();
    end();
  }
  function flash(x: number, y: number, t: number, s: number) {
    at(x, y, 0, s);
    c.globalCompositeOperation = 'lighter';
    glow(c, 0, 0, 165, '#8bccff68');
    glow(c, 0, 0, 77, '#fff5eae0');
    glow(c, 0, 0, 394, '#ffd9c3cc', 10);
    sparkle(0, 0, 80 + 15 * wave(t * 2), ivory, 0.21);
    for (let i = 0; i < 38; i++) {
      const u = (seed(i * 7) + t * 1.17) % 1;
      const a = tau * seed(i * 0.56);
      const r = 165 * u;
      oval(r * Math.cos(a), r * Math.sin(a), 2, 1 + 6 * seed(i), ivory, null, 0, a - 1.57);
    }
    end();
  }
  function sender(t: number) {
    const charge = ease(ramp(t, 2.37, 2.88));
    const rest = smooth(ramp(t, 5.1, 6.25));
    const dt = t - (shots.filter((s) => s <= t).at(-1) ?? -10);
    const kick = dt < 0.25 ? Math.exp(-dt * 13) * Math.sin(dt * 22) : 0;
    const x = 327 - 21 * kick - 54 * rest,
      y = 366 + 14 * kick + 4 * rest;
    const u = x + 24,
      v = y - 165;
    const laser =
      ramp(t, 2.86, 2.96) * (1 - ramp(t, 4.11, 4.51)) +
      0.47 * ramp(t, 4.79, 4.81) * (1 - ramp(t, 4.82, 5.1));
    vista(t, 1.15 - 0.14 * rest, -27);
    if (t < 4.8) {
      focus(u, v, t, 0.37 * laser, ivory, 142);
      orbit(t, x + 31, y - 62, 279, 208, 0.45, true);
    }
    pair(x, y, -0.24 + 0.21 * rest - kick * 0.075, 0.79 + 0.018 * wave(t * 0.55), t);
    light(t, u, v, -0.204, laser);
    const glowPower = 0.72 * charge * (1 - ramp(t, 4.11, 4.5)) + laser * 0.13 + kick * 0.36;
    if (glowPower > 0) flash(u, v, t, glowPower);
    for (let i = shots.length - 1; i >= 0; i--) {
      const f = (t - shots[i]) / 0.48;
      if (f < 0 || f > 1) continue;
      const a = -0.22 + (seed(i) - 0.5) * 0.41;
      const fwd = 850 * (1 - (1 - f) ** 1.24);
      const s = 0.11 + 0.43 * Math.sin(f * Math.PI);
      at(u, v, a);
      const yy = wave(f * 0.5) * 122 * (seed(i + 21) - 0.53);
      poly([fwd - 170, yy, fwd, yy - 29, fwd, yy + 25], '#fff9db9c');
      sheet(
        energy[i],
        fwd,
        yy,
        f * 1.68 - 0.31,
        s * (0.32 + 0.68 * Math.abs(wave(f + 0.13))),
        s,
        f
      );
      end();
    }
    if (t > 5.1) {
      const f = ramp(t, 5.1, 6.09);
      for (let j = 0; j < 5; j++) {
        const r = (j / 5 + f + t * 0.27) % 1;
        fade(0.57 * (1 - r));
        glow(c, u - 17 + r * 59 + wave(2 * r) * 9, v - 36 - r * 133, 26 + r * 29, ivory + 'ca');
        end();
      }
    }
    panel();
  }
  function incoming(i: number, t: number) {
    const [x, y, r, s] = stack[i];
    const u = clamp((t - shots[i]) / 0.48),
      p = u / (1 + 3.8 * (1 - u));
    const yaw = (1 - u) * 3.75,
      tilt = (1 - u) * 1.2;
    const dx = Math.sin(u * Math.PI) * (seed(i) - 0.5) * 214;
    const dy = Math.sin(u * Math.PI) * 74;
    at(lerp(500, x, p) + dx, lerp(295, y, p) - dy, r + (1 - p) * (i % 2 ? 1 : -1) * 1.49);
    c.transform(Math.cos(yaw), 0, Math.sin(yaw) * Math.sin(tilt), Math.cos(tilt), 0, 0);
    sheet(energy[i], 0, 0, 0, lerp(0.053, s, p));
    end();
  }
  function catchCards(t: number) {
    const landed = hits.filter((a) => a <= t).length - 1;
    const age = landed < 0 ? 9 : t - hits[landed],
      punch = Math.exp(-age * 15);
    const q = ease(ramp(t, 2.37, 2.94));
    vista(t, 1.09);
    if (t < 4.36) {
      orbit(t, 500, 303, 375, 229, 0.47, true);
      pair(500, 356, 0.04, 0.48, t, -1);
      focus(500, 295, t, q * 0.58, black, 180);
      flash(
        500,
        295,
        t,
        q * (0.7 + ease(ramp(t, 2.89, 3.34)) * 1.37) * (1 - 0.82 * ramp(t, 3.35, 3.74))
      );
    }
    const next = landed + 1,
      close = next < hits.length && hits[next] - t < 0.104;
    for (let i = hits.length - 1; i >= next + (close ? 1 : 0); i--)
      if (t >= shots[i]) incoming(i, t);
    at(500, 320, Math.sin(age * 71) * punch * 0.028, 1 + punch * 0.023);
    c.translate(-500 + punch * wave(age * 19) * 24, -320 + punch * wave(age * 24) * 19);
    for (let i = 0; i <= landed; i++) {
      const [x, y, rot, size] = stack[i];
      const contactAge = t - hits[i],
        last = i === hits.length - 1;
      const slip = last ? smooth(ramp(contactAge, 0.3, 0.9)) : 0;
      const bounce = Math.sin(38 * contactAge) * Math.exp(-13 * contactAge);
      const p = {
        x: x + 21 * slip,
        y: y + Math.min(1, contactAge ** 2) * 26 + 182 * slip,
        a: rot + 0.038 * bounce + 0.19 * slip,
        w: size * (1 + 0.14 * bounce),
        h: size * (1 - 0.04 * bounce),
        image: energy[i],
      };
      if (i === landed && age < 0.19) glow(c, p.x, p.y, 427, ivory + 'dd');
      sheet(p.image, p.x, p.y, p.a, p.w, p.h, ramp(t, hits[i], hits[i] + 0.18));
    }
    end();
    if (close) incoming(next, t);
    if (punch > 0.03 && landed >= 0) {
      const [x, y] = stack[landed];
      focus(x, y, t, punch * 0.83, black, 216);
    }
    if (t >= 5.27 && t < 5.66) focus(489, 312, t, 0.74, black, 360);
    panel();
  }

  return (ms: number) => {
    const t = clamp(ms / CANNON_DURATION_MS) * 6.07;
    c.setTransform(c.canvas.width / 1000, 0, 0, c.canvas.height / 640, 0, 0);
    if (t < 1.22) opening(t);
    else if (t < 2.37) declare(t);
    else if (receiver) catchCards(t);
    else sender(t);
    for (const cut of [1.22, 2.37]) {
      const u = (t - cut) / 0.118;
      if (Math.abs(u) < 1) {
        at(500 + u * 1290, 320, -1.28);
        brush(0, 0, 0, 1370, 1660, ivory, 82);
        end();
      }
    }
  };
}
