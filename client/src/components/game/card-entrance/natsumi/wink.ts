import { type C, clamp, local, halo, mix, gloss, stroke, time } from '../../bp9-sec/drawing';

// All coordinates are on the transparent 1062 x 1480 illustration. The aperture
// is a hole in the eyelid. The original pupil never changes shape or opacity.
export function cameraWink(c: C, t: number) {
  const amount = time(t, 698, 795, 977, 1092);
  if (amount <= 0.002) return;
  const k = amount;
  local(c, 639, 319, -0.512, 1, 1, () => {
    const interp = (a: number, b: number) => mix(a, b, k);
    const start = [interp(-49, -48), interp(-11, 7)] as const;
    const first = [
      interp(-53, -26),
      interp(-46, -12),
      interp(-21, -9),
      interp(-56, -15),
      interp(7, 6),
      interp(-45, -9),
    ] as const;
    const end = [
      interp(35, 24),
      interp(-33, -7),
      interp(57, 38),
      interp(1, 3),
      interp(42, 51),
      interp(29, 17),
    ] as const;
    const upper = (pen: Path2D) => {
      pen.moveTo(...start);
      pen.bezierCurveTo(...first);
      pen.bezierCurveTo(...end);
    };
    const skin = new Path2D(
      'M-59 -24 Q-61 -65 -8 -69 Q30 -66 51 -46 L78 -12 L83 -2 Q68 0 55 41 Q20 47 -37 39 Q-64 14 -59 -24 Z'
    );
    if (k < 0.997) {
      upper(skin);
      skin.bezierCurveTo(
        interp(39, 38),
        interp(35, 3),
        interp(34, 24),
        interp(37, -7),
        interp(24, 6),
        interp(39, -9)
      );
      skin.bezierCurveTo(
        interp(7, -9),
        interp(32, -15),
        interp(-10, -26),
        interp(31, -12),
        interp(-22, -48),
        interp(35, 7)
      );
      skin.bezierCurveTo(interp(-41, -48), interp(24, 7), interp(-47, -48), interp(6, 7), ...start);
      skin.closePath();
    }
    const tone = c.createLinearGradient(-39, -9, 67, 17);
    tone.addColorStop(0, '#f5bfb8');
    tone.addColorStop(0.4, '#f6c0b8');
    tone.addColorStop(1, '#f4b7b0');
    c.fillStyle = tone;
    c.fill(skin, 'evenodd');
    c.save();
    c.clip(skin, 'evenodd');
    halo(c, 27, 38, 68, 42, '#ff817d', 0.12 + 0.07 * k);
    halo(c, 9, -35 + 28 * k, 67, 26, '#dc8875', 0.28 - 0.12 * k);
    c.restore();
    if (k < 0.97) {
      c.beginPath();
      c.moveTo(interp(-21, -18), interp(35, -7));
      c.quadraticCurveTo(interp(4, 3), interp(29, -11), interp(24, 20), interp(39, -5));
      stroke(c, '#652d26', 1.58, clamp((1 - k) * 1.53));
    }
    // Keep the lash attached to the upper lid; a small tapered wedge at the
    // corner follows its changing angle. Skin creases shorten as she smiles.
    const lid = new Path2D();
    upper(lid);
    lid.quadraticCurveTo(
      end[4] + interp(16, 4),
      end[5] - interp(15, 4),
      interp(57, 51),
      interp(-0.5, 11)
    );
    lid.quadraticCurveTo(interp(68, 65), interp(0, 14), interp(78, 72), interp(-5, 6));
    lid.quadraticCurveTo(interp(66, 58), interp(-3, 10), interp(54, 46), interp(-12, 2));
    lid.bezierCurveTo(
      interp(23, 20),
      interp(-68, -16),
      interp(-33, -25),
      interp(-73, -25),
      start[0],
      start[1]
    );
    const fill = c.createLinearGradient(-4, -38, 15, 19);
    fill.addColorStop(0, '#8d5536');
    fill.addColorStop(0.68, '#6c3826');
    fill.addColorStop(1, '#50261e');
    c.fillStyle = fill;
    c.fill(lid);
    c.lineWidth = 1.62;
    c.strokeStyle = '#582a22';
    c.stroke(lid);
    c.beginPath();
    c.moveTo(interp(42, 36), interp(-26, -2));
    c.quadraticCurveTo(interp(55, 49), interp(-20, -1), interp(65, 55), interp(-25, -8));
    c.quadraticCurveTo(interp(55, 48), interp(-14, 5), interp(44, 39), interp(-21, 1));
    c.closePath();
    c.fillStyle = '#653221';
    c.fill();
    c.beginPath();
    c.moveTo(-44, -23 + 22 * k);
    c.bezierCurveTo(-38, -52 + 23 * k, -6, -68 + 36 * k, 24 - 11 * k, -47 + 27 * k);
    stroke(c, '#883e30', 1.44, 0.64 - 0.28 * k);
    c.beginPath();
    c.moveTo(-44, -23 + 22 * k);
    c.quadraticCurveTo(-40, -42 + 21 * k, -22, -52 + 27 * k);
    stroke(c, '#d7826a', 3, 0.32 - 0.21 * k);
  });
  gloss(c, 486, 415, 15, '#fff4df', time(t, 737, 822, 855, 1002) * 0.89, 1.21, 0.17);
}
