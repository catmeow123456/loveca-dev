// The wrap light comes from the near wave. Leave the single wink intact.
float brim=1.-smoothstep(.086,.318,p.y);
float mint=smoothstep(.042,.236,col.g-col.r);
float crest=1.-smoothstep(.015,.237,abs(t-.46));
float beam=1.-smoothstep(.074,.197,abs(p.x-.51*p.y-mix(-.551,1.04,smoothstep(.119,.876,t))));
float nozzle=smoothstep(.675,.919,p.x)*(1.-smoothstep(.16,.309,p.y));
float aim=smoothstep(.406,.541,t)*(1.-smoothstep(.796,.938,t));
float wave=sin(p.x*28.+p.y*22.+3.*sin(26.*p.y-6.*t)+1.1*sin(p.x*18.-4.*t));
float bounce=smoothstep(.547,.958,wave)*smoothstep(.355,.728,p.y);
col*=mix(vec3(.371,.678,.797),vec3(.93,.997,1.),appear);
col+=ivory*(.629*nw+.301*ne+.223*halo+.093*ink*brim+.232*beam*(.561*thread+mint));
col+=vec3(.212,.975,.963)*(.341*sw+.311*se+.113*mint+.246*bounce*(.493+crest)+.417*nozzle*aim);
col+=ivory*badge*.347;
col*=1.-bottom*.528;
alpha*=1.-smoothstep(.76,.952,p.y)*(1.-finish);
