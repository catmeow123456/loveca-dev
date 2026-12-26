import { trioWidth, type ScenicId } from './motion';

// Widen the camera after posing. Only the two outer members return to their
// printed eye lines. The remaining centre and forearm layers keep their contact.
export const trioProjection = `
  float matchPrint=smoothstep(1.321,1.527,time);
  if(layer<.5) p+=vec2(-.094,.003)*matchPrint;
  else if(layer<1.5) p+=vec2(.049,-.008)*matchPrint;
  p.x=.5+(p.x-.5)/${trioWidth};
`;

// The original rig still draws the complete pose, including atlas contacts and
// discrete eyelid cells. Sample hair/cloth coverage at each light's incidence.
const common = `
  vec2 q=portraitUV;
  float t=time;
  vec3 c=color.rgb;
  float l=dot(c,vec3(.23,.66,.11));
  float leave=1.-smoothstep(1.25,1.65,t);
  float come=smoothstep(.08,.51,t);
  float shape=smoothstep(.05,.76,color.a);
  float edgeA=1.-texture2D(art,tex+vec2(.003,-.005)).a;
  float edgeB=1.-texture2D(art,tex+vec2(-.003,-.005)).a;
  float edgeWide=1.-texture2D(art,tex+vec2(.010,-.023)).a;
  float edgeSoft=1.-texture2D(art,tex+vec2(-.009,-.016)).a;
  float edge=shape*(edgeA*.55+edgeWide*.32+edgeB*.32+edgeSoft*.18);
  float hair=smoothstep(.14,.73,l);
  float peak=smoothstep(.53,.9,l);
`;
const formulas = {
  kosuzu: `
  float face=1.-smoothstep(.16,.315,length((q-vec2(.501,.539))*vec2(1.3,.926)));
  float beam=q.x-.427+.475*(q.y-.5)-.095*(come-.5)-.016*t;
  float stripe=smoothstep(-.33,-.18,beam)*(1.-smoothstep(.058,.33,beam));
  vec2 v=q*vec2(23.,13.)+vec2(.63*t,-.19*t);
  float dapple=sin(v.x+v.y*.836)*.57+sin(v.y*2.22+cos(v.x*.7))* .33+sin(v.x*2.63-v.y*1.3)*.27;
  float branch=smoothstep(-.13,.59,dapple)*(1.-face)*smoothstep(.2,.83,q.x);
  float sky=come*(.71+.22*sin(t*2.-.34));
  float key=clamp(stripe*.8+.35*sky-.6*branch,0.,1.);
  float back=smoothstep(.76,.95,q.x);
  float desk=smoothstep(.65,.945,q.y);
  vec3 dark=c*vec3(.47,.593,.603)+vec3(.023,.059,.07)*(1.-l);
  vec3 sunny=c*vec3(1.04,.963,.827)+vec3(.07,.044,.02)*hair;
  vec3 lit=mix(dark,sunny,.2+key*.77);
  lit=mix(lit,c*vec3(1.005,.981,.936)+vec3(.024,.017,.011),face*.81);
  lit+=vec3(.97,.813,.381)*(edge*.84+.248*edgeWide)*(.25+.75*sky)*smoothstep(.084,.56,q.x);
  lit+=vec3(.19,.159,.066)*peak*sky*(1.-face)*(1.-branch);
  lit*=1.-.16*desk-.19*back;
  lit+=vec3(.01,.074,.068)*desk;
  c=mix(c,lit,.90*leave+.07);
  `,
  'rin-hanayo': `
  float eye=1.-smoothstep(.19,.332,length((q-vec2(.466,.296))*vec2(1.4,1.42)));
  float shine=1.-smoothstep(.04,.44,abs(q.x+.48*q.y-.53-.34*come-.045*t));
  float right=smoothstep(.57,.86,q.x);
  float hem=smoothstep(.58,.94,q.y);
  float sun=come*(1.-.24*smoothstep(.77,1.39,t));
  vec3 shadow=c*vec3(.83,.844,.991)+vec3(.01,.016,.039)*(1.-l);
  vec3 honey=mix(c,vec3(1.,.94,.892),.137*shine)+vec3(.042,.012,.003)*shine;
  vec3 lit=mix(shadow,honey,.63+.25*(1.-hem));
  lit=mix(lit,c,eye*.58);
  lit+=vec3(1.,.72,.46)*edge*sun*(.854-.45*hem);
  lit+=vec3(.199,.247,.304)*edgeSoft*sun*(1.-right);
  lit+=vec3(.122,.07,.015)*shine*sun*peak*(1.-eye);
  lit+=right*sun*vec3(.031,.047,.053)*(1.-hem);
  lit=lit*(1.-hem*.256)+vec3(.019,.021,.048)*hem;
  c=mix(c,lit,leave);
  `,
  'royal-trio': `
  float centre=1.-smoothstep(.122,.35,abs(q.x-.5));
  float eyes=1.-smoothstep(.061,.15,abs(q.y-.259));
  float sweep=1.-smoothstep(.016,.116,abs(q.x-.367*q.y+.241-1.22*smoothstep(.035,1.43,t)));
  float silk=smoothstep(.09,.36,l)*(1.-smoothstep(.62,.948,l));
  float hems=smoothstep(.42,.927,q.y);
  float cold=1.-smoothstep(.104,.437,q.x);
  float warm=smoothstep(.59,.974,q.x);
  vec3 red=vec3(1.,.546,.30);
  vec3 blue=vec3(.292,.636,1.);
  vec3 lit=c*mix(vec3(.835,.761,.826),vec3(1.018,.99,.952),.47+.52*centre);
  lit+=vec3(.027,.008,.044)*(1.-l);
  lit+=vec3(.18,.127,.063)*sweep*(.25+silk+.2*peak)*(1.-eyes*.91);
  lit+=vec3(1.,.806,.373)*edge*(.65+.26*come);
  lit+=(blue*cold*edgeSoft+red*warm*edgeWide)*.66;
  lit+=vec3(1.,.841,.528)*peak*.054*come;
  lit=mix(lit,c,eyes*.5);
  lit*=1.-.306*hems;
  c=mix(c,lit,leave);
  `,
};
export const portraitLight = (id: ScenicId) =>
  common +
  formulas[id] +
  `
  color.rgb=clamp(c,0.,1.);
`;
