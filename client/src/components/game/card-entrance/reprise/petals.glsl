// Follow the crossed arm, then open a warm shaft from the raised fingertip.
// Only pale fabric, hair edges and the flower crown take the direct gold.
float face=1.-smoothstep(.077,.162,length((p-vec2(.511,.193))*unit));
float garland=(1.-smoothstep(.016,.062,abs(p.y-.037-.994*(p.x-.5)*(p.x-.5))))*chalk;
float sleeve=(1.-smoothstep(.04,.12,abs(p.y+.148*p.x-.431)))*smoothstep(.19,.39,p.x);
float glove=1.-smoothstep(.057,.139,length((p-vec2(.864,.251))*unit));
float tip=1.-smoothstep(.006,.081,length((p-vec2(.918,.14))*unit));
float beam=1.-smoothstep(.035,.265,abs(p.x+.736*p.y-mix(1.29,.13,smoothstep(.429,1.41,t))));
float fringe=1.-smoothstep(.018,.113,abs(p.x+.668*p.y-mix(1.078,.69,smoothstep(.438,1.07,t))));
float finger=1.-smoothstep(.009,.153,abs(t-.541));
float release=smoothstep(.437,.778,t);
float settle=1.-smoothstep(.875,1.306,t);
float ray=release*(.72+.28*settle);
float lead=1.-smoothstep(.018,.235,abs(p.x-mix(.27,.99,smoothstep(.15,.618,t))));
vec3 sun=vec3(1.,.658,.249),stem=vec3(.757,1.,.443),twilight=vec3(.38,.615,1.);
col*=mix(vec3(.447,.486,.681),vec3(.898,.866,.953),appear);
col*=1.-.084*(1.-release);
col=mix(col,color.rgb*vec3(1.,.982,.985),face*appear*.949);
col+=sun*((.39+.85*ray)*ne+.165*halo+.27*se)*(.84+.16*ink);
col+=twilight*(.414*nw+.238*sw+.096*ink);
col+=stem*(nw*.441+sw*.414+garland*.34)*release;
col+=sun*(lead*sleeve*.294+finger*tip*.437+glove*ray*.125);
col+=(sun*.45+ivory*.55)*(beam*.496+fringe*.157)*ray*(.338+.569*chalk+.28*blue+.413*thread)*(1.-face*.946);
col+=sun*warm*(.108+.145*ray)*(.15+.85*p.x);
col+=ivory*garland*(.063+release*.283);
alpha*=1.-bottom*bottom*.95;
col*=1.-bottom*.49;
