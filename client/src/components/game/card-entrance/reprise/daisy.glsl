// Sunlight through the field, then a darker ribbon against the white frills.
float head=1.-smoothstep(.09,.152,length((p-vec2(.548,.216))*unit));
float hem=smoothstep(.494,.811,p.y);
float sun=1.-smoothstep(.041,.25,abs(p.x-.57*p.y-mix(-.521,.831,smoothstep(.14,1.021,t))));
float satin=smoothstep(.628,.792,p.x)*(1.-smoothstep(.489,.621,p.y))*ink;
float flutter=1.-smoothstep(.05,.278,abs(.33*p.x+p.y-mix(.976,.27,smoothstep(.28,1.261,t))));
col*=mix(vec3(.451,.624,.764),vec3(.989,.96,.958),appear);
col+=ivory*(.496*nw+.21*halo+.21*ne+.275*sun*(.35+thread+chalk))*(1.-head*.671);
col+=vec3(.9,.361,.642)*satin*(.082+flutter*.37);
col+=vec3(.426,.902,.42)*(.341*sw+.257*se+.174*hem*flutter);
col+=ivory*badge*.304;
col*=1.-bottom*.593;
alpha*=1.-smoothstep(.72,.969,p.y)*(1.-finish);
