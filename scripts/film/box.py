# The Dstyle Box: a proposed packaging concept. args: L|P W H spp out frames
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from emb import *
from arch import box as bx
A=sys.argv[sys.argv.index('--')+1:]; P=A[0]=='P'; W,Hh,spp,out=int(A[1]),int(A[2]),int(A[3]),A[4]; os.makedirs(out,exist_ok=True)
fr=[]
for q in A[5].split(','): a=q.split('-'); fr+=range(int(a[0]),int(a[-1])+1)
s=reset(W,Hh,spp); s.view_settings.exposure=.60; N_=71
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def paper(n,c,foil=None,asp=1.0,fw=.5,fy=0,bump=.25,rough=.72):
    m,N,L,b=mat(n,Roughness=rough); col=hexlin(c); b.inputs['Base Color'].default_value=col; tc=N.new('ShaderNodeTexCoord'); t=N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=210; t.inputs['Detail'].default_value=5; L.new(tc.outputs['Object'],t.inputs['Vector']); h=t.outputs[0]
    if foil:
        im=bpy.data.images.load(foil); im.colorspace_settings.name='Non-Color'; ti=N.new('ShaderNodeTexImage'); ti.image=im; ti.extension='CLIP'; mp=N.new('ShaderNodeMapping'); sx=1/fw; sy=sx*im.size[0]/im.size[1]; mp.inputs['Scale'].default_value=(sx,sy,1); mp.inputs['Location'].default_value=(.5,.5-fy*sy,0); L.new(tc.outputs['Object'],mp.inputs[0]); L.new(mp.outputs[0],ti.inputs[0]); k=ti.outputs['Color']
        mx=N.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.inputs[6].default_value=col; mx.inputs[7].default_value=hexlin('#C79A52'); L.new(k,mx.inputs[0]); L.new(mx.outputs[2],b.inputs['Base Color']); L.new(k,b.inputs['Metallic'])
        r=N.new('ShaderNodeMath'); r.operation='MULTIPLY_ADD'; r.inputs[1].default_value=.24-rough; r.inputs[2].default_value=rough; L.new(k,r.inputs[0]); L.new(r.outputs[0],b.inputs['Roughness'])
        ad=N.new('ShaderNodeMath'); ad.operation='MULTIPLY_ADD'; ad.inputs[1].default_value=-2.2; L.new(k,ad.inputs[0]); L.new(t.outputs[0],ad.inputs[2]); h=ad.outputs[0]
    bp=N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=bump; bp.inputs['Distance'].default_value=.004; L.new(h,bp.inputs['Height']); L.new(bp.outputs[0],b.inputs['Normal']); return m
M=mats(dict(threads=1500,bump=.2,rough=.30,aniso=.8,sheen=.14))
ivory=paper('ivory','#F3E9D6'); lidm=paper('lid','#F3E9D6',SP+'/dstyle.png',fw=1.15); inner=paper('inner','#4A101F',bump=.1); tiss,_,_,b=mat('tissue',Roughness=.55); b.inputs['Base Color'].default_value=hexlin('#F7F0E6'); b.inputs['Transmission Weight'].default_value=.0; b.inputs['Subsurface Weight'].default_value=.5; b.inputs['Subsurface Radius'].default_value=(.05,.04,.03); b.inputs['Alpha'].default_value=.90
rib=silk('rib',hexlin('#4A101F'),hexlin('#6E2338'),threads=2600,bump=.12,rough=.30,aniso=.7,sheen=.2)
w,d,h,t=1.55,1.05,.46,.028        # half-width, half-depth, height, board
bx(-9,9,-8,9,-.3,0,paper('table','#5A1626',bump=.06,rough=.55),0)
for a in ((-w,w,-d,d,0,t),(-w,-w+t,-d,d,t,h),(w-t,w,-d,d,t,h),(-w+t,w-t,-d,-d+t,t,h),(-w+t,w-t,d-t,d,t,h)): bx(*a,ivory,.006)
for a in ((-w+t+.001,-w+t+.004,-d+t,d-t,t,h-.004),(w-t-.004,w-t-.001,-d+t,d-t,t,h-.004),(-w+t,w-t,-d+t+.001,-d+t+.004,t,h-.004),(-w+t,w-t,d-t-.004,d-t-.001,t,h-.004)): bx(*a,inner,0)
g=.012; lh=.30; L0=h-lh+.035
lid=[]
def lp(a,m,bev=.007): o=bx(*a,m,bev); lid.append(o); return o
lp((-w-g-t,w+g+t,-d-g-t,d+g+t,h+.006,h+.006+t),lidm); 
for a in ((-w-g-t,-w-g,-d-g-t,d+g+t,L0,h+.006),(w+g,w+g+t,-d-g-t,d+g+t,L0,h+.006),(-w-g,w+g,-d-g-t,-d-g,L0,h+.006),(-w-g,w+g,d+g,d+g+t,L0,h+.006)): lp(a,ivory)
# folded cloth inside, carrying the lotus from the film
cz=.255
def CH(x,y):
    x=np.asarray(x,float); y=np.asarray(y,float); ex=np.clip((np.abs(x)-1.28)/.20,0,1); ey=np.clip((np.abs(y)-.80)/.18,0,1); cr=sum(a*np.exp(-((y-b-m_*x-.03*np.sin(x*3+b*9))/w_)**2) for a,b,m_,w_ in ((.030,.62,.05,.045),(-.020,.50,.07,.05),(.022,.36,-.10,.05),(.018,-.74,.06,.04),(-.016,-.62,.03,.04),(.016,.16,.16,.06)))*(1-.6*np.exp(-((x+.62)**2+(y-.05)**2)/.35)); return cz+cr-.10*(ex**2+ey**2)+.012*np.sin(x*2.1+y)+.008*np.sin(y*5+x*1.5)-.05*np.exp(-((y+.52+.04*np.sin(x*2))/.018)**2)
