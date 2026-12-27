// Preserve the original wink. Short dimming at the finger cue, then rose
// from the right and a wider amber key from the left. Each decays on its own.
float face=1.-smoothstep(.064,.148,length((p-vec2(.441,.274))*unit));
float hand=1.-smoothstep(.041,.128,length((p-vec2(.678,.39))*unit));
float crown=1.-smoothstep(.01,.067,abs(p.y-.143-.95*(p.x-.466)*(p.x-.466)));
float hush=smoothstep(.219,.374,t)*(1.-smoothstep(.421,.525,t));
float tip=1.-smoothstep(.009,.124,abs(t-.394));
float nearLight=smoothstep(.424,.508,t)*(1.-smoothstep(.524,1.062,t));
float farLight=smoothstep(.68,.793,t)*(1.-smoothstep(.806,1.36,t));
float pinkEdge=ne+.59*se+.32*halo;
float goldEdge=nw+.38*sw+.22*halo;
float foldLight=1.-smoothstep(.02,.287,abs(p.y+.193*p.x-mix(.223,.914,smoothstep(.688,1.287,t))));
vec3 rose=vec3(1.,.224,.449),gold=vec3(1.,.624,.226),sky=vec3(.35,.45,1.);
float leftFalloff=(1.-smoothstep(.042,.721,p.x))*(1.-.926*face);
float rightFalloff=smoothstep(.29,.831,p.x)*(1.-.953*face);
col*=mix(vec3(.452,.489,.717),vec3(.817,.821,.95),appear);
col*=1.-hush*vec3(.216,.182,.078);
col=mix(col,color.rgb*vec3(.995,.954,1.),face*appear*(.856-.296*hush));
col+=sky*(.36*nw+.282*se+.137*halo);
col+=rose*(pinkEdge*(.257+nearLight*.85)+rightFalloff*nearLight*(.339+.142*blue+.317*thread));
col+=gold*(goldEdge*(.14+farLight*1.14)+leftFalloff*farLight*(.358+.31*thread+.173*chalk));
col+=ivory*hand*(.172*nearLight+.316*tip);
col+=ivory*farLight*foldLight*(.099+.318*blue+.187*chalk)*(1.-.919*face);
col+=ivory*crown*chalk*(nearLight*.218+farLight*.23);
alpha*=1.-bottom*bottom*.953;
col*=1.-bottom*.473;
