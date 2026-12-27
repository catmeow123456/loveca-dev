in vec2 uv;
flat in vec3 ice;
flat in vec3 params;
out vec4 result;
void main(){
 float u=uv.x;
 float y=params.x,power=params.y,lane=params.z;
 float x=uv.y,dx=y-x;
 float lengthwise=gauss((dx-.069)/.307)*edge(-.091,.04,dx);
 float tip=gauss(dx/.061);
 float alpha=power*(lengthwise+.78*tip);
 float grain=.615+.37*sin(41.*x-T*.021);
 float line=gauss(u*(lane==0.?8.:3.76));
 float fade=edge(0.,.14,x)*(1.-edge(.815,1.,x));
 float intensity=.32+.68*fade;
 vec3 col=gauss(u*1.9)*ice*(lane==0.?(.313+.247*tip):.163);
 col+=line*mix(ice,vec3(1.),.777)*(.329+.137*grain+.265*tip);
 col+=ice*gauss((u-.286*sin(5.9*x))/.092)*.199*grain;
 col*=alpha*intensity*(lane==0.?1.:.68);
 result=vec4(col,0.);
}
