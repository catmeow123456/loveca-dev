out vec2 uv;
flat out vec4 softness;
flat out vec3 pearlTint;
uniform float depthSlice;
void main(){
 int k=gl_InstanceID;
 float id=float(k)+depthSlice*53.1;
 float a=seed(id+83.),b=seed(211.+id),c=seed(113.7+id),d=seed(19.8+id);
 float t=T*.001;
 float flutter=sin(t*1.57+id);
 float angle=(k%2==0?0.:PI)+(c-.5)*1.76;
 float z=a*a;
 float rise=edge(263.+c*407.,947.+c*457.,T)*(1.-edge(412.,1132.,R));
 vec2 p=vec2(0.);
 float size=0.,rotation=0.,fold=0.,blur=0.,alpha=0.;
 vec3 tint=mix(vec3(1.,.525,.589),vec3(.989,.721,.581),a);
 if(depthSlice<.5){
   // A few petals drift along the surface, following the same small current as the reflection.
   float u=fract(.618034*id+.116);
   p=vec2(u*S.x,(b*(.872+.21*mobile)+.076)*S.y);
   p.x+=unit*(.008*flutter+.029*t+.121*after());
   p.y+=unit*(sin(t*.92+8.*d)*.014+.011*t);
   float outer=edge(.65,.91,length((p-C)/A));
   size=unit*(.0067+.035*z)*(.91+.14*after());
   rotation=(a-.5)*1.32+.176*flutter;
   fold=.22+.44*d;
   blur=.15+.48*sq(1.-c);
   alpha=(.23+.41*z)*outer*rise;
   tint=mix(mix(vec3(.56,.67,.962),tint,edge(.18,.89,u)),pearl,.39);
 }else if(depthSlice<1.5){
   // Petal silhouettes crossing the edges of the focus plane, kept away from the cast.
   float hand=k%2==0?1.:-1.;
   float u=((id-53.1)*.037+.087);
   float h=fract(.43417*id+.123);
   float fall=.216*t+.16*flutter-.29*after();
   vec2 pos=vec2(hand*(.69+.295*b-.042*t+.054*sin(t+id)+.11*after()),(h*2.25-1.28)+fall);
   p=C+pos*S*.5;
   float visible=edge(.956,1.23,length((p-C)/A));
   size=unit*(.023+.117*z)*(.921+.179*after());
   rotation=angle+.64*flutter+.821*t*(a-.62);
   fold=.35+.58*abs(cos(angle+1.36*t));
   blur=.27+.94*z;
   alpha=rise*visible*(.092+.246*(1.-a))*(.65+.35*shine.z+.24*shine.y);
 }else{
   // At the full gathering the new whorl lifts some fragments off the surface.
   float tt=sat((R-64.-b*176.)/1022.);
   float h=dir(angle).x;
   float phase=1.-pow(1.-tt,2.22);
   vec2 v=dir(d*TAU+phase*.172);
   v.y+=tt*.24;
   p=C+A*v*(.31+(.74+c*.82)*phase);
   p.y-=sin(tt*PI)*(.14+a*.44)*unit;
   size=unit*(.008+.056*z)*(.54+.83*phase);
   rotation=angle+tt*(1.76+2.6*a);
   fold=.13+.789*abs(sin(5.34*tt+7.*a));
   blur=.047+.296*z;
   float beyond=edge(.71,1.05,length((p-C)/A));
   alpha=edge(.038,.342,tt)*(1.-edge(.491,.972,tt))*(.338+.52*c)*beyond*nine;
   tint=mix(tint,ivory,.5+.49*d);
 }
 uv=(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*1.67;
 vec2 plane=uv*size*vec2(1.,.65*fold+.596*blur);
 vec2 offset=dir(rotation)*plane.x+side(dir(rotation))*plane.y;
 softness=vec4(alpha,blur,fold,flutter);
 pearlTint=tint;
 gl_Position=alpha<.003?vec4(2.,2.,0.,1.):clip(p+offset,.937);
}