X,Y,f=grid(520,360,-w+t+.01,w-t-.01,-d+t+.01,d-t-.01); mesh('cloth',np.c_[X,Y,CH(X,Y)],f,np.c_[X,Y]*.0714*1.9,M['silk'])
lay=build_layout(); k=.52; lay2=dict(lay); ox,oy=-.62,.0; c0=lay['c']
tf=lambda p:np.stack([(p[...,0]-c0[0])*k+ox,(p[...,1]-c0[1])*k+oy-.28],-1)
lay2['fills']=[np.concatenate([tf(q[:,:2]),tf(q[:,2:])],1) for q in lay['fills']]; lay2['outs']=[tf(q) for q in lay['outs']]; lay2['vines']=[]; lay2['c']=(ox,oy-.28)
import emb; emb.SPAC*=k; e=Emb(CH,M)
_th,_bd,_sq=e.threads,e.beads,e.sequins
e.threads=lambda seg,r=TR,arch=.018,mat='gold',k_=7:_th(seg,r*k,arch*k,mat); e.beads=lambda p,st,r,m:_bd(p,st*k,r*k,m); e.sequins=lambda p,r,mat='seq':_sq(((np.asarray(p)-np.array(lay2['c']))*(k if len(p)>1 else 1)+np.array(lay2['c'])),r*k,mat)
motif(e,lay2,vine=0)
# card, and the golden thread that began the film
cm=paper('card','#FBF6EC',SP+'/dstyle.png',fw=.62,bump=.2); co=bx(-.46,.46,-.30,.30,-.008,.008,cm,.003); co.location=(.66,-.02,cz+.035); co.rotation_euler=(math.radians(1.5),math.radians(-1.0),math.radians(-9))
th=np.linspace(0,1,420); pt=np.stack([.66+.60*np.cos(th*9.4+2.2)*(1-.25*th)+.05*np.sin(th*31),-.02+.40*np.sin(th*9.4+2.2)*(1-.2*th)+.03*np.cos(th*27),0*th],-1); pt[:,2]=CH(pt[:,0],pt[:,1])+.014+.045*(np.abs(pt[:,0]-.66)<.50)*(np.abs(pt[:,1]+.02)<.34); ker=np.ones(21)/21; pt[:,2]=np.convolve(np.pad(pt[:,2],10,mode='edge'),ker,'valid'); v,q_,uv=tubes(pt[None],.0085,8); mesh('thr',v,q_,uv,M['gold'])
dyn=[]
def strip(path,width,nrm,m=rib,th_=.006):
    """ribbon along a path, with a little body"""
    p=np.asarray(path,float); n=len(p); a=np.asarray(nrm,float); a=np.broadcast_to(a,p.shape); u=np.linspace(-.5,.5,9); V=p[:,None,:]+a[:,None,:]*(u*width)[None,:,None]; L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; uv=np.stack([np.broadcast_to(u*width,(n,9)),np.repeat(L[:,None],9,1)],-1); i=np.arange(n*9).reshape(n,9); f=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4); o=mesh('rib',V.reshape(-1,3),f,uv.reshape(-1,2)*.5,m); sd=o.modifiers.new('s','SOLIDIFY'); sd.thickness=th_; dyn.append(o)
def flap(sg,u):
    """one leaf of tissue, hinged at the long wall, opening outward with a curl"""
    nx,ny=90,70; a=np.linspace(-w+.05,w-.05,nx); b=np.linspace(0,1,ny); Lf=1.04 if sg>0 else .98; th0=u*math.radians(152); ang=np.zeros(ny); ang=th0*(1-.0*b)+u*.55*np.sin(np.pi*b)*np.sin(np.pi*u)-u*.5*b**2
    ds=Lf/(ny-1); Yy=np.r_[0,np.cumsum(np.cos(ang[:-1])*ds)]; Zz=np.r_[0,np.cumsum(np.sin(ang[:-1])*ds)]
    X_,B_=np.meshgrid(a,b); g_=np.random.default_rng(3+(sg>0)); cr=sum(np.abs(np.sin(X_*g_.uniform(2,9)+B_*g_.uniform(2,9)+g_.uniform(0,6)))*g_.uniform(.3,1) for _ in range(7))/7
    Y_=sg*(d-t-.02)-sg*Yy[:,None]; Z_=.415+(.012 if sg>0 else 0)+Zz[:,None]+cr*.045*(.35+u)-.02; i=np.arange(nx*ny).reshape(ny,nx); f=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4); dyn.append(mesh('tis',np.stack([X_,np.broadcast_to(Y_,X_.shape),np.broadcast_to(Z_,X_.shape)],-1).reshape(-1,3),f,None,tiss))
