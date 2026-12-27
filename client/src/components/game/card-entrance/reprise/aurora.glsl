// Dual light from the gloves. A higher, softer band reaches the garland
// as her eyes open. The deep side of the hair stays dark beside the rim.
float face=1.-smoothstep(.075,.153,length((p-vec2(.554,.197))*unit));
float wreath=1.-smoothstep(.018,.071,abs(p.y-.048-.18*abs(p.x-.55)));
float gem=1.-smoothstep(.012,.064,length((p-vec2(.814,.44))*unit));
float lift=smoothstep(.225,.812,t);
float first=1.-smoothstep(.03,.299,abs(t-.607));
float second=1.-smoothstep(.04,.246,abs(t-.761));
float dawn=1.-smoothstep(.012,.311,abs(t-.95));
float lobe=1.-smoothstep(.018,.233,length((p-vec2(.245,.291))*unit));
float other=1.-smoothstep(.03,.213,length((p-vec2(.829,.364))*unit));
float hair=ink*(1.-warm)*(1.-face);
float sash=smoothstep(.03,.193,col.r-col.g)*(1.-warm)*smoothstep(.345,.61,p.y);
float wave=1.-smoothstep(.024,.159,abs(p.y-.052*sin(7.*p.x)-mix(.96,-.075,smoothstep(.306,1.104,t))));
vec3 violet=vec3(.665,.405,1.),jade=vec3(.255,1.,.836);
vec3 veil=mix(jade,violet,smoothstep(.22,.784,p.x));
col*=mix(vec3(.41,.404,.718),vec3(.841,.817,.982),appear);
col*=1.-.102*second;
col=mix(col,color.rgb*vec3(1.,.96,1.),face*appear*.932);
col+=jade*(nw*(.48+.76*lift)+sw*.38+lobe*(.044+first*.254));
col+=violet*(ne*(.41+.84*lift)+se*.485+other*(.04+.284*second));
col+=veil*(hair*(.039+.15*lift+.218*wave)+.186*halo+wave*(.12+chalk*.2+thread*.245))*(1.-face*.912);
col+=violet*sash*(.204*lift+.3*wave);
col+=ivory*wreath*(.36*dawn+.13*lift)*chalk;
col+=jade*gem*(second*.413+.17);
alpha*=1.-bottom*bottom*.95;
col*=1.-bottom*.49;
