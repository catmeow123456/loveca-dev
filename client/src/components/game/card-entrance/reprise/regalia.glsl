// A chandelier reflection travels over the tilted metal, then returns from
// the centre stone as the eyes open. Preserve the cheek and both supporting hands.
float crown=(1.-smoothstep(.096,.168,abs(p.x-.413)))*(1.-smoothstep(.091,.113,p.y+.16*(p.x-.405)));
float skin=1.-smoothstep(.105,.193,length((p-vec2(.472,.275))*unit));
float gold=smoothstep(.06,.32,col.g-col.b)*smoothstep(.38,.81,lum);
float head=(1.-smoothstep(.34,.59,p.y));
float edge=(1.-smoothstep(.11,.69,p.x))*(1.-skin);
float beam=1.-smoothstep(.0,.036,abs(p.x+p.y*.44-mix(.27,.641,smoothstep(.381,.813,t))));
float flame=1.-smoothstep(.0,.216,abs(t-.637));
float stone=1.-smoothstep(.0,.139,abs(t-.963));
float trim=1.-smoothstep(.0,.113,abs(p.y+.23*p.x-mix(.47,1.08,smoothstep(.648,1.29,t))));
vec3 amber=vec3(1.,.575,.142), ice=vec3(.23,.85,1.);
col*=mix(vec3(.57,.47,.61),vec3(.95,.914,.85),appear);
col=mix(col,color.rgb*vec3(1.,.956,.966),skin*(.58+.42*appear));
col+=ivory*(.13+.232*flame)*edge*head;
col+=amber*(.46*nw+.235*halo+.149*sw+.348*edge*thread);
col+=ice*(.378*ne+.202*se+.046*smoothstep(.59,.92,p.x));
col+=crown*(amber*(.17+.94*beam)*gold+ivory*(1.05*beam+.3*flame+.12*stone));
col+=ivory*stone*(1.-smoothstep(.0,.066,length((p-vec2(.414,.081))*unit)));
col+=trim*(.539*gold+.128*thread+.053*chalk)*ivory*(1.-skin);
col+=badge*(.21+.24*thread)*ivory;
alpha*=1.-bottom*bottom*.96;
col*=1.-bottom*.41;
