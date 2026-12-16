# Original sound for "The First Thread": synthesised, no samples. blender -b -P sound.py -- out.wav
import numpy as np,wave,sys
out=sys.argv[sys.argv.index('--')+1]; SR=48000; D=8.4; n=int(SR*D); t=np.arange(n)/SR; g=np.random.default_rng(11); L=np.zeros(n);R=np.zeros(n)
def fft_band(x,lo,hi):
    X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR); X*=1/(1+(lo/np.maximum(f,1))**4)*1/(1+(f/hi)**4); return np.fft.irfft(X,len(x))
def add(s,at,gain=1,pan=0):
    i=int(at*SR); m=min(len(s),n-i); L[i:i+m]+=s[:m]*gain*np.cos((pan+1)*np.pi/4); R[i:i+m]+=s[:m]*gain*np.sin((pan+1)*np.pi/4)
def env(m,a,d): x=np.arange(m)/SR; return np.minimum(1,x/a)*np.exp(-np.maximum(0,x-a)/d)
def pluck(f,dur,bright=.5,jiva=.0):
    """Karplus-Strong string; jiva bends the bridge the way a tanpura's thread does"""
    m=int(SR*dur); N=int(SR/f); b=fft_band(g.normal(size=N*4),60,2200+5200*bright)[:N]; y=np.zeros(m); buf=b.copy()
    for k in range(0,m,N):
        e=min(N,m-k); y[k:k+e]=buf[:e]; nb=.5*(buf+np.roll(buf,1))*.9985; buf=nb*(1-jiva)+np.tanh(nb*3)/3*jiva
    return y/np.max(np.abs(y)+1e-9)
def cloth(dur,lo,hi,grain=26):
    m=int(SR*dur); s=fft_band(g.normal(size=m),lo,hi); mod=np.interp(np.arange(m),np.linspace(0,m,int(dur*grain)+2),g.uniform(.15,1,int(dur*grain)+2)); return s*mod/np.max(np.abs(s))
# tanpura: Pa Sa Sa Sa(low), slow and far back
sa=138.6
for k,(f,at) in enumerate([(sa*.75,.05),(sa,1.15),(sa,2.2),(sa*.5,3.25),(sa*.75,4.5),(sa,5.45),(sa,6.3),(sa*.5,7.1)]):
    s=pluck(f,5.5,.55,.35); s*=env(len(s),.03,2.6); add(s,at,.13,(-.35,.2,.35,-.1)[k%4])
# silk under the light
s=cloth(1.6,900,6500)*np.sin(np.linspace(0,np.pi,int(SR*1.6)))**1.4; add(s,0,.05,-.3)
# the point meets the cloth, then the cloth gives
s=cloth(.5,300,2400,60)*np.linspace(0,1,int(SR*.5))**2; add(s,1.38,.06,.1); m=int(SR*.09); s=np.sin(2*np.pi*170*np.arange(m)/SR*np.linspace(1,.6,m))*env(m,.001,.016)+fft_band(g.normal(size=m),1500,7000)*env(m,.001,.006)*.5; add(s,1.885,.16,.05)
# thread drawn through
s=cloth(1.15,1800,8200,150)*np.sin(np.linspace(0,np.pi,int(SR*1.15)))**.8; add(s,1.98,.055,.15)
# stitches
for k in range(9):
    m=int(SR*.12); at=3.25+k*.185+g.uniform(-.015,.015); s=fft_band(g.normal(size=m),700,5200)*env(m,.004,.018); add(s,at,.045,g.uniform(-.25,.25)); s=cloth(.14,2500,9000,120)*env(int(SR*.14),.03,.05); add(s,at+.05,.02,g.uniform(-.2,.2))
# three struck strings as the name appears
for f,at,p in ((sa*4,5.05,-.3),(sa*5,5.42,.25),(sa*6,5.82,0)): s=pluck(f,2.6,.8); s*=env(len(s),.002,.75); add(s,at,.065,p)
# the silk passes the camera
m=int(SR*1.35); w=np.sin(np.linspace(0,np.pi,m))**2; lo=cloth(1.35,120,900,14)*w; hi=cloth(1.35,700,5200,40)*w; add(lo,6.95,.16,-.1); add(hi,6.95,.08,.4)
# a small room
imp=np.zeros(int(SR*1.3)); x=np.arange(len(imp))/SR; imp=g.normal(size=len(imp))*np.exp(-x/.30); imp[0]=0; imp=fft_band(imp,180,5000); imp/=np.sqrt(np.sum(imp**2))
def conv(a,b): N=len(a)+len(b); return np.fft.irfft(np.fft.rfft(a,N)*np.fft.rfft(b,N),N)[:len(a)]
L2=L+.22*conv(L,imp); R2=R+.22*conv(R,np.roll(imp,97)); fade=np.minimum(1,t/.15)*np.minimum(1,(D-t)/.9); S=np.stack([L2,R2],1)*fade[:,None]; S*=.42/np.max(np.abs(S))
with wave.open(out,'wb') as w_: w_.setnchannels(2); w_.setsampwidth(2); w_.setframerate(SR); w_.writeframes((S*32767).astype('<i2').tobytes())
print('SOUND',S.shape,np.sqrt((S**2).mean()))
