import {
  type C,
  type P,
  type Box,
  p,
  quad,
  PI,
  cos,
  sin,
  gloss,
  stroke,
  withAlpha,
  local,
  halo,
  time,
  u,
  rng,
} from '../../bp9-sec/drawing';
const rose = '#ffab9c';
let petal: Path2D | undefined;
export function sunPetal(
  c: C,
  x: number,
  y: number,
  r: number,
  rot: number,
  flip: number,
  a: number
) {
  withAlpha(c, a, () =>
    local(c, x, y, rot, r, r * flip, () => {
      const g = c.createLinearGradient(-1, -0.65, 0.3, 0.76);
      g.addColorStop(0, '#fffdd7');
      g.addColorStop(0.47, '#fff3c3');
      g.addColorStop(0.53, '#ffcf92');
      g.addColorStop(1, rose);
      c.fillStyle = g;
      c.fill(
        (petal ??= new Path2D(
          'M-1 0Q-.58-.7 0-.64Q.47-.58 .8-.39Q.93-.2 .74-.08L1 0Q.9 .46 .19 .45Q-.28 .62-1 0Z'
        ))
      );
    })
  );
}
export function corners(c: C, r: Box, a: number, length: number, tint: string) {
  if (a <= 0) return;
  for (const sign of [-1, 1])
    for (const dir of [-1, 1]) {
      const x = r.x + (sign * r.w) / 2,
        y = r.y + (dir * r.h) / 2;
      c.beginPath();
      c.moveTo(x - sign * length, y);
      c.lineTo(x - sign * 5, y);
      c.quadraticCurveTo(x, y, x, y - dir * 5);
      c.lineTo(x, y - dir * length);
      stroke(c, tint, 1.65, a);
      halo(c, x, y, 16, 15, tint, 0.32 * a);
    }
}
export function palmLight(c: C, t: number, palm: P, w: number, h: number, y: number) {
  // A warm rim on the hand and a thin reflected streak move independently
  // of the face; the person is not subjected to a bobbing transform.
  const peak = time(t, 99, 463, 1170, 1494);
  const snap = time(t, 742, 845, 862, 1051);
  const shine = p(
    palm.x + 0.032 * sin(t * 0.003) * w,
    palm.y - 0.048 * h - 0.012 * h * sin(t * 0.003)
  );
  halo(c, shine.x, shine.y, 0.184 * w, 0.122 * h, '#ffb846', 0.76 * peak);
  halo(c, shine.x, shine.y, 0.08 * w, 0.075 * w, '#fff9c5', 0.96 * peak);
  gloss(c, shine.x, shine.y, w * (0.05 + 0.024 * snap), '#ffde82', peak, 1.57, -0.2);
  halo(c, shine.x, shine.y, w * 0.29, h * 0.008, '#fff6c0', snap * 0.79, -0.19);
  for (let j = 0; j < 10; j++) {
    const f = u(t, 182 + 67 * j, 995 + j * 91);
    const q = sin(f * PI);
    const pt = quad(
      shine,
      p(shine.x - w * 0.12 + w * rng(j) * 0.35, y + 0.11 * h),
      p(shine.x + w * (0.09 + rng(j + 15) * 0.36), y - 0.07 * h),
      f
    );
    sunPetal(
      c,
      pt.x,
      pt.y,
      w * (0.007 + 0.019 * rng(j + 117)),
      f * 4 + j,
      0.28 + 0.72 * cos(j + f * 5),
      q * 0.96
    );
  }
}
