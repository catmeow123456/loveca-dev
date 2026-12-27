// Interference colors on white organza sweep from shoulder to cuff.
float face=1.-smoothstep(.065,.144,length((p-vec2(.56,.175))*unit));
float line=p.y+.547*p.x-mix(.184,1.396,smoothstep(.082,1.224,t));
float slit=1.-smoothstep(.007,.147,abs(line));
float organza=smoothstep(.32,.594,p.y)*chalk;
vec3 tint=.51+.49*cos(line*31.+vec3(.0,2.094,4.188));
float hair=ink*(1.-smoothstep(.346,.685,p.y));
float reflect=1.-smoothstep(.034,.171,abs(t-.953));
col*=mix(vec3(.536,.583,.727),vec3(.958,.958,.999),appear);
col+=ivory*(.617*ne+.207*halo+.149*nw+.119*warm+.231*thread*reflect);
col+=vec3(.15,.822,.974)*(.367*sw+.23*nw+.107*hair);
col+=tint*slit*(.158+.351*organza+.283*thread+.167*hair)*(1.-.895*face);
col+=ivory*badge*.419;
col*=1.-bottom*.511;
alpha*=1.-smoothstep(.784,.961,p.y)*(1.-finish);
