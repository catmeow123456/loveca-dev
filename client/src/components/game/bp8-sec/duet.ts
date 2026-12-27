import {
  type C,
  type Stage,
  type P,
  p,
  quad,
  lerp,
  time,
  PI,
  mix,
  rng,
  gold,
  sun,
  cream,
  spot,
  cos,
  sin,
  clamp,
  smooth,
  withAlpha,
  local,
  stroke,
  rim,
  gloss,
  halo,
  glint,
  moteBurst,
  exposure,
  ribbon,
  spark,
  heart,
  gleam,
  u,
} from './light';
import { star, meteor, touch } from './stars';
const lavender = '#c2a0ff';
function tableLight(c: C, s: Stage, amount: number) {
  const panel = s.panel;
  if (!panel.w || s.mobile || amount < 0.005) return;
  c.save();
  c.beginPath();
  c.rect(panel.x + panel.w / 2, s.top, s.w - panel.w, s.h - s.top);
  c.clip();
  spot(c, s, s.focus, amount * 0.78, '#130f2b', 230);
  c.restore();
}
export function run(c: C, s: Stage, t: number) {
  const { focus: b, panel, strip } = s;
  if (!strip.w || !b.w || s.mobile) return;
  const a = time(t, 0, 86, 544, 916);
  if (a <= 0) return;
  tableLight(c, s, a);
  const p1 = p(b.x + 0.24 * b.w, b.y + b.h * 0.26),
    stop = p(panel.x + panel.w / 2, strip.y);
  if (p1.x <= stop.x) return;
  c.save();
  c.beginPath();
  c.rect(stop.x, s.top, s.w - stop.x, s.h);
  c.clip();
  touch(c, b, a, t + 100);
  const waist = p(p1.x - 24, stop.y - 0.05 * s.h);
  const curve = (f: number) => quad(p1, waist, stop, f);
  const q = smooth(t, 0, 321) + 0.61 * u(t, 321, 561);
  const v = curve(clamp(q));
  for (const m of s.slots)
    if (Math.abs(m.x - b.x) > 3)
      exposure(c, m, gold, 0.71 * a * clamp(1 - Math.hypot(m.x - v.x, m.y - v.y) / 300), v);
  meteor(c, curve, q, a, 16, -t / 110, 0.59);
  halo(c, stop.x, stop.y, 103, 168, gold, time(t, 184, 375, 498, 888) * 0.4);
  c.restore();
}

