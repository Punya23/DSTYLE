# The four collection worlds. args: bridal|festive|cocktail|pret L|P W H spp out
import sys,os,json; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from arch import *
A=sys.argv[sys.argv.index('--')+1:]; world,P=A[0],A[1]=='P'; W,Hh,spp,out=int(A[2]),int(A[3]),int(A[4]),A[5]; os.makedirs(out,exist_ok=True)
s=reset(W,Hh,spp,bounces=7); bg=s.world.node_tree.nodes['Background']
def sun(D,e,col,ang=1.0):
    l=bpy.data.lights.new('sun','SUN'); l.energy=e; l.angle=math.radians(ang); l.color=col; o=bpy.data.objects.new('sun',l); bpy.context.collection.objects.link(o); o.rotation_euler=Vector(D).to_track_quat('-Z','Y').to_euler()
def point(p,e,col=(1,.62,.28),r=.012):
    l=bpy.data.lights.new('pt','POINT'); l.energy=e; l.color=col; l.shadow_soft_size=r; o=bpy.data.objects.new('pt',l); bpy.context.collection.objects.link(o); o.location=p
brass,_,_,_=mat('brass',Metallic=1,Roughness=.30,Base_Color=hexlin('#8F6A34'))
def velvet(n,c,c2):
    m,N,L,b=mat(n,Roughness=.95); b.inputs['Base Color'].default_value=hexlin(c); b.inputs['Sheen Weight'].default_value=1; b.inputs['Sheen Roughness'].default_value=.28; b.inputs['Sheen Tint'].default_value=hexlin(c2); b.inputs['Specular IOR Level'].default_value=.15; return m
def linen(n,c,tr=.45):
    m=bpy.data.materials.new(n); 
    try: m.use_nodes=True
    except Exception: pass
    N,L=m.node_tree.nodes,m.node_tree.links; N.clear(); d=N.new('ShaderNodeBsdfDiffuse'); t=N.new('ShaderNodeBsdfTranslucent'); d.inputs[0].default_value=t.inputs[0].default_value=hexlin(c); x=N.new('ShaderNodeMixShader'); x.inputs[0].default_value=tr; o=N.new('ShaderNodeOutputMaterial'); L.new(d.outputs[0],x.inputs[1]); L.new(t.outputs[0],x.inputs[2]); L.new(x.outputs[0],o.inputs[0]); return m
def candle(x,y,h,r=.028,z=0):
    w,_,_,b=mat('wax',Roughness=.45); b.inputs['Base Color'].default_value=(.82,.72,.56,1); b.inputs['Subsurface Weight'].default_value=.6; b.inputs['Subsurface Radius'].default_value=(.06,.03,.015); lathe([(0,z),(r,z),(r,z+h-.006),(r*.9,z+h),(r*.3,z+h-.008),(0,z+h-.01)],x,y,w,32)
    f=emissive('flame',(1,.55,.18,1),38); v,q=scatter(*sphere(10,8),[(x,y,z+h+.026)],.0085); v[:,2]=(v[:,2]-(z+h+.026))*2.6+z+h+.026; mesh('fl',v,q,None,f); point((x,y,z+h+.05),2.4)
def marigold(n=90):
    """one flower: whorled ruffled petals"""
    V=[];F=[];g=np.random.default_rng(1)
    for i in range(n):
        u=i/n; ph=i*2.39996; th=.15+1.45*u**.75; r=.30+.70*u; c=np.array([math.cos(ph)*math.sin(th),math.sin(ph)*math.sin(th),math.cos(th)]); t=np.array([-math.sin(ph),math.cos(ph),0]); n_=np.cross(c,t); w=.26+.08*g.random(); k=len(V)
        for a,b_,q in ((-.5,.35,0),(.5,.35,0),(1,.95,.10),(.35,1.08,-.05),(-.35,1.02,.06),(-1,.95,-.08)): V.append(c*r*b_*.95+t*w*a+n_*q*.8)
        F+= [(k,k+1,k+2,k+3),(k,k+3,k+4,k+5)]
    k=len(V); bv,bf=sphere(12,8); V=np.r_[np.array(V),bv*.74]; F=np.r_[np.array(F),bf+k]
    return V,F
