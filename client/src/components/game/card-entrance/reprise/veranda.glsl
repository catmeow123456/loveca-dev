// Angular bands of daylight from the high panes. Hat trim, bouquet and
// overskirt are at different depths; the hand stays inside the key light.
float pane=p.x+.684*p.y-.302*smoothstep(.244,1.15,t);
float diff=1.-smoothstep(.028,.156,abs(pane-.739));
float pane2=1.-smoothstep(.012,.071,abs(pane-.987));
float cheek=1.-smoothstep(.076,.156,length((p-vec2(.49,.245))*unit));
float flower=1.-smoothstep(.049,.105,length((p-vec2(.712,.326))*unit));
float leaf=smoothstep(.056,.174,col.g-col.b)*smoothstep(-.05,.086,col.g-col.r);
float key=1.-smoothstep(.015,.236,abs(t-.673));
float sun=.58*diff+.36*pane2+.33*key;
float sweep=1.-smoothstep(.0,.077,abs(p.x*.26+p.y-mix(.0,1.165,smoothstep(.306,1.353,t))));
vec3 lime=vec3(.76,1.,.33);
vec3 light=vec3(1.,.84,.39);
col*=mix(vec3(.639,.72,.807),vec3(.937,.956,.96),appear);
col=mix(col,color.rgb*vec3(1.,.997,.984),cheek*appear);
col+=light*sun*(.206+.244*leaf+.172*thread)*(1.-.87*cheek);
col+=lime*leaf*(flower*(.09+.332*key)+.25*sweep);
col+=light*sweep*(.396*thread+.189*chalk+.129*warm)*(1.-.7*cheek);
col+=ivory*(ne*.467+.171*se+.15*halo)*(.578+sun);
col+=vec3(.36,.702,.85)*(.285*nw+.202*sw);
col+=ivory*badge*.316;
float tips=smoothstep(.717,.768,p.y)*smoothstep(.783,.878,p.x);
alpha*=(1.-bottom*bottom*.962)*(1.-tips*(1.-finish));
col*=1.-bottom*.529;
