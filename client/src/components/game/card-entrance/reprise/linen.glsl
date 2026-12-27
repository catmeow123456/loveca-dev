// An unbroken diagonal of soft window light moves from pillow to fringe
// and hands. Keep the face in penumbra and the blanket in cool half-light.
float linen=1.-smoothstep(.54,.844,p.y);
float sheers=p.y-.369*p.x-.154*smoothstep(.058,1.288,t);
float a=1.-smoothstep(.046,.151,abs(sheers+.146));
float b=1.-smoothstep(.016,.069,abs(sheers-.048));
float light=.956*a+.776*b;
float wake=smoothstep(.093,.702,t)*(1.-smoothstep(1.102,1.572,t));
float face=1.-smoothstep(.095,.173,length((p-vec2(.628,.243))*unit));
float skin=smoothstep(.325,.427,p.y)*(1.-smoothstep(.40,.53,p.y));
float soft=light*.38+.194;
vec3 gold=vec3(1.,.574,.26);
vec3 pearl=vec3(.72,.761,.929);
col*=mix(vec3(.493,.461,.626),mix(pearl,vec3(1.,.956,.943),soft+.289*face),appear);
col+=ivory*(.203*nw+.09*halo+.111*ne)*linen;
col+=gold*light*wake*(.127+.234*thread+.174*ink+.124*skin)*(1.-face*.644);
col+=vec3(.389,.346,.641)*.116*chalk;
col+=ivory*badge*.202;
col*=1.-bottom*.416;
alpha*=1.-smoothstep(.635,.946,p.y)*(1.-finish);
