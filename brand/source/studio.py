"""Rounded solid renderer. World units are pixels at the focal plane. +Z points to camera."""
import sys,os,math
from pathlib import Path
ROOT=Path(__file__).resolve().parent


import moderngl as gl,numpy as np
from PIL import Image,ImageDraw,ImageFont
from math import sin,cos,pi
from functools import lru_cache
def clip(x):return min(1.,max(0.,x))
def e(t,a,b):
    u=clip((t-a)/(b-a));return u*u*u*(10+u*(6*u-15))
def smooth(t,a,b):
    u=clip((t-a)/(b-a));return u*u*(3-2*u)
def mix(a,b,q):return a+(b-a)*q
def mat(p=(0,0,0),rot=(0,0,0),s=1):
    a,b,c=np.radians(rot)
    sa,sb,sc=sin(a),sin(b),sin(c)
    ca,cb,cc=cos(a),cos(b),cos(c)
    return np.array([[cc*cb*s,(cc*sb*sa-sc*ca)*s,(cc*sb*ca+sc*sa)*s,p[0]],
        [sc*cb*s,(sc*sb*sa+cc*ca)*s,(sc*sb*ca-cc*sa)*s,p[1]],
        [-sb*s,cb*sa*s,cb*ca*s,p[2]],[0,0,0,1]],'f')
def geom():
    # top and bottom bevel rings on a solid with adjustable footprint
    v=[];idx=[]
    rings=[(0,1)]
    for k in range(6):
        r=(pi/2)*k/5
        rings.append((sin(r),cos(r)))
    rings.extend([(a,-b) for a,b in rings[:0:-1]])
    rings.append((0,-1))
    for j,(l,z) in enumerate(rings):
        for k in range(4):
            for i in range(13):
                a=pi/2*(k+i/12)
                x,y=cos(a),sin(a)
                v.extend([(1 if k in (0,3) else -1),(1 if k<2 else -1),x,y,l,z,1. if j==0 or j==len(rings)-1 else 0.])
                n=k*13+i
                if j:
                    base=(j-1)*52
                    b=base+(n+1)%52
                    idx.extend((base+n,b,b+52,b+52,base+n+52,base+n))
    return np.array(v,'f'),np.array(idx,'i')
VS="""#version 330
uniform mat4 model;
uniform vec4 dims;
uniform float edge;
uniform int passId;
uniform float planeZ;
in vec2 corner;
in vec2 axis;
in vec3 rim;
out vec3 pos;
out vec3 norm;
out vec2 uv;
out vec3 proj;
out vec3 local;
vec3 projectShadow(vec3 p){
 return vec3((p.xy+vec2(.42,.65)*p.z)/1570.,-p.z/3600.);
}
void main(){
 float h=sign(rim.y);
 vec2 xy=corner*(dims.xy*.5-dims.w)+axis*(dims.w-edge+edge*rim.x);
 xy*=1.-rim.z;
 float z=h*(dims.z*.5-edge)+rim.y*edge;
 local=vec3(xy,z);
 pos=(model*vec4(xy,z,1.)).xyz;
 norm=mat3(model)*vec3(axis*rim.x,rim.y);
 uv=xy/dims.xy+.5;
 proj=projectShadow(pos);
 float d=1.-pos.z/2000.;
 if (planeZ<1.)proj.z=planeZ-pos.z/21000.;
 gl_Position=passId==1?vec4(proj,1.):vec4(pos.xy/vec2(960.,540.),planeZ<1.?planeZ*d-pos.z*d/17000.:-pos.z/4000.,d);
}
"""
FS="""#version 330
in vec3 pos;
in vec3 norm;
in vec2 uv;
in vec3 proj;
in vec3 local;
uniform vec3 color;
uniform sampler2D art;
uniform sampler2D shadowmap;
uniform float time;
uniform int textureOn;
uniform int passId;
uniform float metal;
uniform float flash;
uniform float lod;
uniform vec4 dims;
out vec4 frag;
float gauss(float d,float w){return exp(-d*d/(w*w));}
float light(vec3 p) {
 vec3 v=p*.5+.5;
 if(abs(p.x)>.998||abs(p.y)>.998) return 1.;
 float z=texture(shadowmap,v.xy).r;
 float diff=clamp((v.z-z)*7200.,0.,145.);
 float pen=(5.+diff*.38)/3140.;
 float shade=0.;
 for(int i=0;i<12;i++){
    float f=float(i)+.4;
    vec2 d=vec2(cos(2.4*f),sin(2.4*f))*sqrt(f*.083333);
    float gap=v.z-texture(shadowmap,v.xy+d*pen).r;
    shade+=smoothstep(.00034,.0011,gap);
 }
 return 1.-shade*.035;
}
void main(){
 if(passId==1){frag=vec4(1.);return;}
 vec3 n=normalize(norm);
 vec3 eye=normalize(vec3(0.,0.,2000.)-pos);
 if(dot(n,eye)<-.001)discard;
 vec3 r=reflect(-eye,n);
 float fres=pow(clamp(1.-abs(dot(eye,n)),0.,1.),3.);
 float key=dot(n,normalize(vec3(-.42,-.65,1.)));
 vec3 base=color;
 float face=1.-smoothstep(.008,.07,abs(local.z/dims.z-.5));
 if(textureOn==1&&face>0.) {
    vec4 ink=texture(art,uv,lod);
    base=mix(base,ink.rgb,face*ink.a);
 }
 float shade=light(proj);
 float x=r.x*.72+r.y*.41+.12*r.z;
 float shine=gauss(x-.33,.075)*.28+gauss(r.y+.63,.14)*.65+gauss(r.x+.68,.06)*.66;
 float edge=1.-smoothstep(.01,.97,1.-smoothstep(.008,.07,abs(abs(local.z/dims.z)-.5)));
 float sweep=gauss(uv.x+uv.y*.35-flash,.14);
 vec3 c=base*(.71+.31*key+.09*(1.-uv.x-uv.y))*shade;
 c+=vec3(.20,.20,.26)*fres+vec3(.89,.94,1.)*(shine*(.046+.59*edge)*metal+.025*metal);
 c+=vec3(1.,.98,.95)*sweep*(.21+.37*edge)*metal;
 c+=vec3(.46,.54,.95)*gauss(r.y-.46,.09)*edge*.62;
 frag=vec4(c,1.);
}
"""
QUAD="""#version 330
out vec2 st;
void main(){
 vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 st=p;gl_Position=vec4(2.*p-1.,.999,1.);
}
"""
BACK="""#version 330
in vec2 st;uniform float tone;uniform float time;uniform float ground;uniform vec3 hue;
out vec4 frag;
float sq(vec2 x){return dot(x,x);}
void main(){
 vec2 q=st-.5;
 float a=sin(time*.42);
 float v=exp(-sq((q+vec2(.32,.32))*1.95));
 float b=exp(-sq((q-vec2(.33,.30))*2.34));
 float bloom=exp(-sq(q*2.));
 float beam=exp(-pow(abs((q.x+.7*q.y+.11*a)*3.),2.));
 vec3 w=vec3(.866,.879,.933)+vec3(.13,.124,.071)*v+vec3(.046,.034,.023)*beam-vec3(.070,.047,.04)*b;
 vec3 k=vec3(.015,.018,.034)+hue*(.108*bloom+.068*b+.023*beam+.055*v);
 float vivid=smoothstep(11.1,12.4,time)*(1.-smoothstep(15.1,17.8,time));
 float u=atan(q.y*1.35,q.x);
 float R=length(q*vec2(1.1,1.62));
 float f=time*2.4-u+R*6.;
 vec3 spectral=.5+.5*cos(f+vec3(.45,2.55,4.2));
 k+=spectral*exp(-pow(abs((R-.42-.14*cos(u*2.+time*2.))/.22),2.))*.128*vivid;
 k+=vec3(.36,.53,1.)*exp(-sq((q-vec2(-.31,.19))*vec2(2.2,3.6)))*.052;
 vec3 c=mix(w,k,tone);
 float sh=exp(-sq((q-vec2(0.,.338))*vec2(4.55,19.)));
 c-=ground*vec3(.115,.108,.095)*sh;
 float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
 frag=vec4(c+noise*.006,1.);
}
"""
def rgb(c):
    return tuple(b/255 for b in bytes.fromhex(c.lstrip('#')))
