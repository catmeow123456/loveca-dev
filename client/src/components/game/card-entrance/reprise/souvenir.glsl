// Side lamps warm first, then the camera catches the little gold emblems.
float flash=1.-smoothstep(.016,.174,abs(t-.871));
float brocade=1.-smoothstep(.041,.197,abs(p.x-.24*p.y-mix(-.355,1.026,smoothstep(.174,1.115,t))));
float gold=smoothstep(.094,.349,col.g-col.b)*smoothstep(.25,.72,lum);
float faces=1.-smoothstep(.301,.405,p.y);
float dress=smoothstep(.38,.5,p.y);
col*=mix(vec3(.517,.42,.643),vec3(1.,.914,.965),appear);
col+=ivory*(.536*nw+.391*ne+.223*halo+.293*gold+.162*brocade*(.32+thread+gold)*(.23+dress));
col+=vec3(.39,.753,1.)*(.27*sw+.064*blue+.133*dress*ink);
col+=vec3(1.,.396,.475)*(.21*se+.097*warm);
col+=vec3(.874,.958,1.)*flash*(.126+.204*thread+.167*chalk+.19*gold)*(1.-faces*.57);
col+=ivory*badge*.372;
col*=1.-smoothstep(.538,.935,p.y)*.553*(1.-finish);
float edge=max(1.-smoothstep(.002,.06,p.x),smoothstep(.937,.998,p.x));
alpha*=1.-max(edge,smoothstep(.672,.954,p.y))*(1.-finish);
