in vec2 st;
uniform sampler2D source;
uniform vec4 kernel;
out vec4 result;
void main(){
 vec2 d=kernel.xy;
 vec3 col=.227027*texture(source,st).rgb;
 col+=.316216*(texture(source,st+1.38461*d).rgb+texture(source,st-1.38461*d).rgb);
 col+=.07027*(texture(source,st+3.23076*d).rgb+texture(source,st-3.23076*d).rgb);
 if(kernel.z>0.){
   float y=dot(col,vec3(.285,.52,.195));
   col*=smoothstep(.45,.94,y);
 }
 result=vec4(col,1.);
}