def garland(p0,p1,sag,m,r=.052,step=.058):
    p0,p1=np.array(p0,float),np.array(p1,float); L=np.linalg.norm(p1-p0)+2*sag; t=np.linspace(0,1,int(L/step))[:,None]; p=p0*(1-t)+p1*t; p[:,2]-=sag*4*(t*(1-t))[:,0]; n=len(p); bv,bf=marigold(); v,f=scatter(bv,bf,p+rng.normal(0,.006,p.shape),r*rng.uniform(.85,1.15,n),rand_tilt(n,1.5)); return mesh('gar',v,f,None,m)
def flowermat(n,a,b_):
    m,N,L,b=mat(n,Roughness=.7); b.inputs['Subsurface Weight'].default_value=.25; b.inputs['Subsurface Radius'].default_value=(.02,.008,.003); z=N.new('ShaderNodeTexNoise'); z.inputs['Scale'].default_value=30; r=N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color=hexlin(a); r.color_ramp.elements[1].color=hexlin(b_); r.color_ramp.elements[0].position=.35; r.color_ramp.elements[1].position=.65; tc=N.new('ShaderNodeTexCoord'); L.new(tc.outputs['Object'],z.inputs['Vector']); L.new(z.outputs[0],r.inputs[0]); L.new(r.outputs[0],b.inputs['Base Color']); return m
def petals(cx,cy,sx,sy,n,m,z=.006,size=.030):
    g=np.random.default_rng(5); p=np.c_[g.normal(cx,sx,n),g.normal(cy,sy,n),np.full(n,z)]; b=np.array([(-.5,0,0),(0,-.45,.10),(.6,0,.22),(0,.45,.10)]); v,f=scatter(b,[(0,1,2,3)],p,size*g.uniform(.6,1.2,n),rand_tilt(n,.5)@np.array([[[math.cos(a),-math.sin(a),0],[math.sin(a),math.cos(a),0],[0,0,1]] for a in g.uniform(0,6.28,n)])); mesh('ptl',v,f,None,m)
def pile(cx,cy,sx,sy,n,m,r=.045):
    g=np.random.default_rng(int(abs(cx*100))+2); p=np.c_[g.normal(cx,sx,n),g.normal(cy,sy,n),g.uniform(.02,.07,n)]; bv,bf=marigold(); v,f=scatter(bv,bf,p,r*g.uniform(.7,1.2,n),rand_tilt(n,.6)); mesh('pile',v,f,None,m)
