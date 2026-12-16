# Refine the on-device mask with a colour key where the backdrop allows it. Runs in Blender's python (numpy).
import bpy,numpy as np,sys,os
def load(p):
    im=bpy.data.images.load(p); im.colorspace_settings.name='Non-Color'; w,h=im.size; a=np.array(im.pixels[:],dtype=np.float32).reshape(h,w,4); bpy.data.images.remove(im); return a
def save(a,p):
    h,w=a.shape[:2]; im=bpy.data.images.new('o',w,h,alpha=True,float_buffer=False); im.colorspace_settings.name='Non-Color'; im.alpha_mode='STRAIGHT'; im.pixels.foreach_set(a.astype(np.float32).ravel()); im.filepath_raw=p; im.file_format='PNG'; im.save(); bpy.data.images.remove(im)
def box(a,r):
    for ax in (0,1):
        c=np.cumsum(np.pad(a,[(r+1,r) if i==ax else (0,0) for i in range(a.ndim)],mode='edge'),axis=ax); a=(np.take(c,range(2*r+1,c.shape[ax]),ax)-np.take(c,range(0,c.shape[ax]-2*r-1),ax))/(2*r+1)
    return a
def blur(a,r): return box(box(a,r),r)
d=os.path.dirname(os.path.abspath(__file__))
def go(n,key,band=26):
    rgb=load(f'{d}/{n}.rgb.png')[:,:,:3]; m=load(f'{d}/{n}.mask.png')[:,:,0]; s=rgb.shape[0]/4096
    b=max(2,int(band*s)); soft=blur(m,b)
    out=m.copy()
    if key:
        # local backdrop colour = mean of sure-background pixels nearby
        bgm=(soft<.02).astype(np.float32); R=max(8,int(160*s)); wb=box(bgm,R)+1e-4; bg=np.stack([box(rgb[:,:,i]*bgm,R)/wb for i in range(3)],-1)
        g=lambda c:c-c.mean(-1,keepdims=True)
        dist=np.linalg.norm(g(rgb)-g(bg),axis=-1)*2.2+np.abs((rgb-bg).mean(-1))*.35
        k=np.clip((dist-.10)/.24,0,1)
        edge=(soft>.015)&(soft<.94); out=np.where(edge,k,(soft>=.5).astype(np.float32))
        out=np.where(soft<.5,np.minimum(out,np.clip(soft*3.2,0,1)),out)
        # pull the blue spill out of the matte edge
        a=out[:,:,None]; fg=np.clip((rgb-(1-a)*bg)/np.maximum(a,.12),0,1); e=((soft>.005)&(out<.995))[:,:,None]; rgb=np.where(e,fg,rgb)
        if key=='blue':
            H_=rgb.shape[0]; yy=np.arange(H_)[:,None]/H_; lim=rgb[:,:,1]*1.0; near=((soft<.9995)&(soft>.0))|(yy<.45); rgb[:,:,2]=np.where(near,np.minimum(rgb[:,:,2],lim),rgb[:,:,2]); out=np.clip((box(out,2)-.35)/.65,0,1)
    else:
        er=blur(m,max(1,int(5*s))); out=np.clip((er-.45)/.5,0,1)
    save(np.dstack([rgb,out]),f'{d}/{n}.cut.png'); print(n,rgb.shape)
A=sys.argv[sys.argv.index('--')+1:]
for q in A: n,k=q.split(':'); go(n,k if k!='0' else None)
