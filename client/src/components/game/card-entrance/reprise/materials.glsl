// Shared samples in source-art coordinates after the authored eyelid cells.
// Alpha samples follow the actual silhouette, not a profile-shaped shadow.
vec2 p=tex;
vec3 col=color.rgb;
float t=time;
vec2 grain=vec2(.0031,.0023);
float lum=dot(col,vec3(.25,.61,.14));
float chalk=smoothstep(.56,.94,lum);
float ink=1.-smoothstep(.19,.80,lum);
float blue=smoothstep(.015,.20,col.b-col.r);
float warm=smoothstep(.015,.22,col.r-col.b);
vec4 l0=texture2D(art,p-grain*vec2(1.56,1.34));
vec4 r0=texture2D(art,p+grain*vec2(1.9,-1.26));
float nw=1.-l0.a,ne=1.-r0.a;
float sw=1.-texture2D(art,p+grain*vec2(-1.06,1.61)).a;
float se=1.-texture2D(art,p+grain*vec2(1.71,1.4)).a;
float halo=1.-texture2D(art,p-grain*vec2(4.2,6.6)).a;
float thread=length(l0.rgb-r0.rgb)*min(l0.a,r0.a);
float appear=smoothstep(.015,.39,t);
float finish=smoothstep(1.195,1.477,t);
float badge=1.-smoothstep(.0,.199,abs(t-1.492));
float bottom=smoothstep(.615,1.,p.y)*(1.-finish);
float rim=nw+.22*halo;
float alpha=color.a;
vec2 unit=vec2(.716,1.);
vec3 ivory=vec3(1.,.866,.602);
