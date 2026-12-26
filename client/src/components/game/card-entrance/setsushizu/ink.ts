type Paint = string | CanvasGradient | null | undefined;
const tau = Math.PI * 2;
const seed = (n: number) => {
  const f = Math.sin(n * 13.287 + 1.4) * 7389.215;
  return f - Math.floor(f);
};
const black = '#141725',
  ivory = '#fffdf5';
const serif = '"Songti SC","Hiragino Mincho ProN","Noto Serif CJK SC","SimSun",serif';
function glyph(
  c: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color = ivory,
  weight = 800,
  line?: string,
  width = 1
) {
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = weight + ' ' + size + 'px ' + serif;
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = width;
    c.strokeText(text, x, y);
  }
  c.fillStyle = color;
  c.fillText(text, x, y);
}
function glow(c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, h = r) {
  c.save();
  c.translate(x, y);
  c.scale(1, h / r);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, col);
  g.addColorStop(1, col.slice(0, 7) + '00');
  c.fillStyle = g;
  c.fillRect(-r, -r, r * 2, r * 2);
  c.restore();
}
function kit(c: CanvasRenderingContext2D) {
  c.lineJoin = 'round';
  c.lineCap = 'round';

  function at(x: number, y: number, a = 0, s = 1, h = s) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.scale(s, h);
  }
  const end = () => c.restore();
  function fade(alpha: number) {
    c.save();
    c.globalAlpha *= Math.max(0, Math.min(1, alpha));
  }
  function finish(fill: Paint, stroke: Paint, w: number) {
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = w;
      c.stroke();
    }
  }
  function poly(p: number[], fill: Paint, stroke?: Paint, w = 4) {
    c.beginPath();
    c.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    if (fill) c.closePath();
    finish(fill, stroke, w);
  }
  function oval(
    x: number,
    y: number,
    rx: number,
    ry: number,
    fill: Paint,
    stroke?: Paint,
    w = 4,
    a = 0
  ) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, a, 0, tau);
    finish(fill, stroke, w);
  }
  function box(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill: Paint,
    stroke?: Paint,
    l = 4
  ) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    finish(fill, stroke, l);
  }
  function grad(x: number, y: number, u: number, v: number, ...colors: string[]) {
    const g = c.createLinearGradient(x, y, u, v);
    colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
    return g;
  }
  function sparkle(x: number, y: number, r: number, col = ivory, a = 0) {
    at(x, y, a, r / 50);
    c.beginPath();
    c.moveTo(0, -56);
    c.quadraticCurveTo(3, -5, 39, 0);
    c.quadraticCurveTo(3, 4, 0, 56);
    c.quadraticCurveTo(-3, 5, -39, 0);
    c.quadraticCurveTo(-3, -5, 0, -56);
    finish(col, undefined, 0);
    end();
  }
  return { at, end, fade, poly, oval, box, grad, sparkle };
}

export { tau, seed, black, ivory, kit, glow, glyph };
