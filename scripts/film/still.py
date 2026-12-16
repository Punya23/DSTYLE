# Atelier still lifes: tools and materials only, never a garment for sale. args: which W H spp out
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from emb import *
from arch import box as bx, lathe
A=sys.argv[sys.argv.index('--')+1:]; which,W,Hh,spp,out=A[0],int(A[1]),int(A[2]),int(A[3]),A[4]; os.makedirs(out,exist_ok=True)
s=reset(W,Hh,spp); s.view_settings.exposure=.35; M=mats(dict(threads=900,bump=.28,rough=.32,aniso=.8,sheen=.12))
def simple(n,c,r=.6,**k): m,N,L,b=mat(n,Roughness=r,**k); b.inputs['Base Color'].default_value=hexlin(c); return m
def paper(c='#EFE5D2'):
    m,N,L,b=mat('paper',Roughness=.85); tc=N.new('ShaderNodeTexCoord'); a=N.new('ShaderNodeTexNoise'); a.inputs['Scale'].default_value=55; a.inputs['Detail'].default_value=9; L.new(tc.outputs['Object'],a.inputs['Vector']); g=N.new('ShaderNodeTexNoise'); g.inputs['Scale'].default_value=2.2; g.inputs['Detail'].default_value=5; L.new(tc.outputs['Object'],g.inputs['Vector']); r=N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color=hexlin('#E2D3B8'); r.color_ramp.elements[1].color=hexlin(c); r.color_ramp.elements[0].position=.3; r.color_ramp.elements[1].position=.65; L.new(g.outputs[0],r.inputs[0]); L.new(r.outputs[0],b.inputs['Base Color']); bp=N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.5; bp.inputs['Distance'].default_value=.012; L.new(a.outputs[0],bp.inputs['Height']); L.new(bp.outputs[0],b.inputs['Normal']); return m
def wood(c1,c2):
    m,N,L,b=mat('wood',Roughness=.42); tc=N.new('ShaderNodeTexCoord'); mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(.5,6,1); n=N.new('ShaderNodeTexNoise'); n.inputs['Detail'].default_value=8; n.inputs['Distortion'].default_value=.6; r=N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color=hexlin(c1); r.color_ramp.elements[1].color=hexlin(c2); r.color_ramp.elements[0].position=.35; r.color_ramp.elements[1].position=.7; L.new(tc.outputs['Object'],mp.inputs[0]); L.new(mp.outputs[0],n.inputs['Vector']); L.new(n.outputs[0],r.inputs[0]); L.new(r.outputs[0],b.inputs['Base Color']); return m
lay=build_layout(); cx,cy=lay['c']
def needle(p,ax,k=1.0):
    z=np.r_[0,.02,.06,.14,.3,.6,1.0,1.35,1.5]; r=np.r_[.0008,.0035,.0075,.012,.0165,.019,.0195,.019,.0185]; v,f,uv=tubes(np.stack([0*z,0*z,z],-1)[None],r[None],20); o=mesh('needle',v,f,uv,M['steel']); t=np.linspace(0,2*np.pi,33); v,f,uv=tubes(np.stack([.0155*np.cos(t),0*t,1.60+.105*np.sin(t)],-1)[None],.0075,12,(0,1,0)); q=mesh('eye',v,f,uv,M['steel']); q.parent=o; o.location=p; o.rotation_mode='QUATERNION'; o.rotation_quaternion=Vector(ax).to_track_quat('Z','Y'); o.scale=(k,)*3; return np.array(p)+np.array(Vector(ax).normalized())*1.62*k
def rope(pts,r,m='gold'): v,f,uv=tubes(np.asarray(pts)[None],r,10); mesh('rope',v,f,uv,M[m] if isinstance(m,str) else m)
def spool(x,y,c,h=.62,r=.21,tilt=None):
    wd=wood('#8A6238','#C39A66'); lathe([(0,0),(r*1.25,0),(r*1.25,.05),(r*.6,.08),(r*.6,h-.08),(r*1.25,h-.05),(r*1.25,h),(r*.35,h),(r*.35,h-.1),(0,h-.1)],x,y,wd,64)
    t=np.linspace(0,1,5200); tr=26; hh=.09+(h-.18)*(np.abs((t*5)%2-1)); R=r*.78+.055*t+.0*t; a=t*2*np.pi*tr*5; v,f,uv=tubes(np.stack([x+R*np.cos(a),y+R*np.sin(a),hh],-1)[None],.0085,6); m=c if not isinstance(c,str) else zari('sp'+c,c,.42,bump=.3) ; mesh('thr',v,f,uv,m)
