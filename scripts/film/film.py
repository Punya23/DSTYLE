# blender -b -P film.py -- <L|P> <W> <H> <spp> <outdir> <frames "a-b" or list>
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from emb import *
A=sys.argv[sys.argv.index('--')+1:]; asp,W,Hh,spp,out=A[0],int(A[1]),int(A[2]),int(A[3]),A[4]
fr=[]; 
for q in A[5].split(','):
    a=q.split('-'); fr+=range(int(a[0]),int(a[-1])+1,int(A[6]) if len(A)>6 else 1)
os.makedirs(out,exist_ok=True)
S1,S2,S3,END=0,54,108,200                      # shot starts; 24 fps. Silk and needle get 2.25 s each: the opening breathes before the embroidery begins
P=asp=='P'
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
eo=lambda a,b,x:1-(1-np.clip((x-a)/(b-a),0,1))**3
mix=lambda a,b,t:tuple(np.array(a)*(1-t)+np.array(b)*t)
s=reset(W,Hh,spp)
M=mats(dict(threads=1500,bump=.42,rough=.31,aniso=.82,sheen=.10))
d=build_layout(); cx,cy=d['c']

# ---- cloth -------------------------------------------------------------
def folds(x,y,t):
    wx=x+.35*np.sin(y*.7+.4+.5*t)+.15*np.sin(y*1.9); wy=y+.3*np.sin(x*.5+.4*t); u=wx*.62+wy*.95
    return np.exp(-3.2*np.sin(u*1.15+.10*np.sin(t*1.3))**2)*.55+np.exp(-5*np.sin(u*.61+1)**2)*.45+.10*np.sin(u*3.1+wx+.6*t)
class Cloth:
    flat=1; tent=0; tp=(0,0); sig=.06; settle=0; t=0
    def __call__(s,x,y):
        x=np.asarray(x,float); y=np.asarray(y,float); r=np.hypot(x/4.2,(y-.2)/2.2); m=np.clip((r-.62)/.9,0,1); m=m*m*(3-2*m)
        z=s.flat*m*folds(x,y,s.t)*1.25+.035*np.sin(x*1.1+y*.6+s.t*.7)+.02*np.sin(x*.5-y*1.7+s.t*.5)
        z+=s.settle*.10*np.sin(x*1.7-y*.8-s.t*5)*np.exp(-(x*x+y*y)/30)
        if s.tent:
            q=np.hypot(x-s.tp[0],y-s.tp[1]); z+=s.tent*np.exp(-np.sqrt(q*q+.0009)/s.sig)
        return z
H=Cloth(); e=Emb(H,M)
def S1H(x,y,t):
    wx=x+.22*np.sin(y*1.3+.3*t)+.1*np.sin(y*3.1+1); u=wx*1.5+y*.55
    f=.34*np.exp(-2.6*np.sin(u+.05*np.sin(t*2))**2)+.16*np.exp(-6*np.sin(u*1.9+.7+.04*t)**2)+.05*np.sin(u*4.3+y*.8)
    return f+.05*np.sin(y*.9+t*.8)
cloth=None
def set_cloth(fn,x0,x1,y0,y1,nx,ny,focus=None):
    global cloth
    if cloth: me=cloth.data; bpy.data.objects.remove(cloth); bpy.data.meshes.remove(me)
    X,Y,f=grid(nx,ny,x0,x1,y0,y1) if focus is None else grid(nx,ny,-1,1,-1,1)
    if focus: X=focus[0]+np.sinh(X*4.6)*.10; Y=focus[1]+np.sinh(Y*4.6)*.10   # dense where the needle goes through
    cloth=mesh('cloth',np.c_[X,Y,fn(X,Y)],f,np.c_[X,Y]*.0714,M['silk'])

# ---- needle: long taper, polished, with a real eye ----------------------
def make_needle():
    z=np.r_[0,.02,.06,.14,.3,.6,1.0,1.35,1.5]; r=np.r_[.0008,.0035,.0075,.012,.0165,.019,.0195,.019,.0185]; P_=np.stack([0*z,0*z,z],-1)[None]
    v,f,uv=tubes(P_,r[None],20); o=mesh('needle',v,f,uv,M['steel'])
    t=np.linspace(0,2*np.pi,33); ring=np.stack([.0155*np.cos(t),0*t,1.60+.105*np.sin(t)],-1)[None]; v,f,uv=tubes(ring,.0075,12,(0,1,0)); q=mesh('eye',v,f,uv,M['steel']); q.parent=o; return o
