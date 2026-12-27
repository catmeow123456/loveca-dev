// Two practical bursts from opposite sides, and an overhead fan.
float left=1.-smoothstep(.031,.31,abs(t-.428));
float right=1.-smoothstep(.023,.29,abs(t-.716));
float gold=1.-smoothstep(.054,.327,abs(t-1.007));
float north=(1.-smoothstep(.26,.55,p.y));
float hair=north*(ink+.26*chalk);
vec3 cyan=vec3(.154,.804,1.),rose=vec3(1.,.197,.529);
col*=mix(vec3(.423,.468,.642),vec3(.967,.871,.911),appear);
col+=rose*(.609*ne+.223*halo+.193*se+.227*p.x*hair+.078*thread)*(.57+.83*right);
col+=cyan*(.742*nw+.211*sw+.112*blue+.249*(1.-p.x)*hair)*(.6+.897*left);
col+=ivory*(.514*halo+.274*north*thread+.311*(ne+nw)+.076*north)*gold;
col+=ivory*badge*.42;
col*=1.-smoothstep(.484,.947,p.y)*.719*(1.-finish);
alpha*=1.-smoothstep(.61,.911,p.y)*(1.-smoothstep(1.486,1.602,t));
