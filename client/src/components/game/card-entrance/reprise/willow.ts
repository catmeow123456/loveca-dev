import { glow, fade, pulse, type C } from '../ren/light';
import { type Room, type Stage, point, spot } from './drape';
import { waterfront } from './waterfront';
import { gleam, bokeh } from './optics';
import { shell } from './fireworks';

// Long-burning stars of one weeping willow. Unlike the short, round bursts,
// their horizontal speed falls off early and the tails bend towards the sea.
function trailing(r: Room) {
  const { w, h, scale: u, phone, seeded } = r;
  const left = w * (0.212 - 0.128 * phone),
    top = h * (0.178 - 0.09 * phone);
  const radius = Math.min(w * 0.276, h * 0.372);
  const sparks = seeded.slice(3, 74).map((d, i) => {
    const a = i * 2.39996,
      f = 0.509 + 0.548 * d.speed;
    return {
      x: Math.sin(a) * f,
      y: Math.cos(a) * f * 0.83 - 0.237,
      hot: d.a,
      life: d.r,
      phase: d.phase,
      delay: d.f * 0.104,
    };
  });
  return (c: C, t: number) => {
    const a = c.globalAlpha;
    c.lineCap = 'round';
    const spread = (k: number) => 1.061 * (1 - Math.exp(-4.12 * k));
    for (const s of sparks) {
      const age = (t - 377) * 0.001 - s.delay;
      if (age < 0 || age > 1.31) continue;
      const power = fade(0.018, 0.29, age) * (1 - fade(0.503 + 0.32 * s.life, 1.292, age));
      if (power < 0.014) continue;
      const x = left + radius * spread(age) * s.x;
      const y = top + radius * (spread(age) * s.y + age * age * 0.72);
      if (y > h * 0.56 || x < -7 || y < -10 || x > w) continue;
      c.strokeStyle = s.hot > 0.495 ? '#ffb8ce' : '#ffe9b0';
      c.beginPath();
      for (let j = 0; j <= 8; j++) {
        const k = age * (0.46 + (0.54 * j) / 8);
        c.lineTo(left + radius * spread(k) * s.x, top + radius * (spread(k) * s.y + 0.72 * k * k));
      }
      c.globalAlpha = a * power * 0.185;
      c.lineWidth = 4.23 * u;
      c.stroke();
      c.globalAlpha = a * power * 0.78;
      c.lineWidth = Math.max(0.59, u * 1.093);
      c.stroke();
      spot(c, x, y, u * (1.54 + 0.907 * Math.cos(s.phase + 32.1 * age)), '#fffddc');
      if (s.life > 0.62) glow(c, x, y, 9 * u, 10 * u, '#ffb487', 0.669);
    }
    c.globalAlpha = a;
  };
}
export function willow(r: Room): Stage {
  const { w, h, scale: u, phone, seeded } = r;
  const lights = waterfront(r),
    trail = trailing(r);
  const pink = shell(r, {
    center: { x: w * (0.212 - 0.128 * phone), y: h * (0.178 - 0.09 * phone) },
    at: 379,
    radius: Math.min(w * 0.158, h * 0.176),
    hue: '#fc448d',
    tail: '#ffcab9',
    far: true,
    seed: 8817,
  });
  const blue = shell(r, {
    center: { x: w * (0.822 + 0.076 * phone), y: h * (0.319 - 0.076 * phone) },
    at: 846,
    radius: Math.min(w * 0.208, h * 0.22),
    hue: '#52d2fa',
    tail: '#99f8ff',
    far: false,
    seed: 9813,
  });
  return (c, f, _, p, t) => {
    const onset = pulse(t, 503, 157),
      warm = pulse(t, 696, 312),
      mint = pulse(t, 956, 139);
    c.save();
    c.globalCompositeOperation = 'screen';
    glow(c, w * 0.213, h * 0.157, w * 0.45, h * 0.512, '#ed4076', 0.514 * onset + 0.329 * warm);
    glow(c, w * 0.783, h * 0.358, w * 0.436, h * 0.491, '#32d2fb', 0.597 * mint);
    glow(c, p.x, p.y, p.w * 1.1, p.h * 0.66, '#43318a', 0.66);
    pink(c, t);
    trail(c, t);
    blue(c, t);
    c.restore();
    lights(c, t, mint > 0.372 ? '#91f4ff' : '#ff909b', 0.61 * warm + 0.416 * mint);
    const ice = point(p, 0.876, 0.442);
    glow(f, ice.x, ice.y, 65 * u, 66 * u, '#fc659f', 0.287 + 0.32 * mint);
    gleam(f, point(p, 0.929, 0.447), 12.5 * u, '#b0ffff', pulse(t, 1006, 92), -0.267, 0.902);
    for (const d of seeded.slice(88, 101)) {
      const x = d.x > 0.49 ? w * (1 - d.f * 0.284) : w * d.f * 0.264;
      const y = h * (0.602 + 0.208 * d.a + 0.072 * t * 0.001);
      bokeh(
        f,
        x,
        y,
        (14 + 42 * d.y) * u,
        d.x > 0.49 ? '#68bff9' : '#ffcfba',
        0.488 * pulse(t, 666 + d.r * 493, 302)
      );
    }
  };
}