CUT=CUTS+'/'
if world=='bridal':
    s.view_settings.exposure=.25
    st=stone('s','#A98462','#7C5B41'); st2=stone('s2','#B8936E','#8A684C',.2); fl=stone('f','#7A5A45','#553B2D',.10,.24,1.4); vel=velvet('vel','#3B0A17','#B0455A'); pu=silk('pu',hexlin('#241039'),hexlin('#54306A'),threads=900,bump=.1,rough=.32,aniso=.7,sheen=.2,spec=(.95,.72,1,1))
    B=1.7; top=4.15
    for k in (-2,-1,0,1,2): bay(k*2*B,2.6,B,1.20,1.82,top,.6,st,st2)
    for k in (-2,-1,0,1): column(B+2*B*k,2.42,2.62,.125,st2); roundel(B+2*B*k,2.585,3.28,.30,st2)
    box(-12,12,-8,8,-.2,0,fl,0); box(-12,12,5.6,5.8,0,5,st,0); gl=emissive('gl',(1,.72,.42,1),4.0)
    for k in (-1,0,1): window(k*2*B+(.0),5.52,.62,.95,2.75,st2,gl)
    fx=.95 if not P else .05; cd_,c=card(CUT+'tassel.cut.png',fx,.4,1.74,.045,.965); cd_.visible_glossy=False
    # antique mirror, leaning
    mx=-.62 if not P else -.98; my=1.75; gm,_,_,_=mat('glass',Metallic=1,Roughness=.06,Base_Color=(.52,.46,.40,1)); t=np.linspace(0,2*np.pi,160); se=lambda a,b,q:np.stack([mx+a*np.sign(np.cos(t))*np.abs(np.cos(t))**.72,np.full(160,my)+q,1.12+b*np.sign(np.sin(t))*np.abs(np.sin(t))**.72],-1)
    R=se(.46,.92,0); ctr=np.array([[mx,my,1.12]]); V=np.r_[ctr,R]; mesh('mir',V,[(0,i+1,(i+1)%160+1,0) for i in range(0)] or [(0,i+1,(i+1)%160+1,(i+1)%160+1) for i in range(160)],None,gm,False)
    for a,b,q,r in ((.48,.94,-.01,.030),(.55,1.01,-.02,.018),(.59,1.05,-.01,.012)): v,f,_=tubes(se(a,b,q)[None],r,10,(0,1,0)); mesh('fr',v,f,None,brass)
    e=along(se(.515,.975,0)[:,[0,2]],.052); bv,bf=sphere(8,6); v,f=scatter(bv*np.array([1,.6,1]),bf,np.c_[e[:,0],np.full(len(e),my-.03),e[:,1]],.021); mesh('fb',v,f,None,brass); roundel(mx,my-.02,2.24,.15,brass)
    drape(-2.6 if not P else -1.75,-1.35 if not P else -1.15,2.28,3.1,.02,vel,4,wind=120,fold=3.4,amp=.11)
    drape(2.15 if not P else .95,3.1 if not P else 1.5,2.28,3.1,.02,vel,9,wind=160,fold=3,amp=.11)
    for x,y,h in ((-.15,.75,.20),(-.30,.95,.32),(-.02,1.0,.14),(1.95,.95,.26),(2.12,.75,.16),(1.80,.70,.10)) if not P else ((-.80,.6,.20),(-.92,.8,.32),(.86,.7,.26),(.98,.55,.15)): candle(x,y,h)
    rm=flowermat('rose','#5E0F1E','#8E2733'); pile(fx,.18,.36,.07,46,rm,.040); petals(fx,-.1,.55,.25,120,rm)
    sun((.70,.50,-.58),2.2,(1,.70,.42),1.5); bg.inputs[0].default_value=(.35,.30,.45,1); bg.inputs[1].default_value=.22; area('cw',(-1.5,-3.5,2.6),(.4,.6,1),2.2,120,(1,.78,.55)).visible_glossy=False; box(-9,9,-7.4,-7.2,0,5,st,0); area('in',(0,4.2,3.8),(0,4,0),5,60,(1,.62,.35),2)
    cam=level_cam(0,-5.4,1.30,44,0,-.026,3.2,.4) if not P else level_cam(0,-3.9,1.30,64,0,-.13,3.2,.4)
elif world=='festive':
    s.view_settings.exposure=.2
    st=stone('s','#E3CBAA','#C9A988'); st2=stone('s2','#EBD8BC','#D2B597',.2); fl=stone('f','#D3B795','#B0906E',.15,.5,1.6); ma=flowermat('mar','#D9680C','#F2A21E'); my_=flowermat('mary','#E8A20E','#F7CB3A'); pk=flowermat('pk','#C9486A','#EE9AAE'); gr,_,_,_=mat('leaf',Roughness=.5,Base_Color=(.07,.13,.03,1))
    B=1.7; top=4.15
    for k in (-2,-1,0,1,2): bay(k*2*B,2.6,B,1.20,1.82,top,.6,st,st2)
    for k in (-2,-1,0,1): column(B+2*B*k,2.42,2.62,.125,st2); roundel(B+2*B*k,2.585,3.28,.30,st2)
    box(-12,12,-8,8,-.2,0,fl,0); box(-12,12,2.0,2.4,-.1,.10,st2,.012); box(-12,12,2.3,6.5,-.1,.10,fl,0); box(-12,12,6.2,6.4,0,5,st,0); gl=emissive('gl',(1,.92,.76,1),4)
    for k in (-1,0,1): window(k*2*B,6.1,.62,.95,2.75,st2,gl)
    for k in (-1,0,1):
        x=k*2*B
        for q,(a,b) in enumerate(((-1.25,-.42),(-.42,.42),(.42,1.25))): garland((x+a,2.50,3.02),(x+b,2.50,3.02),.26,[ma,my_,ma][q])
        for q in (-1.25,-.42,.42,1.25): L_=1.15 if abs(q)>1 else .62; garland((x+q,2.48,3.02),(x+q+.001,2.48,3.02-L_),0,my_ if abs(q)<1 else ma); pile(x+q,2.48,.001,.001,1,pk,.07)
    fx=.95 if not P else .12; _,c=card(CUT+'coral.cut.png',fx,.4,1.72,.085,.825)
    pile(-1.9 if not P else -.95,1.75,.28,.16,110,ma); pile(-1.5 if not P else -.8,1.55,.22,.12,60,my_); pile(2.4 if not P else 1.1,1.7,.25,.15,90,pk,.038); petals(fx,.2,1.1,.5,240,ma); petals(fx-.4,0,1.2,.5,130,pk)
    leaves(Vector((-1.4,2.5,3.1))-Vector((.62,.60,-.52))*7,(1.3,.9,.9),430,.32,gr); sun((.62,.60,-.52),5.0,(1,.87,.70),1.1); bg.inputs[0].default_value=(.55,.68,.92,1); bg.inputs[1].default_value=.75; area('b',(-2,-3,.4),(0,2.5,2),5,100,(1,.85,.68)); area('c',(0,4.4,4),(0,4,0),8,60,(1,.85,.65),2)
    cam=level_cam(0,-5.6,1.34,44,0,-.024,4,.4) if not P else level_cam(0,-3.9,1.30,64,0,-.13,4,.4)
