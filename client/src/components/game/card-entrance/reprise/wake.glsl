// Light broken up by moving shallow water reaches the patterned float.
// An independent specular pass follows the bottle and the wrist band.
vec3 sea=vec3(.17,.765,1.);
float sky=.94-.102*p.y;
float hairLight=smoothstep(.0,.78,p.x)*(1.-smoothstep(.0,.134,p.y));
float bottle=smoothstep(.82,.951,p.x)*(1.-smoothstep(.36,.473,p.y));
float wrist=1.-smoothstep(.034,.077,length((p-vec2(.548,.087))*unit));
float tube=smoothstep(.53,.78,p.y)*smoothstep(.516,.686,p.x);
float shine=1.-smoothstep(.0,.071,abs(p.x+.49*p.y-mix(.356,1.21,smoothstep(.225,1.13,t))));
float ripple=p.y*42.+sin(32.*p.x-5.6*t)+1.6*sin(12.*p.x+4.52*t);
float flicker=pow(.5+.5*cos(ripple),5.);
float spray=1.-smoothstep(.015,.242,abs(t-.585));
col*=mix(vec3(.523,.64,.767),vec3(.979,.99,1.),appear);
col+=sea*((.074+.35*flicker)*tube+.154*blue+.09*spray*(1.-sky));
col+=ivory*(.498*nw+.164*halo+.158*hairLight+.214*ne);
col+=sea*(.328*se+.38*sw)*(1.+spray);
col+=vec3(1.,.88,.425)*shine*(bottle*(.583+thread)+wrist*.971);
col+=ivory*badge*.417;
float edge=.076*(1.-smoothstep(.339,.448,p.y))+.014;
float cut=1.-smoothstep(edge-.008,edge+.003,p.x);
float waterline=smoothstep(.636,.836,p.y+.119*cut);
alpha*=(1.-waterline*(1.-finish))*(1.-cut*(1.-finish));
col*=1.-bottom*.423;
