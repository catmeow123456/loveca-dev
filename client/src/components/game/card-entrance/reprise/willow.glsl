// Reflected firework color travels from the yukata flowers to the ice.
float bloom=1.-smoothstep(.014,.235,abs(t-.513));
float ember=smoothstep(.54,.724,t)*(1.-smoothstep(.886,1.318,t));
float mint=1.-smoothstep(.034,.154,abs(t-.986));
float ice=smoothstep(.694,.828,p.x)*(1.-smoothstep(.49,.582,p.y));
float fabric=smoothstep(.294,.387,p.y)*(1.-ice);
float whitePetals=fabric*chalk*(1.-smoothstep(.093,.193,abs(col.g-col.b)));
float stripe=1.-smoothstep(.016,.084,abs(p.y+.171*p.x-mix(.042,1.154,smoothstep(.263,1.146,t))));
vec3 rose=vec3(1.,.311,.633),aqua=vec3(.223,.836,1.);
float face=1.-smoothstep(.092,.173,length((p-vec2(.492,.208))*unit));
col*=mix(vec3(.396,.459,.732),vec3(.848,.873,.947),appear);
col=mix(col,color.rgb*vec3(.977,.963,.984),face*.953*appear);
col+=rose*(.581*nw+halo*.183+.142*warm+(.133+.278*whitePetals)*stripe)*(.78+bloom);
col+=ivory*(.63*nw+.26*sw+.217*chalk*whitePetals+.128*warm)*(1.-p.x)*ember;
col+=aqua*(.572*ne+.193*se+.107*whitePetals+.15*ice)*(.682+mint);
col+=rose*ice*(.175+.338*mint+.31*stripe);
col+=ivory*badge*.358;
col*=1.-bottom*.523;
alpha*=1.-smoothstep(.713,.967,p.y)*(1.-finish);
