// Vitrail renderer: every pane, shard, spark and monster is an instanced quad, then bloom, god rays and a distortion pass.
const GFX = (() => {
  const cv = document.getElementById('gl');
  const gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  const NOISE = `
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h2(vec2 p){float n=h1(p);return vec2(n,h1(p+n+7.1));}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return ns(p)*.55+ns(p*2.1+3.)*.3+ns(p*4.3+9.)*.15;}
vec3 hue(float h){return clamp(abs(fract(h+vec3(0,.667,.333))*6.-3.)-1.,0.,1.);}
`;
  const HEAD = `#version 300 es
precision highp float;
`;
  const VS_Q = HEAD + `in vec2 q;out vec2 v;void main(){v=q+.5;gl_Position=vec4(q*2.,0,1);}`;
  // ---- rose window backdrop
  const FS_BG = HEAD + `in vec2 v;out vec4 o;uniform float T,zone,beat,seg,bright,rage;uniform vec2 asp,ctr;uniform vec3 P[4];` + NOISE + `
void main(){
  vec2 p=(v-ctr)*asp;float r=length(p),a=atan(p.y,p.x);
  a+=T*.02+(zone*.25)*sin(T*.7+r*3.)+rage*.05*sin(r*14.-T*3.);
  float n=6.2831853/seg;float fa=abs(mod(a,n)-n*.5);
  vec2 q=r*vec2(cos(fa),sin(fa));
  float rr=r-T*.012-beat*.012;
  vec2 g=vec2(q.x*1.0-T*.012,q.y)*(5.2+sin(T*.05)*.6);
  g+=.25*vec2(sin(g.y*1.7+T*.2),cos(g.x*1.3-T*.17));
  vec2 id=vec2(0);float d1=9.,d2=9.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 c=floor(g)+vec2(x,y);vec2 j=h2(c);j=.5+.38*sin(T*.18+6.28*j);
    float d=length(c+j-g);if(d<d1){d2=d1;d1=d;id=c;}else if(d<d2)d2=d;}
  float hh=h1(id+3.7);
  vec3 col=hh<.3?P[0]:hh<.58?P[1]:hh<.82?P[2]:P[3];
  float lit=.35+.9*fbm(p*2.6+vec2(T*.09,-T*.13)+hh*4.);
  lit*=.75+.4*sin(T*.4+hh*40.);
  col*=lit*(1.05+beat*.35);
  col+=col*smoothstep(.55,.0,r)*.9;
  float lead=smoothstep(.02,.085,d2-d1);
  // tracery: rings and petals
  float k=.17;float ring=abs(mod(r+.0,k*1.55)-k*.78);
  float pet=abs(length(q-vec2(.42,0.))-.115);
  float pet2=abs(length(q-vec2(.86,.0))-.2);
  float tr=min(min(ring,pet),pet2);
  float s=smoothstep(.006,.014,tr);
  col*=mix(.05,1.,lead)*mix(.04,1.,s);
  col+=vec3(1.,.86,.55)*(1.-smoothstep(.0,.006,abs(tr-.013)))*.10;
  // shafts of light
  float sh=pow(ns(vec2(a*5.+T*.1,T*.12)),2.6)*smoothstep(1.5,.1,r);
  col+=P[3]*sh*.32;
  col*=mix(.42,1.,smoothstep(1.9,.2,r));
  vec3 z=mix(vec3(.96,.93,.86),P[3],.25)*(.35+.65*lead*s)*(.55+.5*lit);
  col=mix(col*bright,z*(.34+.2*beat),zone);
  o=vec4(col,1);
}`;
  // ---- instanced sprites
  const VS_S = HEAD + `in vec2 q;in vec4 A;in vec4 B;in vec4 C;uniform vec2 R;out vec2 v;flat out vec4 b;out vec4 c;out vec2 w;
void main(){vec2 s=q*A.zw;float k=cos(B.x),t=sin(B.x);vec2 p=A.xy+vec2(s.x*k-s.y*t,s.x*t+s.y*k);w=p;v=q+.5;b=B;c=C;gl_Position=vec4((p/R*2.-1.)*vec2(1,-1),0,1);}`;
  const FS_S = HEAD + `in vec2 v;flat in vec4 b;in vec4 c;in vec2 w;out vec4 o;uniform float T,zone,beat;uniform sampler2D E;` + NOISE + `
float cellLight(){return .52+.75*fbm(w*.011+vec2(T*.13,-T*.1))+beat*.1;}
void main(){
  int k=int(b.y+.5);vec2 p=v,u=v*2.-1.;float r=length(u);
  if(k==0){
    int par=int(b.z+.5),m=par&15,e=(par>>4)&15,cu=par>>8;
    float d=1.,dj=min(min(p.x,1.-p.x),min(p.y,1.-p.y));
    if((m&1)==0)d=min(d,p.y);if((m&2)==0)d=min(d,1.-p.x);if((m&4)==0)d=min(d,1.-p.y);if((m&8)==0)d=min(d,p.x);
    float L=cellLight();vec3 g=c.rgb;
    float an=b.w*6.28;float side=dot(p-.5,vec2(cos(an),sin(an)));
    float fac=side>0.?1.12:.86;float cut=smoothstep(.0,.035,abs(side));
    vec2 wq=w*.05;
    if(e==1){float f=pow(ns(wq*2.+T*.4),3.);g=mix(g,vec3(1.,.76,.2),.72)+f*vec3(1.2,1.,.5);}
    else if(e==2){float f=fbm(vec2(w.x*.09,w.y*.07+T*2.2));g=mix(g*.4,mix(vec3(1.,.16,.02),vec3(1.,.85,.25),f),.35+.65*f)*(1.+f*.5);}
    else if(e==3){g=mix(g,.35+.75*hue(w.x*.006+w.y*.008-T*.25),.8);}
    else if(e==4){float f=abs(sin((p.x+p.y)*9.+b.w*9.))*abs(sin((p.x-p.y)*9.));g=mix(g,vec3(.75,.94,1.),.62)+f*.35;}
    else if(e==5){g=mix(g*.35,vec3(.42,.44,.5),.6)*(.7+.6*smoothstep(.2,.0,abs(p.y-p.x*.4-.2)));}
    else if(e==6){float st=max(0.,1.-abs(u.x*u.y)*14.)*smoothstep(1.,.0,r);g=mix(g,vec3(1.,.35,.75),.4)+st*(.9+.5*sin(T*5.+b.w*9.));}
    else if(e==7){float f=smoothstep(.12,.0,abs(p.x-.5+.18*sin(p.y*7.+T)));g=mix(g,vec3(.25,.95,.4),.55)+f*vec3(.3,.6,.2);}
    else if(e==8){float z=abs(p.y-.5+.28*(ns(vec2(p.x*7.,floor(T*14.)+b.w*20.))-.5)*2.);g=mix(g*.6,vec3(.4,.6,1.),.35)+vec3(.8,.9,1.)*smoothstep(.09,.0,z)*1.3;}
    vec3 col=g*L*fac;
    col*=.93+.14*ns(w*.35);
    col+=g*.35*smoothstep(.75,.0,length(p-vec2(.32,.28)));
    float sw=smoothstep(.985,1.,sin((w.x+w.y*.7)*.011-T*.9));col+=sw*.35;
    float bev=smoothstep(.26,.09,d);col+=bev*.22*g*(step(p.y,.3)+step(p.x,.25));
    col*=mix(.55,1.,cut);
    col*=mix(.42,1.,smoothstep(.0,.05,dj));
    float ld=smoothstep(.06,.1,d);
    vec3 lead=vec3(.035,.03,.04)+.2*smoothstep(.03,.0,abs(d-.035))*vec3(.8,.75,.7);
    col=mix(lead,col,ld);
    if(cu>0){float ch=min(abs(p.x-p.y),abs(p.x+p.y-1.));float cl=smoothstep(.12,.08,ch);
      float lk=step(.5,fract((p.x+p.y*.0)*4.));col=mix(col*.5,mix(vec3(.16,.13,.15),vec3(.5,.42,.4),lk),cl);col+=vec3(.7,.0,.12)*(.35+.3*sin(T*4.))*smoothstep(.3,.0,d);}
    col=mix(col,vec3(dot(col,vec3(.4)))+.1,zone*.35);
    o=vec4(col,1)*c.a;return;}
  if(k==10){float n=fbm(w*.09+b.w*10.);float cr=smoothstep(.0,.05,abs(ns(p*3.+b.w*30.)-.5));
    float d=min(min(p.x,1.-p.x),min(p.y,1.-p.y));vec3 col=vec3(.34,.31,.33)*(.55+.8*n)*mix(.35,1.,cr);col+=.12*step(d,.12)*step(p.x+p.y,1.);
    col*=smoothstep(.0,.06,d);if(int(b.z)>255)col+=vec3(.5,.0,.1)*smoothstep(.3,.0,d);o=vec4(col,1)*c.a;return;}
  if(k==1){int m=int(b.z+.5)&15;float d=1.;if((m&1)==0)d=min(d,p.y);if((m&2)==0)d=min(d,1.-p.x);if((m&4)==0)d=min(d,1.-p.y);if((m&8)==0)d=min(d,p.x);
    float l=smoothstep(.11,.05,d);float a=l*.85+.13+.05*sin(T*4.);o=vec4(c.rgb*a,a*.35)*c.a;return;}
  if(k==2){float s=b.w;float d=min(p.x*(1.+s*.4)+p.y-.42,min(1.-p.x-.04,1.-p.y-.04-s*.2));float a=smoothstep(.0,.05,d);
    float gl=pow(abs(sin(b.x*2.+s*9.+w.x*.03)),8.);vec3 col=c.rgb*(.7+.5*p.y)+gl*.8;col*=mix(.3,1.,smoothstep(.02,.1,d));o=vec4(col,1)*a*c.a;return;}
  if(k==3){float a=exp(-r*r*4.5)*smoothstep(1.,.7,r);o=vec4(c.rgb*a*c.a,0);return;}
  if(k==4){float a=pow(max(0.,1.-abs(u.y)),2.2);float el=abs(u.y+.5*(ns(vec2(w.x*.05,floor(T*24.)))-.5));
    float z=smoothstep(.13,.0,el)*b.z;a=a*(.7+.5*ns(vec2(w.x*.03-T*6.,1.)))*smoothstep(1.,.8,abs(u.x));o=vec4((c.rgb*a+vec3(1)*z)*c.a,0);return;}
  if(k==5){float a=smoothstep(.09,.0,abs(r-.86))+.25*smoothstep(.5,.86,r)*step(r,.86);o=vec4(c.rgb*a*c.a,0);return;}
  if(k==6){vec2 gr=abs(fract(vec2(p.x*10.,p.y*b.z))-.5);float g=smoothstep(.46,.5,max(gr.x,gr.y));
    float L=fbm(w*.008+vec2(T*.06,-T*.05));vec3 col=mix(vec3(.028,.02,.034),c.rgb,.10*L+.02)+g*c.rgb*.13;
    col=mix(col,vec3(.2,.18,.15)+g*.1,zone*.6);
    o=vec4(col,1)*c.a;return;}
  if(k==11){o=vec4(c.rgb,1)*c.a;return;}
  if(k==9){float a=pow(max(0.,1.-abs(u.y)),3.)*smoothstep(0.,.9,p.x)*smoothstep(1.,.93,p.x);o=vec4(c.rgb*a*c.a,0);return;}
  if(k==7){vec2 t=p;t.x+=sin(t.y*7.+T*1.7)*.012*(1.-t.y);t.y+=sin(T*1.3+t.x*2.)*.008;
    vec4 s=texture(E,t);float L=.62+.7*fbm(w*.014+vec2(T*.2,-T*.16));s.rgb*=L*1.15;s.rgb=mix(s.rgb,vec3(1.,.97,.9)*s.a,b.z);
    s.rgb=mix(s.rgb,s.rgb*c.rgb*1.4,.35);o=s*c.a;return;}
  if(k==8){float n=9.;float id=b.w;vec2 ce=vec2(mod(id,n),floor(id/n));bool tr=(p.x+p.y<1.)==(b.z>.5);if(!tr)discard;
    vec4 s=texture(E,(ce+p)/n);s.rgb*=1.1+.8*pow(abs(sin(b.x*1.5+id)),6.);float e=abs(p.x+p.y-1.);s.rgb*=smoothstep(.0,.08,e);o=s*c.a;return;}
  if(k==13){float f=fbm(w*.02+vec2(T*.25,T*.08));float a=smoothstep(.0,.25,p.y)*(.82+.3*f);a=min(a,.97);vec3 col=mix(c.rgb*.18,c.rgb*.5,f);o=vec4(col*a,a)*c.a;return;}
  if(k==14){ // well frame
    vec2 px=min(p,1.-p)*b.zw;float d=min(px.x,px.y);float a=smoothstep(7.,6.,d)*step(0.,d);float hl=smoothstep(1.2,.0,abs(d-3.));
    vec3 col=vec3(.06,.05,.06)+c.rgb*(hl*(.55+.6*beat)+.05);o=vec4(col,1)*a*c.a;return;}
  o=vec4(0);
}`;
  const FS_DOWN = HEAD + `in vec2 v;out vec4 o;uniform sampler2D S;uniform vec2 px;void main(){vec3 c=vec3(0);for(int y=0;y<2;y++)for(int x=0;x<2;x++)c+=texture(S,v+(vec2(x,y)*2.-1.)*px).rgb;c*=.25;float l=max(c.r,max(c.g,c.b));o=vec4(c*smoothstep(.45,.95,l),1);}`;
  const FS_BLUR = HEAD + `in vec2 v;out vec4 o;uniform sampler2D S;uniform vec2 d;void main(){vec3 c=texture(S,v).rgb*.2;c+=(texture(S,v+d*1.4).rgb+texture(S,v-d*1.4).rgb)*.18;c+=(texture(S,v+d*3.3).rgb+texture(S,v-d*3.3).rgb)*.13;c+=(texture(S,v+d*5.6).rgb+texture(S,v-d*5.6).rgb)*.09;o=vec4(c,1);}`;
  const FS_RAY = HEAD + `in vec2 v;out vec4 o;uniform sampler2D S;uniform vec2 ctr;uniform float amt;void main(){vec3 c=texture(S,v).rgb;vec2 d=(ctr-v)*.075;vec2 p=v;float w=1.;vec3 r=vec3(0);for(int i=0;i<11;i++){p+=d;w*=.87;r+=texture(S,p).rgb*w;}o=vec4(c+r*amt,1);}`;
  const FS_OUT = HEAD + `in vec2 v;out vec4 o;uniform sampler2D S,B;uniform vec2 R;uniform vec4 W[6];uniform float T,ab,inv,bloom,dark,sat,melt;uniform vec4 fl;uniform vec2 lp;uniform vec4 br;` + NOISE + `
void main(){vec2 p=v;vec2 asp=vec2(R.x/R.y,1.);
  for(int i=0;i<6;i++){vec4 w=W[i];if(w.w<=0.)continue;vec2 d=(p-w.xy)*asp;float l=length(d);float q=(l-w.z)/.075;float f=exp(-q*q)*w.w;p-=normalize(d+1e-5)/asp*f*.045;}
  if(melt>0.)p+=melt*.012*vec2(sin(p.y*22.+T*2.3),cos(p.x*18.+T*1.9));
  vec2 c=(p-.5);float a=ab*(.4+dot(c,c)*2.);
  vec3 col=vec3(texture(S,p+c*a).r,texture(S,p).g,texture(S,p-c*a).b);
  vec3 b=texture(B,p).rgb;col+=b*bloom;
  if(dark>0.){vec2 g=v*vec2(R.x,R.y);vec2 q=abs(vec2(g.x,g.y)-br.xy)-br.zw;float ins=smoothstep(6.,-6.,max(q.x,q.y));
    float l=length((v-lp)*asp);float s=smoothstep(.24,.05,l+.012*sin(T*9.));col*=mix(1.,.015+s,dark*ins);}
  float lum=dot(col,vec3(.3,.59,.11));col=mix(vec3(lum),col,sat);
  col=mix(col,vec3(1.)-col,inv);
  col+=fl.rgb*fl.a;
  col*=1.-dot(c,c)*.75;
  col+=(h1(v*R+fract(T)*91.)-.5)*.028;
  o=vec4(col,1);}`;
  if (!gl) return null;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); return x; };
  const prog = (vs, fs) => {
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    ['q', 'A', 'B', 'C'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name; u[nm.replace('[0]', '')] = gl.getUniformLocation(p, nm); }
    return { p, u };
  };
  let P, vaoQ, vaoS, ib, enemyTex, fb = {}, W = 1, H = 1, dpr = 1, quality = 1;
  const MAX = 5000, D = new Float32Array(MAX * 12); let n = 0;
  function init() {
    P = { bg: prog(VS_Q, FS_BG), s: prog(VS_S, FS_S), down: prog(VS_Q, FS_DOWN), blur: prog(VS_Q, FS_BLUR), ray: prog(VS_Q, FS_RAY), out: prog(VS_Q, FS_OUT) };
    const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-.5, -.5, .5, -.5, -.5, .5, .5, .5]), gl.STATIC_DRAW);
    vaoQ = gl.createVertexArray(); gl.bindVertexArray(vaoQ); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    vaoS = gl.createVertexArray(); gl.bindVertexArray(vaoS); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, D.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i + 1, 1); }
    enemyTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, enemyTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); par();
    fb = {}; resize();
  }
  const par = () => { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); };
  function target(name, w, h) {
    w = Math.max(2, w | 0); h = Math.max(2, h | 0); const o = fb[name]; if (o) { gl.deleteTexture(o.t); gl.deleteFramebuffer(o.f); }
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); par();
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); fb[name] = { t, f, w, h };
  }
  function resize() {
    W = cv.clientWidth || innerWidth; H = cv.clientHeight || innerHeight; dpr = Math.min(devicePixelRatio || 1, 2) * quality;
    const w = Math.round(W * dpr), h = Math.round(H * dpr); cv.width = w; cv.height = h;
    target('sc', w, h); target('bg', W * .55 * quality, H * .55 * quality);
    for (const k of ['b1', 'b2', 'b3']) target(k, w / 4, h / 4);
  }
  cv.addEventListener('webglcontextlost', e => e.preventDefault());
  cv.addEventListener('webglcontextrestored', () => { init(); if (api.lastEnemy) api.enemy(api.lastEnemy); });
  const use = (pr, t, blend) => { gl.useProgram(pr.p); if (t) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.viewport(0, 0, t.w, t.h); } else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); } blend ? gl.enable(gl.BLEND) : gl.disable(gl.BLEND); };
  const tex = (l, t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(l, i); };
  const quad = () => { gl.bindVertexArray(vaoQ); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  const api = {
    get W() { return W; }, get H() { return H; }, get quality() { return quality; }, cv, lastEnemy: null,
    pal: [[.7, .05, .16], [.08, .2, .72], [.95, .62, .1], [1, .88, .6]], palTo: null,
    fx: { zone: 0, beat: 0, seg: 12, bright: .6, rage: 0, ab: .004, inv: 0, bloom: .8, dark: 0, sat: 1, melt: 0, rays: .16, ctr: [.5, .82], lp: [.5, .5], br: [0, 0, 1, 1], fl: [0, 0, 0, 0] },
    waves: [],
    wave(x, y, s = 1, sp = .9) { if (api.waves.length > 5) api.waves.shift(); api.waves.push({ x: x / W, y: 1 - y / H, t: 0, s, sp }); },
    setQuality(q) { quality = q; resize(); }, resize,
    enemy(c) { api.lastEnemy = c; gl.bindTexture(gl.TEXTURE_2D, enemyTex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); },
    begin() { n = 0; },
    // x,y centre in css px; kind; colour 0..1 (may exceed 1)
    put(x, y, w, h, rot, kind, par, seed, r, g, b, a) { if (n >= MAX) return; const i = n++ * 12; D[i] = x; D[i + 1] = y; D[i + 2] = w; D[i + 3] = h; D[i + 4] = rot; D[i + 5] = kind; D[i + 6] = par; D[i + 7] = seed; D[i + 8] = r; D[i + 9] = g; D[i + 10] = b; D[i + 11] = a; },
    end(T, dt) {
      const f = api.fx; if (api.palTo) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) api.pal[i][j] += (api.palTo[i][j] - api.pal[i][j]) * Math.min(1, dt * 1.6);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      let u = P.bg.u; use(P.bg, fb.bg); gl.uniform1f(u.T, T); gl.uniform1f(u.zone, f.zone); gl.uniform1f(u.beat, f.beat); gl.uniform1f(u.seg, f.seg); gl.uniform1f(u.bright, f.bright); gl.uniform1f(u.rage, f.rage);
      const m = Math.min(W, H) * .62; gl.uniform2f(u.asp, W / m, H / m); gl.uniform2f(u.ctr, f.ctr[0], f.ctr[1]); gl.uniform3fv(u.P, api.pal.flat()); quad();
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb.bg.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb.sc.f); gl.blitFramebuffer(0, 0, fb.bg.w, fb.bg.h, 0, 0, fb.sc.w, fb.sc.h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
      u = P.s.u; use(P.s, fb.sc, true); gl.uniform2f(u.R, W, H); gl.uniform1f(u.T, T); gl.uniform1f(u.zone, f.zone); gl.uniform1f(u.beat, f.beat); tex(u.E, enemyTex, 0);
      gl.bindVertexArray(vaoS); gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, n * 12); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      use(P.down, fb.b1); tex(P.down.u.S, fb.sc.t, 0); gl.uniform2f(P.down.u.px, 1 / fb.sc.w, 1 / fb.sc.h); quad();
      const bl = (a, b, x, y) => { use(P.blur, fb[b]); tex(P.blur.u.S, fb[a].t, 0); gl.uniform2f(P.blur.u.d, x / fb.b1.w, y / fb.b1.h); quad(); };
      bl('b1', 'b2', 1, 0); bl('b2', 'b1', 0, 1); bl('b1', 'b2', 2.4, 0); bl('b2', 'b1', 0, 2.4);
      use(P.ray, fb.b3); tex(P.ray.u.S, fb.b1.t, 0); gl.uniform2f(P.ray.u.ctr, f.ctr[0], f.ctr[1]); gl.uniform1f(P.ray.u.amt, f.rays); quad();
      u = P.out.u; use(P.out, null); tex(u.S, fb.sc.t, 0); tex(u.B, fb.b3.t, 1); gl.uniform2f(u.R, W, H); gl.uniform1f(u.T, T);
      const wv = new Float32Array(24); api.waves = api.waves.filter(w => (w.t += dt) < 1); api.waves.forEach((w, i) => { if (i < 6) wv.set([w.x, w.y, w.t * w.sp, w.s * (1 - w.t) * (1 - w.t)], i * 4); });
      gl.uniform4fv(u.W, wv); for (const k of ['ab', 'inv', 'bloom', 'dark', 'sat', 'melt']) gl.uniform1f(u[k], f[k]);
      gl.uniform4fv(u.fl, f.fl); gl.uniform2fv(u.lp, f.lp); gl.uniform4fv(u.br, f.br); quad();
    }
  };
  init();
  return api;
})();