def silkm(n,c): m=zari(n,c,.45,bump=.35); m.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value=0; m.node_tree.nodes['Principled BSDF'].inputs['Sheen Weight'].default_value=.4; return m
flat=lambda z:(lambda x,y:np.zeros_like(np.asarray(x,float))+z)
area('key',(-4.6,3.0,4.0),(0,.2,0),1.5,460,(1,.89,.75)); area('rim',(4.5,2.5,2.4),(0,0,.1),1.2,90,(1,.86,.76)); area('fill',(0,-5,6),(0,0,0),5,90,(1,.95,.9))
area('sky',(0,1.5,7),(0,0,0),6,120,(1,.95,.9))
if which=='sketch':
    bx(-6,6,-6,6,-.2,-.02,wood('#3A2418','#6B4730'),0); X,Y,f=grid(260,300,-2.1,2.1,-2.5,2.6); Z=.035*np.exp((X-2.1)*3)*np.clip(Y+1,0,9)*.3+.10*np.exp((Y-2.6)*3.2); mesh('sheet',np.c_[X,Y,Z],f,np.c_[X,Y],paper())
    X,Y,f=grid(60,60,-3.6,-1.4,-3,.2); mesh('sheet2',np.c_[X*.96+Y*.12,Y,0*X-.012],f,np.c_[X,Y],paper('#E7DAC2'))
    gph=simple('graphite','#3B342E',.5); g=np.random.default_rng(2)
    def pen(p,r=.006,wob=.006,rep=2):
        for _ in range(rep): q=along(np.asarray(p),.02); n=len(q); w=np.convolve(g.normal(0,wob*3,(n+12)),np.ones(13)/13,'valid'); w2=np.convolve(g.normal(0,wob*3,(n+12)),np.ones(13)/13,'valid'); P_=np.c_[q[:,0]+w,q[:,1]+w2,np.full(n,.001)]; v,f,uv=tubes(P_[None],(r*(.55+.5*np.abs(np.sin(np.arange(n)*.09+g.random()*6))))[None],5); v[:,2]=v[:,2]*.25+.001; mesh('pen',v,f,uv,gph)
    S=1.25; tf=lambda q:np.stack([(q[:,0]-cx)*S-.15,(q[:,1]-cy)*S-.35],-1)
    for i,o in enumerate(lay['outs']):
        pen(tf(o),.0075); c=o.mean(0); pen(tf(c+(o-c)*.8),.004,.005,1)
        for sgm in lay['fills'][i][::7]: pen(tf(np.array([sgm[:2],sgm[2:]])),.003,.002,1)
    for v_ in lay['vines']: pen(tf(v_),.006)
    for r_ in (1.5,1.62): a=np.linspace(0,2*np.pi,200); pen(np.c_[-.15+r_*np.cos(a),.25+r_*np.sin(a)],.003,.004,1)
    pen([(-.15,-1.6),(-.15,2.2)],.0025,.002,1); pen([(-1.9,-.35),(1.6,-.35)],.0025,.002,1)
    pc=simple('lacq','#4A101F',.22,Coat_Weight=.6); a=np.arange(6)*np.pi/3
    for (z0,z1,r0,r1,m) in ((0,.16,.002,.026,gph),(.16,.50,.026,.085,wood('#C59B6C','#E2C095')),(.50,3.4,.085,.085,pc),(3.4,3.55,.087,.087,M['gold'])): v=np.r_[np.c_[r0*np.cos(a),r0*np.sin(a),np.full(6,z0)],np.c_[r1*np.cos(a),r1*np.sin(a),np.full(6,z1)],[[0,0,z0],[0,0,z1]]]; i=np.arange(6); o=mesh('pencil',v,np.r_[np.stack([i,(i+1)%6,(i+1)%6+6,i+6],-1),np.stack([i,(i+1)%6,np.full(6,12),np.full(6,12)],-1),np.stack([i+6,(i+1)%6+6,np.full(6,13),np.full(6,13)],-1)],None,m,False); o.location=(.62,.30,.035); o.rotation_euler=(0,math.radians(88.5),math.radians(-52))
    camera((.15,-3.1,4.6),(.05,.10,0),62 if W>Hh else 56,3.2,(.3,.2,0))
