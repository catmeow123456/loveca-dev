// Transient foreground petals projected onto the playfield. Units are CSS pixels at
// the ground plane. The eye, petal and shadow share the same perspective transform.
type Flake = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  spin: number;
  phase: number;
  born: number;
  life: number;
};

export function createPetalField(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  const petals: Flake[] = [];
  let width = 0,
    height = 0,
    frame = 0;
  const outline = new Path2D('M0 1 C-1.1 .3 -.82 -.88 -.25 -1 L0 -.8 L.23 -1 C.92 -.76 1 .32 0 1Z');
  const face = ctx?.createLinearGradient(-0.85, -0.2, 0.8, 0.55);
  face?.addColorStop(0, '#ffbbdd');
  face?.addColorStop(0.43, '#fff8f6');
  face?.addColorStop(1, '#ff86b9');
  function resize() {
    const dpr = Math.min(1.6, window.devicePixelRatio);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function render(now: number) {
    frame = 0;
    if (!ctx || !face) return;
    ctx.clearRect(0, 0, width, height);
    const focal = height * 1.55;
    for (let i = petals.length - 1; i >= 0; i--) {
      const p = petals[i];
      const t = (now - p.born) / 1000;
      if (t < 0) continue;
      if (t >= p.life) {
        petals.splice(i, 1);
        continue;
      }
      const a = t / p.life;
      const spin = p.phase + t * p.spin;
      const x = p.x + p.vx * t + p.size * 1.5 * Math.sin(spin);
      const y = p.y + p.vy * t + p.size * Math.cos(1.8 * spin);
      const z = Math.max(0, p.z + p.vz * t - 72 * t * t);
      const scale = focal / (focal - z);
      const opacity = Math.min(1, t * 8, (1 - a) * 4);
      ctx.save();
      ctx.translate(x + z * 0.16, y + z * 0.13);
      ctx.scale(p.size * 0.83, p.size * 0.52);
      ctx.globalAlpha = (opacity * 0.3) / (1 + z / 20);
      ctx.rotate(spin);
      ctx.fillStyle = '#372065';
      ctx.fill(outline);
      ctx.restore();

      // At a grazing angle the petal narrows, exposes its reverse and changes tint.
      const turn = Math.cos(spin * 1.2);
      ctx.save();
      ctx.translate(
        width / 2 + (x - width / 2) * scale,
        height / 2 + (y - height / 2) * scale - z * 0.32
      );
      ctx.rotate(spin);
      ctx.scale(scale * p.size * (0.1 + 0.9 * Math.abs(turn)), p.size * scale);
      ctx.globalAlpha = opacity * 0.92;
      ctx.fillStyle = turn > 0 ? face : '#ffbfdf';
      ctx.fill(outline);
      ctx.restore();
    }
    if (petals.length) frame = requestAnimationFrame(render);
  }
  function play() {
    if (!ctx || frame || document.hidden) return;
    frame = requestAnimationFrame(render);
  }
  function breeze() {
    if (document.hidden || !ctx) return;
    const time = performance.now();
    for (let i = 0; i < 20; i++) {
      const side = i % 2 ? 1 : -1;
      petals.push({
        x: width * (0.5 + side * (0.15 + Math.random() * 0.36)),
        y: height * (Math.random() * 0.72 - 0.04),
        z: height * 0.12,
        vx: side * -(14 + Math.random() * 35),
        vy: 36 + Math.random() * 85,
        vz: 42,
        size: height * (0.005 + Math.random() * 0.007),
        spin: 1.55 + Math.random() * 2,
        phase: i * 3.31,
        born: time + Math.random() * 600,
        life: 2 + Math.random() * 1.6,
      });
    }
    play();
  }
  function scatter(x: number, y: number, radius: number) {
    if (document.hidden || !ctx || petals.length > 40) return;
    const time = performance.now();
    for (let i = 0; i < 7; i++) {
      const angle = ((i + Math.random() * 0.3) * Math.PI * 2) / 7;
      const vx = Math.cos(angle),
        vy = Math.sin(angle);
      petals.push({
        x: x + vx * radius * 0.82,
        y: y + vy * radius,
        z: 3,
        vx: vx * 68,
        vy: vy * 34,
        vz: 73,
        size: height * (0.003 + Math.random() * 0.0048),
        spin: 3.5 + Math.random() * 3,
        phase: i * 2.1,
        born: time,
        life: 0.75 + Math.random() * 0.45,
      });
    }
    play();
  }
  resize();
  window.addEventListener('resize', resize);
  return {
    breeze,
    scatter,
    destroy: () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(frame);
      ctx?.clearRect(0, 0, width, height);
    },
  };
}
