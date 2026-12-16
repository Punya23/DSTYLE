from lib import *
from bpy_extras.object_utils import world_to_camera_view
def stone(name,c1='#C69B70',c2='#A97C52',bump=.35,rough=.82,scale=3.0):
    m,N,L,b=mat(name,Roughness=rough); tc=N.new('ShaderNodeTexCoord')
    a=N.new('ShaderNodeTexNoise'); a.inputs['Scale'].default_value=scale; a.inputs['Detail'].default_value=8; a.inputs['Roughness'].default_value=.62; L.new(tc.outputs['Object'],a.inputs['Vector'])
    r=N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.32; r.color_ramp.elements[1].position=.70; r.color_ramp.elements[0].color=hexlin(c2); r.color_ramp.elements[1].color=hexlin(c1); L.new(a.outputs[0],r.inputs[0])
    g=N.new('ShaderNodeTexNoise'); g.inputs['Scale'].default_value=95; g.inputs['Detail'].default_value=4; L.new(tc.outputs['Object'],g.inputs['Vector'])
    ao=N.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value=.12; mx=N.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=.65; L.new(r.outputs[0],mx.inputs[6]); L.new(ao.outputs['Color'],mx.inputs[7]); L.new(mx.outputs[2],b.inputs['Base Color'])
    ad=N.new('ShaderNodeMath'); ad.operation='MULTIPLY_ADD'; ad.inputs[1].default_value=.4; L.new(g.outputs[0],ad.inputs[0]); L.new(a.outputs[0],ad.inputs[2])
    bp=N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=bump; bp.inputs['Distance'].default_value=.02; L.new(ad.outputs[0],bp.inputs['Height']); L.new(bp.outputs[0],b.inputs['Normal']); return m
def box(x0,x1,y0,y1,z0,z1,m,bev=.008):
    v=[(x,y,z) for z in (z0,z1) for y in (y0,y1) for x in (x0,x1)]; f=[(0,2,3,1),(4,5,7,6),(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5)]
    o=mesh('box',v,f,None,m,False)
    if bev: q=o.modifiers.new('b','BEVEL'); q.width=bev; q.segments=2
    return o
def arch_curve(w,hs,lobes=7,point=.30,cusp=.115,n=420):
    t=np.linspace(0,np.pi,n); R=w*(1+point*np.sin(t)**5); s=np.abs(np.sin(lobes*t)); r=R*(1-cusp*(1-s)**1.35)
    e=np.clip(np.minimum(t,np.pi-t)/.10,0,1); r=r*e+R*(1-e)*1.0
    return np.stack([r*np.cos(t),hs+r*np.sin(t)],-1)
def bay(cx,y,B,w,hs,top,depth,m,m2=None,lobes=7,mould=3):
    """one arcade bay: pierced wall, reveal, stepped archivolts"""
    c=arch_curve(w,hs,lobes); leg=np.linspace(0,hs,14)[:-1]
    inn=np.concatenate([np.stack([np.full(13,c[0,0]),leg],-1),c,np.stack([np.full(13,c[-1,0]),leg[::-1]],-1)])
    out=[]
    for x,z in inn:
        if z<=hs: out.append((math.copysign(B,x),z)); continue
        dx,dz=x,(z-hs)+1e-6; k=min(B/abs(dx) if abs(dx)>1e-6 else 1e9,(top-hs)/dz); out.append((dx*k,hs+dz*k))
    out=np.array(out); n=len(inn); M=[inn*(1-a)+out*a for a in (0,.5,1)]
    F=np.concatenate(M); V=np.concatenate([np.c_[F[:,0]+cx,np.full(len(F),y),F[:,1]],np.c_[inn[:,0]+cx,np.full(n,y+depth),inn[:,1]],np.c_[out[:,0]+cx,np.full(n,y+depth),out[:,1]]])
    i=np.arange(n-1); q=[]
    for a in (0,1): q.append(np.stack([a*n+i,a*n+i+1,(a+1)*n+i+1,(a+1)*n+i],-1))
    q.append(np.stack([i+1,i,3*n+i,3*n+i+1],-1)); q.append(np.stack([3*n+i,4*n+i,4*n+i+1,3*n+i+1],-1))
    mesh('bay',V,np.concatenate(q),None,m,False)
    for k in range(mould):
        o=.05+.065*k; d=inn.copy(); d[:,0]*=1+o/w; cc=(d[:,1]>hs); d[cc,1]=hs+(d[cc,1]-hs)*(1+o/w)
        v,f,uv=tubes(np.c_[d[:,0]+cx,np.full(n,y-.012),d[:,1]][None],.026-.006*k,8,(0,1,0)); mesh('mould',v,f,None,m2 or m)
def lathe(prof,cx,cy,m,n=64,flute=0,fl=(0,0)):
    p=np.array(prof,float); a=np.arange(n)*2*np.pi/n; R=np.repeat(p[:,[0]],n,1)
    if flute: k=(p[:,1]>fl[0])&(p[:,1]<fl[1]); R[k]*=1-.055*np.abs(np.sin(a*flute/2))[None,:]**.6
    V=np.stack([cx+R*np.cos(a),cy+R*np.sin(a),np.repeat(p[:,[1]],n,1)],-1).reshape(-1,3); i=np.arange(n*len(p)).reshape(len(p),n); j=np.roll(i,-1,1)
    return mesh('lathe',V,np.stack([i[:-1],j[:-1],j[1:],i[1:]],-1).reshape(-1,4),None,m)