elif which=='cut':
    def H(x,y): x=np.asarray(x,float);y=np.asarray(y,float); u=x*.5+y*.9; r=np.clip((np.hypot(x-.1,y+.1)-1.4)/1.6,0,1); return r*r*(.30*np.exp(-3*np.sin(u*1.3)**2)+.22*np.exp(-5*np.sin(u*.8+1)**2))+.012*np.sin(x*2+y)
    X,Y,f=grid(900,900,-5,5,-4.5,5.5); mesh('silk',np.c_[X,Y,H(X,Y)],f,np.c_[X,Y]*.0714,M['silk'])
    ch=simple('chalk','#F4EEE2',.95); g=np.random.default_rng(4)
    def chalk(p,w=.022):
        q=along(np.asarray(p,float),.0045); n=len(q)*5; i=g.integers(0,len(q),n); p_=q[i]+g.normal(0,w*.5,(n,2)); bv,bf=sphere(5,3); v,f=scatter(bv,bf,np.c_[p_,H(p_[:,0],p_[:,1])+.002],.0042*g.uniform(.4,1.3,n)); mesh('ch',v,f,None,ch,False)
    t=np.linspace(0,1,80); arc=np.c_[-1.9+3.6*t,1.15-.75*np.sin(t*np.pi*.9)]; chalk(arc); chalk(arc+np.array([0,-.20]),.012); 
    for k_ in range(4): a=arc[10+k_*18]; chalk([a+(0,.10),a-(0,.32)],.012)
    chalk([(-1.5,1.6),(-1.5,-1.4)],.014)
    tc=bx(-.24,.24,-.17,.17,0,.07,ch,.03); tc.location=(1.35,1.25,float(H(1.35,1.25))+.01); tc.rotation_euler=(0,.05,.6)
    st=simple('st','#C9C9CC',.16,Metallic=1); bk=simple('bk','#15100E',.28,Coat_Weight=.5)
    import itertools
    def blade(sg):
        pv=[]; n=40; q=np.linspace(0,1,n); L_=1.9; w=.15*(1-q**2.2)+.012; z0=.07+.018*sg
        V=np.r_[np.c_[q*L_,sg*(.0*q),np.full(n,z0)],np.c_[q*L_,sg*w,np.full(n,z0+.004)],np.c_[q*L_,sg*w*.6,np.full(n,z0+.030)],np.c_[q*L_,0*q,np.full(n,z0+.034)]]; i=np.arange(n-1); F=np.concatenate([np.stack([a*n+i,a*n+i+1,((a+1)%4)*n+i+1,((a+1)%4)*n+i],-1) for a in range(4)]); o1=mesh('bl',V,F,None,st,False)
        sh=np.c_[-q*.85,-sg*(.02+.14*q**1.3),np.full(n,z0+.016)]; v,f,_=tubes(sh[None],(.055+.012*q)[None],14); o2=mesh('sh',v,f,None,st)
        a=np.linspace(0,2*np.pi,70); R=(.24,.33) if sg>0 else (.20,.23); ring=np.c_[-.85-R[1]*1.02-R[1]*np.cos(a)*1.05,-sg*(.17+R[0]*.55)+R[0]*np.sin(a),np.full(70,z0+.016)]; v,f,_=tubes(ring[None],.058,14); o3=mesh('rg',v,f,None,bk); return [o1,o2,o3]
    for sg in (1,-1):
        for o in blade(sg): o.rotation_euler=(0,0,math.radians(-33+sg*9)); o.location=(-.35,.10,.03)
    v,f=scatter(*sphere(20,12),[(0,0,0)],.055); v[:,2]*=.5; o=mesh('pv',v,f,None,M['gold']); o.location=(-.35,.10,.155)
    camera((.1,-3.5,4.2),(.0,.05,.05),58 if W>Hh else 54,3.5,(-.2,0,.1))
