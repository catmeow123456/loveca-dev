// Use the assembled coordinates: a sleeve and a repaired torso occupy
// distant regions of the atlas, but one sweep of light crosses them both.
vec2 body=(portraitUV-.045)/.91;
float face=1.-smoothstep(.089,.181,length((body-vec2(.439,.294))*vec2(1.11,1.)));
float lamp=smoothstep(.328,.58,t)*(1.-smoothstep(.6,1.161,t));
float signLight=smoothstep(.623,.789,t)*(1.-smoothstep(.946,1.334,t));
float backlight=1.-smoothstep(.011,.208,abs(body.x-.62*body.y-mix(-.38,.29,smoothstep(.355,1.26,t))));
float silk=1.-smoothstep(.0,.095,abs(body.y+.18*body.x-mix(.424,1.05,smoothstep(.541,1.32,t))));
float silkLight=silk*smoothstep(.391,.58,body.y)*(.31*thread+.21*warm+.16*chalk);
float edgeA=(1.-smoothstep(.023,.438,body.x));
float edgeB=smoothstep(.489,.927,body.x);
vec3 jade=vec3(.131,.749,.668),fire=vec3(1.,.413,.133),rose=vec3(.996,.143,.302);
col*=mix(vec3(.411,.376,.551),vec3(.92,.786,.859),appear);
col=mix(col,color.rgb*vec3(1.,.941,.961),face*(.68+.32*appear));
col+=jade*(nw*.36+sw*.21+.24*halo+edgeA*(.139+.46*signLight)*(.38+chalk+.273*thread));
col+=fire*(ne*.46+se*.253+edgeB*(.32+.57*lamp)*(.356+.42*chalk+.42*thread));
col+=rose*(.188+.11*signLight)*backlight*warm;
col+=ivory*(silkLight+.089*lamp*face+.072*chalk*backlight);
col+=badge*(ivory*.173+.19*rose*warm);
alpha*=smoothstep(.03,.54,color.a);
bottom=smoothstep(.605,.998,body.y)*(1.-finish);
alpha*=1.-bottom*bottom*.99;
col*=1.-bottom*.583;
