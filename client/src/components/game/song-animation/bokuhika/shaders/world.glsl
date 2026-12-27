// Coordinates in screen pixels. The polar axes are measured against the playable area.
uniform vec4 frame;  // width, height, centre
uniform vec4 lens;   // radii, phone, samples per CSS pixel
uniform vec2 cue;    // number gained, ms after release
uniform float elapsed; // ms
uniform vec4 shine;  // dark adaptation, light accumulated at the heart, moving crest, face of song
uniform vec4 wave;   // travel begins, step, flight, tendril life
uniform float bearings[9];
uniform vec4 seat[9];// pristine cast colour, lit rank or -1
uniform vec4 origin; // visible public card or a zero-size fallback
const float PI=3.14159265359;
const float TAU=6.28318530718;
#define T elapsed
#define N cue.x
#define R cue.y
#define C frame.zw
#define S frame.xy
#define A lens.xy
#define mobile lens.z
#define unit min(lens.x,lens.y)
#define nine step(8.5,N)
#define gain min(N,1.)
#define density (N/9.)
float sat(float a){return clamp(a,0.,1.);}
float sq(float a){return a*a;}
float gauss(float n){return exp(-n*n);}
float seed(float x){return fract(sin(mod(x,326.)*131.73+17.61)*5254.1);}
float eased(float s){return s*s*(3.-2.*s);}
float edge(float a,float b,float x){return smoothstep(a,b,x);}
vec2 dir(float a){return vec2(cos(a),sin(a));}
vec2 side(vec2 v){return vec2(-v.y,v.x);}
vec4 clip(vec2 p,float z){return vec4((p/S*2.-1.)*vec2(1.,-1.),clamp(-z,-.99,.99),1.);}
vec3 ivory=vec3(1.,.906,.69);
vec3 coral=vec3(1.,.375,.476);
vec3 pearl=vec3(1.,.819,.804);
float member(int j){return max(0.,seat[j].w);}
float arrives(float j){return wave.x+j*wave.y+wave.z;}
float received(int j){
 if(seat[j].w<0.)return 0.;
 float start=555.+member(j)*65.;
 return edge(start,start+234.,T);
}
float ember(int j){
 if(seat[j].w<0.)return 0.;
 return gauss((T-710.-member(j)*65.)/128.);
}
float current(int j){return (T-wave.x-wave.y*member(j))/wave.z;}
float plane(int j){return float(j)*TAU/9.-PI*.5;}
float positionAngle(int j){return bearings[j];}
float extension(float key){
 float start=186.+key*102.;
 float s=edge(start,start+940.,T);
 return 1.-pow(1.-s,1.64);
}
float after(){return edge(38.,387.,R);}
float swell(){return nine*edge(47.,359.,R);}
// Keep both lateral tips inside portrait viewports when the second crown unfurls.
float expansion(){
  float breath=.96+.04*edge(670.,1950.,T);
  return breath*(1.-.021*edge(-206.,-30.,R)+(.074-.05*mobile)*swell()+.037*after());
}
float orbit(int j){
 float f=float(j);
 return (.737+.009*cos(f*2.23))*expansion();
}
float apex(int j){
 return (1.012+.013*sin(float(j)*3.8))*expansion();
}
vec2 portraitCenter(int j){
 float q=extension(seed(47.+float(j)));
 float a=positionAngle(j);
 vec2 x=dir(a)*A;
 float k=orbit(j)*(.22+.78*q);
 return C+x*k;
}
float faceRadius(int j){
 return unit*mix(.143,.184,mobile)*(1.+.042*sin(float(j)*4.09))*expansion();
}
vec3 enamel(int j){
 // Preserve hue when the incoming print has a light pastel colour.
 vec3 rgb=seat[j].rgb;
 float l=max(max(rgb.r,rgb.g),rgb.b);
 return clamp(mix(vec3(l),rgb,1.38),.038,1.);
}
float visibility(){return 1.-edge(246.+131.*nine,520.+107.*nine,R);}
float litPath(int j){
 return step(-.2,seat[j].w)*edge(-.12,.23,current(j))*(1.-edge(68.,522.,R));
}
float closeCup(){return edge(-54.,133.,R);}
vec2 anther(int j){
  float jn=float(j);
  float ring=(.111+.014*sin(jn*3.42))*unit;
  vec2 a=dir(plane(j)+.198+.094*sin(jn*3.3)+.154*closeCup());
  return a*vec2(1.065,.93)*ring*(1.-closeCup());
}
vec2 meridian(int j,float x,float arc){
 vec2 pole=(portraitCenter(j)-C);
 vec2 e=normalize(pole);
 float size=faceRadius(j);
 float distance=length(pole)-size*.955;
 float bend=sin(PI*x)*(.086+seed(13.+float(j))*.071);
 vec2 p=e*(distance*(1.-x))+side(e)*(bend+.038*arc*sin(x*PI*1.43))*unit;
 return C+p+anther(j)*x;
}
float journey(int j){
 float f=sat(current(j));
 return mix(f,eased(f),.59);
}