elif world=='cocktail':
    s.view_settings.exposure=0
    blk,N,L,b=mat('floor',Roughness=.09); b.inputs['Base Color'].default_value=(.006,.005,.006,1); b.inputs['Specular IOR Level'].default_value=.6
    wl,_,_,b=mat('wall',Roughness=.55); b.inputs['Base Color'].default_value=(.016,.012,.014,1); gp,_,_,b=mat('gr',Roughness=.18,Metallic=.85); b.inputs['Base Color'].default_value=(.06,.05,.052,1)
    box(-12,12,-8,8,-.2,0,blk,0); box(-12,12,4.6,4.8,0,8,wl,0)
    fx=.95 if not P else .08; _,c=card(CUT+'blue.cut.png',fx,.4,1.72,.040,.830)
    # sculptural monoliths and one narrow blade of light
    for x,w,y,h in ((-2.5,.55,3.2,4.4),(-1.35,.30,3.7,4.4),(2.75,.50,3.1,4.4),(3.7,.6,2.5,4.4)) if not P else ((-1.15,.35,3.2,4.4),(1.25,.35,3.0,4.4)):
        a=np.linspace(0,2*np.pi,97)[:-1]; pr=np.stack([x+w*np.cos(a)*(1+.0*a),y+w*.55*np.sin(a)],-1); V=np.r_[np.c_[pr,np.zeros(96)],np.c_[pr,np.full(96,h)]]; i=np.arange(96); mesh('mono',V,np.stack([i,(i+1)%96,(i+1)%96+96,i+96],-1),None,gp)
    e=emissive('blade',(1,.86,.80,1),16); lx=fx-.02; mesh('blade',[(lx-.035,4.4,.0),(lx+.035,4.4,.0),(lx+.035,4.4,4.2),(lx-.035,4.4,4.2)],[(0,1,2,3)],None,e,False); area('spill',(lx,4.2,2.2),(lx,0,1),.2,60,(1,.82,.80),4); area('wine',(-4.5,1.5,2.8),(-1.5,3.6,1.6),.10,150,(.75,.10,.22),3.2); area('wine2',(5,1.2,2.6),(3,3.2,1.6),1.0,90,(.62,.12,.30)); area('top',(fx,.2,4.6),(fx,.4,0),.7,50,(1,.94,.92))
    # crystal: a few faceted drops on the floor, catching the blade
    cr,_,_,b=mat('cry',Roughness=.0); b.inputs['Transmission Weight'].default_value=1; b.inputs['IOR'].default_value=1.8; g=np.random.default_rng(3); v,f=scatter(*sphere(6,4),np.c_[g.normal(fx-.1,.9,34),g.normal(1.5,.5,34),np.full(34,.014)],.016*g.uniform(.6,1.4,34),rand_tilt(34,1)); mesh('cr',v,f,None,cr,False)
    bg.inputs[0].default_value=(.02,.015,.02,1); bg.inputs[1].default_value=.25
    cam=level_cam(0,-4.75,1.16,44,0,-.038,3.2,.4) if not P else level_cam(0,-3.9,1.16,64,0,-.07,3.2,.4)
