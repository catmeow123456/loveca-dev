in vec2 uv;
flat in vec4 softness;
flat in vec3 pearlTint;
out vec4 result;
void main(){
 float x=uv.x,fall=softness.x,blur=softness.y;
 float y=uv.y-.22*(1.-x*x)*softness.w;
 float margin=1.-pow(abs(x),1.22);
 float wing=margin*(.673+.41*x);
 float d=length(vec2(x,y/(.93+x*.18)))+.115*abs(x)+.22*abs(y)*(1.-x)-.97;
 float coverage=1.-edge(-blur,blur,d);
 float ridge=gauss((y-.154*x)/(.119+blur));
 float edgeLit=gauss(d/(.078+blur));
 vec3 color=pearlTint*(.73+.28*edge(-.73,.74,y))+.22*ivory*ridge+.28*pearl*edgeLit;
 float a=fall*coverage;
 result=vec4(color*a,a*.83);
}
