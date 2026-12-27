// Gold on the windward sleeve. A blue caustic from the short burst
// rolls over the cylinder, the cuff and the black underlayer.
float ochre=smoothstep(.053,.357,col.g-col.b);
float cuff=smoothstep(.238,.449,p.y)*(1.-smoothstep(.573,.702,p.y));
float barrel=(1.-smoothstep(.22,.431,p.x))*cuff;
float sun=1.-smoothstep(.047,.257,abs(p.x-.37*p.y-mix(-.39,1.142,smoothstep(.1,.984,t))));
float shot=smoothstep(.421,.574,t)*(1.-smoothstep(.835,1.037,t));
float crest=p.y-.17*p.x+.049*sin(14.*p.x+t*5.)+.012*sin(51.*p.x-t*8.1);
float wave=1.-smoothstep(.012,.104,abs(crest-mix(.723,.301,smoothstep(.541,1.009,t))));
col*=mix(vec3(.426,.577,.626),vec3(.987,.973,.984),appear);
col+=ivory*(.591*nw+.302*halo+.196*ne+.183*sun*(1.18*ochre+.71*thread));
col+=vec3(1.,.654,.145)*(.086+.17*sun)*ochre;
col+=vec3(.186,.869,1.)*(.339*sw+.256*se+shot*(.233*barrel+.254*wave*cuff+.13*blue));
col+=ivory*badge*.329;
col*=1.-bottom*.637;
alpha*=1.-smoothstep(.745,.952,p.y)*(1.-finish);
