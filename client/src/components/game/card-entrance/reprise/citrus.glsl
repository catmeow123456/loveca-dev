// Dappled shade splits as the open hand comes forward. Only the
// sunglasses, glass and fingertips receive the short, hard sun reflections.
vec2 uv=p-vec2(.525,.20);
float face=1.-smoothstep(.118,.172,length(uv*unit));
float palm=smoothstep(.625,.735,p.x)*smoothstep(.34,.485,p.y)*(1.-smoothstep(.58,.71,p.y));
float lens=smoothstep(.11,.448,p.x)*(1.-smoothstep(.08,.145,p.y))*blue;
float glass=1.-smoothstep(.044,.115,length((p-vec2(.225,.293))*unit));
float move=smoothstep(.147,.905,t);
float blade=sin(41.*(p.x+.64*p.y-.234*move+.066*p.x*p.x)+sin(39.*p.x)*.191);
float shade=smoothstep(-.68,.821,blade)*smoothstep(.572,1.,p.x+(1.-move)*.652);
shade*=(1.-face)*(1.-.8*palm*move);
float lensFlare=1.-smoothstep(.016,.109,abs(p.x+.34*p.y-mix(.346,.836,smoothstep(.183,.651,t))));
float frost=1.-smoothstep(.04,.205,abs(t-.944));
col*=mix(vec3(.452,.613,.672),vec3(.996,.987,.985),appear);
col*=mix(vec3(1.),vec3(.731,.792,.914),shade*.629);
col+=ivory*((.62*ne+.212*se+.151*halo)*(1.-.58*shade)+.134*move*palm);
col+=vec3(.272,.858,1.)*(.31*nw+.243*sw+(.245+.759*lensFlare)*lens);
col+=vec3(.819,1.,.313)*glass*(.161+.403*frost)*(.643+thread);
col+=ivory*badge*.319;
alpha*=1.-smoothstep(.59,.826,p.y)*(1.-finish);
col*=1.-bottom*.653;
