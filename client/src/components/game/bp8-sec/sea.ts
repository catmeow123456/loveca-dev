// A low grazing camera on a small patch of water. All terms are in the same
// travelling field so the silver highlights move with the crests. No frame atlas.
import { type C, type P, clamp, sin, cos, smooth, rng, dot, halo, ray } from './light';
const fragment = `
precision highp float;
varying vec2 uv;
uniform float tm;
uniform vec3 tint;
uniform float sail;
vec2 swell(vec2 p,vec2 d,float s,float w,float amp, float off){
 float q=dot(d,p)*s-tm*w+off;
 return d*(amp*(cos(q)+0.19*cos(2.0*q)));
}
void main() {
 vec2 v=vec2(uv.x*2.-1.,1.-uv.y);
 float far=1./(.175+v.y*1.64);
 vec2 z=vec2(v.x*3.1,1.32)*far;
 vec2 p=z;
 p.x+=.115*sin(z.y*2.3+tm*.85)+.06*cos(z.x*1.84+z.y*3.26-tm*.93);
 p.y+=.067*cos(z.x*1.25+z.y*2.56-tm*.71)+.014*sin(5.1*z.x-z.y*8.1+tm*1.18);
 vec2 g=swell(p,vec2(.33,.945),4.5,1.62,.092,1.11)
       +swell(p,vec2(-.48,.88),7.8,2.17,.079,4.6)
       +swell(p,vec2(.11,.99),13.52,2.49,.079,.42)
       +swell(p,vec2(-.72,.694),13.56,2.93,.043,5.23)
       +swell(p,vec2(.31,.95),23.6,3.65,.057,3.16)
       +swell(p,vec2(-.49,.87),32.5,4.2,.04,.7)
       +swell(p,vec2(.716,.697),43.,4.98,.027,1.3)
       +swell(p,vec2(-.095,.996),65.6,5.59,.019,2.7);
 vec3 n=normalize(vec3(-g.x,1.,-g.y));
 vec3 V=normalize(vec3(-v.x*.53,.085+v.y*.39,-1.));
 vec3 R=reflect(-V,n);
 float horizon=pow(max(0.,1.-abs(R.y-.11)),5.);
 float lateral=R.x-.15*sail;
 float path=exp(-lateral*lateral*36.)*.86+exp(-lateral*lateral*4.)*.14;
 float broad=exp(-pow(abs(R.y-.12)*5.,2.))*path;
 float sun=exp(-max(.0,(R.y-.18)*(R.y-.18))*246.-lateral*lateral*195.);
 float glint=sun*(.77+.39*sin(p.y*11.+p.x*5.+tm*1.8));
 float ridge=pow(max(0.,1.-abs(R.y-.33)),18.);
 float fresnel=pow(max(0.,1.-dot(V,n)),4.);
 vec3 deep=vec3(.016,.052,.134)+tint*vec3(.048,.07,.12);
 vec3 sky=vec3(.08,.36,.47)*.4+.43*tint;
 vec3 col=deep+sky*(horizon*.48+.32*ridge+fresnel*.15);
 col+=tint*path*(.11+.33*horizon)+broad*tint*.87+vec3(1.,.98,.92)*glint*2.35;
 col+=tint*exp(-v.y*21.)*(.45+.75*path);
 float fade=(1.-smoothstep(.34,1.,abs(v.x)))*(1.-smoothstep(.32,1.,v.y))*
      smoothstep(.0,.036,v.y);
 gl_FragColor=vec4(col*1.1,fade*min(.99,.84+glint+.16*horizon));
}`;
let buffer: HTMLCanvasElement | null = null;
let render: ((seconds: number, shade: number[], side: number) => void) | undefined;
let tried = false;
export function releaseSea() {
  const canvas = buffer;
  buffer = null;
  render = undefined;
  tried = false;
  canvas?.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
}

