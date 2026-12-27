// Keep the face values distinct from the high-key whites of the pergola.
float heads=1.-smoothstep(.284,.438,p.y);
float blossoms=1.-smoothstep(.059,.195,length((p-vec2(.552,.425))*unit));
float bouquet=smoothstep(.038,.194,col.g-col.r);
float glint=1.-smoothstep(.035,.199,abs(p.x+.34*p.y-mix(1.351,.012,smoothstep(.029,.852,t))));
float phone=1.-smoothstep(.046,.106,length((p-vec2(.239,.439))*unit));
float flutter=1.-smoothstep(.079,.363,abs(t-.848));
col*=mix(vec3(.527,.76,.808),vec3(.992,.961,.961),appear);
col+=ivory*(.519*ne+.178*nw+.26*halo+.213*glint*(thread+chalk)*(1.-.84*heads));
col+=vec3(.415,1.,.726)*blossoms*(.213*bouquet+.17*chalk+.193*flutter*thread);
col+=vec3(1.,.556,.665)*(.247*sw+.18*se+.312*phone*glint);
col+=ivory*badge*.272;
col*=1.-bottom*.47;
float side=max(1.-smoothstep(.002,.044,p.x),smoothstep(.936,.999,p.x));
alpha*=1.-max(side,smoothstep(.68,.95,p.y))*(1.-finish);
