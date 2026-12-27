// A warm highlight rolls along the inflated toy, followed by a much
// cooler response at the lower edge where it meets the water.
vec3 ice=vec3(.156,.782,1.);
float toy=1.-smoothstep(.196,.282,length((p-vec2(.263,.477))*unit));
float hat=smoothstep(.412,.707,p.x)*(1.-smoothstep(.231,.371,p.y));
float ray=1.-smoothstep(.01,.143,abs(p.x+.38*p.y-mix(.06,1.31,smoothstep(.183,1.237,t))));
float gold=smoothstep(.16,.372,col.r-col.b)*smoothstep(.602,.916,col.g);
float wake=smoothstep(.592,.86,p.y-.15*(p.x-.5));
float ripple=sin(42.*p.y+sin(15.*p.x-4.351*t)*1.62+2.48*t);
float spray=1.-smoothstep(.01,.292,abs(t-.776));
col*=mix(vec3(.426,.59,.764),vec3(.975,.979,.99),appear);
col+=ivory*ray*(toy*(.252+.334*gold)+.324*hat+.321*thread);
col+=vec3(1.,.609,.276)*(.18*gold+.131*warm*toy);
col+=ivory*(nw*.502+ne*.386+halo*.171);
col+=ice*(.39*sw+.378*se+.194*blue*hat+.411*wake*(.632+.341*ripple+spray*.565));
col+=ivory*badge*.38;
alpha*=1.-wake*(1.-finish);
col*=1.-bottom*.361;
