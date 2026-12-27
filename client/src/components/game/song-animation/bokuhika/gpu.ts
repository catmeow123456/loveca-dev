export const QUAD =
  'out vec2 st; void main(){vec2 p = vec2((gl_VertexID<<1)&2,gl_VertexID&2); st=p;gl_Position=vec4(p*2.-1.,0.,1.);}';
type Source = TexImageSource;
type Bindable = number | number[] | Float32Array;
type Program = {
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
  scalarArrays: Set<string>;
};
export type RenderTarget = {
  buffer: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
  depth?: WebGLRenderbuffer;
};
export function renderer(canvas: HTMLCanvasElement, onLost: () => void) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    // Software rasterizers can block the game and the other seat for hundreds of ms per frame.
    failIfMajorPerformanceCaveat: true,
    powerPreference: 'default',
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;
  const c = gl,
    cleanup = new Set<() => void>();
  function program(vert: string, frag: string, prefix = '') {
    const p = c.createProgram()!;
    cleanup.add(() => c.deleteProgram(p));
    const header =
      '#version 300 es\nprecision highp float;\nprecision highp int;\n' + prefix + '\n';
    const parts: [[number, string], [number, string]] = [
      [c.VERTEX_SHADER, vert],
      [c.FRAGMENT_SHADER, frag],
    ];
    for (const [kind, body] of parts) {
      const s = c.createShader(kind)!;
      c.shaderSource(s, header + body);
      c.compileShader(s);
      c.attachShader(p, s);
      c.deleteShader(s);
    }
    c.linkProgram(p);
    if (!c.getProgramParameter(p, c.LINK_STATUS)) {
      const logs = c
        .getAttachedShaders(p)
        ?.map((s) => c.getShaderInfoLog(s))
        .filter(Boolean);
      throw Error(logs?.join('\n') || c.getProgramInfoLog(p) || 'Bokuhika shader link failed');
    }
    const uniforms: Program['uniforms'] = {};
    const scalarArrays = new Set<string>();
    const count = c.getProgramParameter(p, c.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const info = c.getActiveUniform(p, i)!;
      const key = info.name.replace(/\[0\]$/, '');
      uniforms[key] = c.getUniformLocation(p, info.name);
      if (info.type === c.FLOAT && info.size > 1) scalarArrays.add(key);
    }
    return { program: p, uniforms, scalarArrays };
  }
  function texture() {
    const t = c.createTexture()!;
    c.bindTexture(c.TEXTURE_2D, t);
    c.texParameteri(c.TEXTURE_2D, c.TEXTURE_WRAP_S, c.CLAMP_TO_EDGE);
    c.texParameteri(c.TEXTURE_2D, c.TEXTURE_WRAP_T, c.CLAMP_TO_EDGE);
    c.texParameteri(c.TEXTURE_2D, c.TEXTURE_MIN_FILTER, c.LINEAR);
    c.texParameteri(c.TEXTURE_2D, c.TEXTURE_MAG_FILTER, c.LINEAR);
    cleanup.add(() => c.deleteTexture(t));
    return t;
  }
  function upload(tex: WebGLTexture, img: Source, mips = false) {
    c.bindTexture(c.TEXTURE_2D, tex);
    c.pixelStorei(c.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    c.texImage2D(c.TEXTURE_2D, 0, c.RGBA, c.RGBA, c.UNSIGNED_BYTE, img);
    if (mips) {
      c.generateMipmap(c.TEXTURE_2D);
      c.texParameteri(c.TEXTURE_2D, c.TEXTURE_MIN_FILTER, c.LINEAR_MIPMAP_LINEAR);
    }
  }
  function makeTarget(depth = false) {
    const tex = texture(),
      buffer = c.createFramebuffer()!;
    const db = depth ? c.createRenderbuffer()! : undefined;
    cleanup.add(() => {
      c.deleteFramebuffer(buffer);
      if (db) c.deleteRenderbuffer(db);
    });
    return { buffer, tex, w: 0, h: 0, depth: db };
  }
  function fit(out: RenderTarget, w: number, h: number) {
    w = Math.max(2, Math.round(w));
    h = Math.max(2, Math.round(h));
    if (out.w === w && out.h === h) return;
    out.w = w;
    out.h = h;
    c.bindFramebuffer(c.FRAMEBUFFER, out.buffer);
    c.bindTexture(c.TEXTURE_2D, out.tex);
    c.texImage2D(c.TEXTURE_2D, 0, c.RGBA8, w, h, 0, c.RGBA, c.UNSIGNED_BYTE, null);
    c.framebufferTexture2D(c.FRAMEBUFFER, c.COLOR_ATTACHMENT0, c.TEXTURE_2D, out.tex, 0);
    if (out.depth) {
      c.bindRenderbuffer(c.RENDERBUFFER, out.depth);
      c.renderbufferStorage(c.RENDERBUFFER, c.DEPTH_COMPONENT16, w, h);
      c.framebufferRenderbuffer(c.FRAMEBUFFER, c.DEPTH_ATTACHMENT, c.RENDERBUFFER, out.depth);
    }
    if (c.checkFramebufferStatus(c.FRAMEBUFFER) !== c.FRAMEBUFFER_COMPLETE)
      throw Error('incomplete light target');
    c.bindFramebuffer(c.FRAMEBUFFER, null);
  }
  function target(out: RenderTarget | null) {
    c.bindFramebuffer(c.FRAMEBUFFER, out?.buffer ?? null);
    c.viewport(0, 0, out?.w ?? canvas.width, out?.h ?? canvas.height);
  }
  function use(
    shader: Program,
    params: Record<string, Bindable>,
    tex: Record<string, WebGLTexture> = {}
  ) {
    c.useProgram(shader.program);
    let i = 0;
    for (const key in tex) {
      const loc = shader.uniforms[key];
      if (!loc) continue;
      c.activeTexture(c.TEXTURE0 + i);
      c.bindTexture(c.TEXTURE_2D, tex[key]);
      c.uniform1i(loc, i++);
    }
    for (const key in shader.uniforms) {
      const u = shader.uniforms[key];
      const val = params[key];
      if (!u || val === undefined) continue;
      if (typeof val === 'number') c.uniform1f(u, val);
      else if (shader.scalarArrays.has(key)) c.uniform1fv(u, val);
      else if (val.length === 2) c.uniform2fv(u, val);
      else if (val.length === 3) c.uniform3fv(u, val);
      else c.uniform4fv(u, val);
    }
  }
  function grid(cols: number, rows: number) {
    const a = c.createVertexArray()!,
      buffer = c.createBuffer()!;
    c.bindVertexArray(a);
    const indices: number[] = [];
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const i = y * (cols + 1) + x,
          j = i + cols + 1;
        indices.push(i, i + 1, j, i + 1, j + 1, j);
      }
    c.bindBuffer(c.ELEMENT_ARRAY_BUFFER, buffer);
    c.bufferData(c.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), c.STATIC_DRAW);
    c.bindVertexArray(null);
    cleanup.add(() => {
      c.deleteBuffer(buffer);
      c.deleteVertexArray(a);
    });
    return (copies: number) => {
      c.bindVertexArray(a);
      c.drawElementsInstanced(c.TRIANGLES, indices.length, c.UNSIGNED_SHORT, 0, copies);
      c.bindVertexArray(null);
    };
  }
  function rect(count = 1) {
    c.drawArraysInstanced(c.TRIANGLE_STRIP, 0, 4, count);
  }
  function full() {
    c.drawArrays(c.TRIANGLES, 0, 3);
  }
  function lose(e: Event) {
    e.preventDefault();
    onLost();
  }
  canvas.addEventListener('webglcontextlost', lose);
  function dispose() {
    canvas.removeEventListener('webglcontextlost', lose);
    for (const f of cleanup) f();
    cleanup.clear();
    c.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return {
    gl: c,
    program,
    use,
    texture,
    upload,
    makeTarget,
    fit,
    target,
    grid,
    rect,
    full,
    dispose,
  };
}