elif which=='thread':
    bx(-6,6,-6,6,-.2,0,wood('#4B3020','#85603F'),0)
    for x,y,c in ((-.95,.75,'#C79A52'),(-.25,1.05,silkm('b','#5E1528')),(.45,.80,silkm('p','#3A2063')),(1.12,1.12,silkm('r','#C79B93')),(-1.6,1.35,silkm('iv','#E9DDC6'))): spool(x,y,c)
    v0=set(o.name for o in bpy.data.objects); spool(0,0,'#B88A44')
    for o in [o for o in bpy.data.objects if o.name not in v0]: o.rotation_euler=(0,math.radians(90),math.radians(24)); o.location=(-.75,-.42,.27)
    e=needle((1.25,-.62,.021),(-.94,.33,.0),.95); t=np.linspace(0,1,200); P_=np.stack([e[0]+(-.45-e[0])*t+.32*np.sin(t*5.5)*(1-t)*t*3,e[1]+(-.36-e[1])*t-.42*np.sin(t*np.pi*1.6),.018+0*t],-1); rope(P_,.011)
    g=np.random.default_rng(3); n=60; bv,bf=sequin(); v,f=scatter(bv,bf,np.c_[g.normal(.55,.45,n),g.normal(-.95,.22,n),np.full(n,.012)],.045*g.uniform(.7,1.2,n),rand_tilt(n,.15)); mesh('sq',v,f,None,M['seq']); n=90; v,f=scatter(*sphere(),np.c_[g.normal(.9,.4,n),g.normal(-.35,.18,n),np.full(n,.02)],.02); mesh('bd',v,f,None,M['pearl'])
    camera((.15,-4.2,2.3),(.0,.22,.22),70 if W>Hh else 58,2.4,(-.2,-.2,.2))
elif which=='hoop':
    bx(-7,7,-7,7,-.4,-.30,wood('#3A2418','#6B4730'),0); H_=lambda x,y:.01*np.sin(np.asarray(x)*1.4+np.asarray(y))
    R=1.85; C=(0,1.45); a=np.linspace(0,2*np.pi,181)[:-1]; rr=np.linspace(0,R,260); A_,R_=np.meshgrid(a,rr); X=C[0]+R_*np.cos(A_); Y=C[1]+R_*np.sin(A_); i=np.arange(180*260).reshape(260,180); j=np.roll(i,-1,1); f=np.stack([i[:-1],j[:-1],j[1:],i[1:]],-1).reshape(-1,4); mesh('silk',np.stack([X,Y,H_(X,Y)],-1).reshape(-1,3),f,np.stack([X,Y],-1).reshape(-1,2)*.0714,M['silk'])
    g_=np.random.default_rng(2); rr=np.linspace(0,1,60); A_,R_=np.meshgrid(a,rr); wv=.16*np.sin(A_*7+1)+.10*np.sin(A_*13+2)+.06*np.sin(A_*23); X=C[0]+(R+.06+R_*1.5*(1+.25*np.sin(A_*3)))*np.cos(A_); Y=C[1]+(R+.06+R_*1.5*(1+.25*np.sin(A_*3)))*np.sin(A_); Z=-.02-.27*(1-np.exp(-R_*4))+wv*R_*np.exp(-R_*.6)*.9*(R_>0); Z=np.maximum(Z,-.295); i=np.arange(180*60).reshape(60,180); j=np.roll(i,-1,1); f=np.stack([i[:-1],j[:-1],j[1:],i[1:]],-1).reshape(-1,4); mesh('skirt',np.stack([X,Y,Z],-1).reshape(-1,3),f,np.stack([X,Y],-1).reshape(-1,2)*.0714,M['silk'])
    wd=wood('#B98B57','#DDB684'); lathe([(R-.01,-.10),(R+.07,-.10),(R+.07,.07),(R-.01,.07),(R-.01,-.10)],*C,wd,180); lathe([(R+.085,-.09),(R+.16,-.09),(R+.16,.06),(R+.085,.06),(R+.085,-.09)],*C,wd,180)
    br=simple('br','#A37B3C',.28,Metallic=1); o=bx(-.10,.10,-.05,.05,-.05,.09,br,.01); o.location=(C[0]+(R+.22)*math.cos(1.2),C[1]+(R+.22)*math.sin(1.2),0); o.rotation_euler=(0,0,1.2)
    e=Emb(H_,M); motif(e,lay,only=[0,1,2,3]); n4=lay['fills'][4]; e.lift=.056; e.threads(n4[:int(len(n4)*.55)],TR*.95,.02,'gold'); e.lift=0
    for q in (5,6): 
        oo=along(lay['outs'][q],.05); v,f=scatter(*sphere(5,3),np.c_[oo,H_(oo[:,0],oo[:,1])+.003],.0055); mesh('mk',v,f,None,simple('mk','#F1E8DA',.9),False)
    h=n4[int(len(n4)*.55)]; tp=np.array([h[0]+.02,h[1]+.02,.10]); ey=needle(tp,(.52,-.25,.55)); t=np.linspace(0,1,120)[:,None]; rope(np.array([h[0],h[1],.05])*(1-t)+ey*t+np.array([.25,.35,-.15])*np.sin(np.pi*t),TR)
    camera((.5,-2.5,4.4),(.05,1.42,0),62 if W>Hh else 58,2.8,(0,1.5,.05))
