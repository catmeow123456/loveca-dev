in vec2 st;
uniform sampler2D boundaries;
out vec4 result;
float hash(vec2 p){
 vec3 a=fract(vec3(p.xyx)*vec3(.1019,.11369,.13787));
 a+=dot(a,a.yzx+19.19);
 return fract((a.x+a.y)*a.z);
}
float velvet(vec2 p){
 vec2 v=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(v),hash(v+vec2(1,0)),f.x),mix(hash(v+vec2(0,1)),hash(v+vec2(1)),f.x),f.y);
}
void main(){
 vec2 xy=vec2(st.x,1.-st.y),p=xy*S,q=(p-C)/A;
 float r=length(q), d=length((p-C)/unit);
 float t=T*.001,night=shine.x;
 float deep=smoothstep(.32,2.45,r);
 vec3 matte=texture(boundaries,xy).rgb;
 float sourceOn=step(1.,origin.z);
 float rise=edge(0.,220.,T)*(1.-edge(272.,682.,T));
 float quiet=edge(470.,890.,T)*(1.-edge(-120.,170.,R));
 float leave=(1.-edge(135.+79.*nine,337.+105.*nine,wave.w))*edge(8.,187.+79.*nine,wave.w);
 vec2 oq=(p-origin.xy)/max(origin.zw,vec2(7.));
 float so=length(oq);
 float transmission=sourceOn*(rise+leave)*(1.-edge(.062,.73,shine.w));
 float lamp=transmission*exp(-so*so*1.46);
 float power=shine.z*(.31+.37*density+.39*nine);
 float g=shine.y;
 // Indigo reflection pool with a shallow, moving wind. Separate the distant water from
 // the still board by focusing the brightest highlights along fractured wave fronts.
 vec2 uv=(p-C)/vec2(max(A.x,A.y),unit)*vec2(.782,1.59);
 uv.y-=.175;
 vec2 transverse=uv*vec2(8.,34.);
 float swell0=velvet(transverse*.44+vec2(t*.32,-t*.65));
 float swell1=velvet(transverse*vec2(1.3,1.18)+vec2(-t*.407,t*.82)+1.8*swell0);
 float z=velvet(transverse*vec2(3.85,3.14)+vec2(t*.774,.302*t)+swell1*2.);
 float tilt=.034*swell0+.021*swell1+.006*z;
 float radius=length(uv)+tilt;
 float radial=radius-.44*t;
 float wring=sin(radial*28.+swell0*2.6)*.48+.52;
 float ripple=sq(sq(wring))*edge(.24,.78,swell1);
 float rings=gauss((radius-.25-.47*t)/.41)+.73*gauss((radius+.09-.37*t)/.16);
 float outward=gauss((radius-.0018*R-.2)/.255)*edge(0.,195.,R);
 float crest=gauss((radius-.0014*R-.11)/.056)*edge(0.,245.,R);
 float charge=gauss((radius-.00125*T-.06)/.13)*edge(0.,278.,T);
 float broken=edge(.12,.7,swell1+.2*z-.16*swell0);
 float cap=pow(sat(z*.6+swell1*.7-.2),5.);
 float blades=(.072+.65*broken)*(.113+.56*ripple+.64*cap);
 float haze=smoothstep(0.,.74,abs(q.x))*(1.-edge(1.,2.18,r));
 vec3 ink=mix(vec3(.078,.057,.136),vec3(.014,.029,.083),deep);
 ink+=vec3(.037,.016,.066)*swell0*(1.-deep);
 ink+=mix(vec3(.029,.074,.146),vec3(.116,.056,.127),.46+.4*cos(q.x*2.))*haze*(.48+swell0*.54)*(.56+ripple*.47);
 vec3 water=mix(vec3(.42,.76,1.),vec3(1.,.56,.57),edge(-1.,.98,q.x));
 float envelope=edge(119.,710.,T)*night;
 float glitter=(.106*rings+charge*.56+outward*(.065+.32*nine)*gain+crest*.44*nine);
 ink+=water*(glitter*blades+(.024*cap+.021*ripple))*envelope;
 ink+=water*cap*envelope*haze*(.162+.223*g+.235*power)*(.55+cos(uv.x*2.8)*.28);
 float span=gauss((uv.y-.072)*1.98);
 float arc=length(uv+vec2(0.,.043*swell0))+.015*swell1+.008*z;
 float slow=1.08+.096*sin(.615*t)+.052*t;
 float run= arc-1.457*pow(sat((t-.154)/1.92),.652);
 float push=arc-1.943*edge(7.,966.,R);
 float higher=arc-.72-.084*t;
 float band=gauss((arc-slow)/.024)*.198+gauss((arc-slow-.081)/.0075)*.379;
 band+=gauss(run/.015)*.437*(1.-edge(.621,2.22,t))+gauss((run-.063)/.011)*.297*(1.-edge(.51,2.19,t));
 band+=gauss(higher/.016)*.312+gauss((higher-.109)/.009)*.323;
 band+=(gauss(push/.048)*.397+gauss((push+.062)/.014)*.606)*(power*.926+.17*shine.z);
 float ribbonHighlight=(.09+.59*broken+.32*z)*(.277+.59*span);
 float breakup=edge(.355,.78,swell1+.13*cap);
 float zones=gauss((arc-slow)/.18)+.337*gauss(higher/.039);
 vec3 gloss=.832*mix(water,pearl,.179+.396*power);
 ink+=gloss*(band*ribbonHighlight*(.256+.863*breakup)+z*breakup*zones*.175)*envelope;
 ink+=vec3(.042,.063,.103)*span*breakup*envelope*gauss((arc-.98)/.63);
 float halo=exp(-r*r*1.34);
 ink+=mix(vec3(.21,.057,.092),vec3(.34,.147,.164),power)*halo*(.26+g);
 ink+=vec3(.57,.185,.148)*power*exp(-r*r*.65);
 // The edge mask follows the physical positions of both seats. Only the public song is singled out.
 float secondary=exp(-sq((r-.76)/1.3));
 float glancing=clamp(.2+.48*quiet+.5*g+.84*power,0.,1.38);
 float highlight=matte.r*(.232+.339*ripple+.443*power)+matte.g*(.145+.143*swell1);
 vec3 contact=mix(vec3(.74,.64,1.),vec3(1.,.61,.39),sat(.20+g*.56+power));
 float shadow=night*mix(.86,.927,1.-deep);
 shadow*=1.-(matte.g*.175+matte.r*.07)*secondary*glancing;
 shadow*=1.-matte.b*(.022+.623*transmission)-lamp*.07;
 float hold=shine.w*(1.-edge(.45,1.32,r));
 shadow=max(shadow,.979*hold);
 shadow=sat(max(shadow,matte.b*1.475*edge(.0,.343,shine.w)));
 vec3 rgb=ink*shadow;
 rgb+=contact*highlight*secondary*glancing*night*.76;
 rgb+=ivory*(.236*lamp+transmission*matte.b*.127)+pearl*matte.b*matte.r*(night*.56+.53*transmission);
 rgb+=vec3(1.,.63,.42)*transmission*exp(-so*so*.36)*.159;
 // A single wash glides from the visible card up the pool. No substitute slot on a folded table.
 float k=edge(84.,508.,T);
 vec2 center=mix(origin.xy,C,k);
 center.y-=unit*.124*sin(k*PI);
 vec2 v=(p-center)/unit;
 rgb+=mix(pearl,ivory,k)*exp(-dot(v,v)/(.014+.056*k))*sin(k*PI)*sourceOn*.42;
 float returning=1.-edge(111.+65.*nine,345.+120.*nine,wave.w);
 center=mix(C,origin.xy,returning);
 center.y-=unit*.078*sin(returning*PI);
 v=(p-center)/unit;
 float ray=exp(-dot(v,v)/(.036+.146*(1.-returning)))*sin(returning*PI);
 rgb+=mix(pearl,ivory,returning)*ray*(.266+.319*returning)*sourceOn;
 float film=hash(floor(p*lens.w))-.5;
 result=vec4(rgb+film*.009*night,sat(shadow));
}
