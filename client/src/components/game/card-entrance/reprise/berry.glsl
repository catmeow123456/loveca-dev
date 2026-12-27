// The glass dish and the spoon share a moving reflection. It does not
// cross the eyes and the berry reds keep their saturation.
float cup=1.-smoothstep(.082,.206,length((p-vec2(.515,.586))*vec2(.934,1.)));
float face=1.-smoothstep(.102,.185,length((p-vec2(.47,.25))*vec2(.974,1.)));
float spoon=smoothstep(.523,.672,p.x)*(1.-smoothstep(.334,.476,p.y));
float sweep=1.-smoothstep(.018,.077,abs(p.x+.52*p.y-mix(.494,1.15,smoothstep(.182,.937,t))));
float sugar=smoothstep(.086,.329,col.r-col.g);
float star=1.-smoothstep(.024,.163,abs(t-1.065));
col*=mix(vec3(.544,.395,.569),vec3(.991,.95,.938),appear);
col+=ivory*(.531*ne+.215*nw+.31*halo+.101*chalk);
col+=ivory*sweep*(1.-face)*(.623*spoon+.492*cup+.274*chalk+.396*thread);
col+=vec3(1.,.167,.104)*(.23*cup+.28*cup*star)*sugar;
col+=vec3(.289,.814,1.)*(.213*blue+.23*se+.139*sw);
col+=ivory*badge*.38;
col*=1.-bottom*.427;
float side=1.-smoothstep(-.013,.097,p.x);
alpha*=1.-max(smoothstep(.815,.987,p.y),side)*(1.-finish);
