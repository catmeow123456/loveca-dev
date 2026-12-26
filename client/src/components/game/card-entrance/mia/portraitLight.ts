// A pair of different off-camera sources. Read local alpha to distinguish
// the side of the hair or sleeve facing each source from the front of the print.
export const rimLight = `
    vec2 leftStep=vec2(-.0036,-.0019);
    vec2 rightStep=vec2(.0034,-.001);
    float aL=1.-texture2D(art,tex+leftStep).a;
    float bL=1.-texture2D(art,tex+leftStep*3.).a;
    float cL=1.-texture2D(art,tex+leftStep*6.5).a;
    float aR=1.-texture2D(art,tex+rightStep).a;
    float bR=1.-texture2D(art,tex+rightStep*3.6).a;
    float cR=1.-texture2D(art,tex+rightStep*6.3).a;
    float west=smoothstep(.09,.265,time)*(1.-smoothstep(.33,1.26,time));
    float east=smoothstep(.46,.625,time)*(1.-smoothstep(.73,1.45,time));
    float left=(.25+.78*west)*(1.-smoothstep(.29,.743,tex.x));
    float right=(.25+.89*east)*smoothstep(.397,.79,tex.x);
    float magenta=left*(.48*aL+.27*bL+.19*cL);
    float mint=right*(.55*aR+.25*bR+.17*cR);
    float ink=smoothstep(.14,.84,dot(color.rgb,vec3(.22,.68,.10)));
    float hem=smoothstep(.42,.95,tex.y);
    vec3 dusk=vec3(.917,.927,.992)+vec3(.064,.043,.006)*ink-vec3(.18,.116,.07)*hem;
    vec3 rose=vec3(1.,.41,.49);
    vec3 moon=vec3(.18,1.,.98);
    vec3 sceneLight=rose*(left*.106)+moon*(right*.076);
    vec3 rim=vec3(1.,.59,.43)*magenta+vec3(.37,.86,1.)*mint;
    vec3 lit=color.rgb*dusk;
    float face=1.-smoothstep(.084,.196,length((tex-vec2(.434,.205))*vec2(.81,1.)));
    left*=1.-.6*face;
    right*=1.-.57*face;
    sceneLight*=1.-.6*face;
    lit+=(vec3(1.)-lit)*sceneLight;
    lit+=ink*vec3(.072,-.026,.018)*left+ink*vec3(-.053,.035,.053)*right;
    lit+=rim*(vec3(.91)-lit*.53);
    color.rgb=clamp(lit,vec3(0.),vec3(1.));
`;
