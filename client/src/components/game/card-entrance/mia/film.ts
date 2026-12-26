import { getMiaFinish, type Pose } from './motion';

// Reflected light only. The image underneath remains the public, decoded print.
// The visible rim and both light strips follow the card normal, never a looped clock.
const vertex = `
attribute vec2 point;
varying vec2 uv;
void main(){
  uv=vec2(point.x*.5+.5,.5-point.y*.5);
  gl_Position=vec4(point,0.,1.);
}`;
const fragment = `
precision highp float;
varying vec2 uv;
uniform vec3 angle;
uniform vec3 state;
uniform sampler2D art;

float noise(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
  p3+=dot(p3,p3.yzx+19.19);
  return fract((p3.x+p3.y)*p3.z);
}
float beam(float x,float w) {return exp(-x*x/(w*w));}
vec3 iridescence(float f){
  return vec3(.59)+.41*cos(6.283185*(vec3(.01,.69,.38)+f));
}
void main() {
  vec2 m=uv-vec2(.5);
  float pitch=angle.x, yaw=angle.y, roll=angle.z;
  float foil=state.x;
  float sec=max(0.,state.z);
  // R+ and P+ have different scenery. Keep their own printed artwork
  // under a clear sleeve, without projecting the P firework or SEC wheel.
  float clearFilm=step(.5,-state.z);
  vec3 print=texture2D(art,uv).rgb;
  float lum=dot(print,vec3(.2126,.7152,.0722));
  vec3 normal=vec3(sin(yaw),-sin(pitch)*cos(yaw),cos(yaw)*cos(pitch));
  float vertical=m.y*1.395;
  float slope=.42+roll*.58;
  float d=m.x+slope*vertical;
  float light=2.95*(normal.x-.145)-1.42*(normal.y+.129);
  float x=d-light;
  float x2=d*1.04-.91*light-.096;
  float front=state.y;
  float grazing=pow(1.-max(0.,normal.z),2.7);
  vec2 c=m*vec2(1.,1.396);
  vec2 edge=min(uv,1.-uv)*vec2(1.,1.396);
  float trim=1.-smoothstep(.001,.011,min(edge.x,edge.y));
  float zone=1.-smoothstep(.60,.92,length(c));
  float ink=(.19+.91*smoothstep(.24,.92,lum))*(.86+.14*zone);
  vec3 cold=vec3(.80,.97,1.);
  vec3 warm=vec3(1.,.88,.76);
  float angular=atan(c.y+.37,c.x-.016);
  float radius=length(c-vec2(.016,-.37));
  float spokes=pow(abs(cos(angular*15.+.2)),48.);
  float wheel=(beam(radius-.307,.005)+.2*beam(radius-.285,.018)+spokes*.39*step(radius,.319));
  float fire=length(c-vec2(-.418,-.505));
  float rays=pow(abs(cos(atan(c.y+.505,c.x+.418)*25.)),18.)*smoothstep(.04,.13,fire)*(1.-smoothstep(.29,.55,fire));
  float pattern=mix(rays,wheel,sec)*(1.-clearFilm);
  float facet=noise(floor(uv*vec2(255.,357.)));
  float acc=noise(floor(uv*vec2(97.,136.))+4.);
  float sparkle=pow(max(0.,1.-abs(facet-.505-normal.x*.66-normal.y*.55)*19.),3.)*step(.74,acc);
  float wave=.8*d+.5*light+.26*radius+.12*facet;
  vec3 diffract=iridescence(wave*1.9+.17*sin(24.*radius+6.*normal.x)+.09*sec);
  float lobe=beam(x,.28);
  float thin=beam(x2,.009);
  float stamp=pow(max(0.,1.-2.*abs(lum-.56)),2.)*.42+ink;
  float faceMask=smoothstep(.094,.197,length(c-vec2(.026,-.39)));
  float spec=.232*beam(x,.068)+.31*beam(x,.015)+.202*thin+.05*beam(x2+.035,.004);
  float accent=front*faceMask*(.7+.55*sec);
  vec3 emission=(cold*spec+vec3(.65,.9,1.)*.12*lobe)*(.7+.3*faceMask);
  emission+=diffract*accent*(.26*stamp*lobe+.13*ink*beam(x,.55));
  emission+=front*faceMask*diffract*(.54*pattern*(.39+1.65*lobe)+sparkle*(.065+.89*lobe));
  emission+=grazing*(.16*warm+.18*cold*(.55-m.x)+.25*iridescence(uv.x*.27+normal.x));
  // The sleeve has a bright lip. Its film is subtler across rules, heart icons and eyes.
  float legible=(1.-.63*smoothstep(.55,.71,uv.y))*(.45+.55*smoothstep(.12,.19,uv.x));
  emission*=mix(1.,legible*(.50+.50*faceMask)*mix(1.,.81,sec),front);
  emission+=trim*mix(cold,warm,uv.y)*(.23+.4*spec+.25*grazing);
  // The long source separates into a restrained cyan and rose fringe. The
  // sleeve carries the reflection at the turn, where no print is yet visible.
  float fan=beam(x+.05,.094)*legible*faceMask;
  emission+=front*(.23+.06*sec)*fan*iridescence(1.35*x+.2*d+1.1*normal.x+.12*facet+.08);
  emission*=1.-.36*clearFilm*front;
  float slip=m.x+.37*vertical-1.24*normal.x-.69;
  emission+=(1.-front)*(.32*beam(slip,.045)+.47*beam(slip-.072,.011)+.14*beam(slip+.14,.16))*cold*faceMask;
  // An offset narrow source defines a folded edge under the transparent lip.
  emission+=cold*beam(edge.y-.009,.0017)*(.20+.24*beam(m.x-light,.19));
  float alpha=clamp(max(emission.r,max(emission.g,emission.b)),.001,.93);
  gl_FragColor=vec4(clamp(emission/alpha,0.,1.),alpha*foil);
}
`;