// A tapered rachis with open trailing barbs. Gold travels from the quill to the tip.
function plume(c: C, at: P, sz: number, rot: number, bank: number, g: number, a: number) {
  if (a <= 0.001) return;
  withAlpha(c, a, () =>
    local(c, at.x, at.y, rot, sz / 88, (sz / 88) * bank, () => {
      const quill = new Path2D(
        'M-39 4 Q-24-15 -12-17 L-18-11 Q-5-20 6-17 L0-13 Q23-17 46-1 Q28-4 15 5 L15 2 Q8 9 -4 9 L4 3 Q-10 12 -28 7 L-19 3 Q-25 6 -39 4Z'
      );
      const fill = (colors: string[]) => {
        const grad = c.createLinearGradient(0, -18, 3, 12);
        [0, 0.13, 0.5, 0.56, 0.65, 1].forEach((z, i) => grad.addColorStop(z, colors[i]));
        c.fillStyle = grad;
        c.fill(quill);
        c.strokeStyle = colors[0];
        c.lineWidth = 0.92;
        c.stroke(quill);
      };
      c.shadowColor = g > 0.55 ? gold : '#af69ff';
      c.shadowBlur = 10;
      fill(['#f0dcff', '#ac84ff', '#5430ab', '#e3baff', '#48218d', '#160e43']);
      c.shadowBlur = 0;
      c.save();
      c.clip(quill);
      c.beginPath();
      c.rect(-42, -22, 91 * g, 44);
      c.clip();
      if (g > 0) fill(['#ffffd3', '#ffed8f', '#ffaa22', '#fffad0', '#ffcf3f', '#ae4311']);
      c.restore();
      c.save();
      c.clip(quill);
      for (let j = 0; j < 24; j++) {
        const x = -39 + j * 3.15,
          f = j / 24,
          y = 3 - 8 * Math.sin(PI * f);
        c.beginPath();
        c.moveTo(x - 3, y + 1);
        c.quadraticCurveTo(x + 4, y - 7, x + 20, y - 17);
        stroke(c, '#fffce5', 0.6, 0.31 + 0.14 * sin(j * 17));
        c.beginPath();
        c.moveTo(x - 4, y);
        c.quadraticCurveTo(x + 5, y + 3, x + 18, y + 10);
        stroke(c, '#e9ccff', 0.6, 0.46);
      }
      c.restore();
      c.beginPath();
      c.moveTo(-55, 11);
      c.bezierCurveTo(-18, -8, 12, -10, 42, -2);
      stroke(c, '#fffaff', 1.4, 0.96);
      if (g > 0.01 && g < 0.99) gleam(c, p(mix(-40, 41, g), -4), 10, cream, 1, 0.08);
    })
  );
}
export function duet(c: C, s: Stage, t: number) {
  if (!s.panel.w || !s.hits.length) return;
  const mobile = s.mobile || s.panel.w > s.w * 0.75;
  const f = s.focus,
    m = s.mate;
  const a = time(t, 1, 115, 852, 1398),
    ready = time(t, 0, 109, 224, 571);
  tableLight(c, s, a);
  const strip = s.strip,
    top = strip.y - strip.h / 2;
  const start =
    mobile || !f.w || f.x < s.panel.x + s.panel.w / 2
      ? p(strip.x - strip.w * 0.48, strip.y + strip.h * 0.6)
      : p(f.x, f.y - f.h * 0.21);
  const end =
    mobile || !m.w || m.x < s.panel.x + s.panel.w / 2
      ? p(strip.x + strip.w * 0.48, strip.y + strip.h * 0.61)
      : p(m.x + m.w * 0.19, m.y + m.h * 0.22);
  const bridge = time(t, 128, 327, 476, 864);
  if (!mobile) {
    c.save();
    c.beginPath();
    c.rect(s.panel.x + s.panel.w * 0.5, s.top, s.w, s.h);
    c.clip();
    exposure(c, f, lavender, a, p(f.x + 8, f.y - f.h * 0.66));
    glint(c, f, u(t, 0, 419), lavender, 0.61 * ready);
    touch(c, m, bridge, t - 74);
    halo(c, start.x, start.y, 130, 90, '#975fff', 0.49 * ready);
    c.restore();
  }
  const count = s.hits.length;
  s.hits.forEach((b, i) => {
    const k = t - i * 108,
      rad = b.w * 0.5;
    const contact = p(b.x, b.y + 6);
    const tip = p(contact.x, contact.y + 2);
    const violetK = mobile
      ? p(start.x + 27 + i * 29, ySafe(top - 63 - i * 44, s))
      : p(mix(start.x, b.x, 0.42), Math.min(start.y, b.y) - 113 - (count - i) * 40);
    const goldK = mobile
      ? p(end.x - 15 - i * 21, ySafe(top - 63 + i * 24, s))
      : p(mix(end.x, b.x, 0.43), b.y + 68 - i * 42);
    const fp = (d: number) => quad(start, violetK, tip, d);
    const gp = (d: number) => quad(end, goldK, tip, d);
    const q = smooth(k, 10, 628),
      g = smooth(k, 134, 607);
    const m1 = fp(q),
      m2 = fp(q + 0.012);
    const fAlpha = time(k, 4, 108, 656, 798);
    const ash = time(k, 443, 615, 838, 1151);
    const flash = time(k, 489, 601, 644, 782);
    const rotation = Math.atan2(m2.y - m1.y, m2.x - m1.x) + 0.37 * sin(q * PI * 1.34);
    const v = q + 0.55 * u(k, 629, 849);
    ribbon(c, fp, v, 0.44, 20, '#924bcc', fAlpha * 0.27);
    ribbon(c, fp, v, 0.42, 3.5, '#be94ff', fAlpha * 0.83);
    ribbon(c, fp, v, 0.34, 1.35, '#fff5ff', fAlpha);
    ribbon(c, fp, v, 0.49, 1.1, lavender, fAlpha * 0.78, -21);
    for (let j = 1; j < 15; j++) {
      const z = q - j * 0.032;
      if (z < 0) continue;
      const d = fp(z);
      gloss(
        c,
        d.x + sin(8 * j) * j,
        d.y + cos(j + 1) * j * 1.13,
        1.2 + rng(j + 13) * 3.57,
        lavender,
        fAlpha * (1 - j / 16),
        0.83,
        j + q * 2
      );
    }
    meteor(
      c,
      gp,
      g + 0.59 * u(k, 607, 820),
      time(k, 142, 202, 609, 787),
      mobile ? 10 : 12.5,
      k * 0.01,
      0.49
    );
    const shine = smooth(k, 365, 601);
    const fw = mobile ? 55 : 76;
    halo(c, m1.x, m1.y, fw * 1.19, fw * 0.7, '#160c3b', 0.59 * fAlpha, rotation);
    halo(
      c,
      m1.x,
      m1.y,
      fw * 0.89,
      28,
      shine > 0.5 ? '#ffba27' : '#c88aff',
      0.74 * fAlpha,
      rotation
    );
    plume(
      c,
      m1,
      (fw + sin(PI * q) * 15) * (1 - smooth(k, 628, 805) * 0.78),
      rotation,
      0.9 + 0.23 * cos(4 * q + i),
      shine,
      fAlpha
    );
    if (!ash) return;
    rim(c, b, sun, ash, 1);
    glint(c, b, u(k, 541, 911), sun, ash * 0.58);
    const chip = time(k, 571, 660, 726, 867);
    gleam(c, contact, 34, sun, flash, -0.21);
    star(c, contact, rad * (1.07 - 0.36 * smooth(k, 489, 757)), k / 184, chip * 0.98, true);
    moteBurst(c, contact, rad * 2.24, 28, u(k, 556, 1132), 0.97, cream, 70 + i);
    const settled = smooth(k, 776, 1059),
      impact = lerp(contact, p(b.x - 5, b.y + b.h * 0.598), settled);
    const h = time(k, 632, 726, 996, 1101);
    heart(c, impact.x, impact.y, mix(16.6, 6, settled), '#ffcf1f', h);
    spark(c, impact.x - 5, impact.y - 7, 8, cream, h, 0.24);
    const tally = s.hearts;
    if (tally.w && k > 928) {
      const drift = smooth(k, 935, 1235),
        path = (f: number) =>
          quad(p(b.x - 5, b.y + b.h * 0.598), p(b.x + 5, Math.min(b.y + 127, tally.y)), tally, f);
      meteor(
        c,
        path,
        drift + 0.51 * u(k, 1235, 1352),
        time(k, 935, 997, 1190, 1307),
        6.9,
        k * 0.012,
        0.34
      );
      spark(c, tally.x, tally.y, 15, cream, time(k, 1133, 1214, 1238, 1358), 0.12);
    }
  });
}
function ySafe(y: number, s: Stage) {
  return Math.max(s.top + 47, y);
}
