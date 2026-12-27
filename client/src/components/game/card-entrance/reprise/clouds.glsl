// Wings stay attached to the dress. The changing sun reaches the feather
// relief and gold embroidery first, then reaches the brooch and fingertip.
float face=1.-smoothstep(.07,.15,length((p-vec2(.525,.185))*unit));
float finger=1.-smoothstep(.008,.038,length((p-vec2(.51,.239))*unit));
float sapphire=1.-smoothstep(.004,.057,length((p-vec2(.538,.344))*unit));
float wing=(smoothstep(.114,.254,abs(p.x-.506)))*(1.-smoothstep(.386,.522,p.y));
float embroidery=smoothstep(.075,.24,col.g-col.b)*warm;
float wash=1.-smoothstep(.115,.686,p.x-.45*p.y);
float high=1.-smoothstep(.0,.25,abs(t-.47));
float hush=1.-smoothstep(.084,.266,abs(t-.892));
float sweep=p.x-.67*p.y;
float ray=1.-smoothstep(.037,.216,abs(sweep-mix(-.59,1.07,smoothstep(.02,1.28,t))));
float glint=1.-smoothstep(.013,.107,abs(sweep-mix(-.52,1.06,smoothstep(.088,1.237,t))));
vec3 lit=vec3(1.,.79,.435),sky=vec3(.301,.65,1.);
col*=mix(vec3(.438,.702,.953),vec3(.958,.994,1.031),appear);
col*=1.-.071*hush*(1.-face);
col+=sky*ink*.112;
col+=vec3(1.,.665,.246)*rim*(.49+.24*wing+.5*ray+high*.39);
col+=vec3(.63,.91,1.)*(.72*ne+.327*se+.44*sw);
col+=ivory*wash*(.071*ink+.13*thread+.141*blue)*(1.-face);
col+=lit*(.23*ray+.16*glint)*wing*(.32+.86*thread+2.*embroidery);
col+=lit*(.63*glint+.27*high)*embroidery+ivory*thread*glint*.19;
col+=ivory*(.475*sapphire+.207*finger+.035*face)*hush;
col+=sky*(.161*blue*glint+.06*ink*ray);
col*=1.-.362*bottom;
alpha*=mix(1.-smoothstep(.778,.999,p.y),1.,smoothstep(1.334,1.466,t));
