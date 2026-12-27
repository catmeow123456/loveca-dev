out vec2 uv;
flat out vec4 power;
flat out vec3 pigment;
uniform float family;
void main(){
 int k=gl_InstanceID;
 int j=k%9;
 float a=float(k),b=seed(a*2.571+.977),d=seed(37.38+a*2.13),e=seed(a*6.58+2.75);
 float t=T*.001;
 uv=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
 float type=0.,intensity=0.,blur=.0,shape=0.;
 vec3 ink=vec3(1.);
 vec2 p=C;
 vec2 size=vec2(0.);
 float rot=0.;
 float rise=edge(171.,730.,T)*(1.-edge(477.+53.*nine,938.+163.*nine,R));
 float depth=d;
 float high=shine.z;
 float q=journey(j);
 float life=visibility();
 float eye=edge(390.,816.,T)*life;
 float lit=received(j);
 vec3 color=enamel(j);
 float afterTime=sat((R-22.)/938.);
 if(family==0.){
   // Behind the petals: light leaked from each lit seat and a soft reflected path on the pond.
   if(k<9){
     float spread=lit*(.226+ember(j)*.341+.125*shine.y)*rise;
     p=C+(portraitCenter(j)-C)*1.21;
     size=vec2(unit*.497)*(1.+.39*shine.z);
     ink=color;
     intensity=spread;
   }else if(k<18){
     p=portraitCenter(j);
     vec2 h=p-C;
     p+=h*.47;
     rot=atan(h.y,h.x);
     size=vec2(.64,.168)*unit;
     ink=color;
     intensity=lit*(.126+ember(j)*.239+.073*shine.y)*rise;
   }else if(k<18+162){
     // Warm prismatic shaft clusters. Strong only during the full ensemble opening.
     type=6.;
     float angle=positionAngle(j)+(d-.5)*.6+.093*sin(t*1.36+b*14.);
     vec2 h=normalize(dir(angle)*A);
     rot=atan(h.y,h.x);
     float reach=unit*(.83+b*1.14+high*.61);
     size=vec2(reach*.51,unit*(.024+.177*e*e));
     p=C+dir(rot)*reach*.492;
     intensity=(.009+.022*b+.12*high*nine+.031*high*density)*rise*lit*(.38+.62*d);
     ink=mix(color,ivory,high*.46);
   }else{
     // Small drifting points of light out of focus over the water, with a few crisp speculars.
     float k2=seed(a+7.),z=sin(9.*d+1.413*t);
     float slice=fract(a*.61803398);
     vec2 coord=vec2(b,fract(23.147*e+.37*d))*1.16-.08;
     coord.y+=.041*z+.023*sin(4.*b+z)-t*(.018+.023*d);
     coord.x+=.025*sin(2.*z+b*7.1);
     p=coord*S;
     float border=edge(.53,1.24,length((p-C)/A));
     float radius=(.002+.0042*e+.022*pow(d,5.))*unit;
     size=vec2(max(1.2,radius));
     type=d>.715?1.:2.;
     if(b>.947){size*=4.;type=3.;}
     ink=mix(vec3(.75,.848,1.),vec3(1.,.681,.421),slice);
     intensity=(.051+.38*sq(abs(sin((3.+3.1*e)*t+d*31.))))*border*rise*(.48+.4*shine.y+high*.66);
     if(d>.715)intensity*=.53;
   }
 }else if(family==1.){
   // Fine floating pollen. The stamens fan out from a cup, not a radius of identical dots.
   float a0=a*2.39996+.076*t;
   float openness=edge(397.,1084.,T);
   float dist=(.021+.155*sqrt((a+1.)/74.))*(.49+b*.88)*openness*(1.-.22*shine.y);
   vec2 flow=dir(a0),axis=vec2(1.066,.777);
   ink=mix(vec3(.994,.52,.147),ivory,b);
   type=7.;
   float extent=dist*unit*.49;
   intensity=(.117+.47*d)*rise*(1.-edge(-241.,28.,R));
   size=vec2(extent,max(1.3,unit*.0074*b));
   rot=atan(flow.y*axis.y,flow.x*axis.x);
   p=C+dir(rot)*extent*.96;
   if(k>=74){
    int h=k-74;
    type=2.;
    float th=float(h)*2.39996+.076*t;
    float rr=(.021+.155*sqrt(float(h+1)/74.))*(.49+seed(float(h)*2.571+.977)*.88)*openness*(1.-.22*shine.y);
    p=C+normalize(dir(th)*axis)*rr*unit*.96;
    size=vec2(clamp(unit*(.005+.009*e),1.4,5.5));
    ink=mix(vec3(1.,.62,.192),ivory,e);
    intensity*=1.82;
   }
 }else if(family==2.){
   float f=current(j);
   float h=litPath(j);
   // A strand only exists for a participating member. The last head vanishes into
   // the much larger central light at the exact end of the physical path.
   if(k<9){
     p=meridian(j,q,0.);
     type=4.;
     float v=sin(PI*q);
     size=vec2(unit*(.039+.031*v+.007*e));
     intensity=h*edge(-.12,.14,f)*(1.-edge(.86,1.09,f));
     ink=color;
   }else if(k<18){
     type=0.;
     p=meridian(j,q,0.);
     size=vec2(unit*(.139+.031*d));
     intensity=.268*h*edge(.0,.146,f)*(1.-edge(.81,1.09,f));
     ink=color;
   }else if(k<27){
     type=3.;
     p=portraitCenter(j)+dir(plane(j)+.83)*faceRadius(j)*.885;
     size=vec2(unit*(.035+ember(j)*.085));
     intensity=eye*lit*(.34+.234*d+.456*ember(j));
     ink=ivory;
   }else{
     float lag=.025+.462*b;
     float y=sat(f-lag);
     p=meridian(j,eased(y),2.4*(e-.5));
     p+=dir(TAU*b)*unit*(.003+.109*d*lag);
     type=2.;
     size=vec2(max(1.2,unit*(.0028+e*.0086)));
     intensity=h*edge(0.,.19,y)*(1.-edge(.67,1.,y))*(.256+.32*d);
     ink=mix(color,ivory,d*.69);
   }
 }else if(family==3.){
   // Nine-only corona: an off-axis fan of variable, luminous strips.
   float gate=nine*edge(91.,193.,R)*(1.-edge(288.,733.,R));
   float angle=positionAngle(j)+.355+(e-.5)*.49+(b-.5)*.187*afterTime;
   vec2 flow=normalize(dir(angle)*A);
   rot=atan(flow.y,flow.x);
   float reach=unit*(.423+.96*pow(b,2.)+d*.5)*(1.-pow(1.-sat((R-d*55.)/507.),3.));
   size=vec2(.5*reach,unit*(.014+.051*sq(d)+.141*pow(e,4.)));
   p=C+flow*(reach*.492);
   type=6.;
   ink=mix(color,ivory,.59+.36*d);
   intensity=gate*(.014+b*.098)*(1.-.43*d);
 }else if(family==5.){
   // Let the nine coloured arrivals coexist for a breath before their common release.
   float on=step(-.25,seat[j].w)*edge(.83,.999,current(j))*(1.-edge(60.,149.,R));
   float glint=gauss((T-arrives(member(j)))/78.);
   p=C+anther(j);
   vec3 jewel=clamp((color-.21)*1.31,.07,1.);
   if(k<9){
    size=vec2(unit*(.079+.026*glint));
    type=0.;ink=jewel;intensity=on*.53;
   }else{
    size=vec2(max(5.6,unit*(.027+.005*glint))*(1.-closeCup()*.57));
    type=8.;ink=jewel;intensity=on;
   }
 }else{
   // A cloud above the last reflection. Golden dust separates from the light at different depths.
   float y=sat((R+54.-b*193.)/1076.);
   float angle=d*TAU+.4*e+.47*y;
   vec2 ray=dir(angle);
   vec2 h=ray*mix(A,vec2(unit),.47);
   float dist=(.43+1.6*e)*(1.-pow(1.-y,2.375));
   p=C+h*dist;
   p.y-=unit*y*y*.265*(.5+b);
   size=vec2(max(1.8,unit*(.0028+.013*sq(b))));
   type=2.;
   if(k%12==0){type=3.;size*=3.57;}
   float life0=edge(.072,.208,y)*(1.-edge(.41,.98,y));
   float knee=step(float(k),N*18.+nine*130.);
   intensity=life0*knee*(.39+.49*abs(sin(9.*b+T*.0048)))*(.45+.55*e);
   ink=mix(ivory,color,.44*d);
 }
 pigment=ink;
 power=vec4(type,intensity,blur,shape);
 vec2 coords=uv*size;
 vec2 delta=coords.x*dir(rot)+coords.y*side(dir(rot));
 gl_Position=intensity<.002?vec4(2.,2.,0.,1.):clip(p+delta,.708);
}