key=area('key',(-4.2,2.6,4.4),(0,0,.2),1.7,420,(1,.90,.78)); area('rim',(4.5,3.5,2.6),(0,0,.3),1.6,150,(1,.84,.76)); area('fill',(0,-5,5),(0,0,0),5,130,(1,.94,.88))
cam=camera((0,-5,4),(0,0,.2),60); top=h+.006+t+.004; Wr=.20
for f_ in fr:
    p=f'{out}/{f_:04d}.png'
    if os.path.exists(p): continue
    for o in dyn: me=o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    dyn.clear(); x=f_/N_; loose=ss(.06,.30,x); fall=ss(.24,.44,x); lift=ss(.38,.66,x); op=ss(.58,.86,x)
    # ribbon: the bow slips, then each half slides away from the lid
    W2=w+g+t+.004; D2=d+g+t+.004
    if lift<.999:
        n=90; q=np.linspace(0,1,n)
        for sg in (-1,1):
            path=np.array([(0,0,top),(0,sg*D2*.55,top+.002),(0,sg*D2,top),(0,sg*(D2+.006),top-.12),(0,sg*(D2+.006),.02)]); pl=along3=None
            dd=np.r_[0,np.cumsum(np.linalg.norm(np.diff(path,axis=0),axis=1))]; A_=np.stack([np.interp(q*dd[-1],dd,path[:,i]) for i in range(3)],-1)
            B_=np.stack([.35*np.sin(q*4+sg)*q+sg*.12,sg*(D2+.16+1.25*q),.012+.05*np.abs(np.sin(q*7.5+sg))*(1-q*.6)],-1); arc=np.sin(np.pi*fall)*.22*np.sin(np.pi*np.clip(q*1.1,0,1)); C_=A_*(1-fall)+B_*fall; C_[:,2]+=arc; C_[:,2]=np.maximum(C_[:,2],np.where(np.abs(C_[:,1])<D2+.004,top if lift<.02 else 0.012,.012)); strip(C_,Wr,(1,0,0))
        bow=1-loose
        if bow>.03:
            for sg in (-1,1):
                a=np.linspace(0,2*np.pi,70); R=.56*bow; lx=sg*R*(1-np.cos(a))/2*1.25; lz=.26*bow**.7*np.sin(a)*np.sin(a/2)**.8; pth=np.stack([lx,.05*sg*np.sin(a*.5)*bow+.0*a,top+.035+np.abs(lz)*1.0*(a<np.pi)+.03*(a>=np.pi)*bow],-1); strip(pth,Wr*.92,(0,1,0))
            kn=np.linspace(-np.pi*.55,np.pi*.55,20); strip(np.stack([.085*np.sin(kn),0*kn,top+.02+.075*np.cos(kn)],-1),Wr*.62,(0,1,0))
        if fall<.6:
            for sg in (-1,1):
                tl=.75+.45*loose; q2=np.linspace(0,1,60); pth=np.stack([sg*(.06+.62*tl*q2),-.10-.48*tl*q2**1.2-.0*q2,top+.02+.05*np.sin(q2*6+sg)*(1-q2)*bow+.012],-1); pth[:,2]=np.where(np.abs(pth[:,1])>D2,top-.6*(np.abs(pth[:,1])-D2),pth[:,2]); pth=pth+np.array([0,-1.6*fall,-.2*fall]); nr=np.stack([.55*np.ones(60)*sg*0+.62,np.full(60,.78)*sg*1.0,0*q2],-1); strip(pth,Wr*.92,nr/np.linalg.norm(nr,axis=1,keepdims=True))
    for o in lid: o.location=(-.9*lift**1.5,2.5*lift**1.4,1.9*lift); o.rotation_euler=(math.radians(-24)*lift,math.radians(6)*lift,0); o.hide_render=bool(lift>=.999)
    for sg in (1,-1): flap(sg,op if sg<0 else ss(.54,.80,x))
    z=ss(0,1,x); r=(1.0 if not P else 1.18)
    place(cam,(-.9*(1-z)+.0*z,(-5.5+1.75*z)*r,(3.8+1.45*z)*r),(0,-.06,.18),58 if not P else 52,5.6,(0,-.2,.42))
    render(p); print('FRAME',f_,flush=True)