needle=make_needle(); EYE=1.62
def orient(o,tip,axis):
    o.rotation_mode='QUATERNION'; o.location=tip; o.rotation_quaternion=Vector(axis).to_track_quat('Z','Y')
threads=[]
def live_thread(pts,r=TR*1.02):
    for o in threads: me=o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    threads.clear()
    if pts is None: return
    v,f,uv=tubes(np.asarray(pts)[None],r,10); threads.append(mesh('live',v,f,uv,M['gold']))
def curve(a,b,sag,n=48):
    t=np.linspace(0,1,n)[:,None]; a=np.array(a);b=np.array(b); p=a*(1-t)+b*t; return p+np.array(sag)*np.sin(np.pi*t)*(1-.35*t)

# ---- lights --------------------------------------------------------------
key=area('key',(-5.5,3.2,3.6),(0,.4,0),1.3,560,(1,.84,.66)); rim=area('rim',(6,4,2.2),(0,.3,0),1.5,200,(1,.80,.72)); area('fill',(1.5,-6,7),(0,0,0),6,150,(1,.9,.82)); area('sky',(0,2.5,9),(0,.5,0),5,95,(1,.93,.88))
cam=camera((0,0,5),(0,0,0),85)

# ---- petal being worked ---------------------------------------------------
FRONT=6; segs=d['fills'][FRONT]; n=len(segs); start=int(n*.52)//2*2
def needle_s3(k):
    """k: continuous stitch counter. up through a, over, down through b"""
    i=min(int(k),n-1); ph=k-int(k); a=segs[i][:2]; b=segs[i][2:]; pa=np.array([*a,float(H(*a))+.09]); pb=np.array([*b,float(H(*b))+.09])
    p=pa*(1-ph)+pb*ph; p[2]+=.62*np.sin(np.pi*np.clip(ph*1.05,0,1))**1.2-.10; return i,p
def sewn(seg,u):
    """the first u (0-1) of some lettering, sewn left to right"""
    x=(seg[:,0]+seg[:,2])/2; return seg[x<=x.min()+(x.max()-x.min())*u] if u>0 else seg[:0]
