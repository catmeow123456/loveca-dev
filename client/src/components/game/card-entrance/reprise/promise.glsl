// Sun through a plane tree, following the raised wrist.
float touch=1.-smoothstep(.01,.203,abs(t-.764));
float palm=smoothstep(.591,.845,p.x)*(1.-smoothstep(.574,.687,p.y));
float face=1.-smoothstep(.108,.204,length(p-vec2(.363,.306)));
float sun=1.-smoothstep(.02,.33,abs(p.x-.43*p.y-mix(-.513,.842,smoothstep(.131,1.035,t))));
float edge=sin(p.x*33.+p.y*29.+sin(16.*p.y+4.*t));
float mottled=smoothstep(-.729,.717,edge)*sun*(1.-face);
col*=mix(vec3(.474,.556,.763),vec3(.991,.97,.983),appear);
col+=ivory*(.614*nw+.239*ne+.221*halo+.137*warm+.142*mottled);
col+=vec3(.87,1.,.429)*palm*touch*(.067+.215*thread);
col+=vec3(.177,.618,.876)*(.34*sw+.29*se+.164*blue+.133*mottled);
col+=ivory*badge*.294;
col*=1.-.487*bottom;
alpha*=1.-smoothstep(.778,.974,p.y)*(1.-finish);