def column(cx,cy,h,r,m):
    z=np.linspace(.62,h-.55,40); body=[(r*(1.0-.10*((q-.62)/(h-1.17))+.03*np.sin(np.pi*(q-.62)/(h-1.17))),q) for q in z]
    prof=[(0,0),(r*1.75,0),(r*1.75,.14),(r*1.6,.16),(r*1.6,.22),(r*1.25,.27),(r*1.5,.33),(r*1.62,.40),(r*1.45,.47),(r*1.12,.52),(r*1.2,.56),(r*1.0,.60)]+body+[(r*1.08,h-.53),(r*1.02,h-.50),(r*1.25,h-.42),(r*1.55,h-.32),(r*1.7,h-.26),(r*1.35,h-.22),(r*1.85,h-.12),(r*1.85,h),(0,h)]
    lathe(prof,cx,cy,m,96,16,(.62,h-.56))
    # carved lotus petals round base and capital
    for z0,s,up in ((.30,r*1.1,1),(h-.40,r*1.05,1)):
        a=np.arange(16)*2*np.pi/16; bv,bf=sphere(8,6); rot=np.array([[[math.cos(q),-math.sin(q),0],[math.sin(q),math.cos(q),0],[0,0,1]] for q in a])
        v,f=scatter(bv*np.array([.16,.30,.62]),bf,np.c_[cx+r*1.38*np.cos(a),cy+r*1.38*np.sin(a),np.full(16,z0)],s,rot); mesh('pet',v,f,None,m)
def frieze(x0,x1,y,z,m,step=.17,s=.085):
    x=np.arange(x0,x1,step); bv,bf=sphere(10,7); b=bv*np.array([.72,.35,1.0]); b[:,0]*=np.clip(1.15-.75*np.clip(b[:,2],0,1)**1.6,0,9)
    v,f=scatter(b,bf,np.c_[x,np.full(len(x),y),np.full(len(x),z)],s); mesh('fr',v,f,None,m)
    v,f=scatter(sphere(8,6)[0],sphere(8,6)[1],np.c_[x+step/2,np.full(len(x),y),np.full(len(x),z-.06)],.022); mesh('fb',v,f,None,m)
def jaali(x0,x1,y,z0,z1,m,R=.16,r=.013):
    P=[];t=np.linspace(0,2*np.pi,25); dx=R; dz=R*math.sqrt(3)/2; j=0; z=z0
    while z<=z1+R:
        x=x0+(j%2)*dx/2
        while x<=x1+R:
            P.append(np.c_[np.clip(x+R*np.cos(t),x0,x1),np.full(25,y),np.clip(z+R*np.sin(t),z0,z1)]); x+=dx
        z+=dz; j+=1
    v,f,_=tubes(np.array(P),r,6,(0,1,0)); mesh('jaali',v,f,None,m)
def leaves(center,spread,n,size,m,seed=3):
    """out-of-frame foliage: only its shadow is seen"""
    g=np.random.default_rng(seed); p=g.normal(0,1,(n,3))*np.array(spread)+np.array(center); a=g.uniform(0,6.28,n)
    b=np.array([(0,0,0),(.35,.22,.05),(1,0,0),(.35,-.22,.05)]); f=np.array([(0,1,2,3)]); K=rand_tilt(n,1.2)
    v,q=scatter(b,f,p,size*g.uniform(.6,1.3,n),K); return mesh('leaf',v,q,None,m,False)
def card(png,x,y,height,foot,head,shadow_only=True):
    """the real photograph, standing in the set. foot/head: fractions of image height (from bottom) of hem and crown.
    Never seen by the camera: it only throws the true silhouette's shadow and reflection; the photo is laid in afterwards untouched."""
    im=bpy.data.images.load(png); w,h=im.size; H=height/(head-foot); Wd=H*w/h; z0=-foot*H
    m=bpy.data.materials.new('card'); 
    try: m.use_nodes=True
    except Exception: pass
    N,L=m.node_tree.nodes,m.node_tree.links; N.clear(); t=N.new('ShaderNodeTexImage'); t.image=im; o=N.new('ShaderNodeOutputMaterial'); e=N.new('ShaderNodeEmission'); e.inputs[1].default_value=.8; tr=N.new('ShaderNodeBsdfTransparent'); mx=N.new('ShaderNodeMixShader')
    L.new(t.outputs['Color'],e.inputs[0]); L.new(t.outputs['Alpha'],mx.inputs[0]); L.new(tr.outputs[0],mx.inputs[1]); L.new(e.outputs[0],mx.inputs[2]); L.new(mx.outputs[0],o.inputs[0])
    q=mesh('card',[(x-Wd/2,y,z0),(x+Wd/2,y,z0),(x+Wd/2,y,z0+H),(x-Wd/2,y,z0+H)],[(0,1,2,3)],[(0,0),(1,0),(1,1),(0,1)],m,False); q.visible_camera=not shadow_only; return q,(x-Wd/2,x+Wd/2,z0,z0+H,y)