export function warmSea() {
  if (tried) return;
  tried = true;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
    });
    if (!gl) return;
    canvas.width = 820;
    canvas.height = 182;
    const shader = (k: number, code: string) => {
      const o = gl.createShader(k)!;
      gl.shaderSource(o, code);
      gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(o) ?? 'shader');
      return o;
    };
    const vs = shader(
      gl.VERTEX_SHADER,
      'attribute vec2 pos; varying vec2 uv; void main(){uv=pos*.5+.5;gl_Position=vec4(pos,0.,1.);}'
    );
    const fs = shader(gl.FRAGMENT_SHADER, fragment);
    const pg = gl.createProgram()!;
    gl.attachShader(pg, vs);
    gl.attachShader(pg, fs);
    gl.linkProgram(pg);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(pg, gl.LINK_STATUS)) throw Error('link');
    gl.useProgram(pg);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const atr = gl.getAttribLocation(pg, 'pos');
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.vertexAttribPointer(atr, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(atr);
    const time = gl.getUniformLocation(pg, 'tm'),
      tint = gl.getUniformLocation(pg, 'tint'),
      cursor = gl.getUniformLocation(pg, 'sail');
    render = (seconds, shade, side) => {
      gl.uniform1f(time, seconds);
      gl.uniform3fv(tint, shade);
      gl.uniform1f(cursor, side);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    canvas.addEventListener('webglcontextlost', () => {
      if (canvas !== buffer) return;
      buffer = null;
      render = undefined;
    });
    buffer = canvas;
    render(0.23, [0.23, 0.74, 1], 0);
  } catch {
    render = undefined;
    buffer = null;
  }
}
export function oceanSheet(
  c: C,
  at: P,
  w: number,
  depth: number,
  t: number,
  color: string,
  alpha: number,
  side = 0
) {
  if (alpha <= 0.001 || w < 4 || depth < 1) return;
  const spectral = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
  c.save();
  c.translate(at.x, at.y);
  c.globalAlpha *= clamp(alpha);
  halo(c, 0, depth * 0.19, w * 0.49, depth * 0.89, '#061733', 0.82);
  halo(c, 0, -7, w * 0.48, depth * 0.62, color, 0.39);
  halo(c, 0, -9, w * 0.32, depth * 0.34, '#8cdfff', 0.43);
  if (buffer && render) {
    render(t / 1000, spectral, side);
    c.drawImage(buffer, -w * 0.5, -1, w, depth);
    c.canvas.dataset.water = 'refraction';
  } else {
    halo(c, 0, depth * 0.06, w * 0.45, depth * 0.89, color, 0.56);
    c.canvas.dataset.water = 'ridges';
  }
  ray(c, { x: -w * 0.45, y: 1 }, { x: w * 0.45, y: 1 }, 0.64, 1.4, color);
  // A second, very sparse layer for bright crests. No per-frame randomness.
  for (let i = 0; i < 104; i++) {
    const z = 0.027 + 0.88 * rng(14 + i * 1.2) ** 1.72;
    const x0 = rng(67 + i) * 2 - 1;
    const x = w * (0.32 * x0 + x0 * 0.042 * z + 0.012 * sin(17 * z + t * 0.00089));
    const y = z * depth + (0.8 + z * 2.1) * sin(i * 6.7 - t * 0.00187);
    const f =
      (1 - z) ** 1.2 * (1 - Math.abs(x0) ** 2) * smooth(sin(i * 57.79 + t * 0.00235), -0.26, 0.9);
    const streak = (3 + 18 * z) * (0.4 + 1.7 * rng(i + 8));
    ray(
      c,
      { x: x - streak, y: y + 0.6 },
      { x: x + streak, y: y - 0.4 },
      f * 0.83,
      0.93 + z * 2.4,
      color
    );
    if (i % 6 === 2 && f > 0.23) {
      halo(c, x, y, 11 + z * 17, 5, color, f * 0.68);
      dot(c, x, y, 0.64 + z * 0.95, '#fffcea', f);
    }
  }
  c.restore();
}
export function reflection(
  c: C,
  img: HTMLImageElement,
  loc: P,
  w: number,
  d: number,
  t: number,
  a: number
) {
  if (!img.naturalWidth || a <= 0.003) return;
  c.save();
  c.translate(loc.x, loc.y);
  halo(c, 0, d * 0.15, w * 0.77, d * 0.68, '#001433', a * 0.68);
  c.globalCompositeOperation = 'source-over';
  for (let j = 0; j < 34; j++) {
    const v = j / 34,
      shift = (2 + v * 12) * (sin(j * 2.92 + t * 0.004) + 0.56 * cos(j * 5.5 + t * 0.0032));
    const y = d * v;
    c.globalAlpha = clamp(a * (1 - v) ** 1.72 * (0.57 + 0.17 * sin(v * 17 + t * 0.0032)));
    c.drawImage(
      img,
      0,
      img.naturalHeight * (0.963 - v * 0.67),
      img.naturalWidth,
      img.naturalHeight * 0.026,
      shift - w * (0.5 + v * 0.09),
      y,
      w * (1 + v * 0.18),
      Math.max(1, d / 34 + 0.25)
    );
  }
  c.restore();
}
