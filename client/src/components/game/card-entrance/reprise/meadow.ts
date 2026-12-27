import { clamp, mix, fade, pulse, glow, curve, stops, type C } from '../ren/light';
import { gleam, bokeh } from './optics';
import { point, spot, shaft, type Stage, type Room } from './drape';

// The two curved reflections sample ONLY the original empty meadow canvas.
// The central window stays clear. The upside-down horizon is visible mainly
// along the foot, with transparent patches between thin-film colours.
function skyLens(r: Room) {
  const lens = document.createElement('canvas');
  lens.width = lens.height = 278;
  const c = lens.getContext('2d')!,
    surf = r.surface,
    w = surf.width,
    h = surf.height;
  c.translate(139, 139);
  c.save();
  c.beginPath();
  c.arc(0, 0, 135, 0, Math.PI * 2);
  c.clip();
  for (let j = -134; j < 135; j++) {
    const y = j / 135,
      span = Math.sqrt(1 - y * y) * 135,
      sky = 0.518 + 0.915 * y * Math.sqrt(1 - y * y);
    const v = clamp(sky);
    c.globalAlpha = 0.122 + 0.382 * Math.abs(y) ** 1.89;
    c.drawImage(surf, 0, Math.min(h - 2, Math.round(v * h)), w, 2, -span, j, span * 2, 1);
  }
  c.globalAlpha = 0.437;
  c.scale(1, -1);
  c.drawImage(surf, 0, 0, w, h, -113, -145, 226, 45);
  c.restore();
  c.fillStyle = stops(c.createRadialGradient(-10, 19, 18, 0, 0, 135), [
    [0, '#62ceff02'],
    [0.43, '#8deaf206'],
    [0.717, '#69dfed09'],
    [0.845, '#99cafd48'],
    [0.91, '#78f3fd5f'],
    [0.944, '#f8e0f734'],
    [0.988, '#ffd4e784'],
    [1, '#bdffe310'],
  ]);
  c.fillRect(-135, -135, 270, 270);
  c.save();
  c.beginPath();
  c.arc(0, 0, 134.5, 0, Math.PI * 2);
  c.clip();
  c.fillStyle = stops(c.createLinearGradient(-44, 74, 18, 141), [
    [0, '#00eeff00'],
    [0.267, '#79ffcc66'],
    [0.385, '#faff9482'],
    [0.51, '#ff987f80'],
    [0.626, '#ec72d6b4'],
    [0.79, '#c756f653'],
    [1, '#86ecff12'],
  ]);
  c.fillRect(-135, 20, 270, 115);
  c.restore();
  return lens;
}
function bubble(
  c: C,
  lens: HTMLCanvasElement,
  x: number,
  y: number,
  r: number,
  opacity: number,
  phase: number
) {
  if (opacity <= 0.01 || r < 1) return;
  c.save();
  c.globalAlpha *= clamp(opacity);
  c.translate(x, y);
  const bob = 0.023 * Math.sin(phase * 1.017);
  c.scale((r * (1 - bob)) / 135, (r * (1 + bob)) / 135);
  c.drawImage(lens, -139, -139);
  const glint = 0.127 * Math.cos(phase);
  const arc = (
    d: number,
    begin: number,
    end: number,
    width: number,
    color: string,
    alpha: number
  ) => {
    c.save();
    c.globalAlpha *= alpha;
    c.lineWidth = width;
    c.strokeStyle = color;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(0, 0, d, begin, end);
    c.stroke();
    c.restore();
  };
  const s = glint;
  arc(132, 0.09 + s, 0.992 + s, 2.35, '#feffbc', 0.672);
  arc(133, 1.54 + s, 2.684 + s, 2.04, '#c7f7ff', 0.817);
  arc(132, 2.94 + s, 3.712 + s, 2.82, '#fdffcf', 0.737);
  arc(132, 3.75 + s, 4.36 + s, 2.145, '#dcfffd', 0.622);
  arc(133, 4.763, 5.96, 3.05, '#e3fffc', 0.911);
  arc(124, 3.69 - s, 4.296 - s, 4.9, '#a5ffe5', 0.609);
  arc(117, 3.744 - s, 4.043 - s, 4.826, '#feefac', 0.593);
  arc(112, 3.774 - s, 4.13 - s, 4.182, '#ff9bda', 0.445);
  arc(122, 5.838 + s, 6.24 + s, 3.78, '#86f6ff', 0.83);
  arc(116, 1.301 + s, 1.977 + s, 5.181, '#fffaba', 0.639);
  arc(121, 1.416 + s, 2.232 + s, 1.682, '#f6faff', 0.831);
  c.save();
  c.rotate(s);
  c.fillStyle = '#ffffffdd';
  c.beginPath();
  c.ellipse(65, -86, 28, 9.871, 0.623, 0, 6.284);
  c.fill();
  spot(c, 94, -57, 6.4, '#fffefe', 0.889);
  spot(c, -97, 69, 5.14, '#ffffff', 0.868);
  glow(c, 68, -85, 53, 37, '#fffcea', 0.53, 0.568);
  c.restore();
  c.restore();
}
function flowers(c: C, r: Room, t: number, pass: number) {
  const { w, h, scale: u, phone } = r;
  // Clumps sit in the meadow, not on top of the controls. Fade the stems
  // into the patch of deep green behind each daisy.
  for (const d of r.seeded.slice(0, 49)) {
    const right = d.x < 0.5,
      base = right ? 0.878 : 0.084;
    const x = (base + (d.a - 0.5) * 0.256) * w,
      y = h * (0.782 + 0.019 * d.y + 0.069 * phone);
    const gust = pulse(t, 644 - (232 * x) / w + d.x * 132, 308);
    const len = (35 + 106 * d.r) * u;
    const vx =
      len * (-0.337 - 0.32 * d.x - 0.352 * gust + 0.115 * Math.sin(d.phase + pass * 3.521));
    const xt = x + vx,
      yt = y - len * (1 - 0.495 * (vx / len) ** 2);
    const blossom = d.r > 0.694 && d.i % 2 === 0;
    c.save();
    c.globalAlpha *= 0.744;
    c.fillStyle = stops(c.createLinearGradient(x, y, xt, yt), [
      [0, '#27593400'],
      [0.239, '#0d5e4212'],
      [0.618, '#32724978'],
      [0.923, blossom ? '#80b332ba' : '#8baf5097'],
      [1, '#dce890af'],
    ]);
    const bow = x + vx * 0.321 + u * (d.f - 0.5) * 23;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(bow, y - 0.67 * len, xt, yt);
    c.quadraticCurveTo(bow - u * (blossom ? 2.27 : 5.993), y - 0.639 * len, x - u * 3, y);
    c.fill();
    c.restore();
    if (blossom) {
      const rad = (7 + 9.57 * d.a) * u;
      c.save();
      c.translate(xt, yt);
      c.rotate(-0.351 + (vx / len) * 0.776);
      c.scale(1, 0.721 + 0.113 * (d.f - 0.45));
      c.fillStyle = '#f6ffed';
      c.globalAlpha *= 0.764 + 0.226 * gust;
      for (let i = 0; i < 12; i++) {
        c.beginPath();
        c.ellipse(0, -0.595 * rad, 0.134 * rad, 0.527 * rad, 0.089, 0, 6.284);
        c.fill();
        c.rotate(Math.PI / 6);
      }
      spot(c, 0, 0, rad * 0.325, '#e6991f');
      spot(c, 0, -1, rad * 0.213, '#ffe25b');
      c.restore();
    }
  }
}
function petals(c: C, r: Room, t: number, near: boolean) {
  const { w, h, scale: u, phone } = r;
  const n = Math.round(mix(near ? 10 : 33, near ? 7 : 22, phone));
  for (let i = 0; i < n; i++) {
    const d = r.seeded[near ? 87 + i : 49 + i];
    const age = (t - 87 - d.f * 661) / 1000;
    if (age < 0) continue;
    const wave = 0.994 - Math.exp(-2.675 * age);
    const x = w * (0.228 + 0.913 * d.a - (0.245 + 0.435 * d.speed) * wave);
    const y =
      h *
      (0.671 + 0.102 * d.r - (0.143 + 0.536 * d.y) * wave + 0.046 * Math.sin(d.phase + 6 * age));
    const angle = d.phase + 6.481 * age;
    const rad = u * (near ? 1.967 : 0.785) * (3.383 + 6.1 * d.x);
    const alpha =
      fade(0, 0.153, age) *
      (1 - fade(0.827, 1.3, age)) *
      (near ? fade(0.129, 0.253, Math.abs(x / w - 0.5)) : 1);
    if (x < -rad || alpha < 0.015) continue;
    c.save();
    c.translate(x, y);
    c.rotate(angle * 0.668);
    c.scale(rad, rad * Math.max(0.083, Math.abs(Math.sin(angle))));
    c.globalAlpha *= alpha;
    c.fillStyle = d.i % 7 === 2 ? '#fbec89' : '#fffefa';
    c.beginPath();
    c.moveTo(-1, 0);
    c.bezierCurveTo(-1, -0.576, 0.161, -0.6, 1, 0.23);
    c.quadraticCurveTo(-0.889, 0.551, -1, 0);
    c.fill();
    c.restore();
  }
}
export function meadow(r: Room): Stage {
  const { w, h, map, scale: u, phone, seeded } = r;
  const lens = skyLens(r);
  const sun = map(0.863, 0.13),
    hill = map(0.204, 0.507);
  return (back, front, _, p, t) => {
    const life = fade(0, 1256, t),
      gust = pulse(t, 747, 281);
    const s = p.w * 0.001,
      through = pulse(t, 549, 115);
    // The meadow moves in successive strips, in the same wind as the hem.
    glow(back, p.x, p.y, p.w * 0.771, p.h * 0.633, '#10395b', 0.353);
    glow(back, sun.x, sun.y, h * 0.64, h * 0.597, '#fff6bd', 0.149 + 0.231 * gust);
    glow(back, hill.x, hill.y, w * 0.376, h * 0.118, '#faff8c', 0.229 + 0.142 * gust, 0.11);
    for (const d of seeded.slice(104, 119)) {
      const f = life + d.a * 0.148,
        x = w * (1.315 - f * 1.64 + d.x * 0.218),
        y = h * (0.409 + 0.187 * d.f) - 0.044 * h * Math.cos(f * 1.73);
      glow(
        back,
        x,
        y,
        h * (0.082 + 0.253 * d.a),
        h * (0.014 + 0.012 * d.r),
        '#faf874',
        (0.069 + 0.137 * d.speed) * gust,
        0.101
      );
    }
    for (const d of seeded.slice(63, 73)) {
      const x = sun.x + (d.x - 0.5) * 0.458 * w;
      shaft(
        back,
        { x, y: -0.193 * h },
        { x: x - (0.326 + 0.56 * d.r + 0.148 * life) * h, y: h * (0.49 + 0.182 * d.f) },
        3,
        (0.063 + d.f * 0.048) * h,
        '#ffffc6',
        (0.019 + 0.057 * d.speed) * gust
      );
    }
    flowers(back, r, t, life);
    petals(back, r, t, false);
    // Small soap films ride diagonally past the tree, then in front of the lens.
    for (const d of seeded.slice(97, 108)) {
      const f = fade(50, 1671, t),
        x = w * (d.x + 0.236 - 0.463 * f) + u * 26 * Math.cos(d.phase + 3 * f);
      const y = h * (0.762 - 0.463 * d.y - 0.469 * f) + u * 15 * Math.sin(d.phase + f * 2);
      const rad = u * (9.14 + 29 * d.r * d.r);
      bubble(back, lens, x, y, rad, 0.792 * fade(27, 354, t), d.phase + 3 * life);
    }
    const palm = point(p, 0.119, 0.391);
    const passage = fade(39, 524, t),
      lift = clamp((t - 467) / 840),
      near = lift * lift;
    const path = curve(
      point(p, 0.464, 0.696),
      point(p, 0.31, 0.44),
      point(p, 0.213, 0.561),
      palm,
      passage
    );
    const flight = (phase: number) =>
      curve(
        path,
        { x: palm.x - 0.046 * p.w, y: palm.y - 0.133 * p.h },
        { x: palm.x - mix(0.271, 0.047, phone) * p.w, y: palm.y - 0.083 * p.h },
        { x: palm.x - mix(0.514, 0.079, phone) * p.w, y: palm.y - 0.279 * p.h },
        phase
      );
    const loc = flight(lift);
    const radius = (51 + 31 * passage + near * 163) * s;
    const volume = fade(183, 372, t) * (1 - fade(1086, 1124, t));
    glow(front, loc.x, loc.y, radius * 1.582, radius * 1.517, '#8beaff', 0.207 * volume);
    bubble(front, lens, loc.x, loc.y, radius, volume, 0.976 + life * 6.571);
    const glimmer = pulse(t, 899, 130);
    gleam(
      front,
      { x: loc.x + 0.631 * radius, y: loc.y - 0.66 * radius },
      29 * s,
      '#f5ffff',
      volume * (0.56 * through + glimmer),
      -0.23,
      1.19
    );
    const scatter = clamp((t - 1083) / 234);
    if (scatter > 0 && scatter < 1) {
      const center = flight((1090 - 467) / 840);
      const r0 = s * 171,
        wet = pulse(t, 1109, 53);
      glow(front, center.x, center.y, r0 * 1.36, r0 * 1.39, '#afffff', wet * 0.218);
      for (const d of seeded.slice(0, 26)) {
        const rr = r0 * (0.943 + scatter * (d.speed + 0.374));
        const x = center.x + rr * Math.cos(d.phase) - s * 98 * scatter;
        const y = center.y + rr * Math.sin(d.phase) + s * 72 * scatter * scatter;
        const a = (1 - scatter ** 1.382) * (0.601 + d.f * 0.38);
        if (d.a > 0.823) gleam(front, { x, y }, 13 * s, '#ecfff3', a, 0.38, 0.614);
        else {
          spot(front, x, y, s * (2.2 + 5 * d.r), '#f5fbff', a);
          glow(front, x, y, s * 22, s * 18, d.f < 0.5 ? '#e3ccff' : '#bcfff2', a * 0.43);
        }
      }
    }
    glow(front, palm.x, palm.y, 146 * s, 133 * s, '#ffe3c6', through * 0.146);
    glow(
      front,
      p.x + p.w * 0.211,
      p.y - p.h * 0.26,
      246 * s,
      199 * s,
      '#fffad2',
      0.184 * pulse(t, 1034, 168)
    );
    petals(front, r, t, true);
    for (const d of seeded.slice(109, 116)) {
      const x = (d.r < 0.5 ? 0.047 : 0.958) * w + (d.x - 0.44) * 0.133 * w;
      const y = h * (0.77 + 0.132 * d.speed - 0.125 * life);
      bokeh(front, x, y, u * (16 + d.y * 47), '#b6ffff', 0.127 + 0.077 * through);
    }
  };
}
