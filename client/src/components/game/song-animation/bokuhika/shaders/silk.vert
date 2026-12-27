// The moving spine and the two fine edge veins all use the same clock and the same
// physical endpoint. Phase offsets only change the colour carried by the light.
out vec2 uv;
flat out vec3 ice;
flat out vec3 params;
void main(){
 int id=gl_InstanceID%9;
 int lane=gl_InstanceID/9;
 float q=float(gl_VertexID/3)/63.;
 float u=float(gl_VertexID%3)-1.;
 float y=journey(id);
 float f=current(id);
 float seed1=seed(float(gl_InstanceID));
 vec3 tint=enamel(id);
 float side1=lane==0?0.:lane==1?-1.:1.;
 float amp=sin(PI*q);
 vec2 p=meridian(id,q,side1);
 vec2 tangent=normalize(meridian(id,q+.002,side1)-p);
 float width=(lane==0?.044:.0115)*mix(.66,1.,amp)*unit;
 width=max(width,lane==0?6.:1.9);
 vec2 px=p+side(tangent)*width*u;
 float power=litPath(id)*exp(-3.87*max(0.,f-1.04));
 ice=tint;
 params=vec3(y,power,float(lane));
 uv=vec2(u,q);
 gl_Position=clip(px,.716);
}
