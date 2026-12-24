// Draws a graph with WebGL, one texture per node, following Fusion's conventions:
// premultiplied colour, y up, positions 0..1, sizes as a fraction of the frame width.
import { TOOLS, read, isMask, mainIn } from './doc.js';
const HEAD = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D A,B,M; uniform float hasA,hasB,hasM,Blend,t; uniform vec2 R;
const vec3 L=vec3(.2126,.7152,.0722); const float AR=16./9.;
float lum(vec3 c){return dot(c,L);} float ins(vec2 p){vec2 s=step(vec2(0.),p)*step(p,vec2(1.));return s.x*s.y;}
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(hash(vec2(i,3.)),hash(vec2(i+1.,3.)),f)*2.-1.;}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
mat2 rot(float d){float r=radians(d);return mat2(cos(r),-sin(r),sin(r),cos(r));}
vec4 smp(sampler2D s,vec2 p){return texture(s,clamp(p,0.,1.))*ins(p);}
vec4 fin(vec4 s,vec4 r){return mix(s,r,Blend*(hasM>.5?texture(M,uv).a:1.));}
`;
const XF = `vec2 inv(vec2 p,vec2 C,vec2 Pv,vec2 S,float a){vec2 d=(p-C)*vec2(AR,1.);d=rot(a)*d;return d/max(abs(S),1e-4)*sign(S+1e-9)/vec2(AR,1.)+Pv;}`;
const G = `uniform vec2 dir;uniform float Sz;vec4 gb(sampler2D s){vec4 c=vec4(0.);float w=0.;for(int i=-12;i<=12;i++){float x=float(i)/12.;float g=exp(-x*x*3.);c+=texture(s,clamp(uv+dir*x*Sz,0.,1.))*g;w+=g;}return c/w;}`;
const F = {
  img: `void main(){o=texture(A,uv);}`,
  blit: `uniform float mk;void main(){vec4 c=texture(A,uv);o=mk>.5?vec4(vec3(c.a),1.):c;}`,
  bg: `uniform float mode;uniform vec4 c0,c1,c2,c3;void main(){vec4 c=c0;if(mode==1.)c=mix(c0,c1,uv.x);if(mode==2.)c=mix(c2,c0,uv.y);if(mode==3.)c=mix(mix(c2,c3,uv.x),mix(c0,c1,uv.x),uv.y);c.rgb*=c.a;o=c*(hasM>.5?texture(M,uv).a:1.);}`,
  noise: `uniform float Detail,Contrast,Brightness,XScale,Angle,Seethe;uniform vec2 Center;uniform vec4 c0,c1;void main(){vec2 p=rot(Angle)*((uv-Center)*vec2(AR,1.))*XScale*1.05;float z=Seethe*3.,a=.5,s=0.,w=0.;for(int i=0;i<6;i++){float k=clamp(Detail-float(i),0.,1.);if(k<=0.)break;float zi=floor(z),zf=smoothstep(0.,1.,fract(z));float v=mix(vn(p+zi*17.3+float(i)*31.),vn(p+(zi+1.)*17.3+float(i)*31.),zf);s+=v*a*k;w+=a*k;p=p*2.03;a*=.42;}float n=clamp((w>0.?s/w-.5:0.)*1.7*Contrast+.5+Brightness,0.,1.);vec4 c=mix(vec4(c0.rgb*c0.a,c0.a),vec4(c1.rgb*c1.a,c1.a),n);o=c*(hasM>.5?texture(M,uv).a:1.);}`,
  rect: `uniform vec2 Center;uniform float Width,Height,CornerRadius,Angle,SoftEdge,BorderWidth,Solid,Invert,Level;void main(){vec2 q=rot(Angle)*((uv-Center)*vec2(1.,1./AR));vec2 h=vec2(Width,Height/AR)*.5;float r=CornerRadius*min(h.x,h.y);vec2 d=abs(q)-h+r;float s=length(max(d,0.))+min(max(d.x,d.y),0.)-r;s=Solid>.5?s-BorderWidth*.5:abs(s)-BorderWidth*.5;float e=max(SoftEdge*1.5,.0008);float k=(1.-smoothstep(-e,e,s))*step(1e-5,min(h.x,h.y));if(Invert>.5)k=1.-k;k*=Level;if(hasM>.5)k=max(k,texture(M,uv).a);o=vec4(k);}`,
  ell: `uniform vec2 Center;uniform float Width,Height,Angle,SoftEdge,BorderWidth,Solid,Invert,Level,WritePosition,WriteLength,CapStyle;void main(){vec2 q=rot(Angle)*((uv-Center)*vec2(1.,1./AR));vec2 h=max(vec2(Width,Height)*.5,1e-5);float l=length(q/h);float s=(l-1.)*l/max(length(q/(h*h)),1e-3);if(l<.001)s=-min(h.x,h.y);s=Solid>.5?s-BorderWidth*.5:abs(s)-BorderWidth*.5;float e=max(SoftEdge,.0008);float k=(1.-smoothstep(-e,e,s))*step(3e-5,min(h.x,h.y));if(WriteLength<.9999){float a=fract(atan(q.y,q.x)/6.2831853-WritePosition);k*=step(a,WriteLength);if(CapStyle>.5&&Solid<.5&&WriteLength>.0005){float p=WritePosition*6.2831853,z=p+WriteLength*6.2831853;float c=min(length(q-h*vec2(cos(p),sin(p))),length(q-h*vec2(cos(z),sin(z))))-BorderWidth*.5;k=max(k,1.-smoothstep(-e,e,c));}}if(Invert>.5)k=1.-k;k*=Level;if(hasM>.5)k=max(k,texture(M,uv).a);o=vec4(k);}`,
  merge: XF + `uniform vec2 Center;uniform float Size,Angle,mode;void main(){vec4 b=texture(A,uv)*hasA,f=smp(B,inv(uv,Center,vec2(.5),vec2(Size),Angle))*hasB;f*=Blend*(hasM>.5?texture(M,uv).a:1.)*step(1e-4,Size);vec3 n=b.rgb*(1.-f.a)+f.rgb,c=n;vec3 fu=f.a>0.?f.rgb/f.a:vec3(0.),bu=b.a>0.?b.rgb/b.a:vec3(0.);if(mode==1.)c=1.-(1.-b.rgb)*(1.-f.rgb);if(mode==2.)c=mix(b.rgb,bu*fu*b.a,f.a);if(mode==3.)c=b.rgb+f.rgb;if(mode==4.)c=mix(b.rgb,abs(bu-fu)*b.a,f.a);if(mode==5.)c=mix(b.rgb,mix(2.*bu*fu,1.-2.*(1.-bu)*(1.-fu),step(.5,bu))*b.a,f.a);o=clamp(vec4(c,max(f.a+b.a*(1.-f.a),0.)),0.,1.);}`,
  diss: `uniform float Mix;void main(){o=mix(texture(A,uv)*hasA,texture(B,uv)*hasB,Mix);}`,
  xf: XF + `uniform vec2 Center,Pivot,S;uniform float Angle,Edges;void main(){vec2 p=inv(uv,Center,Pivot,S,Angle);vec4 r=Edges<.5?smp(A,p):Edges<1.5?texture(A,fract(p)):Edges<2.5?texture(A,clamp(p,0.,1.)):texture(A,1.-abs(fract(p*.5)*2.-1.));o=fin(texture(A,uv),r*step(1e-4,min(abs(S.x),abs(S.y))));}`,
  crop: `uniform vec4 box;void main(){vec2 s=step(box.xy,uv)*step(uv,box.zw);o=texture(A,uv)*s.x*s.y;}`,
  corner: `uniform mat3 q;void main(){vec3 k=q*vec3(uv,1.);o=k.z>0.?smp(A,k.xy/k.z):vec4(0.);}`,
  blur: G + `void main(){o=gb(A);}`, mixb: `void main(){o=fin(texture(B,uv),texture(A,uv));}`,
  dblur: `uniform vec2 Center;uniform float Type,Length,Angle;void main(){vec4 c=vec4(0.);vec2 d=vec2(cos(radians(Angle)),sin(radians(Angle))*AR)*Length;for(int i=0;i<48;i++){float k=(float(i)+.5)/48.;vec2 p=uv;if(Type<.5)p=uv+d*k;else if(Type<1.5){vec2 v=(uv-Center)*vec2(AR,1.);p=(rot(Length*(k-.5)*180.)*v)/vec2(AR,1.)+Center;}else if(Type<2.5)p=uv+d*(k-.5);else p=mix(uv,Center,Length*k);c+=smp(A,p);}o=fin(texture(A,uv),c/48.);}`,
  hi: G + `uniform float Threshold;void main(){vec4 c=vec4(0.);float w=0.;for(int i=-12;i<=12;i++){float x=float(i)/12.;float g=exp(-x*x*3.);vec4 q=smp(A,uv+dir*x*Sz);c+=q*smoothstep(Threshold-.05,Threshold+.05,max(q.r,max(q.g,q.b))+.001)*g;w+=g;}o=c/w;}`,
  glow: `uniform float Gain;void main(){vec4 s=texture(B,uv),g=clamp(texture(A,uv)*Gain,0.,1.);o=fin(s,1.-(1.-s)*(1.-g));}`,
  sharp: `uniform float Amount;void main(){vec2 p=1.6/R;vec4 s=texture(A,uv);vec4 b=(texture(A,uv+vec2(p.x,0))+texture(A,uv-vec2(p.x,0))+texture(A,uv+vec2(0,p.y))+texture(A,uv-vec2(0,p.y)))*.25;vec4 r=clamp(s+(s-b)*Amount*2.,0.,1.);r.a=s.a;o=fin(s,min(r,vec4(s.a)));}`,
  bc: `uniform float Gain,Lift,Gamma,Contrast,Brightness,Saturation;void main(){vec4 s=texture(A,uv);vec3 c=s.a>0.?s.rgb/s.a:vec3(0.);c=c*Gain;c=c*(1.-Lift)+Lift;c=pow(max(c,0.),vec3(1./max(Gamma,.01)));c=(c-.5)*(1.+Contrast)+.5+Brightness;c=mix(vec3(lum(c)),c,Saturation);o=fin(s,vec4(clamp(c,0.,1.)*s.a,s.a));}`,
  cc: `uniform float WheelHue1,Saturation1,MasterRGBContrast,MasterRGBGain,MasterRGBLift,MasterRGBGamma,MasterRedGain,MasterGreenGain,MasterBlueGain;void main(){vec4 s=texture(A,uv);vec3 c=s.a>0.?s.rgb/s.a:vec3(0.);float h=WheelHue1*6.2831853;vec3 k=vec3(.57735);c=c*cos(h)+cross(k,c)*sin(h)+k*dot(k,c)*(1.-cos(h));c=(c-.5)*MasterRGBContrast+.5;c*=MasterRGBGain*vec3(MasterRedGain,MasterGreenGain,MasterBlueGain);c=c*(1.-MasterRGBLift)+MasterRGBLift;c=pow(max(c,0.),vec3(1./max(MasterRGBGamma,.01)));c=mix(vec3(lum(c)),c,Saturation1);o=fin(s,vec4(clamp(c,0.,1.)*s.a,s.a));}`,
  chan: `uniform float ToRed,ToGreen,ToBlue,ToAlpha;float ch(float k,vec4 b,vec4 f,float own){if(k<.5)return f.r;if(k<1.5)return f.g;if(k<2.5)return f.b;if(k<3.5)return f.a;if(k<4.5)return own;if(k<5.5)return b.r;if(k<6.5)return b.g;if(k<7.5)return b.b;if(k<8.5)return b.a;return own;}void main(){vec4 b=texture(A,uv)*hasA,f=hasB>.5?texture(B,uv):b;o=vec4(ch(ToRed,b,f,b.r),ch(ToGreen,b,f,b.g),ch(ToBlue,b,f,b.b),max(ch(ToAlpha,b,f,b.a),f.a));}`,
  dkey: `uniform vec3 S;uniform float Gain,LowThreshold,HighThreshold,Sp;void main(){vec4 s=texture(A,uv);vec3 c=s.rgb;float d=(c.g-max(c.r,c.b))/max(S.g-max(S.r,S.b),.05);float k=1.-clamp(d*Gain,0.,1.);k=clamp((k-LowThreshold)/max(HighThreshold-LowThreshold,.001),0.,1.);c.g=mix(c.g,min(c.g,(c.r+c.b)*.5),Sp);o=vec4(c*k,k*s.a);}`,
  lkey: `uniform float Low,High,Invert;void main(){vec4 s=texture(A,uv);float k=clamp((lum(s.rgb)-Low)/max(High-Low,.001),0.,1.);if(Invert>.5)k=1.-k;o=vec4(s.rgb*k,k*s.a);}`,
  matte: `uniform float cmb;void main(){vec4 s=texture(A,uv);float k=hasB>.5&&cmb>.5?texture(B,uv).a:s.a;o=vec4(s.rgb*(s.a>0.?k/s.a:0.),k);}`,
  disp: `uniform vec2 Center;uniform float Type,RefractionStrength,XRefraction,YRefraction,XOffset,YOffset;void main(){vec4 m=hasB>.5?texture(B,uv):vec4(.5);float v=m.r-.5;vec2 p=Type<.5?uv+(uv-Center)*v*RefractionStrength*2.:uv+(m.rg+vec2(XOffset,YOffset))*vec2(XRefraction,YRefraction);o=fin(texture(A,uv),texture(A,clamp(p,0.,1.)));}`,
  drip: `uniform vec2 Center;uniform float Amplitude,Dampening,Frequency,Phase;void main(){vec2 d=(uv-Center)*vec2(AR,1.);float r=length(d);float a=sin(r*Frequency*1.9-Phase*6.2831853)*Amplitude*.25*exp(-r*Dampening*12.);o=fin(texture(A,uv),texture(A,clamp(uv+(r>0.?d/r:vec2(0.))/vec2(AR,1.)*a,0.,1.)));}`,
  vort: `uniform vec2 Center;uniform float Size,Angle,Power;void main(){vec2 d=(uv-Center)*vec2(AR,1.);float r=length(d),k=pow(max(0.,1.-r/max(Size,.01)),Power);d=rot(Angle*k)*d;o=fin(texture(A,uv),texture(A,clamp(d/vec2(AR,1.)+Center,0.,1.)));}`,
  shad: `uniform vec2 ShadowOffset;uniform vec4 c0;void main(){vec4 s=texture(B,uv);float k=smp(A,uv-(ShadowOffset-.5)).a*c0.a;o=s+vec4(c0.rgb*k,k)*(1.-s.a);}`,
  dup: XF + `uniform vec2 Center,Pivot;uniform float Copies,XSize,Angle;void main(){vec4 c=texture(A,uv);for(int i=0;i<40;i++){if(float(i)>=Copies)break;float n=float(i)+1.;vec4 s=smp(A,inv(uv,.5+(Center-.5)*n*XSize,Pivot,vec2(pow(XSize,n)),Angle*n));c=s+c*(1.-s.a);}o=fin(texture(A,uv),c);}`,
  rays: `uniform vec2 Center;uniform float Decay,Weight,Exposure,Threshold,MergeOver;void main(){vec2 st=(uv-Center)/80.;vec2 p=uv-st*hash(uv*R);float w=1.;vec3 s=vec3(0.);for(int i=0;i<80;i++){vec4 q=smp(A,p);s+=q.rgb*smoothstep(Threshold-.05,Threshold+.05,lum(q.rgb))*w;w*=1.-Decay;p-=st*.96;}vec3 r=clamp(s/80.*Weight*Exposure*.8,0.,1.);vec4 c=vec4(r,max(r.r,max(r.g,r.b)));vec4 b=texture(A,uv);o=MergeOver>.5?vec4(1.-(1.-b.rgb)*(1.-c.rgb),max(b.a,c.a)):c;}`,
  add: `uniform float k;void main(){vec4 a=texture(A,uv)*k,b=texture(B,uv)*hasB;o=b+a*(1.-b.a);}`,
};
const hom = (tl, tr, br, bl) => { const [x0, y0] = bl, [x1, y1] = br, [x2, y2] = tr, [x3, y3] = tl, a = x1 - x2, b = x3 - x2, c = x0 - x1 + x2 - x3, d = y1 - y2, e = y3 - y2, f = y0 - y1 + y2 - y3, n = a * e - b * d || 1e-9, g = (c * e - b * f) / n, h = (a * f - c * d) / n; const [A, B, C, D, E, F2, G2, H, I] = [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1]; const v = [E * I - F2 * H, C * H - B * I, B * F2 - C * E, F2 * G2 - D * I, A * I - C * G2, C * D - A * F2, D * H - E * G2, B * G2 - A * H, A * E - B * D], z = A * v[0] + B * v[3] + C * v[6] || 1e-9, m = v.map(q => q / z); return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]; };
const MODE = { Screen: 1, Multiply: 2, LinearDodge: 3, Difference: 4, Overlay: 5 };

export class Renderer {
  constructor() {
    this.c = document.createElement('canvas'); const gl = this.gl = this.c.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false }); if (!gl) throw new Error('no webgl2');
    this.P = {}; this.T = {}; this.img = {}; this.txt = new Map(); this.w = 0;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.none = this.tex(null, 1, 1); this.size(640);
  }
  size(w) { if (w === this.w) return; this.w = w; this.h = w * 9 / 16; this.c.width = w; this.c.height = this.h; }
  prog(n) {
    if (this.P[n]) return this.P[n]; const gl = this.gl, p = gl.createProgram();
    for (const [k, s] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 p;out vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0.,1.);}'], [gl.FRAGMENT_SHADER, HEAD + F[n]]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(n + ' ' + gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const a = gl.getActiveUniform(p, i); u[a.name] = [gl.getUniformLocation(p, a.name), a.type]; } return this.P[n] = { p, u };
  }
  tex(src, w, h) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); if (src) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); return t; }
  target(k) { k = this.w + k; if (this.T[k]) return this.T[k]; const gl = this.gl, t = this.tex(null, this.w, this.h), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return this.T[k] = { t, f }; }
  pass(n, tg, tx, U = {}) {
    const gl = this.gl, { p, u } = this.prog(n); gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, tg?.f || null); gl.viewport(0, 0, this.w, this.h); let k = 0;
    const V = { Blend: 1, ...U, R: [this.w, this.h], hasA: tx.A ? 1 : 0, hasB: tx.B ? 1 : 0, hasM: tx.M ? 1 : 0 };
    for (const [m, [l, y]] of Object.entries(u)) { const v = V[m]; if (y === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, tx[m] || this.none); gl.uniform1i(l, k++); } else if (y === gl.FLOAT) gl.uniform1f(l, +v || 0); else if (y === gl.FLOAT_VEC2) gl.uniform2fv(l, v || [0, 0]); else if (y === gl.FLOAT_VEC3) gl.uniform3fv(l, v || [0, 0, 0]); else if (y === gl.FLOAT_VEC4) gl.uniform4fv(l, v || [0, 0, 0, 0]); else gl.uniformMatrix3fv(l, false, v); }
    gl.drawArrays(gl.TRIANGLES, 0, 3); return tg?.t;
  }
  load(url) { if (!this.img[url]) { const o = this.img[url] = {}; o.p = new Promise(r => { const i = new Image(); if (!/^(data|blob):/.test(url)) i.crossOrigin = 'anonymous'; i.onload = () => { try { const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const s = Math.min(1280 / i.width, 720 / i.height), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 640 - i.width * s / 2, 360 - i.height * s / 2, i.width * s, i.height * s); o.t = this.tex(c); } catch (e) { console.warn(e); } r(); }; i.onerror = r; i.src = url; }); } return this.img[url]; }
  text(v) {
    const key = JSON.stringify([this.w, v]); if (this.txt.has(key)) { const t = this.txt.get(key); this.txt.delete(key); this.txt.set(key, t); return t; }
    const c = this.tc ||= document.createElement('canvas'), W = this.w, H = this.h; if (c.width !== W) { c.width = W; c.height = H; } const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
    const em = v.Size * W * .587, gap = (v.CharacterSpacing - 1) * v.Size * W, lines = String(v.StyledText).split('\n'), all = lines.join('').length; x.font = `700 ${em}px "Open Sans", Arial, sans-serif`; x.fillStyle = `rgb(${[v.Red1, v.Green1, v.Blue1].map(q => Math.round(Math.max(0, Math.min(1, q)) * 255))})`;
    x.translate(v.Center[0] * W, (1 - v.Center[1]) * H); x.rotate(-v.AngleZ * Math.PI / 180); const lh = em * 1.36 * v.LineSpacing; let n = 0; const lo = Math.round(v.Start * all), hi = Math.round(v.End * all);
    lines.forEach((l, i) => { const ch = [...l], y = (i - (lines.length - 1) / 2) * lh + em * .357; let px = -(x.measureText(l).width + gap * Math.max(0, ch.length - 1)) / 2; if (Math.abs(gap) < .01 && lo === 0 && hi >= all) { x.fillText(l, px, y); n += ch.length; return; } ch.forEach((k, j) => { const w0 = x.measureText(l.slice(0, j)).width; if (n >= lo && n < hi) x.fillText(k, px + w0 + gap * j, y); n++; }); });
    const t = this.tex(c); this.txt.set(key, t); if (this.txt.size > 260) { const [k, o] = this.txt.entries().next().value; this.gl.deleteTexture(o); this.txt.delete(k); } return t;
  }
  // returns { Name: texture }, every node evaluated at frame f
  render(doc, f, media, errs, scope = '') {
    const out = {}, busy = new Set(); let count = 0;
    const go = (n, fr, tag) => {
      const t = doc.tools[n]; if (!t) return null; const id = n + tag; if (id in out) return out[id]; if (busy.has(id) || ++count > 700) return null; busy.add(id);
      const io = TOOLS[t.id], w = k => t.in[k]?.src ? go(t.in[k].src, fr, tag) : null, tg = () => this.target(scope + id), tmp = k => this.target('~' + k), v = {};
      if (io) for (const k in io[1]) v[k] = read(doc, n, k, fr, 0, tag ? null : errs); const M = w('EffectMask'), rgba = p => [v[p + 'Red'], v[p + 'Green'], v[p + 'Blue'], v[p + 'Alpha'] ?? 1]; let A = io ? w(mainIn(t.id)) : null, r = null; const B = w('Foreground');
      const two = (src, sz, name = 'blur', U = {}) => { sz = Math.max(sz, .00001); this.pass(name, tmp('h'), { A: src }, { dir: [1, 0], Sz: sz, ...U }); return this.pass('blur', tmp('v'), { A: tmp('h').t }, { dir: [0, 16 / 9], Sz: sz }); };
      switch (t.id) {
        case 'MediaIn': r = this.load(media?.[n] || 'img/card.png').t || null; break;
        case 'MediaOut': r = A; break;
        case 'Background': r = this.pass('bg', tg(), { M }, { mode: { Horizontal: 1, Vertical: 2, Corner: 3 }[v.Type] || 0, c0: rgba('TopLeft'), c1: rgba('TopRight'), c2: rgba('BottomLeft'), c3: rgba('BottomRight') }); break;
        case 'TextPlus': r = this.text(v); if (M) r = this.pass('merge', tg(), { B: r, M }, { Center: [.5, .5], Size: 1 }); break;
        case 'FastNoise': r = this.pass('noise', tg(), { M }, { ...v, Seethe: v.Seethe + v.SeetheRate * fr / 24, c0: rgba('Color1'), c1: rgba('Color2') }); break;
        case 'RectangleMask': r = this.pass('rect', tg(), { M }, v); break; case 'EllipseMask': r = this.pass('ell', tg(), { M }, v); break;
        case 'Merge': r = this.pass('merge', tg(), { A, B, M }, { ...v, mode: MODE[v.ApplyMode] || 0 }); break;
        case 'Dissolve': r = this.pass('diss', tg(), { A, B }, v); break;
        case 'Trails': { for (let i = 7; i >= 0; i--) { const s = go(t.in.Input?.src, Math.max(0, fr - i * 1.5), tag + '-' + i); if (s) { const d = i % 2 ? tmp('tA') : tmp('tB'); this.pass('add', d, { A: r, B: s }, { k: v.Gain }); r = d.t; } } if (r) r = this.pass('img', tg(), { A: r }); break; }
        case 'TimeSpeed': r = go(t.in.Input?.src, Math.max(0, (fr - v.Delay) * v.Speed), tag + '*'); break; case 'TimeStretcher': r = go(t.in.Input?.src, v.SourceTime, tag + '*'); break;
        default: if (!io || !A) { r = A || (io ? null : go(Object.values(t.in).find(i => i.src && !isMask(doc.tools[i.src]))?.src, fr, tag)); break; }
          if (t.id === 'Transform') r = this.pass('xf', tg(), { A, M }, { ...v, S: v.UseSizeAndAspect ? [v.Size * v.Aspect, v.Size] : [v.XSize, v.YSize] });
          else if (t.id === 'Crop') r = this.pass('crop', tg(), { A }, { box: [v.XOffset / 1280, v.YOffset / 720, (v.XOffset + v.XSize) / 1280, (v.YOffset + v.YSize) / 720] });
          else if (t.id === 'CameraShake') { const k = fr / 24 * v.Speed * 4, z = v.Randomness + .3, N = x => Math.sin(x * 1.7) * .6 + Math.sin(x * 2.9 + 1) * .4; r = this.pass('xf', tg(), { A }, { Center: [.5 + (N(k) + z * .5 * N(k * 2.7 + 9)) * v.XDeviation * .09 * v.OverallStrength, .5 + (N(k + 40) + z * .5 * N(k * 2.9 + 71)) * v.YDeviation * .09 * v.OverallStrength], Pivot: [.5, .5], S: [1, 1], Angle: N(k * .8 + 90) * v.RotationDeviation * 5 * v.OverallStrength }); }
          else if (t.id === 'CornerPositioner') r = this.pass('corner', tg(), { A }, { q: hom(v.TopLeft, v.TopRight, v.BottomRight, v.BottomLeft) });
          else if (t.id === 'Blur') { two(A, v.XBlurSize / 450); r = this.pass('mixb', tg(), { A: tmp('v').t, B: A, M }, v); }
          else if (t.id === 'SoftGlow' || t.id === 'Glow') { two(A, v.XGlowSize / 640, 'hi', { Threshold: v.Threshold ?? -1 }); r = this.pass('glow', tg(), { A: tmp('v').t, B: A, M }, { ...v, Gain: t.id === 'Glow' ? v.Glow * 2 : v.Gain }); }
          else if (t.id === 'Shadow') { two(A, v.Softness * 2); r = this.pass('shad', tg(), { A: tmp('v').t, B: A }, { ...v, c0: rgba('') }); }
          else if (t.id === 'DeltaKeyer') r = this.pass('dkey', tg(), { A, M }, { ...v, S: [v.BackgroundRed, v.BackgroundGreen, v.BackgroundBlue], Sp: v.SpillMethod === 'None' ? 0 : v.SpillSuppression });
          else r = this.pass({ DirectionalBlur: 'dblur', Sharpen: 'sharp', BrightnessContrast: 'bc', ColorCorrector: 'cc', ChannelBoolean: 'chan', LumaKeyer: 'lkey', MatteControl: 'matte', Displace: 'disp', Drip: 'drip', Vortex: 'vort', 'Fuse.Duplicate': 'dup', 'Fuse.OCLRays': 'rays' }[t.id], tg(), { A, B, M }, { ...v, cmb: v.MatteCombine });
      }
      busy.delete(id); return out[id] = r;
    };
    for (const n in doc.tools) go(n, f, ''); return out;
  }
  draw(tex, cv, mask, bg) { const x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height); if (bg) { x.fillStyle = bg; x.fillRect(0, 0, cv.width, cv.height); } if (!tex) return; this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null); this.gl.clearColor(0, 0, 0, 0); this.pass('blit', null, { A: tex }, { mk: mask ? 1 : 0 }); x.imageSmoothingQuality = 'high'; x.drawImage(this.c, 0, 0, cv.width, cv.height); }
}