def rect(cam,c):
    bpy.context.view_layer.update()
    s=bpy.context.scene; a=world_to_camera_view(s,cam,Vector((c[0],c[4],c[3]))); b=world_to_camera_view(s,cam,Vector((c[1],c[4],c[2]))); return [a.x,1-a.y,b.x,1-b.y]
def level_cam(x,y,z,lens,shift_x=0,shift_y=0,fstop=None,focus=None):
    c=camera((x,y,z),(x,y+10,z),lens,fstop,(x,focus,z) if focus is not None else None); c.data.shift_x=shift_x; c.data.shift_y=shift_y; return c
def drape(x0,x1,y,top,bottom,m,seed=1,frames=60,wind=0,nx=90,gather=.62,fold=9,amp=.07,step=True):
    """hanging silk: pinned in gathers along the rod, settled by the cloth solver"""
    ny=int(nx*(top-bottom)/(x1-x0)*.8); u=np.linspace(0,1,nx); v=np.linspace(0,1,ny); U,V=np.meshgrid(u,v); g=np.random.default_rng(seed)
    ph=g.uniform(0,6,3); w=lambda q:np.sin(q*fold*2*np.pi+.8*np.sin(q*5+ph[0]))+.35*np.sin(q*fold*4.3+ph[1])
    X=x0+(x1-x0)*U; Y=y+amp*w(U)*(1-.15*V)+.01*np.sin(V*9+ph[2]); Z=top-(top-bottom)*V
    i=np.arange(nx*ny).reshape(ny,nx); f=np.stack([i[:-1,:-1],i[1:,:-1],i[1:,1:],i[:-1,1:]],-1).reshape(-1,4)
    o=mesh('drape',np.stack([X,Y,Z],-1).reshape(-1,3),f,np.stack([U*(x1-x0)/gather,V*(top-bottom)],-1).reshape(-1,2)*.5,m)
    vg=o.vertex_groups.new(name='pin'); vg.add(list(range(nx)),1,'ADD')
    c=o.modifiers.new('cloth','CLOTH'); s=c.settings; s.quality=7; s.mass=.12; s.tension_stiffness=9; s.compression_stiffness=7; s.shear_stiffness=2.5; s.bending_stiffness=.05; s.air_damping=1.0; s.vertex_group_mass='pin'
    c.collision_settings.use_self_collision=False; c.point_cache.frame_end=600
    sub=o.modifiers.new('s','SUBSURF'); sub.levels=1; sub.render_levels=1
    if wind:
        bpy.ops.object.effector_add(type='WIND',location=(x0-2,y-1.5,(top+bottom)/2)); w_=bpy.context.object; w_.rotation_euler=(0,math.radians(75),math.radians(25)); w_.field.strength=wind; w_.field.noise=3.5; w_.field.flow=.3; w_.field.seed=seed
    return o

def emissive(name,col,strength):
    m,N,L,b=mat(name); b.inputs['Emission Color'].default_value=col; b.inputs['Emission Strength'].default_value=strength; b.inputs['Base Color'].default_value=(0,0,0,1); return m
def window(x,y,w,z0,z1,m,glow):
    """pierced stone lattice with daylight behind it"""
    mesh('glow',[(x-w,y+.10,z0),(x+w,y+.10,z0),(x+w,y+.10,z1),(x-w,y+.10,z1)],[(0,1,2,3)],None,glow,False)
    jaali(x-w,x+w,y,z0,z1,m,.19,.017); t=.07
    for a in (box(x-w-t,x-w+.01,y-.06,y+.06,z0-t,z1+t,m),box(x+w-.01,x+w+t,y-.06,y+.06,z0-t,z1+t,m),box(x-w,x+w,y-.06,y+.06,z1-.01,z1+t,m),box(x-w-.12,x+w+.12,y-.12,y+.06,z0-t,z0+.01,m)): pass
def roundel(x,y,z,R,m):
    for n,r,l in ((16,.74,.30),(12,.46,.24),(8,.22,.17)):
        a=np.arange(n)*2*np.pi/n; bv,bf=sphere(10,7); b=bv*np.array([.46,.22,1.0])
        rot=np.array([[[math.cos(q),0,math.sin(q)],[0,1,0],[-math.sin(q),0,math.cos(q)]] for q in a]); v,f=scatter(b,bf,np.c_[x+R*r*np.sin(a),np.full(n,y-.004*(3-n/8)),z+R*r*np.cos(a)],R*l,rot); mesh('ro',v,f,None,m)
    t=np.linspace(0,2*np.pi,65); v,f,_=tubes(np.c_[x+R*1.06*np.cos(t),np.full(65,y),z+R*1.06*np.sin(t)][None],R*.05,8,(0,1,0)); mesh('rr',v,f,None,m); v,f=scatter(*sphere(),[(x,y,z)],R*.10); mesh('rc',v,f,None,m)