// One optional reflection layer per presentation. The DOM image remains usable
// if a device declines a second context or the print cannot be used as a texture.
export function makeFilm(image: HTMLImageElement, cardCode: string) {
  const node = document.createElement('canvas');
  node.className = 'mia-foil';
  node.width = 416;
  node.height = 582;
  const gl = node.getContext('webgl', {
    alpha: true,
    premultipliedAlpha: false,
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!gl) return null;
  const loseContext = gl.getExtension('WEBGL_lose_context');
  try {
    const program = gl.createProgram()!;
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(shader) ?? 'Film shader failed');
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    };
    compile(gl.VERTEX_SHADER, vertex);
    compile(gl.FRAGMENT_SHADER, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program) ?? 'Film unavailable');
    gl.useProgram(program);
    const position = gl.getAttribLocation(program, 'point');
    const triangle = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    if (gl.getError() !== gl.NO_ERROR) throw new Error('Print texture unavailable');
    gl.uniform1i(gl.getUniformLocation(program, 'art'), 0);
    const angle = gl.getUniformLocation(program, 'angle');
    const state = gl.getUniformLocation(program, 'state');
    const rad = Math.PI / 180;
    gl.viewport(0, 0, node.width, node.height);
    const pattern = getMiaFinish(cardCode);
    const finish = pattern === 'wheel' ? 1 : pattern === 'firework' ? 0 : -1;
    // First draw is transparent and offscreen, before the rapid edge transition.
    gl.uniform3f(state, 0, 0, finish);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.flush();
    return {
      node,
      draw(p: Pose) {
        if (gl.isContextLost()) {
          node.remove();
          return;
        }
        gl.uniform3f(angle, p.pitch * rad, p.yaw * rad, p.roll * rad);
        gl.uniform3f(state, p.film, p.front ? 1 : 0, finish);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      dispose() {
        node.remove();
        gl.deleteBuffer(triangle);
        gl.deleteTexture(tex);
        gl.deleteProgram(program);
        loseContext?.loseContext();
      },
    };
  } catch {
    loseContext?.loseContext();
    return null;
  }
}
