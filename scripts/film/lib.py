# Dstyle film: shared Blender helpers. Everything is generated; no external assets.
import bpy, numpy as np, math, os, sys
from mathutils import Vector, Matrix
rng=np.random.default_rng(7)
SP=os.path.dirname(os.path.abspath(__file__))
# Cut-outs of the real photographs (mask.swift -> matte.py). Kept out of git: they are derived from the private shoots.
CUTS=os.environ.get('DSTYLE_CUTS',os.path.join(SP,'cuts'))

def reset(w,h,spp=64,fps=24,transparent=False,bounces=6):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'
    p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices()
    for d in p.devices: d.use = d.type != 'CPU'   # GPU only: with the CPU on as well, a busy machine stalls every frame (30 s vs 8 s)
    c=s.cycles; c.device='GPU'; c.samples=spp; c.use_adaptive_sampling=True; c.adaptive_threshold=0.02
    c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.denoising_use_gpu=True; c.max_bounces=bounces
    c.sample_clamp_indirect=4; c.caustics_reflective=False; c.caustics_refractive=False
    s.render.use_persistent_data=True
    s.render.resolution_x=w; s.render.resolution_y=h; s.render.fps=fps
    s.render.film_transparent=transparent
    s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'
    s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA' if transparent else 'RGB'
    s.world=bpy.data.worlds.new('w'); 
    try: s.world.use_nodes=True
    except Exception: pass
    bg=s.world.node_tree.nodes['Background']; bg.inputs[0].default_value=(0.02,0.015,0.012,1); bg.inputs[1].default_value=0.4
    return s

def hexlin(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple((x/12.92 if x<=0.04045 else ((x+0.055)/1.055)**2.4) for x in c)+(1,)

def mesh(name,v,f,uv=None,mat=None,smooth=True):
    m=bpy.data.meshes.new(name); v=np.asarray(v,dtype=np.float32); f=np.asarray(f,dtype=np.int32)
    m.vertices.add(len(v)); m.vertices.foreach_set('co',v.ravel())
    k=f.shape[1]; m.loops.add(f.size); m.loops.foreach_set('vertex_index',f.ravel())
    m.polygons.add(len(f)); m.polygons.foreach_set('loop_start',np.arange(0,f.size,k,dtype=np.int32))
    if uv is not None:
        l=m.uv_layers.new(name='UVMap'); l.data.foreach_set('uv',np.asarray(uv,dtype=np.float32)[f.ravel()].ravel())
    m.update(calc_edges=True)
    if smooth: m.polygons.foreach_set('use_smooth',np.ones(len(f),dtype=bool))
    o=bpy.data.objects.new(name,m); bpy.context.collection.objects.link(o)
    if mat: m.materials.append(mat)
    return o

def grid(nx,ny,x0,x1,y0,y1):
    xs=np.linspace(x0,x1,nx); ys=np.linspace(y0,y1,ny); X,Y=np.meshgrid(xs,ys)
    i=np.arange(nx*ny).reshape(ny,nx); f=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4)
    return X.ravel(),Y.ravel(),f

def tubes(P,r,sides=6,up=(0,0,1.0)):
    """P: (n,k,3) polylines -> one mesh (verts,faces,uv). uv.x = length, uv.y = around."""
    P=np.asarray(P,float); n,k,_=P.shape; r=np.broadcast_to(np.asarray(r,float).reshape(-1,1),(n,k)) if np.ndim(r)<2 else r
    T=np.gradient(P,axis=1); T/=np.linalg.norm(T,axis=2,keepdims=True)+1e-9
    up=np.array(up,float); S=np.cross(T,up); ns=np.linalg.norm(S,axis=2,keepdims=True); S=np.where(ns>1e-3,S/(ns+1e-9),np.array([1.0,0,0])); U=np.cross(S,T)
    sides+=1; a=np.arange(sides)*2*np.pi/(sides-1)
    V=P[:,:,None,:]+r[:,:,None,None]*(np.cos(a)[None,None,:,None]*S[:,:,None,:]+np.sin(a)[None,None,:,None]*U[:,:,None,:])
    L=np.concatenate([np.zeros((n,1)),np.cumsum(np.linalg.norm(np.diff(P,axis=1),axis=2),1)],1)
    uv=np.stack([np.repeat(L[:,:,None],sides,2),np.broadcast_to(a/(2*np.pi),(n,k,sides))],-1)
    idx=np.arange(n*k*sides).reshape(n,k,sides)
    f=np.stack([idx[:,:-1,:-1],idx[:,:-1,1:],idx[:,1:,1:],idx[:,1:,:-1]],-1).reshape(-1,4)
    return V.reshape(-1,3),f,uv.reshape(-1,2)

