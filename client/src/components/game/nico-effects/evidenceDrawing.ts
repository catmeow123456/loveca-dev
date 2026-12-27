import { glow, mix, spark, stops, type C } from '../card-entrance/ren/light';
import type { evidenceMotion } from './evidenceMotion';

type Fill = string | CanvasGradient;
type Lens = ReturnType<typeof evidenceMotion>['lens'];

function plate(c: C, x: number, y: number, w: number, h: number, r: number, fill: Fill) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
}

function disc(c: C, r: number, fill: Fill) {
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

function bevel(c: C, dx: number, dy: number) {
  return stops(c.createLinearGradient(-dx, -dy, dx, dy), [
    [0, '#6e371e'],
    [0.12, '#fff4c4'],
    [0.26, '#c89047'],
    [0.39, '#65351c'],
    [0.56, '#ffdd90'],
    [0.63, '#fff9de'],
    [0.76, '#bd7842'],
    [0.89, '#6b3016'],
    [1, '#ffc880'],
  ]);
}

function photo(c: C, art: HTMLImageElement, name: string) {
  c.save();
  plate(c, -51, -73, 102, 142.8, 4, '#ead4aa');
  c.clip();
  if (art.complete && art.naturalWidth) {
    c.drawImage(art, -51, -73, 102, 142.8);
  } else {
    c.fillStyle = '#63412f';
    c.font = 'bold 11px sans-serif';
    c.textAlign = 'center';
    c.fillText([...name].slice(0, 8).join(''), 0, -7, 94);
    c.fillText([...name].slice(8, 16).join(''), 0, 8, 94);
    // With no print, focus on a paper eyelet instead of inventing a fee.
    c.translate(40, -62.5);
    disc(c, 7, '#a6683b');
    disc(c, 6.4, bevel(c, 4, 5));
    disc(c, 3.9, '#60361c');
    disc(c, 2.8, '#eed09a');
  }
  c.restore();
}

/** The cream mount stays in one plane. The cover rolls up from its bottom hinge. */
export function dossier(c: C, art: HTMLImageElement, name: string, fold: number) {
  c.save();
  c.shadowColor = '#1b0816af';
  c.shadowBlur = 15;
  c.shadowOffsetY = 7;
  plate(c, -59, -80, 118, 166, 5, '#6d271b');
  c.restore();
  plate(c, -55, -88, 45, 19, 4, '#7c2b24');
  plate(c, -53, -86.5, 41, 11, 3, '#b9433b');
  plate(c, -50, -85, 32, 1.2, 0.6, '#f5c587');
  plate(c, -59, -80, 118, 163, 5, '#b86a37');
  plate(c, -56, -78, 114, 159, 3, '#fae0b3');
  plate(c, -55, -76, 111, 155, 3, '#ad7e55');
  c.save();
  c.rotate(-0.019);
  plate(c, -55, -77, 110, 153, 2, '#fff6d9');
  c.restore();
  photo(c, art, name);

  // Brass paper clip on the edge of the mount, away from the printed values.
  c.beginPath();
  c.moveTo(-53, -38);
  c.lineTo(-53, -79);
  c.bezierCurveTo(-53, -86, -45, -86, -45, -79);
  c.lineTo(-45, -45);
  c.bezierCurveTo(-45, -41, -50, -41, -50, -45);
  c.lineTo(-50, -65);
  c.lineWidth = 2.7;
  c.strokeStyle = '#39201c99';
  c.stroke();
  c.lineWidth = 1.35;
  c.strokeStyle = bevel(c, 4, 96);
  c.stroke();

  const y = mix(66, -77, fold);
  const curve = 15 * Math.sin(fold * Math.PI);
  c.beginPath();
  c.moveTo(-58, 80);
  c.lineTo(-58 - curve * 0.4, y + curve);
  c.quadraticCurveTo(-58, y, -42, y);
  c.bezierCurveTo(-19, y - curve, 13, y - 3, 47, y);
  c.quadraticCurveTo(58, y, 58 + curve * 0.4, y + 4);
  c.lineTo(58, 80);
  c.closePath();
  c.save();
  c.shadowColor = '#27091891';
  c.shadowOffsetY = -2;
  c.shadowBlur = 4 + curve * 0.63;
  c.fillStyle = stops(c.createLinearGradient(0, y - curve * 0.48, 0, 82), [
    [0, '#fff1bf'],
    [0.13, '#ffd99a'],
    [0.48, '#d08c51'],
    [1, '#b86335'],
  ]);
  c.fill();
  c.restore();
  c.save();
  c.clip();
  c.strokeStyle = '#fde1a4';
  c.lineWidth = 1;
  c.strokeRect(-54, y + 3, 108, 74 - y);
  plate(c, -58, 12, 116, 10, 1, '#842132');
  plate(c, -58, 13, 116, 2, 1, '#f88e71');
  c.translate(0, 17);
  disc(c, 10, '#4d1c18');
  disc(c, 9, bevel(c, 7, 6));
  disc(c, 5.9, '#983323');
  disc(c, 3, '#ffcc84');
  c.restore();
}

export function loupe(c: C, lens: Lens, art: HTMLImageElement, name: string) {
  const { x, y, angle, scan, zoom, alpha, discovery } = lens;
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha *= alpha;
  c.translate(x, y);
  const metal = bevel(c, 26, -11 - 16 * scan);
  // A warm caustic travels along the lower glass edge. The handle and rim cast onto the paper.
  glow(c, 8, 26, 61, 26, '#ffb448', 0.65, -0.32);
  c.save();
  c.rotate(angle);
  c.shadowColor = '#180a14a1';
  c.shadowBlur = 9;
  c.shadowOffsetX = 3;
  c.shadowOffsetY = 5;
  plate(c, -5.3, 34, 10.6, 56, 4, '#421f23');
  c.shadowColor = 'transparent';
  plate(
    c,
    -5.5,
    41,
    11,
    47,
    3,
    stops(c.createLinearGradient(-5.5, 0, 5.5, 0), [
      [0, '#4e1321'],
      [0.17, '#9b2d33'],
      [0.34, '#f08a6d'],
      [0.47, '#ad3332'],
      [0.8, '#51141b'],
      [1, '#2b0a11'],
    ])
  );
  plate(c, -6, 35, 12, 11, 2, bevel(c, 6, 0));
  plate(c, -6, 85, 12, 5, 2, bevel(c, 6, 0));
  plate(c, -5.5, 48, 11, 1.4, 0, '#f9bd7a');
  plate(c, -5.5, 82, 11, 1.4, 0, '#f9bd7a');
  c.restore();

  c.save();
  c.shadowColor = '#311413bf';
  c.shadowBlur = 8;
  c.shadowOffsetY = 5;
  disc(c, 38, '#603423');
  c.restore();
  disc(c, 37, metal);
  disc(c, 34.5, '#593923');
  disc(c, 33, bevel(c, -22, 28));
  disc(c, 31.8, '#ffe5ad');

  // Re-sample the original public image at native resolution. Aberration is confined
  // to the last four pixels so the cost in the middle stays completely legible.
  for (const radius of [31, 27]) {
    c.save();
    c.beginPath();
    c.arc(0, 0, radius, 0, Math.PI * 2);
    c.clip();
    const magnification = zoom * (radius === 31 ? 0.935 : 1);
    c.scale(magnification, magnification);
    c.translate(-x, -y);
    photo(c, art, name);
    c.restore();
  }
  c.save();
  c.beginPath();
  c.arc(0, 0, 31.2, 0, Math.PI * 2);
  c.clip();
  c.fillStyle = stops(c.createRadialGradient(0, -1, 0, 0, 0, 31), [
    [0, '#e5f8ff00'],
    [0.52, '#a3fcff05'],
    [0.82, '#82d3f554'],
    [0.93, '#ffeece75'],
    [1, '#301c3588'],
  ]);
  c.fillRect(-32, -32, 64, 64);
  c.rotate(angle - 0.25);
  const reflection = mix(8, -23, scan);
  c.fillStyle = stops(c.createLinearGradient(reflection - 10, 0, reflection + 6, 0), [
    [0, '#ffffff00'],
    [0.53, '#fffef391'],
    [0.76, '#f6fffe4d'],
    [1, '#d7ffff00'],
  ]);
  c.fillRect(-34, -32, 68, 64);
  c.strokeStyle = '#fffef3db';
  c.lineCap = 'round';
  c.lineWidth = 2.1;
  c.beginPath();
  c.arc(0, 0, 27.6, 3.71, 4.68);
  c.stroke();
  c.lineWidth = 1.45;
  c.beginPath();
  c.arc(0, 0, 28.2, 0.52, 1.64);
  c.stroke();
  c.restore();
  glow(c, 21, 32, 30, 8, '#fff6af', 0.67, -0.56);
  spark(c, -22, -29, 9, '#fff4c9', 0.8, 0.36);
  if (discovery > 0.005) {
    glow(c, 29, -22, 49, 39, '#ff7939', 0.76 * discovery);
    spark(c, 29, -22, 19, '#ffeaa2', discovery, 0.32);
    c.globalAlpha *= discovery * 0.9;
    c.beginPath();
    c.arc(0, 0, 40.5, -0.54, 4.68);
    c.strokeStyle = '#ffb292';
    c.lineWidth = 1.6;
    c.stroke();
  }
  c.restore();
}

/** A short-lived satin tie on the receiving edge, not a permanent ability marker. */
export function clasp(c: C, alpha: number, open: number, glint: number) {
  c.save();
  c.globalAlpha *= alpha;
  const scale = 0.59 + 0.41 * open;
  c.scale(scale, scale);
  glow(c, 0, 5, 49, 26, '#34081c', 0.82);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    c.fillStyle = stops(c.createLinearGradient(0, 0, 18, 21), [
      [0, '#731323'],
      [0.55, '#cd3340'],
      [1, '#80111c'],
    ]);
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(9, 9, 21, 13);
    c.lineTo(13, 14);
    c.lineTo(12, 21);
    c.quadraticCurveTo(4, 16, 0, 0);
    c.fill();
    c.fillStyle = stops(c.createLinearGradient(1, -14, 13, 10), [
      [0, '#ffa188'],
      [0.28, '#e64b45'],
      [0.58, '#a1152b'],
      [0.8, '#f25948'],
      [1, '#6d101e'],
    ]);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(22, -15, 29, -20, 30, 2);
    c.bezierCurveTo(30, 15, 13, 7, 0, 3);
    c.closePath();
    c.fill();
    c.strokeStyle = '#ffba90';
    c.lineWidth = 0.9;
    c.stroke();
    c.beginPath();
    c.moveTo(0, 1);
    c.quadraticCurveTo(17, -2, 25, -8);
    c.stroke();
    c.restore();
  }
  disc(c, 8, '#511125');
  disc(c, 7.1, bevel(c, 5, 5));
  disc(c, 4.7, '#a1172d');
  disc(c, 2.2, '#fab269');
  glow(c, 0, -1, 58, 38, '#ff9146', 0.62 * glint);
  spark(c, 4, -5, 15, '#ffeb94', glint, 0.21);
  c.restore();
}
