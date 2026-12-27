in vec2 st;
uniform sampler2D scene;
uniform sampler2D narrow;
uniform sampler2D wide;
uniform vec4 card;
out vec4 result;
void main(){
 vec4 col=texture(scene,st);
 vec3 nearGlow=texture(narrow,st).rgb;
 vec3 haze=texture(wide,st).rgb;
 vec3 light=nearGlow*(.136+.125*shine.z)+haze*(.201+.194*shine.z);
 vec2 p=vec2(st.x,1.-st.y)*S;
 float protect=(1.-edge(.438,.595,max(abs(p.x-card.x)/card.z,abs(p.y-card.y)/card.w)))*shine.w;
 vec3 mix1=col.rgb+light*max(vec3(.066),1.-.918*col.rgb)*(1.-.985*protect);
 // Keep a little cool shadow colour, even when the centre is warm.
 result=vec4(mix1,col.a);
}
