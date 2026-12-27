// Public-stage portrait lighting in the shared mesh fragment shader.
const float artist=ARTIST_INDEX;
float intro=1.-smoothstep(.07,.46,time);
float fadeToCard=smoothstep(1.275,1.442,time);
float hem=1.-smoothstep(.707,.988,tex.y);
float matte=hem;
vec2 pitch=vec2(.0068,.0045);
vec2 norm=vec2(.66667,1.);
vec3 cold=vec3(.32,.73,1.);
vec3 warm=vec3(1.,.64,.34);
vec3 rgb=color.rgb;
float luma=dot(rgb,vec3(.27,.61,.12));
float fabric=(1.-smoothstep(.61,.93,luma));
float eR=1.-texture2D(art,tex+pitch*vec2(1.,-1.15)).a;
float eL=1.-texture2D(art,tex-pitch*vec2(1.,1.)).a;
float eFar=1.-texture2D(art,tex+pitch*vec2(3.3,-3.3)).a;
float ready=smoothstep(.19,.51,time);
float depth=smoothstep(.528,.95,tex.y)*(1.-fadeToCard);
if(artist<.5) {
 // The diagonal key goes down the cropped forearm, breaks on the silver
 // sash and reinforces the existing sky reflection in individual folds.
 float distanceFromHead=length((tex-vec2(.56,.2))*norm);
 float key=1.-smoothstep(.026,.165,abs(tex.y-.454*tex.x-mix(-.51,.805,smoothstep(.061,1.072,time))));
 float glimmer=1.-smoothstep(.002,.047,abs(tex.x-.36*tex.y-mix(1.23,-.29,smoothstep(.30,1.21,time))));
 float handLight=smoothstep(.7,.946,tex.x)*(1.-smoothstep(.03,.245,tex.y));
 float beads=(1.-smoothstep(.06,.23,tex.y))*smoothstep(.8,.98,tex.x);
 float sapphire=smoothstep(.07,.28,color.b-color.r);
 float silver=smoothstep(.515,.77,luma)*smoothstep(.28,.46,tex.y);
 float hair=1.-smoothstep(.075,.36,luma);
 float sky=smoothstep(.6,.76,tex.y);
 float topCut=mix(1.,smoothstep(.0,.052,tex.y)* (1.-smoothstep(.945,1.,tex.x)),smoothstep(.76,.963,tex.x));
 matte*=topCut*mix(1.,smoothstep(0.,.03,tex.x),smoothstep(.1,.35,tex.y));
 rgb*=mix(vec3(.995,1.004,1.024),vec3(.22,.35,.66),intro);
 rgb+=vec3(.43,.68,1.)*(.53*eR+.117*eFar+.24*eL);
 rgb+=vec3(.82,.925,1.)*(handLight*.078+beads*.105);
 rgb+=vec3(.56,.823,1.)*(.44*key+.16*glimmer)*(.66*sapphire+.22*hair+.66*silver+.09)*(1.-.62*rgb);
 rgb+=cold*(.085*key+.096*glimmer)*smoothstep(.08,.21,distanceFromHead);
 rgb+=vec3(.29,.54,1.)*sapphire*(.135+.158*sky)*(.38+key);
 rgb+=vec3(.95,.58,.49)*.124*(1.-smoothstep(.055,.205,tex.x))*(.27+ready);
}
else if(artist<1.5){
 // The lower bank warms the folds first. The reflected key crosses
 // the extended hand only once and breaks into the blue pleats.
 // The original fringe overlaps both eye patches. Preserve it through closure.
 if(blinkAmount>.249){
  vec2 px=tex*vec2(1024.,1536.);
  float side=1.-smoothstep(516.,540.,px.x);
  float l=400.+.0039*pow(max(0.,332.-px.y),2.);
  float r=504.+.21*(px.y-292.);
  float farLeft=clamp(581.-.77*(px.y-326.),556.,605.);
  float farRight=clamp(642.-.255*(px.y-345.),639.,648.);
  float protectL=max(1.-smoothstep(l,l+3.,px.x),smoothstep(r-2.,r,px.x));
  protectL=max(protectL,1.-smoothstep(281.,285.,px.y));
  float protectR=max(1.-smoothstep(farLeft,farLeft+2.,px.x),smoothstep(farRight-1.,farRight+2.,px.x));
  protectR=max(protectR,1.-smoothstep(324.,328.,px.y));
  vec3 natural=texture2D(art,tex).rgb;
  rgb=mix(rgb,natural,mix(protectR,protectL,side));
 }
 vec2 finger=(tex-vec2(.83,.308))*norm;
 float hand=1.-smoothstep(.016,.158,length(finger));
 float wave=smoothstep(.34,.98,time);
 float blue=smoothstep(.01,.295,color.b-color.r);
 float ping=1.-smoothstep(.0,.32,abs(time-.677));
 float front=1.-smoothstep(.0,.16,abs(tex.x+.48*tex.y-mix(.48,1.49,wave)));
 float band=1.-smoothstep(.017,.141,abs(tex.y+.24*tex.x-mix(.476,1.225,smoothstep(.628,1.28,time))));
 float glint=1.-smoothstep(.015,.068,abs(tex.x+.5*tex.y-mix(.274,1.11,smoothstep(.12,.826,time))));
 float garnet=smoothstep(.144,.342,color.r-color.g)*(1.-smoothstep(.151,.37,tex.y));
 rgb*=mix(vec3(1.,.988,1.002),vec3(.49,.285,.53),intro);
 rgb+=vec3(1.,.652,.468)*(.434*eL+.118*eFar);
 rgb+=vec3(.98,.376,.412)*eR*(.36+.26*ping);
 rgb+=vec3(.95,.36,.245)*garnet*(.122+.23*glint);
 rgb+=warm*hand*(.124+.52*ping)*(1.-.67*rgb);
 rgb+=vec3(1.,.573,.483)*(.222*front+.372*band)*blue*(1.-.55*rgb);
 rgb+=vec3(.368,.619,1.)*blue*(.107+.276*band);
 rgb+=vec3(1.,.695,.442)*(.135*front+.173*glint)*fabric;
}else if(artist<2.5){
 // Soft projected foliage. Two layers of leaves move at different rates.
 // Keep the eyes and the cheek gesture out of deep shadow.
 vec2 wind=tex*vec2(11.4,16.5)+vec2(1.65,-.638)*time;
 float face=1.-smoothstep(.099,.223,length((tex-vec2(.556,.234))*norm));
 float moving=sin(dot(wind,vec2(1.34,.73))+.687*sin(wind.y*3.15+time*.952));
 moving+=.78*cos(dot(wind,vec2(-1.63,1.654))-.814*sin(wind.x*1.24-time*.596));
 moving+=.61*sin(dot(wind,vec2(3.21,2.84))+.618*cos(wind.x*2.82+time));
 float leaf=smoothstep(.19,1.29,moving)*(1.-.952*face);
 float sun=1.-smoothstep(.04,.39,abs(tex.x-.84*tex.y-mix(.99,-.65,smoothstep(.038,1.217,time))));
 float flecks=1.-smoothstep(-.29,.34,moving);
 float flower=(1.-smoothstep(.239,.39,tex.x))*smoothstep(.135,.235,tex.y)*(1.-smoothstep(.255,.45,tex.y));
 float blueSky=smoothstep(.61,.928,tex.y);
 vec3 shade=vec3(.741,.846,.931);
 rgb*=mix(vec3(1.,.987,.999),shade,(1.-fadeToCard)*(.69*leaf+.24*(1.-flecks))*(1.-.63*sun));
 rgb*=mix(vec3(1.),vec3(.515,.699,.763),intro);
 rgb+=vec3(.93,.414,.153)*flower*(.028+.085*sun);
 rgb+=vec3(.99,.925,.56)*(.45*eR+.095*eFar+.17*eL)*(.68+.34*flecks);
 rgb+=vec3(1.,.82,.46)*(1.-rgb*.79)*(.29*sun+.104*flecks)*(1.-face*.544)*(1.-.43*flower);
 rgb+=vec3(.97,.6,.217)*(.47*sun+.098)*(1.-smoothstep(.027,.114,tex.y));
 rgb+=vec3(.153,.328,.456)*blueSky*.328;
 matte=1.-smoothstep(.774,.993,tex.y);
} else {
 float night=artist>3.5?smoothstep(.292,.568,time)*(1.-smoothstep(.875,1.242,time)):0.;
 float opening=smoothstep(.038,.44,time);
 float red=smoothstep(.05,.43,color.r-color.b);
 float gilt=smoothstep(.06,.44,color.r-color.b)*smoothstep(.23,.68,color.g);
 vec3 key=mix(vec3(1.,.504,.22),vec3(.432,.41,1.),night);
 vec3 moon=mix(vec3(.29,.55,1.),vec3(.23,.52,1.),night);
 float crossing=1.-smoothstep(.014,.175,abs(tex.x-.39*tex.y-mix(-.26,1.01,smoothstep(.117,1.105,time))));
 float fabricKey=smoothstep(.391,.76,tex.y)*(1.-smoothstep(.47,.83,luma));
 float yoke=1.-smoothstep(.075,.312,abs(tex.y-.56));
 rgb*=mix(vec3(.36,.333,.58),mix(vec3(1.,.971,.944),vec3(.808,.773,.998),night),opening);
 rgb+=key*(.51*eR+.104*eFar);
 rgb+=moon*(.434*eL+.023);
 rgb+=key*(1.-rgb*.77)*(.113*crossing+.166*yoke*gilt+.074*fabricKey);
 if(artist<3.5){
   float teal=smoothstep(.112,.48,color.g-color.r);
   float wave=1.-smoothstep(.037,.211,length((tex-vec2(.766,.266))*norm));
   float wind=1.-smoothstep(.021,.165,abs(time-.53));
   float side=1.-smoothstep(.114,.394,tex.x);
   float silk=1.-smoothstep(.031,.155,abs(tex.y+.236*tex.x-mix(.431,1.167,smoothstep(.364,1.335,time))));
   rgb+=warm*(1.-rgb*.75)*wave*(.087+.263*wind);
   rgb+=vec3(.17,.64,.76)*teal*(.114+.115*side+.118*silk);
   rgb+=vec3(1.,.548,.245)*side*(.077+.237*crossing);
   rgb+=vec3(1.,.698,.309)*silk*(gilt+.76*red)*.249;
   rgb+=vec3(.961,.39,.145)*smoothstep(.747,.946,tex.x)*teal*.422;
 } else {
   // The V is part of the artwork. Slide the key over the two finger ridges
   // and catch the existing iris. The palm, nose and lashes stay legible.
   vec2 a=(tex-vec2(.444,.301))*norm;
   float mask=1.-smoothstep(.025,.147,length(a));
   float face=1.-smoothstep(.068,.182,length((tex-vec2(.355,.293))*norm));
   float blade=1.-smoothstep(.001,.067,abs(tex.x+.17*tex.y-mix(.8,.207,smoothstep(.415,.966,time))));
   float lapel=1.-smoothstep(.013,.139,abs(tex.y-.33*tex.x-mix(-.22,.768,smoothstep(.256,1.16,time))));
   float blue=1.-smoothstep(.18,.482,luma);
   float iris=1.-smoothstep(.006,.02,length(a));
   float pin=1.-smoothstep(.005,.084,abs(time-.697));
   rgb+=vec3(.38,.58,1.)*night*eL*.19;
   rgb+=vec3(.528,.336,1.)*night*blue*(.082+.252*lapel+.29*crossing);
   rgb+=vec3(.551,.601,1.)*night*blade*(.343*mask+.245*(1.-face))*(1.-rgb*.46);
   rgb+=vec3(.941,.479,1.)*pin*iris*.241;
   rgb+=vec3(1.,.283,.31)*red*(.18+.294*lapel)*(1.-.81*face);
   rgb+=vec3(.322,.65,1.)*night*face*.052;
 }
}
rgb*=1.-vec3(.4,.407,.291)*depth;
color=vec4(rgb,mix(min(color.a*1.019,1.)*matte,min(color.a*1.019,1.),fadeToCard));