else:   # table: the founder's still life
    bx(-7,7,-7,7,-.2,0,simple('lin','#E6DAC5',.9),0); 
    for i_,(c,x,y,r_) in enumerate((('#4A101F',-1.5,.9,.10),('#321A52',-1.15,.55,-.12),('#CDA9A1',-.80,.25,.06),('#D1B68A',-.45,-.05,-.05))):
        m=silk('sw'+str(i_),hexlin(c),tuple(min(1,q*1.6) for q in hexlin(c)[:3])+(1,),threads=520,bump=.25,rough=.36,spec=(1,.9,.85,1)); X,Y,f=grid(160,160,-.62,.62,-.78,.78); g=np.random.default_rng(i_+3); zz=.02+.042*i_+.007*np.sin(X*4+g.random()*6)*np.sin(Y*3+1)+.030*np.exp(-((X-.62)/.10)**2)*(i_==3); e_=.012*np.sign(np.sin(X*90+Y*90)); e1=(np.abs(X)>.61); e2=(np.abs(Y)>.77); Xx=X+np.where(e1,e_,0); Yy=Y+np.where(e2,e_,0); o=mesh('sw',np.c_[Xx,Yy,zz],f,np.c_[X,Y]*.2,m); o.location=(x,y,0); o.rotation_euler=(0,0,r_)
    spool(1.35,1.25,'#C79A52'); spool(1.95,.85,silkm('b','#5E1528')); spool(.80,1.55,silkm('p','#3A2063'))
    tp=simple('tape','#E9C98C',.6); t=np.linspace(0,1,420); th=t*5.2*2*np.pi; rr=.10+.30*t; P_=np.stack([1.45+rr*np.cos(th),-.55+rr*np.sin(th),np.full(420,.09)],-1); T2=np.c_[np.linspace(P_[-1,0],.2,200),P_[-1,1]+.26*np.sin(np.linspace(0,4.2,200)),np.linspace(.09,.012,200)]; P_=np.r_[P_,T2[1:]]; n=len(P_); nr=np.zeros((n,3)); kk=np.clip((np.arange(n)-420)/110,0,1); nr[:,2]=np.cos(kk*np.pi/2); d_=np.gradient(P_,axis=0); d_/=np.linalg.norm(d_,axis=1,keepdims=True); nr[:,0]=-d_[:,1]*np.sin(kk*np.pi/2); nr[:,1]=d_[:,0]*np.sin(kk*np.pi/2)
    V=np.concatenate([P_+nr*.075,P_-nr*.075]); i=np.arange(n-1); o=mesh('tape',V,np.stack([i,i+1,n+i+1,n+i],-1),None,tp); sd=o.modifiers.new('s','SOLIDIFY'); sd.thickness=.006
    L_=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P_,axis=0),axis=1))]; bkm=simple('ink','#2B1C18',.7); q=np.arange(0,L_[-1],.045); ip=lambda a:np.stack([np.interp(q,L_,a[:,k]) for k in range(3)],-1); Pq,Nq,Dq=ip(P_),ip(nr),ip(d_); ln=np.where(np.arange(len(q))%5==0,.06,.032)[:,None]; up=np.cross(Dq,Nq); up*=np.sign(up[:,[2]]+1e-6); A0=Pq+Nq*.072+up*.005; A1=A0-Nq*ln; v,f,_=tubes(np.stack([A0,A1],1),.0032,4); mesh('tick',v,f,None,bkm,False); v,f,_=tubes(np.stack([A0-up*.010,A1-up*.010],1),.0032,4); mesh('tick2',v,f,None,bkm,False)
    needle((-.1,-1.02,.022),(.97,.24,0),.9); H_=lambda x,y:0*np.asarray(x)+.078; e=Emb(H_,M); 
    camera((.1,-2.5,5.0),(.28,.22,0),60 if W>Hh else 52,4,(0,.2,.05))
render(f'{out}/{which}.png'); print('FRAME',which,flush=True)
