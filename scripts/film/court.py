# hero courtyard. args: L|P W H spp out frame[-frame]
import sys,os,json; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from arch import *
A=sys.argv[sys.argv.index('--')+1:]; P=A[0]=='P'; W,Hh,spp,out=int(A[1]),int(A[2]),int(A[3]),A[4]; fr=A[5].split('-'); os.makedirs(out,exist_ok=True)
s=reset(W,Hh,spp,bounces=7); s.view_settings.look='AgX - Base Contrast' if 0 else 'AgX - Medium High Contrast'; s.view_settings.exposure=.15
st=stone('stone','#D2B795','#AD8F70'); st2=stone('stone2','#DCC3A3','#BC9E7E',.2); fl=stone('floor','#BFA586','#97795C',.18,.42,1.6)
B=1.70; top=4.15
for k in range(-3,4): bay(k*2*B,3.6,B,1.20,1.82,top,.62,st,st2)
for k in range(-3,4): column(B+2*B*k,3.42,2.62,.125,st2); roundel(B+2*B*k,3.585,3.28,.30,st2)
box(-14,14,3.40,4.3,top,top+.16,st2); box(-14,14,3.30,4.3,top+.16,top+.24,st); frieze(-13,13,3.56,top-.22,st2); box(-14,14,3.53,3.6,top-.40,top-.34,st2,.004); box(-14,14,3.2,9,top+.24,top+.4,st)
# corridor behind the arcade, its far wall with jaali letting light in
box(-14,14,3.2,9,-.2,.10,fl,.01); box(-14,14,6.9,7.1,.0,4.8,st,0); 
gl=emissive('glow',(1,.86,.66,1),3.2)
for k in ((1,2) if not P else (0,)): window(k*2*B,6.80,.62,.95,2.75,st2,gl)
box(-14,14,3.6,7.1,top,top+.2,st,0)
# court floor with laid joints
for i in range(-9,9):
    for j in range(-8,4): box(i*1.2+.004+(j%2)*.6,(i+1)*1.2-.004+(j%2)*.6,j*.9+.0+.004,(j+1)*.9-.004,-.1,rng.uniform(-.004,.002),fl,.004)
box(-14,14,2.9,3.25,-.1,.10,st2,.012); box(-16,16,-9,5,-.3,-.09,st,0)
# royal purple silk between the columns: the house colour enters as cloth, never as a change to the garment
pu=silk('purple',hexlin('#241039'),hexlin('#54306A'),threads=900,bump=.10,rough=.30,aniso=.75,sheen=.22,spec=(.95,.72,1,1))
dr=[]
specs=[(2.08,3.2,3.18,3.6,420,3)] if not P else [(.60,1.16,3.18,2.6,330,5)]
br,_,_,_=mat('brass',Metallic=1,Roughness=.28,Base_Color=hexlin('#9A7338'))
for x0,x1,y,fo,wi,sd in specs:
    dr.append(drape(x0,x1,y,2.98,.14,pu,sd,wind=wi,fold=fo,amp=.10)); v,f,_=tubes(np.array([[(x0-.12,y,3.01),(x1+.12,y,3.01)]]),.014,12); mesh('rod',v,f,None,br)
if not P: box(-6.2,-6.0,-1.75,9,0,14,st,0)          # a neighbouring wall, out of frame, that leaves the left of the court in shade
else: box(-6.2,-6.0,3.2,9,0,14,st,0)
lf,_,_,_=mat('leaf',Roughness=.6,Base_Color=(.05,.08,.02,1))
# the sun: late, low, from camera left, through a tree that is out of frame
sun=bpy.data.lights.new('sun','SUN'); sun.energy=4.6; sun.angle=math.radians(1.1); sun.color=(1,.86,.68); so=bpy.data.objects.new('sun',sun); bpy.context.collection.objects.link(so); D=Vector((.62,.60,-.52)); so.rotation_euler=D.to_track_quat('-Z','Y').to_euler()
C=Vector((-1.2,3.5,3.0))-D*7; tree=leaves(C,(1.5,1.0,1.15),620,.34,lf); C2=Vector((3.4,3.5,3.6))-D*7; leaves(C2,(1.0,.8,.8),300,.30,lf,9)
bg=s.world.node_tree.nodes['Background']; bg.inputs[0].default_value=(.52,.64,.88,1); bg.inputs[1].default_value=.62
area('corr',(0,5.6,4.2),(0,5.2,0),9,70,(1,.80,.58),2); area('bounce',(-3,-3,.6),(0,3.5,2),5,90,(1,.86,.70))
png=CUTS+'/zard.cut.png'
mx=.98 if not P else .06; c_,c=card(png,mx,1.15,1.80,.037,.925)
if not P: cam=level_cam(0,-4.75,1.36,44,0,-.018,4.0,1.15)
else: cam=level_cam(.0,-3.6,1.40,47,0,-.120,4.0,1.15)
json.dump(rect(cam,c),open(f'{out}/rect-{A[0]}.json','w'))
a,b=int(fr[0]),int(fr[-1])
TREE=[o for o in bpy.data.objects if o.name.startswith('leaf')]
for f in range(1,b+1):
    s.frame_set(f)
    for q,o in enumerate(TREE): w=2*math.pi*f/96; o.location=(.05*math.sin(w+q),.03*math.sin(2*w+q*2),.05*math.cos(w+q*1.3))
    if f>=a:
        p=f'{out}/{A[0]}{f:04d}.png'
        if not os.path.exists(p): render(p); print('FRAME',f,flush=True)
