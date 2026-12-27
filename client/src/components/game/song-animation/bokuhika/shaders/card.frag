in vec2 uv;
uniform vec4 card;
uniform sampler2D song;
out vec4 result;
void main(){
 vec2 p=(uv-.5)*card.zw;
 float radius=card.w*.054;
 vec2 edgePx=abs(p)-card.zw*.5+radius;
 float d=length(max(edgePx,0.))+min(max(edgePx.x,edgePx.y),0.)-radius;
 float border=1.-edge(-1.15,0.,d);
 vec3 cardImage=texture(song,uv,-.34).rgb;
 float sweep=gauss((uv.x+.36*uv.y-.0022*(R-120.))/.115);
 // The print stays opaque until each point is replaced by light. In particular
 // there is no frame where the member below is visible through a readable face.
 vec2 delta=origin.z>0.?origin.xy-C:vec2(0.,1.);
 vec2 e=normalize(delta+vec2(.01));
 float along=.5+dot(uv-.5,e)/(abs(e.x)+abs(e.y));
 float t=sat((407.+105.*nine-wave.w)/208.);
 float dissolve=t*1.77-.46;
 float glitter=dissolve-along+.043*sin(uv.y*4.+uv.x*3.);
 float gleam=edge(-.382,-.075,glitter);
 float flare=(1.-edge(98.+50.*nine,236.+86.*nine,R))*(.48+.3*nine)+gleam*.999;
 vec3 printColor=mix(cardImage,vec3(1.,.944,.795),flare);
 printColor+=ivory*(sweep*.107+gauss(d/1.3)*.48);
 float lip=gauss((glitter+.119)/.109);
 printColor+=.19*ivory*lip;
 float alpha=border*edge(0.,.931,shine.w);
 if(t>0.)alpha=border*(1.-edge(-.099,.238,glitter));
 result=vec4(printColor*alpha,alpha);
}