else:
    s.view_settings.exposure=.55
    wl=stone('w','#F1EADD','#E9E0D0',.06,.9,1.2); wd,N,L,b=mat('wood',Roughness=.38); tc=N.new('ShaderNodeTexCoord'); mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1.2,14,1); n_=N.new('ShaderNodeTexNoise'); n_.inputs['Detail'].default_value=6; r=N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color=hexlin('#8C6A48'); r.color_ramp.elements[1].color=hexlin('#C19A70'); r.color_ramp.elements[0].position=.35; r.color_ramp.elements[1].position=.68; L.new(tc.outputs['Object'],mp.inputs[0]); L.new(mp.outputs[0],n_.inputs['Vector']); L.new(n_.outputs[0],r.inputs[0]); L.new(r.outputs[0],b.inputs['Base Color'])
    for j in range(-40,26): 
        o=box(-9,9,j*.14+.002,(j+1)*.14-.002,-.05,rng.uniform(-.001,.001),wd,.002); o.location.x=rng.uniform(-.6,.6)
    box(-9,9,-6,4,-.2,-.051,wl,0); box(-9,9,3.4,3.6,0,5,wl,0)
    wx=-1.75 if not P else -.62; wn=emissive('day',(1,.95,.86,1),5.5); fr_,_,_,b=mat('frame',Roughness=.5); b.inputs['Base Color'].default_value=hexlin('#EDE4D3')
    mesh('day',[(wx-.75,3.385,.55),(wx+.75,3.385,.55),(wx+.75,3.385,2.95),(wx-.75,3.385,2.95)],[(0,1,2,3)],None,wn,False)
    for x in np.linspace(-.75,.75,4): box(wx+x-.02,wx+x+.02,3.30,3.39,.55,2.95,fr_,.004)
    for z in np.linspace(.55,2.95,6): box(wx-.77,wx+.77,3.31,3.39,z-.018,z+.018,fr_,.004)
    box(wx-.85,wx+.85,3.22,3.40,.46,.54,fr_,.006)
    li=linen('lin','#F3EADB',.5); drape(wx-1.15,wx-.42,3.12,3.15,.04,li,2,wind=220,fold=4,amp=.07); drape(wx+.50,wx+1.12,3.12,3.15,.04,li,6,wind=260,fold=3.4,amp=.07); v,f,_=tubes(np.array([[(wx-1.35,3.12,3.18),(wx+1.35,3.12,3.18)]]),.012,12); mesh('rod',v,f,None,brass)
    # a cutting stool with folded cloth, a framed toile on the wall
    sx=.10 if not P else 1.02; box(sx-.24,sx+.24,2.3,2.72,.50,.54,wd,.006)
    for a,b_ in ((-.2,2.34),(.2,2.34),(-.2,2.68),(.2,2.68)): box(sx+a-.016,sx+a+.016,b_-.016,b_+.016,0,.50,wd,.004)
    for i,cq in enumerate(('#4A101F','#CDA9A1','#E9DECB','#321A52')): m_,_,_,_=mat('fold'+str(i),Roughness=.8,Base_Color=hexlin(cq)); box(sx-.19+.008*i,sx+.18-.006*i,2.34,2.66,.545+.038*i,.580+.038*i,m_,.016)
    fx=1.0 if not P else .10; _,c=card(CUT+'plum.cut.png',fx,.4,1.70,.018,.945)
    sun((.66,.30,-.62) if 0 else (.60,-.52,-.55),2.6,(1,.90,.74),1.5); area('win',(wx,3.2,1.8),(fx,.3,.9),1.5,190,(1,.95,.86),2.4); area('room',(1.5,-4,3.6),(.5,1.5,1),4,150,(1,.95,.88)); bg.inputs[0].default_value=(1,.95,.88,1); bg.inputs[1].default_value=.42
    cam=level_cam(0,-4.0,1.28,44,0,.028,4,.4) if not P else level_cam(0,-3.3,1.28,73,0,-.05,4,.4)
json.dump(rect(cam,c),open(f'{out}/{world}-{A[1]}.json','w'))
for f in range(1,41): s.frame_set(f)
render(f'{out}/{world}-{A[1]}.png'); print('FRAME',world,flush=True)
