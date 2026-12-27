out vec2 uv;
out vec3 pos;
out vec2 face;
flat out vec4 key; // whorl, spot, vigour, gravity
void main(){
 int layer=gl_InstanceID/9;
 int id=gl_InstanceID-layer*9;
 float j=float(id),z=float(layer);
 float u=float(gl_VertexID%(COLUMNS+1))*2./float(COLUMNS)-1.;
 float s=float(gl_VertexID/(COLUMNS+1))/float(ROWS);
 uv=vec2(u,s);
 float noise=seed(29.+float(gl_InstanceID));
 bool inlay=layer==2;
 float a0=positionAngle(id);
 if((layer==4&&id>=7)||(layer==5&&id>=6)||(layer==0&&swell()==0.)){
    pos=vec3(0.); face=vec2(0.);key=vec4(0.);
    gl_Position=vec4(2.,2.,0.,1.);
    return;
 }
 if(layer==4)a0=j*TAU/7.-PI*.42;
 if(layer==5)a0=j*TAU/6.-PI*.61;
 float delta=layer==0?.353:layer==1?.381:layer==2?0.:layer==3?.267:layer==4?-.155:.179;
 float delay=layer<=2?0.:32.*(z-2.);
 float k=layer==2?extension(seed(47.+j)):edge(133.+delay+noise*80.,1015.+delay+115.*noise,T);
 float opening=layer==2?k:1.-sq(1.-k);
 float full=layer==0?swell():opening;
 float flex=sin(PI*s);
 float breath=sin(T*.002+noise*2.);
 float rel=(noise-.5)*2.;
 float open2=after();
 float responding=edge(-.24,.93,current(id))*step(-.2,seat[id].w)*.62+shine.y*.38;
 float unfold=edge(77.,353.,R);
 float scale=expansion();
 float spread=layer==0?1.091:layer==1? .783:layer==2?1.:layer==3?.512:layer==4?.372:.245;
 float width=layer==0?.171:layer==1?.149:layer==2?.237:layer==3?.157:layer==4?.151:.121;
 spread=spread*scale*(1.+.045*rel);
 if(inlay)spread=apex(id);
 if(layer==0)spread*=.49+.51*unfold;
 if(layer>2)spread*=1.+(.12+.111*(z-3.))*open2;
 if(layer==1)spread*=1.+.19*swell();
 float roll=1.-opening;
 // The long axis unrolls from an upright bud. The two lips fold independently,
 // then briefly cup inwards before the final face-up extension.
 if(layer==3)spread*=.922+.042*edge(582.,1813.,T)+.042*responding;
 if(layer==4)spread*=.833+.108*edge(633.,1634.,T)+.075*responding;
 if(layer==5)spread*=.824+.138*edge(801.,1581.,T)+.093*shine.y-.138*edge(-226.,97.,R);
 // The radial derivative remains positive while the bud is small. Projecting a
 // large tip roll onto a short radius makes a petal fold back through itself.
 float axial=spread*(.228+.772*full);
 float arch=min(axial*.174,.024*roll+(layer>2?.033:.017)+.019*open2*float(layer>3));
 float r=s*axial+flex*arch;
 r+=sq(u)*flex*(.012*rel-.017)*(.21+.79*full);
 float petal=pow(max(0.,flex),layer>=3?.773:.805)*(.495+.92*s);
 petal*=1.+.036*sin(s*PI*3.23+rel)+u*.04*rel;
 float widthScale=width*(.139+.861*full)*petal*(1.+.04*rel);
 float wind=sin(.0016*T+z+noise*3.)*.011;
 float curl=(layer==2?.022:.122)*sin(s*PI+rel)*(.75+rel*.51)+.052*float(layer>2)*s;
 float turn=.17*roll*(1.-s)+wind*(1.-s*.83)+.181*roll*s*float(layer>2)+.068*float(layer>2)*sin(PI*s+noise)*responding;
 if(inlay){curl*=roll;turn*=roll;}
 float offset=layer==2?0.:.052*rel;
 vec2 e=dir(a0+delta+turn+offset+curl);
 float sagittal=widthScale*u;
 float ripple=sin(u*11.+1.8*s+rel*2.)+.46*sin(u*17.-s*1.2-1.62*rel);
 float shift=sin(s*PI)*.015*rel;
 if(inlay)shift*=roll;
 vec2 point=r*e+(sagittal+shift)*side(e);
 float depth=.013+z*.060;
 depth+=s*spread*(roll*.513+.054)+(.089+.092*roll+.02*rel)*flex;
 depth+=widthScale*(.462*u*u+.052*ripple*(.25+.78*abs(u))+.226*u*rel);
 depth+=(.043+.088*roll)*s*s*sin(5.7*s+rel+1.3*full);
 depth-=.147*after()*flex*float(layer>2);
 if(layer==0)depth-=.233;
 // Keep the print upright. Computing the sampling frame in physical pixels removes
 // aspect-ratio distortion and lets the edge of each petal clip its own portrait.
 vec2 bodyAxes=mix(A,vec2(unit)*vec2(1.041,1.049),float(layer>2)*(.584+.271*mobile));
 vec2 px=C+point*bodyAxes;
 if(!inlay)px.y-=unit*(depth-.06*z)*(.152-.045*mobile)*(.288+.712*opening);
 else px.y-=unit*(depth-.06*z)*.058*roll;
 if(layer==0){px.y+=.016*unit;px=C+(px-C)*vec2(1.-.066*mobile,.924);}
 pos=vec3((px-C)/unit,depth);
 face=(px-portraitCenter(id))/(faceRadius(id)*mix(1.52,1.275,mobile));
 key=vec4(z,j,noise,full);
 gl_Position=clip(px,-.63+.234*z+u*.052+.025*depth);
}
