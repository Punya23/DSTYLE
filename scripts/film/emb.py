from lib import *
import pickle
SPAC=.021; TR=.0125
def build_layout():
    """all embroidery, flat. cached because the chord search is slow"""
    c=SP+'/layout.pkl'
    if os.path.exists(c): return pickle.load(open(c,'rb'))
    W,_=satin_from_mask(SP+'/dstyle.png',6.0,SPAC*.92); W[:,[1,3]]+=.0
    B,_=satin_from_mask(SP+'/by.png',2.9,SPAC*.62); B[:,[1,3]]-=.92
    cx,cy=0,1.02; fills=[];outs=[]
    # layered lotus: broad back petals first, front petals over them, like the skirt yoke of the bridal lehenga
    for a,L,w in [(0,.80,.20),(180,.80,.20),(33,1.0,.30),(147,1.0,.30),(64,1.12,.33),(116,1.12,.33),(90,1.0,.34)]:
        a=math.radians(a); s,o=petal(cx+.10*math.cos(a),cy+.10*math.sin(a),a,L,w,SPAC*1.15,tip=.55); fills.append(s);outs.append(o)
    # scroll vines, couched cord
    vines=[]
    for sg in (1,-1):
        n=220; u=np.linspace(0,1,n); k=-.9+u*1.2+14*u**3.2; th=-.22+np.cumsum(k)/n*1.15; ds=1.75/n*(1-.45*u)
        v=np.stack([np.cumsum(np.cos(th)*ds),np.cumsum(np.sin(th)*ds)],-1); v[:,0]=cx+sg*(v[:,0]+.93); v[:,1]+=cy+.0; vines.append(v)
    d=dict(word=W,by=B,fills=fills,outs=outs,vines=vines,c=(cx,cy)); pickle.dump(d,open(c,'wb')); return d

def put(H,P):
    """drop flat embroidery points onto the cloth surface"""
    P=np.array(P,float); P[...,2]+=H(P[...,0],P[...,1]); return P

class Emb:
    def __init__(s,H,mats): s.H=H; s.m=mats; s.o=[]
    def clear(s):
        for o in s.o: 
            me=o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
        s.o=[]
    lift=0
    def threads(s,seg,r=TR,arch=.018,mat='gold',k=7):
        if len(seg)==0: return
        P=put(s.H,stitch_lines(seg,arch,k)); P[...,2]+=s.lift; v,f,uv=tubes(P,r); s.o.append(mesh('st',v,f,uv,s.m[mat]))
    def cord(s,pts,r=.02,mat='gold',z=.012):
        p=along(pts,.02); P=put(s.H,np.c_[p,np.full(len(p),z)])[None]; v,f,uv=tubes(P,r,8); s.o.append(mesh('cord',v,f,uv,s.m[mat]))
        # couching stitches over the cord
        q=along(pts,.085); d=np.gradient(q,axis=0); d/=np.linalg.norm(d,axis=1,keepdims=True)+1e-9; n=np.c_[-d[:,1],d[:,0]]*(r*1.5)
        s.threads(np.c_[q-n+d*.01,q+n-d*.01],TR*.75,r*2.1,mat)
    def beads(s,pts,step,r,mat):
        p=along(pts,step); p=p+rng.normal(0,r*.12,p.shape); n=len(p); bv,bf=sphere(); P=put(s.H,np.c_[p,np.full(n,r*.75+s.lift)])
        v,f=scatter(bv*np.array([1,1,.92]),bf,P,r*(1+rng.normal(0,.06,n)),rand_tilt(n,.5)); s.o.append(mesh('bd',v,f,None,s.m[mat]))
    def sequins(s,p,r,mat='seq'):
        if len(p)==0: return
        p=np.asarray(p); n=len(p); bv,bf=sequin(); P=put(s.H,np.c_[p,np.full(n,r*.35+s.lift)]); v,f=scatter(bv,bf,P,r,rand_tilt(n,.16)); s.o.append(mesh('sq',v,f,None,s.m[mat]))
        bv,bf=sphere(8,5); P[:,2]+=r*.1; v,f=scatter(bv,bf,P,r*.3); s.o.append(mesh('sqb',v,f,None,s.m['gold']))

def mats(silk_kw={}):
    burg=hexlin('#4A101F'); purp=hexlin('#321A52')
    g=zari('gold','#C79A52',.27); d=zari('dgold','#9E7433',.33); 
    p,N,L,b=mat('pearl',Roughness=.10); b.inputs['Base Color'].default_value=(.62,.54,.46,1); b.inputs['Coat Weight'].default_value=1; b.inputs['Coat Roughness'].default_value=.04; b.inputs['Sheen Weight'].default_value=.3; b.inputs['Sheen Tint'].default_value=(1,.85,.9,1); b.inputs['Subsurface Weight'].default_value=.15; b.inputs['Subsurface Radius'].default_value=(.02,.015,.01)
    q,N,L,b=mat('seq',Metallic=1,Roughness=.12); b.inputs['Base Color'].default_value=(.90,.74,.50,1)
    gb,N,L,b=mat('gbead',Metallic=.9,Roughness=.16); b.inputs['Base Color'].default_value=hexlin('#C9A25C')
    s,N,L,b=mat('steel',Metallic=1,Roughness=.13); b.inputs['Base Color'].default_value=(.78,.78,.80,1)
    return dict(gold=g,dgold=d,pearl=p,seq=q,steel=s,silk=silk('silk',burg,tuple(a*.5+c*.5*1.6 for a,c in zip(burg[:3],purp[:3]))+(1,),**silk_kw),gbead=gb)

def motif(e,d,fill=1.0,bead=1.0,vine=1.0,only=None):
    cx,cy=d['c']
    for i,(s,o) in enumerate(zip(d['fills'],d['outs'])):
        if only is not None and i not in only: continue
        e.lift=.014*i
        e.threads(s[:int(len(s)*fill)],TR*.95,.02,'gold' if i%2==0 else 'dgold')
        if bead>0:
            oo=o[:max(2,int(len(o)*bead))]; e.beads(oo,.041,.0185,'pearl')
            if True:
                c=o.mean(0); inner=c+(o-c)*.80; e.beads(inner[:max(2,int(len(o)*bead))],.034,.0125,'gbead')
    e.lift=0
    if vine>0:
        for v in d['vines']: e.cord(v[:max(3,int(len(v)*vine))],.017)
    if bead>0:
        a=np.linspace(0,2*np.pi,9)[:-1]; e.lift=.11; e.sequins(np.c_[cx+.105*np.cos(a),cy+.105*np.sin(a)][:max(1,int(8*bead))],.055); e.sequins([(cx,cy)],.066); e.lift=0
        for v in d['vines']:
            if vine>=1: e.sequins([v[-1]],.06)
