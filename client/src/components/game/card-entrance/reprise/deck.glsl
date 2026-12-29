// The port and starboard bulbs fire at different times. Keep the eyes and
// the centre of the face under the steady key as the two edges change hue.
float face=1.-smoothstep(.064,.143,length((p-vec2(.506,.251))*unit));
float port=smoothstep(.494,.552,t)*(1.-smoothstep(.552,.778,t));
float starboard=smoothstep(.846,.902,t)*(1.-smoothstep(.903,1.134,t));
float sweep=smoothstep(.19,.653,t);
float band=1.-smoothstep(.024,.281,abs(p.x+.31*p.y-mix(-.03,1.4,sweep)));
float brass=smoothstep(.09,.44,col.r-col.b)*(1.-smoothstep(.42,.51,p.y));
float sideL=1.-smoothstep(.02,.717,p.x),sideR=smoothstep(.324,.963,p.x);
float weave=.11+.21*chalk+.19*blue+.215*thread;
vec3 deckRose=vec3(1.,.226,.475),deckGold=vec3(1.,.651,.281);
col*=mix(vec3(.423,.435,.713),vec3(.974,.904,.974),appear);
col=mix(col,color.rgb,face*appear);
col+=deckRose*((sw+.585*nw+.21*halo)*(.437+.97*port)+sideL*(.124+weave*port*1.52)*(1.-face));
col+=deckGold*((ne+.532*se+.278*halo)*(.344+starboard)+sideR*weave*starboard*1.86*(1.-face));
col+=ivory*brass*(.847*band+.493*starboard);
col+=vec3(.86,.915,1.)*(.218*band*(.4+blue+chalk)+.32*port*blue)*(1.-face);
alpha*=1.-.974*bottom*bottom;
col*=1.-.53*bottom;