def scatter(bv,bf,loc,scale,rot=None):
    """instance base mesh at N places, joined into one mesh"""
    loc=np.asarray(loc,float); n=len(loc); m=len(bv); scale=np.broadcast_to(np.asarray(scale,float),(n,))
    B=np.repeat(np.asarray(bv)[None],n,0)
    if rot is not None: B=np.einsum('nij,nmj->nmi',rot,B)
    V=B*scale[:,None,None]+loc[:,None,:]
    F=(np.asarray(bf)[None]+(np.arange(n)*m)[:,None,None]).reshape(-1,np.asarray(bf).shape[1])
    return V.reshape(-1,3),F

def sphere(nu=12,nv=7):
    u=np.arange(nu)*2*np.pi/nu; v=np.linspace(0.02,np.pi-0.02,nv); U,V=np.meshgrid(u,v)
    p=np.stack([np.sin(V)*np.cos(U),np.sin(V)*np.sin(U),np.cos(V)],-1).reshape(-1,3)
    i=np.arange(nu*nv).reshape(nv,nu); j=np.roll(i,-1,1); f=np.stack([i[:-1],i[1:],j[1:],j[:-1]],-1).reshape(-1,4); return p,f
def sequin(n=20):
    """slightly cupped disc with a real hole and thickness"""
    a=np.arange(n)*2*np.pi/n; R=[(.2,-.10),(.55,-.04),(1,.06),(1,.02),(.55,-.08),(.2,-.14)]
    p=np.concatenate([np.stack([r*np.cos(a),r*np.sin(a),np.full(n,z)],-1) for r,z in R]); i=np.arange(n*len(R)).reshape(len(R),n); j=np.roll(i,-1,1)
    f=np.stack([i[:-1],j[:-1],j[1:],i[1:]],-1).reshape(-1,4); return p,f
def rand_tilt(n,amt):
    ax=rng.normal(size=(n,3)); ax[:,2]*=.2; ax/=np.linalg.norm(ax,axis=1,keepdims=True); a=rng.normal(0,amt,n)
    K=np.zeros((n,3,3)); K[:,0,1]=-ax[:,2];K[:,0,2]=ax[:,1];K[:,1,0]=ax[:,2];K[:,1,2]=-ax[:,0];K[:,2,0]=-ax[:,1];K[:,2,1]=ax[:,0]
    return np.eye(3)+np.sin(a)[:,None,None]*K+(1-np.cos(a))[:,None,None]*(K@K)

# ---------- materials ----------
def mat(name,**kw):
    m=bpy.data.materials.new(name); 
    try: m.use_nodes=True
    except Exception: pass
    b=m.node_tree.nodes['Principled BSDF']
    for k,v in kw.items(): b.inputs[k.replace('_',' ')].default_value=v
    return m,m.node_tree.nodes,m.node_tree.links,b

def silk(name,col,col2,threads=120.0,bump=0.5,rough=0.34,aniso=0.75,sheen=0.12,spec=(1,.42,.44,1)):
    """satin weave: 5-harness float pattern as height + shot colour between warp and weft"""
    m,N,L,b=mat(name,Roughness=rough,Anisotropic=aniso)
    b.inputs['Specular IOR Level'].default_value=0.6; b.inputs['Sheen Weight'].default_value=sheen; b.inputs['Sheen Roughness'].default_value=0.35
    b.inputs['Sheen Tint'].default_value=tuple(min(1,c*6+0.02) for c in col[:3])+(1,); b.inputs['Specular Tint'].default_value=spec
    uv=N.new('ShaderNodeTexCoord'); sep=N.new('ShaderNodeSeparateXYZ'); L.new(uv.outputs['UV'],sep.inputs[0])
    def M(op,a,c=None,d=None):
        n=N.new('ShaderNodeMath'); n.operation=op
        for i,x in enumerate((a,c,d)):
            if x is None: continue
            if isinstance(x,(int,float)): n.inputs[i].default_value=x
            else: L.new(x,n.inputs[i])
        return n.outputs[0]
    # wobble so threads are not ruler-straight
    nz=N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=9; L.new(uv.outputs['UV'],nz.inputs['Vector'])
    w=M('MULTIPLY',M('SUBTRACT',nz.outputs[0],0.5),0.012)
    x=M('MULTIPLY',M('ADD',sep.outputs[0],w),threads); y=M('MULTIPLY',M('ADD',sep.outputs[1],w),threads)
    fx=M('FRACT',x); fy=M('FRACT',y); ix=M('FLOOR',x); iy=M('FLOOR',y)
    # weft surfaces where (ix*2+iy) mod 5 == 0
    sel=M('LESS_THAN',M('FLOORED_MODULO',M('ADD',M('MULTIPLY',ix,2),iy),5),0.5)
    prof=lambda f:M('SQRT',M('MAXIMUM',M('SUBTRACT',1,M('POWER',M('MULTIPLY',M('SUBTRACT',f,0.5),2),2)),0))
    warp=prof(fx); weft=M('MULTIPLY',prof(fy),0.9)
    h=M('ADD',M('MULTIPLY',warp,M('SUBTRACT',1,sel)),M('MULTIPLY',weft,sel))
    # fibre striation along the warp
    cs=N.new('ShaderNodeCombineXYZ'); L.new(M('MULTIPLY',x,9),cs.inputs[0]); L.new(M('MULTIPLY',y,0.5),cs.inputs[1])
    fb=N.new('ShaderNodeTexNoise'); fb.inputs['Scale'].default_value=1.0; fb.inputs['Detail'].default_value=2; L.new(cs.outputs[0],fb.inputs['Vector'])
    h=M('ADD',h,M('MULTIPLY',fb.outputs[0],0.35))
    bp=N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=bump; bp.inputs['Distance'].default_value=0.6/threads; L.new(h,bp.inputs['Height']); L.new(bp.outputs[0],b.inputs['Normal'])
    lw=N.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value=0.42
    mx=N.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.inputs[6].default_value=col; mx.inputs[7].default_value=col2; L.new(lw.outputs['Facing'],mx.inputs[0])
    mx2=N.new('ShaderNodeMix'); mx2.data_type='RGBA'; mx2.blend_type='MULTIPLY'; mx2.inputs[0].default_value=0.55
    L.new(mx.outputs[2],mx2.inputs[6]); cr=N.new('ShaderNodeCombineColor'); g=M('ADD',M('MULTIPLY',h,0.75),0.25)
    for i in range(3): L.new(g,cr.inputs[i])
    L.new(cr.outputs[0],mx2.inputs[7]); L.new(mx2.outputs[2],b.inputs['Base Color'])
    tg=N.new('ShaderNodeTangent'); tg.direction_type='UV_MAP'; L.new(tg.outputs[0],b.inputs['Tangent'])
    return m