for f in fr:
    if os.path.exists(f'{out}/{f:04d}.png'): continue
    t=f/24; H.t=t; H.tent=0; H.settle=0; H.flat=1; e.clear(); live_thread(None); needle.hide_render=True; needle.children[0].hide_render=True
    cam.animation_data_clear(); s.render.use_motion_blur=False
    if f<S2:                                    # 1 · silk
        u=(f-S1)/(S2-S1); set_cloth(lambda x,y:S1H(x,y,t*1.1),-2.6,2.6,-2.4,(6.5 if P else 3.4),900,(1300 if P else 900))
        key.location=(-3.2,2.6,1.15+.5*u); aim(key,(0,.2,0)); key.data.energy=230; rim.data.energy=60
        loc=mix((-.42,-1.55,.98),(.10,-1.30,.86),u); place(cam,loc,mix((-.12,.10,.2),(.20,.28,.2),u),70 if not P else 62,1.4,mix((-.1,-.15,.3),(.18,.1,.3),u))
    elif f<S3:                                  # 2 · needle
        u=(f-S2)/(S3-S2); key.location=(-4.2,2.0,2.6); aim(key,(cx,cy+.5,0)); key.data.energy=420; rim.data.energy=150
        hole=np.array([cx+.02,cy+1.46]); H.tp=tuple(hole); H.flat=.06; zb=float(H(*hole)); rise=eo(0,.30,u); drop=ss(.30,.40,u); go=ss(.30,1.15,u) if u>.30 else 0
        H.tent=.155*rise*(1-.72*drop)+.022*np.sin((u-.3)*46)*np.exp(-8*max(0,u-.30))*(u>.30); H.sig=.085-.03*drop
        set_cloth(H,0,0,0,0,1200,1200,tuple(hole))
        motif(e,d,only=[0,1,2,3,4,5]); e.lift=.014*FRONT; e.threads(segs[:start],TR*.95,.02,'gold'); e.lift=0
        # the running stitches that lead to this one, laid on bare silk
        run=[(hole[0]-.105*(j+1)-.02,hole[1]-.012*(j+1)**1.3,hole[0]-.105*(j+1)+.055,hole[1]-.012*(j+.3)**1.3) for j in range(9)]
        e.threads(np.array(run),TR,.02,'gold')
        ax=np.array([.20,.16,1.0]); ax/=np.linalg.norm(ax); z0=float(H(*hole)); tip=np.array([*hole,z0])+ax*(.004*rise+2.5*go-.004)
        orient(needle,tip,-ax); needle.hide_render=needle.children[0].hide_render=False
        eye=tip-ax*EYE
        if np.dot(eye-np.array([*hole,z0]),ax)>0: live_thread(curve([*hole,z0-.06],eye,(.16*(1-u),-.05,-.20*(1-ss(.7,1,u)))))
        key.location=(hole[0]-3.0,hole[1]+1.0,zb+1.15); aim(key,(hole[0],hole[1],zb+.05)); key.data.energy=250; rim.data.energy=170
        loc=mix((hole[0]-.30,hole[1]-1.30,zb+.52),(hole[0]-.14,hole[1]-1.62,zb+.70),u); tg=mix((hole[0]+.0,hole[1],zb+.07),(hole[0]+.04,hole[1],zb+.19),u)
        place(cam,loc,tg,85 if not P else 62,2.0,(hole[0],hole[1],zb+.08))
    else:                                       # 3 · embroidery, then one continuous pull back to the house name
        g=f-S3; G=END-S3; H.settle=np.exp(-((g-G*.62)/14)**2)*.9 if g<G*.62 else .9*np.exp(-(g-G*.62)/13)
        set_cloth(H,-8,8,(-13 if P else -6.5),(16 if P else 6.5),1100,(1500 if P else 900))
        key.location=mix((-4.2,2.0,2.6),(-5.5,3.2,3.6),ss(0,G,g)); aim(key,(0,.5,0)); key.data.energy=420+140*ss(0,G,g); rim.data.energy=200
        work=G*(.34 if P else .46); k=start+(g/work)*(n-start)*.999; done=g>=work
        motif(e,d,only=[0,1,2,3,4,5]); 
        e.lift=.014*FRONT; i,tipp=needle_s3(min(k,n-1e-3)); e.threads(segs[:i if not done else n],TR*.95,.02,'gold'); e.lift=0
        bd=ss(work*.9,work*1.35,g)
        if bd>0.02: e.lift=.014*FRONT; o=d['outs'][FRONT]; q=o[:max(3,int(len(o)*bd))]; e.beads(q,.041,.0185,'pearl'); c=o.mean(0); e.beads((c+(o-c)*.8)[:max(3,int(len(o)*bd))],.034,.0125,'gbead'); e.lift=0
        # Upright, the name is wider than the frame until the camera is nearly home: already on the silk, it was read
        # with both ends cut off for a second and a half. So there it is sewn in, and starts only once all of it fits.
        e.threads(sewn(d['word'],np.clip((g-43)/15,0,1) if P else 1),TR,.03); e.threads(sewn(d['by'],np.clip((g-55)/8,0,1) if P else 1),TR*.62,.014)
        if g<work+8:
            ax=np.array([.28,.22,1.0]); ax/=np.linalg.norm(ax); lift=max(0,g-work)*.5; tipp=tipp+ax*lift
            orient(needle,tipp,-ax*np.array([-1,-1,1]) if False else -ax); needle.hide_render=needle.children[0].hide_render=False
            orient(needle,tipp,ax); a=segs[min(i,n-1)][:2]; live_thread(curve([*a,float(H(*a))+.06],tipp+ax*EYE,(.16,-.1,-.30)))
        z=ss(2,60,g) if P else ss(G*.10,G*.80,g)**1.25      # upright settles by 7 s, wide by 7.6 s; the line shows at 7.2 s
        if not P: loc=mix((cx-.55,cy-1.5,2.05),(0,-7.05,19.4),z); tg=mix((cx,cy+.62,.12),(0,.40,0),z); ln=72+(62-72)*z
        else:     loc=mix((cx-.40,cy-2.1,3.8),(0,-6.4,27.2),z); tg=mix((cx,cy+.60,.12),(0,.34,0),z); ln=62+(58-62)*z
        place(cam,loc,tg,ln,2.4+3*z,mix((cx,cy+.75,.16),(0,.35,0),z))
    render(f'{out}/{f:04d}.png'); print('FRAME',f,flush=True)
