from studio import *

def assets(g):
 im=Image.new('RGBA',(768,768))
 d=ImageDraw.Draw(im)
 for j in range(3):
    for i in range(3):
        x=101+i*193;y=217+j*157
        d.rounded_rectangle((x,y,x+177,y+138),32,fill='#34325a' if night else '#eceafc')
 g.add('grid',im)

def logo(g, t):
    # Reveal opening shot, frozen at 1.95 s, before any panels unfold.
    pose = (-12, -19, -6) if night else (-6 + 2*sin(t*.91), 9*cos(t*.58), -4)
    M = mat((0, -242, 0), pose, .338)
    flash = 2*e(t, .05, 2.5)-.34
    g.box(M, (630, 630, 64), 139, '9270ff' if night else '6d4adb', edge=14, flash=flash)
    g.box(M@mat((0, 0, 41)), (583, 574, 29), 116, '242244' if night else 'f8f8ff',
          'grid', edge=11, flash=flash)
    for i in [-1, 1]:
        g.box(M@mat((i*147, -271, 56)), (52, 136, 57), 25,
              'd2caff' if night else '494073', edge=13, flash=flash)
    colors = ['a88dff', '67baff', '47e6ce'] if night else ['7054ec', '4889ff', '19cbb1']
    for j, color in enumerate(colors):
        g.box(M@mat((-83+86*j, -68+116*j, 68)), (283, 68, 47), 29, color,
              edge=10, flash=-.3)


night = '--midnight' in sys.argv
g=Stage(2880,1620)
assets(g)
g.reset(1.95)
logo(g,1.95)
O=mat((0,0,0),s=3.5)@mat((0,242,0))
for i,v in enumerate(g.objects):
    T=np.frombuffer(v[0],'f').reshape(4,4).T
    g.objects[i]=((O@T).T.copy().tobytes(),*v[1:])
img=Image.frombytes('RGBa',(g.w,g.h),g.draw(True)).convert('RGBA')
img=img.crop((630,0,2250,1620))
img=img.resize((1024,1024),Image.Resampling.LANCZOS)
img.save(ROOT / ('midnight.png' if night else 'render.png'))
print(img.getbbox())