def zari(name='zari',col='#B3945B',rough=0.3,twist=62.0,strands=5,bump=0.5):
    """metal-wrapped thread: helical wrap from the tube UVs"""
    m,N,L,b=mat(name,Metallic=0.92,Roughness=rough); b.inputs['Base Color'].default_value=hexlin(col)
    uv=N.new('ShaderNodeUVMap'); uv.uv_map='UVMap'; sep=N.new('ShaderNodeSeparateXYZ'); L.new(uv.outputs[0],sep.inputs[0])
    a=N.new('ShaderNodeMath'); a.operation='MULTIPLY_ADD'; a.inputs[1].default_value=twist; L.new(sep.outputs[0],a.inputs[0]); st=N.new('ShaderNodeMath'); st.operation='MULTIPLY'; st.inputs[1].default_value=strands; L.new(sep.outputs[1],st.inputs[0]); L.new(st.outputs[0],a.inputs[2])
    f=N.new('ShaderNodeMath'); f.operation='PINGPONG'; f.inputs[1].default_value=0.5; L.new(a.outputs[0],f.inputs[0])
    bp=N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=bump; bp.inputs['Distance'].default_value=0.0045; L.new(f.outputs[0],bp.inputs['Height']); L.new(bp.outputs[0],b.inputs['Normal'])
    oi=N.new('ShaderNodeTexNoise'); oi.inputs['Scale'].default_value=14; rp=N.new('ShaderNodeValToRGB'); L.new(oi.outputs[0],rp.inputs[0])
    c=hexlin(col); rp.color_ramp.elements[0].position=.3; rp.color_ramp.elements[1].position=.7
    rp.color_ramp.elements[0].color=tuple(x*.62 for x in c[:3])+(1,); rp.color_ramp.elements[1].color=tuple(min(1,x*1.25) for x in c[:3])+(1,)
    L.new(rp.outputs[0],b.inputs['Base Color']); return m

def area(name,loc,target,size,power,col=(1,.93,.82),size_y=None):
    l=bpy.data.lights.new(name,'AREA'); l.energy=power; l.color=col; l.size=size
    if size_y: l.shape='RECTANGLE'; l.size_y=size_y
    o=bpy.data.objects.new(name,l); bpy.context.collection.objects.link(o); o.location=loc; aim(o,target); return o
def aim(o,t):
    d=Vector(t)-Vector(o.location); o.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
def camera(loc,target,lens=85,fstop=None,focus=None,roll=0):
    c=bpy.data.cameras.new('cam'); o=bpy.data.objects.new('cam',c); bpy.context.collection.objects.link(o); bpy.context.scene.camera=o
    place(o,loc,target,lens,fstop,focus,roll); return o
