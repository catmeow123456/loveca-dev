out vec2 uv;
uniform vec4 card;
void main(){
 uv=vec2(gl_VertexID&1,gl_VertexID>>1);
 vec2 p=(uv-.5)*card.zw+card.xy;
 gl_Position=clip(p,.91);
}
