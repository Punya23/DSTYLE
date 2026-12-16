# The Couture Reveal: the embroidered silk lifts off the lens and passes the camera. RGBA. args: L|P W H spp out
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from emb import *
A=sys.argv[sys.argv.index('--')+1:]; P=A[0]=='P'; W,Hh,spp,out=int(A[1]),int(A[2]),int(A[3]),A[4]; os.makedirs(out,exist_ok=True)
s=reset(W,Hh,spp,transparent=True); M=mats(dict(threads=1500,bump=.30,rough=.31,aniso=.82,sheen=.12))
w,h=(9.5,6.6) if not P else (5.4,9.6); nx,ny=(150,104) if not P else (90,160)
X,Y,f=grid(nx,ny,-w/2,w/2,-h/2,h/2)
Z=.10*np.sin(X*1.1+.4*np.sin(Y))+.06*np.sin(X*2.3-Y*.9)
o=mesh('silk',np.c_[X,Z,Y],f,np.c_[X,Y]*.0714,M['silk'])
vg=o.vertex_groups.new(name='pin'); top=[i for i in range(len(X)) if i>=nx*(ny-1)]; left=[i for i in range(len(X)) if i%nx==0 and Y[i]>h*.1]; vg.add(top+left,1,'ADD')
N=34
ba=o.shape_key_add(name='b'); k=o.shape_key_add(name='go')
co=np.array([v.co for v in o.data.vertices]); u=(co[:,0]+w/2)/w; go=co.copy()
go[:,0]=-w*.95-(1-u)*w*.12+.20*np.sin(u*34); go[:,1]=-2.2+.35*np.sin(u*41+1)-1.4*u; go[:,2]=co[:,2]+h*.10
k.data.foreach_set('co',go.astype(np.float32).ravel())
for fr,v in ((1,0),(5,.02),(12,.16),(20,.50),(28,.86),(34,1.0)): k.value=v; k.keyframe_insert('value',frame=fr)
c=o.modifiers.new('cl','CLOTH'); q=c.settings; q.quality=8; q.mass=.22; q.tension_stiffness=18; q.compression_stiffness=14; q.shear_stiffness=6; q.bending_stiffness=.25; q.air_damping=1.6; q.vertex_group_mass='pin'; c.point_cache.frame_end=80
q.effector_weights.gravity=.55
sub=o.modifiers.new('s','SUBSURF'); sub.render_levels=2; sol=o.modifiers.new('t','SOLIDIFY'); sol.thickness=.012
area('key',(-5.5,-5,4.5),(0,0,0),1.6,900,(1,.84,.66)); area('rim',(6,-3,3),(0,0,.3),1.6,420,(1,.80,.72)); area('back',(2,5,3),(0,0,0),4,500,(1,.86,.70)); area('fill',(0,-9,1),(0,0,0),6,260,(1,.9,.82))
cam=camera((0,-10.4,0),(0,0,0),62,4,(0,0,0))
s.render.use_motion_blur=True; s.render.motion_blur_shutter=.55
for fr in range(1,int(os.environ.get("WIPE_FRAMES",N))+1):
    s.frame_set(fr); p=f'{out}/{fr:04d}.png'
    if not os.path.exists(p): render(p); print('FRAME',fr,flush=True)