class Stage:
 def __init__(self,w=1920,h=1080):
    self.c=c=gl.create_standalone_context()
    print(c.info['GL_RENDERER'],flush=True)
    self.w=w;self.h=h
    self.color=c.texture((w,h),4)
    self.target=c.framebuffer([self.color],c.depth_renderbuffer((w,h)))
    self.fb=c.framebuffer([c.renderbuffer((w,h),samples=4)],c.depth_renderbuffer((w,h),samples=4))
    self.dep=c.depth_texture((1536,1536));self.dep.compare_func=''
    self.shade=c.framebuffer(depth_attachment=self.dep)
    self.bg=c.program(vertex_shader=QUAD,fragment_shader=BACK)
    self.sky=c.vertex_array(self.bg,[])
    self.program=m=c.program(vertex_shader=VS,fragment_shader=FS)
    v,i=geom()
    self.mesh=c.vertex_array(m,[(c.buffer(v),'2f 2f 3f','corner','axis','rim')],c.buffer(i))
    self.art={}
    self.add('empty',Image.new('RGBA',(1,1)))
    m['art']=0;m['shadowmap']=1
 def add(self,key,im):
    tex=self.c.texture(im.size,4,im.convert('RGBA').tobytes())
    tex.build_mipmaps();tex.anisotropy=4
    tex.repeat_x=tex.repeat_y=False
    self.art[key]=tex
 def reset(self,t):
    self.t=t;self.plane=2.;self.objects=[];self.tone=0.;self.ground=0.;self.hue=(.54,.52,1.)
 def box(self,M,dims,r,color,texture='empty',edge=4,metal=1,flash=-2,lod=0):
    if min(dims)<.01:return
    r=min(*[v*.495 for v in dims[:2]],r)
    edge=min(edge,r*.94,dims[2]*.49)
    self.objects.append((M.T.copy().tobytes(),(*dims,r),edge,rgb(color),texture,metal,flash,lod,self.plane))
 def draw(self,transparent=False):
    m=self.program;c=self.c
    c.enable(gl.DEPTH_TEST)
    for shadow in (1,0):
        if shadow:
            self.shade.use();self.shade.clear(depth=1)
            self.art['empty'].use(1)
        else:
            self.fb.use();self.fb.clear(depth=1)
            self.bg['time']=self.t;self.bg['tone']=self.tone
            self.bg['hue']=self.hue;self.bg['ground']=self.ground
            if not transparent:self.sky.render(vertices=3)
            self.dep.use(1)
        m['passId']=shadow
        for M,dims,edge,col,tx,metal,flash,lod,plane in self.objects:
            m['planeZ']=plane;m['model'].write(M);m['dims']=dims;m['edge']=edge
            if not shadow:
                m['color']=col;m['textureOn']=int(tx!='empty')
                self.art[tx].use(0)
                m['metal']=metal;m['flash']=flash;m['lod']=lod
            self.mesh.render()
    c.copy_framebuffer(self.target,self.fb)
    return self.target.read(components=4 if transparent else 3,alignment=1)
