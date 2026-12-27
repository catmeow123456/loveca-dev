// A two-step lighting cue. The audience-facing hand catches a cool beam
// while the vocalist's edge light picks up the microphone from stage left.
float hush=smoothstep(.203,.512,t)*(1.-smoothstep(.629,.819,t));
float key=smoothstep(.666,.85,t)*(1.-smoothstep(1.073,1.34,t));
float reach=1.-smoothstep(.084,.207,length((p-vec2(.229,.39))*vec2(.791,1.)));
float face=1.-smoothstep(.079,.147,length((p-vec2(.493,.224))*vec2(.791,1.)));
float mic=smoothstep(.514,.721,p.x)*(1.-smoothstep(.391,.537,p.y));
float ray=1.-smoothstep(.045,.242,abs(p.x+.63*p.y-mix(.272,1.36,smoothstep(.455,1.175,t))));
vec3 rose=vec3(1.,.16,.432),aqua=vec3(.136,.646,1.);
col*=mix(vec3(.382,.313,.604),vec3(.892,.785,.846),appear)*(1.-.303*hush*(1.-.78*face));
col=mix(col,color.rgb*vec3(1.,.929,.964),face*appear*(.617+.33*key));
col+=rose*(.779*ne+.31*halo+.596*se+.113*warm+.079*key)*(.815+.481*key);
col+=aqua*(.85*nw+.364*sw+.257*reach+.16*ink*ray)*(.554+.81*hush+.486*key);
col+=ivory*(.398*thread+.079*chalk+.137*mic)*ray*(.602+key)*(1.-.91*face);
col+=vec3(1.,.696,.76)*badge*.518;
alpha*=1.-smoothstep(.748,.978,p.y)*(1.-finish);
col*=1.-.542*bottom;
