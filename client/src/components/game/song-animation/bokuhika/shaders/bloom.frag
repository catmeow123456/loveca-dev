in vec2 uv;
in vec3 pos;
in vec2 face;
flat in vec4 key;
uniform sampler2D faces;
out vec4 result;
vec3 printAt(vec2 fp,int id){
 vec2 panel=vec2(id%3,id/3);
 return texture(faces,(panel+clamp(fp*.496+.5,.004,.996))/3.).rgb;
}
void main(){
 float u=uv.x,x=abs(u),s=uv.y,layer=key.x,noise=key.z,full=key.w;
 int j=int(key.y+.25);
 bool inlay=layer==2.;
 float lit=received(j),on=ember(j);
 float faceLife=visibility(),closing=edge(343.+99.*nine,724.+134.*nine,R);
 float enter=edge(243.,602.,T);
 float life=enter*(1.-closing);
 if(layer==0.){
   life=nine*edge(12.,212.,R)*(1.-edge(478.,1002.,R));
 } else if(layer<3.) life*=1.-.46*(1.-faceLife);
 if(life<.001)discard;
 float ridge=pow(sat(1.-x),.86);
 float weight=gauss((x-.79)/.106);
 float rel=2.*noise-1.;
 vec3 normal=normalize(cross(dFdy(pos),dFdx(pos)));
 if(normal.z<0.) normal=-normal;
 vec3 view=normalize(vec3(-pos.xy*.19,1.));
 vec3 sun=normalize(vec3(-.61,-.7,.88));
 vec3 point=normalize(vec3(-pos.xy,.22+.38*shine.y-pos.z));
 float lambert=dot(normal,sun)*.5+.5;
 float scatter=abs(dot(normal,point));
 float fres=1.-max(0.,dot(view,normal));
 float pearlLine=pow(max(0.,dot(normal,normalize(sun+view))),22.);
 float lamp=pow(max(0.,dot(normal,normalize(point+view))),35.);
 float thick=1.-smoothstep(.31,.93,s);
 float center=length(pos.xy);
 // Longitudinal fibres and secondary veins. Shadows thicken in the folds, while
 // light transmitted at the lips warms from deep plum to shell pink.
 float strand=u*(.7+.48*s)+sin(PI*s)*u*(.057+.034*rel)+.008*sin(12.*u+7.*s);
 float veins=sq(sin(strand*19.+.38*sin(s*7.+noise)));
 float fine=.53*sin(strand*106.)+.34*sin(strand*223.+.19)+.15*sin(strand*437.);

 float weave=sin((u*2.+s*6.+rel)*.826)*.5+.5;
 float groove=gauss((x-.51-.14*s)/.176);
 float shallow=gauss((x-.79)/.062);
 float edgeDist=(1.-x)/max(fwidth(u),.00001);
 float rim=gauss(edgeDist/.94)+.245*gauss(edgeDist/4.3);
 float silk=sat(.14+.43*lambert+.29*s+.13*weave+.069*rel-.115*groove+.16*ridge+.072*fine+.049*veins);
 float fold=sat(.87*s+.197*lambert-.16*thick-.058*x+.102*scatter+.058*veins);
 vec3 dye=mix(vec3(.295,.072,.214),vec3(.986,.487,.598),edge(-.03,.585,fold));
 dye=mix(dye,vec3(1.,.829,.82),edge(.286,.94,fold)*.98);
 dye=mix(dye,vec3(1.,.933,.822),edge(.44,.99,s)*(.23+.49*silk));
 vec3 color=dye*mix(.74,1.12,silk);
 color+=vec3(.116,.032,.095)*weave+.094*vec3(.51,.69,1.)*weight;
 color-=vec3(.091,.116,.065)*groove*(1.-s*.45);
 color+=vec3(.1,.086,.118)*pearlLine+vec3(.15,.179,.20)*fres;
 color+=.06*lamp*ivory+.042*fine*pearl;
 color*=.60+.40*edge(.04,.77,s);
 color+=vec3(.27,.105,.125)*(shine.y+.21)*gauss(center/.447);
 vec3 tint=enamel(j);
 float op=1.,pigment=0.;
 if(layer<3.){
   // The crystal calyx is transparent in the gaps between the illuminated prints.
   float pad=edge(.28,.9,s);
   float local=layer==2.?lit:lit*.37;
   vec3 body=mix(vec3(.235,.106,.278),vec3(.825,.493,.646),fold);
   body*=.5+.54*silk;
   body+=vec3(.137,.116,.201)*fres;
   body+=mix(vec3(.108,.14,.258),vec3(.25,.137,.116),weave)*weight;
   if(layer==1.)body=mix(body,color,.415);
   if(layer==0.)body=mix(body,vec3(.9,.617,.46)*(.55+.47*silk),.81);
   vec3 bodyLight=mix(tint*.64,tint*1.06+vec3(.02,.1,.092),sat(silk-.35*groove));
   bodyLight+=pearl*(.36*ridge+.19*shallow)*pad;
   body=mix(body,bodyLight,local*(.1+.58*pad+.13*weight));
   if(inlay){
    body=mix(body,bodyLight,local*pad*.77);
    body+=tint*lit*(.16*weight+.052*veins);
   }
   body+=tint*lit*(.24*pow(x,4.)+.11*ridge*pad)*pad;
   body+=pearl*(.072*fine+.036*veins+.16*lamp+.084*pearlLine);
   float travelling=gauss((s-.84*(1.-sat(current(j))))/.22)*litPath(j);
   body+=tint*(.68*travelling*(.53*ridge+.185*weight+.076*veins)+.35*on*pad);
   float alive=(.058+.067*weave+.17*s)*lit;
   if(layer==0.){body+=ivory*(.23+.28*ridge+.19*lamp);alive*=1.32;}
   color=body+ivory*alive;
   op=(.36+.42*silk-.072*thick+.086*weight+.12*local);
   if(layer==1.)op*=.72;
   if(layer==0.)op*=.78;
   if(inlay){
    float maskIn=edge(343.+noise*52.,843.+noise*72.,T)*faceLife;
    float r=pow(pow(abs(face.x),2.6)+pow(abs(face.y),2.6),.384615);
    float stain=(1.-edge(.612,.996,r))*(1.-edge(.64,1.012,x))*edge(.41,.64,s);
    float ink=maskIn*stain;
    pigment=ink;
    vec3 printColor=printAt(face,j);
    float gray=dot(printColor,vec3(.253,.633,.114));
    vec3 asleep=vec3(.089,.085,.146)+gray*vec3(.328,.314,.407);
    vec3 awake=printColor*vec3(1.,.97,.956);
    awake=pow(awake,vec3(.941))*.947+.037*tint;
    vec3 pic=mix(asleep,awake,lit);
    // Pigment deep in the nacre, with the edges disappearing under the glossy ribs.
    color=mix(color,pic,ink*(.875+.125*lit));
    op=mix(op,1.,ink);
    color+=maskIn*(.046*weight+fres*.055*pad+lamp*.086)*pearl;
    color+=tint*(.087*on+.087*lit*gauss((s-.94)/.058));
   }
   color+=vec3(.63,.304,.227)*shine.y*gauss(center/.49);
   color+=mix(pearl,tint,lit)*(.41*fres+.05*shallow);
 } else{
   float local=layer>3.?.26:.49;
   color=mix(color,tint*vec3(.94,.84,.88),lit*local*1.*edge(.5,.92,s)*.63);
   color+=pearl*(.14*lit*edge(.45,.94,s)+.103*lamp);
   color*=.848+.16*edge(.19,.85,s);
   color+=vec3(.048,.03,.019)*shine.y;
   color=mix(color,vec3(.956,.348,.502),.18*edge(.819,.995,s));
   op=min(1.,.803+.117*ridge+.093*weight);
 }
 // The common light emerges only after the last eligible strand has reached the centre.
 float rimPower=(.48+.21*silk+.17*lit+.29*shine.z);
 float open2=edge(-18.,345.,R);
 float front=gauss((center-.00236*R)/.25)*edge(0.,110.,R);
 color+=mix(pearl,ivory,.66*open2)*rimPower*rim;
 color+=mix(vec3(1.,.34,.261),ivory,open2)*shine.z*(.016+(.135+.151*nine)*front+.16*gauss(center/.353))*(1.-pigment);
 color+=ivory*swell()*(.033+.019*weight);
 if(layer>2.)color+=vec3(.09,.036,.108)*edge(.44,.84,s)*(.42+.58*silk);
 if(layer>2.)color+=vec3(.109,.061,.026)*shine.y*gauss(center/.202);
 float alpha=sat(op)*life*edge(.002,.07,s);
 float rib=gauss((x-.78+.16*s)/.182);
 float base=.46+.24*s+.085*ridge+.04*weave-.14*rib;
 float folded=.32+.68*edge(.29,.74,s);
 float layerDepth=layer==1.?.526:layer==2.?.851:layer==0.?1.02:1.147;
 float frontFold=.74+.24*edge(-.51,.641,u);
 float exposure=base*layerDepth*frontFold;
 exposure+=.135*edge(.4,.959,s)*silk+.035*lit+.045*shine.z;
 vec3 paint=color*vec3(1.,.945,.963)*exposure;
 if(layer>=3.){
    float tide=edge(.42,.89,s)*(.51+.35*lit);
    paint+=vec3(.123,.116,.106)*tide*silk;
    paint=mix(paint,vec3(.26,.052,.116)*paint,.19*shine.y*(1.-closeCup())*gauss(center/.23));
    paint+=vec3(.129,.058,.069)*lamp;
    paint+=.084*pow(sat(1.-x),4.)*pearl*gauss((s-.58)/.22);
 }
 paint*=mix(vec3(.678,.467,.688),vec3(1.),folded);
 paint+=.11*gauss((x-.56)/.113)*mix(tint,pearl,.42)*s;
 paint+=rim*ivory*(.196+.31*lit);
 // Retain facial contrast inside the small phone inlays at the white-gold crest.
 paint=mix(paint,color*(1.-.105*mobile*shine.z),clamp(pigment*1.24,0.,1.));
 // A soft shoulder keeps reflective whites distinct from the single highlight.
 vec3 hdr=paint;
 vec3 curve=vec3(1.)-.34*exp(-max(paint-.66,vec3(0.))/.37);
 paint=mix(min(paint,curve),hdr,pigment*.777);
 result=vec4(paint*alpha,alpha);
}
