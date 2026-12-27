
// Relight the actual portrait in source coordinates. Skin, silver thread,
// hat felt, the aqua grosgrain and the small gemstone absorb light differently.
const float received = IS_RELAY;
vec2 p=tex;
vec3 rgb=color.rgb;
vec2 ratio=vec2(.71545,1.);
vec2 dx=vec2(.0039,.00275);
float leftRim=1.-texture2D(art,p-dx*vec2(1.45,1.63)).a;
float halo=1.-texture2D(art,p-dx*vec2(5.1,5.9)).a;
float rightRim=1.-texture2D(art,p+dx*vec2(1.8,.64)).a;
float lit=smoothstep(-.13,.455,time), lock=smoothstep(1.258,1.45,time);
float lum=dot(rgb,vec3(.286,.595,.119));
float silk=smoothstep(.035,.163,rgb.g-rgb.r);
float gold=smoothstep(.05,.19,rgb.r-rgb.b)*smoothstep(.47,.825,lum);
float mid=1.-smoothstep(.28,.88,lum);
float face=1.-smoothstep(.069,.151,length((p-vec2(.471,.301))*ratio));
float brim=1.-smoothstep(.23,.36,p.y-.052*(p.x-.4));
float shadowEdge=.48*(p.x-.34)+.198+lit*.027;
float shade=(1.-smoothstep(-.023,.046,p.y-shadowEdge))*face;
float moonBand=1.-smoothstep(.004,.113,abs(.94*p.x+.28*p.y-mix(.04,1.24,smoothstep(-.087,.953,time))));
float spec=1.-smoothstep(.007,.030,abs(.94*p.x+.28*p.y-mix(.04,1.24,smoothstep(-.087,.953,time))));
float sweep=1.-smoothstep(.055,.239,abs(p.y-.44*p.x-mix(.48,-.04,smoothstep(.053,.821,time))));
float palm=length((p-vec2(.35,.602))*ratio);
float wick=1.-smoothstep(.013,.217,palm);
float under=(1.-smoothstep(.0,.29,length((p-vec2(.466,.691))*ratio)))*smoothstep(.63,.692,p.y);
float edgeCloth=abs(texture2D(art,p-dx).r-texture2D(art,p+dx).r);
float clasp=1.-smoothstep(.001,.027,length((p-vec2(.483,.437))*ratio));
float lEye=1.-smoothstep(.005,.021,length((p-vec2(.386,.268))*ratio));
float rEye=1.-smoothstep(.005,.025,length((p-vec2(.521,.293))*ratio));
float eyeShine=1.-smoothstep(.014,.086,abs(time-.72));
float gilt=(1.-smoothstep(.001,.0048,length((p-vec2(.514,.288))*ratio)))+
 (1.-smoothstep(.001,.0038,length((p-vec2(.381,.261))*ratio)));
float handLight=mix(smoothstep(.115,.604,time),.88+.12*smoothstep(-.11,.18,time),received)*(1.-smoothstep(.9,1.42,time));
float sparkle=1.-smoothstep(.04,.42,abs(time-mix(.60,.044,received)));
float shine=handLight*(.68+.32*sparkle);
float crest=1.-smoothstep(.01,.182,abs(time-.69));
vec3 teal=vec3(.38,1.,.95), ember=vec3(1.,.52,.21), hot=vec3(1.,.821,.49);
float bottom=smoothstep(.605,1.,p.y)*(1.-lock);
rgb*=mix(vec3(.32,.52,.67),vec3(.972,.984,1.),lit*.96+lock*.04);
rgb*=1.-.245*shade-.44*bottom;
rgb+=vec3(.035,.044,.11)*mid*(1.-.71*lock);
rgb+=teal*(.59*leftRim+.093*halo)*(.59+.38*lit+.28*moonBand)*(.9-.3*face);
rgb+=vec3(.16,.4,.468)*mid*(.164+.91*moonBand)*(.61*brim+.47*silk+.13+.81*edgeCloth);
rgb+=teal*(.235*silk+.07*edgeCloth)*(.67*moonBand+spec)*(1.-face);
rgb+=hot*(.18+.68*moonBand)*gold*brim*(1.-.89*face);
rgb+=ember*(.37*rightRim+.044*mid)*(.49+.48*lit);
rgb+=(ember+vec3(.0,.113,.14)*wick)*shine*(.66*wick+.18*under+.36*sweep*(silk+.9*edgeCloth)+.055*face)*(1.-rgb*.67);
rgb+=teal*clasp*(crest*.59+.34*shine)*(1.-.6*rgb);
rgb+=hot*(lEye+rEye)*(.16*lit+eyeShine*.17)*gold+hot*gilt*(.58+.38*eyeShine)*lit;
rgb+=hot*(.27*spec*gold+.138*edgeCloth)*sweep;
// Finish the far edge of the cropped brim at the natural curvature of its lining.
float cap=length((p-vec2(.822,.229))/vec2(.172,.125));
float tip=smoothstep(.797,.89,p.x)*smoothstep(.089,.111,p.y)*(1.-smoothstep(.357,.408,p.y));
float edge=mix(1.-smoothstep(.92,1.,p.x),1.-smoothstep(.990,1.006,cap),tip);
float seam=tip*(1.-smoothstep(.002,.030,abs(.986-cap)));
rgb+=mix(teal,hot,smoothstep(.200,.315,p.y))*seam*(.56+.19*moonBand)*(1.-lock);
float lip=(1.-smoothstep(.729,1.,p.y))*smoothstep(-.004,.055,p.y)*edge;
color=vec4(rgb,min(1.,color.a*1.02)*mix(lip,1.,lock));
