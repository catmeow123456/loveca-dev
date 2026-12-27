// Hold the parcel in the same light as the surrounding satin. The two
// gloves and both edges of the box belong to the same rigid element.
float box=smoothstep(.519,.735,p.x)*smoothstep(.291,.553,p.y);
float shine=1.-smoothstep(.017,.091,abs(p.x+.52*p.y-mix(.813,1.397,smoothstep(.381,.93,t))));
float fine=1.-smoothstep(.002,.027,abs(p.x+.52*p.y-mix(.898,1.471,smoothstep(.387,.944,t))));
float hair=warm*(1.-smoothstep(.325,.536,p.y));
float flame=1.-smoothstep(.057,.273,abs(t-.593));
float fabric=smoothstep(.219,.556,col.r-col.g);
col*=mix(vec3(.511,.363,.528),vec3(.958,.874,.898),appear);
col+=ivory*(.641*nw+.276*ne+.272*halo+.186*flame*hair);
col+=vec3(1.,.174,.12)*(.213*fabric+.114*hair+.208*sw+.24*se);
col+=ivory*(.346*chalk+.47*thread+.214)*box*(shine+fine*.923);
col+=ivory*badge*.367;
col*=1.-bottom*.544;
alpha*=1.-smoothstep(.809,.98,p.y)*(1.-finish);
