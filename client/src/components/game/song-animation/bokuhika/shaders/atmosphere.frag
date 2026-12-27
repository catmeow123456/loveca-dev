in vec2 uv;
flat in vec4 power;
flat in vec3 pigment;
out vec4 result;
void main(){
 int shape=int(power.x+.1);
 float r=length(uv);
 float x=uv.x,y=uv.y;
 vec3 rgb=pigment;
 float k=0.;
 if(shape==0)k=exp(-r*r*4.3)*(1.-smoothstep(.82,1.,r));
 if(shape==1)k=.64*(1.-smoothstep(.18,.94,r))+.12*gauss((r-.642)/.13);
 if(shape==2)k=gauss(r*2.86)+.184*gauss(r*1.8);
 if(shape==3||shape==4){
   float wings=gauss(y*33.)*gauss(x*3.5)+gauss(x*35.)*gauss(y*2.75);
   float core=gauss(r*12.6)+gauss(r*6.8)*.761;
   k=core+wings*.71+gauss(r*2.87)*.239;
   rgb=mix(rgb,vec3(1.),sat(core));
   if(shape==4){
     k+=gauss(r*3.94)*.727;
     rgb=mix(rgb,ivory,gauss(r*6.1));
   }
 }
 if(shape==6){
    float q=sat(.5+.5*x);
    k=gauss(y*1.88/(.051+.963*q))*(1.-edge(.16,1.,q));
 }
 if(shape==7){
    float q=sat(.5+.5*x);
    k=gauss(y*4.)*edge(.05,.71,q);
 }
 if(shape==8){
   vec2 p=uv;
   float a=gauss((length(p)-.51)/.264);
   float dot1=gauss(length(p+vec2(.156,.159))/.284);
   vec3 body=rgb*(.69+.31*a)+.49*ivory*gauss(r/.383)+vec3(1.)*dot1;
   body+=.33*ivory*gauss((r-.624)/.062);
   float opacity=(1.-edge(.491,.746,r))*power.y;
   result=vec4(body*opacity,opacity);
   return;
 }
 result=vec4(rgb*k*power.y,0.);
}