def place(o,loc,target,lens=85,fstop=None,focus=None,roll=0):
    o.location=loc; aim(o,target); 
    if roll: o.rotation_euler=(o.rotation_euler.to_matrix()@Matrix.Rotation(roll,3,'Z')).to_euler()
    c=o.data; c.lens=lens; c.clip_start=0.001
    if fstop: c.dof.use_dof=True; c.dof.aperture_fstop=fstop; c.dof.aperture_blades=9; c.dof.focus_distance=(Vector(focus or target)-Vector(loc)).length
def render(path):
    bpy.context.scene.render.filepath=path; bpy.ops.render.render(write_still=True)

# ---------- embroidery ----------
def satin_from_mask(png,width,spacing,jitter=.12):
    """Real satin stitch: every stitch crosses the letter stroke along its shortest chord."""
    im=bpy.data.images.load(png); w,h=im.size; a=np.array(im.pixels[:],dtype=np.float32).reshape(h,w,4)[:,:,0]>.5; bpy.data.images.remove(im)
    A=24; ang=np.arange(A)*np.pi/A; s=width/w; ys,xs=np.nonzero(a)
    best=np.full(a.shape,1e9,np.float32); bi=np.zeros(a.shape,np.int16); off=np.zeros(a.shape,np.float32)
    for i,t in enumerate(ang):
        dx,dy=math.cos(t),math.sin(t); ln=[np.zeros(len(xs)),np.zeros(len(xs))]
        for k,sg in enumerate((1,-1)):
            alive=np.ones(len(xs),bool)
            for q in range(1,90):
                X=np.round(xs+sg*dx*q).astype(int).clip(0,w-1); Y=np.round(ys+sg*dy*q).astype(int).clip(0,h-1)
                alive&=a[Y,X]; ln[k][alive]=q
                if not alive.any(): break
        tot=ln[0]+ln[1]; cur=best[ys,xs]; m=tot<cur
        best[ys[m],xs[m]]=tot[m]; bi[ys[m],xs[m]]=i; off[ys[m],xs[m]]=(ln[0]-ln[1])[m]/2
    # medial pixels: chord midpoint is the pixel itself
    mid=np.abs(off[ys,xs])<=0.75; px,py=xs[mid],ys[mid]; order=np.lexsort((py,px)); taken=[]; out=[]
    cell={}; sp=spacing/s
    for j in order:
        x,y=px[j],py[j]; key=(int(x/sp),int(y/sp)); near=False
        for u in (-1,0,1):
            for v in (-1,0,1):
                for (X,Y) in cell.get((key[0]+u,key[1]+v),()):
                    if (X-x)**2+(Y-y)**2<sp*sp: near=True
        if near: continue
        cell.setdefault(key,[]).append((x,y)); t=ang[bi[y,x]]+rng.normal(0,.03); L=best[y,x]/2+1.2+rng.normal(0,jitter*3)
        out.append(((x-L*math.cos(t)-w/2)*s,(y-L*math.sin(t)-h/2)*s,(x+L*math.cos(t)-w/2)*s,(y+L*math.sin(t)-h/2)*s))
    return np.array(out),width*h/w

def stitch_lines(seg,arch,k=7):
    """(n,4) segments -> (n,k,3) arched threads that dive into the cloth at both ends"""
    seg=np.asarray(seg); t=np.linspace(0,1,k)[None,:]; x=seg[:,[0]]*(1-t)+seg[:,[2]]*t; y=seg[:,[1]]*(1-t)+seg[:,[3]]*t
    L=np.hypot(seg[:,2]-seg[:,0],seg[:,3]-seg[:,1])[:,None]; z=np.sin(np.pi*t)**.5*(arch+.05*L)-arch*.6
    return np.stack([x,y,np.broadcast_to(z,x.shape)],-1)

def petal(cx,cy,ang,L,W,spacing,tip=1.0):
    """leaf petal from the house's own zardozi: vein, chevron fill, beaded outline. returns segs, outline pts"""
    s=np.linspace(0,1,200); w=W*np.sin(np.pi*s**.78)**.9*(1-.25*s*tip)
    ca,sa=math.cos(ang),math.sin(ang); P=lambda a,b:(cx+a*ca-b*sa,cy+a*sa+b*ca)
    n=max(4,int(L/spacing)); segs=[]
    for i in range(n):
        u=(i+.5)/n; v=min(1,u+.16); wv=np.interp(v,s,w)*.8
        for sg in (1,-1):
            a=P(u*L,sg*.012*L); b=P(v*L,sg*wv); segs.append((*a,*b))
    up=np.array([P(a*L,b) for a,b in zip(s,w)]); dn=np.array([P(a*L,-b) for a,b in zip(s[::-1],w[::-1])]); return np.array(segs),np.concatenate([up,dn])
def along(pts,step):
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(pts,axis=0).T))]; q=np.arange(0,d[-1],step); return np.stack([np.interp(q,d,pts[:,0]),np.interp(q,d,pts[:,1])],-1)
