// Ren's open hand stays registered to the jewel positions in the PP rig.
// Rim light uses actual opacity samples to pick out the loose hair, not a
// uniform glow around a rectangular cut-out.
vec2 p=tex*vec2(1061.,1483.);
vec2 d=vec2(1./1061.,1./1483.);
float shade=1.-smoothstep(.05,.49,time);
float gather=smoothstep(.28,.8,time)*(1.-smoothstep(1.16,1.50,time));
float side=1.-smoothstep(980.,1059.,p.x);
float soft=1.-smoothstep(.73,.997,tex.y);
float outline=1.-texture2D(art,tex+vec2(6.,-6.)*d).a;
float bias=1.-texture2D(art,tex+vec2(17.,-12.)*d).a;
float cold=1.-texture2D(art,tex+vec2(-6.,-3.)*d).a;
float tip=length((p-vec2(411.,769.))*vec2(1.,.81));
float bulb=length((p-vec2(507.,583.))*vec2(.85,1.15));
float spit=1.-smoothstep(0.,196.,tip);
float wrist=1.-smoothstep(0.,167.,bulb);
float light=gather*(wrist*.40+spit*.28);
float shiny=1.-smoothstep(15.,88.,abs(p.x+.56*p.y - mix(65.,1780.,smoothstep(.14,1.18,time))));
float top=1.-smoothstep(.04,.53,tex.y);
vec3 key=vec3(1.,.728,.465);
vec3 back=vec3(.435,.631,1.);
vec3 rgb=color.rgb*mix(vec3(.965,.982,1.035),vec3(.32,.39,.66),shade);
rgb+=vec3(.95,.78,.67)*smoothstep(825.,1048.,p.x)*(1.-smoothstep(702.,982.,p.y))*.13;
rgb+=key*top*top*.084+vec3(.010,.011,.034);
rgb+=back*clamp(cold,0.,1.)*(.44+.18*gather);
rgb+=key*(outline*.49+bias*.13)*(.63+.33*gather+shade*.44);
rgb+=back*bias*.105;
rgb+=vec3(1.,.649,.365)*light*(1.-rgb*.72);
rgb+=mix(vec3(.11,.15,.3),vec3(.4,.25,.16),top)*shiny*(1.-rgb)*(.45+.46*top);
float lower=smoothstep(.55,.95,tex.y)*(1.-smoothstep(1.24,1.5,time));
rgb*=vec3(1.)-vec3(.38,.44,.31)*lower;
color=vec4(rgb,color.a*mix(side*soft,1.,smoothstep(1.292,1.48,time)));
