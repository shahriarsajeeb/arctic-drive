# The opening theme of Arctic Drive, scored to the film (cuts at 0, 5.2, 10.8, 15.6, 20.6, 25.8 s), two passes, seamless loop.
# Instruments: VSCO 2 Community Edition by Versilian Studios (CC0). Needs numpy, scipy and soundfile. Run in an empty folder:
#   python theme_index.py <samples>   measures the recordings and writes index.json
#   python theme.py <samples> .86     writes theme.wav
#   ffmpeg -i theme.wav -c:a aac_at -b:a 96k theme.m4a   (goes to public/assets/film)
import json, sys, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve
SR=44100; D=sys.argv[1].rstrip('/')+'/'; I=json.load(open('index.json')); rng=np.random.default_rng(24)
BARS=[5.2,5.6,4.8,5.0,5.2]*2; T0=np.concatenate([[0],np.cumsum(BARS)]); LOOP=T0[-1]; N=int(round(LOOP*SR)); TAIL=int(9*SR)
dry=np.zeros((N+TAIL,2)); wet=np.zeros((N+TAIL,2)); cache={}
def load(k):
    if k not in cache:
        x,_=sf.read(D+k+'.wav',always_2d=True); x=x[max(0,I[k]['on']-int(.012*SR)):]; cache[k]=x/ (I[k]['rms']+1e-9)*.05
    return cache[k]
def sample(ins,midi):
    k=min((k for k,v in I.items() if v['ins']==ins),key=lambda k:abs(I[k]['midi']-midi)); x=load(k); r=2**((midi-I[k]['midi'])/12)
    n=int(len(x)/r); p=np.arange(n)*r; i=np.clip(p.astype(int),1,len(x)-3); f=(p-i)[:,None]      # cubic interpolation
    a,b,c,d=x[i-1],x[i],x[i+1],x[i+2]; return b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)))
def at(bar,beat): return T0[bar]+beat/8*BARS[bar]            # the beat stretches a little with every shot, like a player watching the picture
EN={}
def play(ins,midi,t,dur=None,g=1.,pan=0.,att=.004,rel=.6,send=.35,lp=None,human=True):
    x=sample(ins,midi).copy(); t+=rng.normal(0,.006) if human else 0; t=max(t,0)
    if dur is not None:
        n=min(len(x),int((dur+rel)*SR)); x=x[:n]; e=np.ones(n); a=min(int(att*SR),n); e[:a]=np.sin(np.linspace(0,np.pi/2,a))**2; r=min(int(rel*SR),n); e[-r:]*=np.cos(np.linspace(0,np.pi/2,r))**2; x*=e[:,None]
    else: r=min(int(.05*SR),len(x)); x[-r:]*=np.linspace(1,0,r)[:,None]
    if lp: x=sosfilt(butter(2,lp,fs=SR,output='sos'),x,axis=0)
    m=x.mean(1); s=(x[:,0]-x[:,1])*.5*.7; th=(pan+1)*np.pi/4; y=np.stack([(m+s)*np.cos(th)*1.414,(m-s)*np.sin(th)*1.414],1)*g
    i=int(t*SR); n=min(len(y),len(dry)-i); q=int(np.searchsorted(T0,t+.4)-1); EN[ins,q]=EN.get((ins,q),0)+float((y[:n]**2).sum()); dry[i:i+n]+=y[:n]*(1-send*.5); wet[i:i+n]+=y[:n]*send
A,B_,C,DD,E_,F,G=57,59,60,62,64,65,67
# chord of each bar: broken chord for the left hand (eighths), strings [cello, cello, viola, violin, violin], bass
CH=dict(
 Am=([45,52,57,59,60,59,57,52],[45,52,60,71,76],33), F=([41,48,53,55,57,55,53,48],[41,53,60,69,76],41),
 C=([48,55,60,62,64,62,60,55],[48,55,64,67,74],36), G=([43,50,55,57,59,57,55,50],[43,55,62,71,79],43),
 Fw=([41,48,53,57,60,57,53,48],[41,48,57,69,72],41), Em=([40,47,52,55,59,55,52,47],[40,47,55,67,71],40))
prog=['Am','F','C','G','Fw','Am','F','C','G','Fw']
# melody: (beat, note, length in beats, loudness)
MEL=[[(1,69,2,.8),(3,76,5,1.)],
     [(0,74,1,.8),(1,72,2,.85),(3,69,5,.9)],
     [(0,67,2,.75),(2,76,2,1.),(4,74,4,.85)],
     [(0,71,2,.8),(2,74,2,.85),(4,79,4,1.)],
     [(0,77,1,.9),(1,76,2,.9),(3,72,2,.8),(5,74,3,.85)],
     [(0,76,2,.95),(2,81,4,1.1),(6,79,2,.9)],
     [(0,81,1,1.),(1,79,2,.95),(3,72,3,.85),(6,76,2,.9)],
     [(0,79,2,1.05),(2,76,2,.95),(4,74,4,.9)],
     [(0,74,2,.9),(2,79,2,1.05),(4,83,4,1.1)],
     [(0,81,1,1.),(1,79,1,.9),(2,76,2,.9),(4,72,2,.8),(6,71,2,.75)]]
full=[.45,.6,.75,.8,.85,.9,1.,1.,1.,.7]            # how much of the broken chord is played
for b,name in enumerate(prog):
    arp,st,bs=CH[name]; L=BARS[b]; second=b>=5; e=L/8
    arp=list(arp)
    if b==9: arp[4:]=CH['Em'][0][:4]; 
    # --- piano, left hand
    for q,n in enumerate(arp):
        if b==0 and q in (1,5,7): continue
        if b==1 and q in (5,7): continue
        play('piano',n,at(b,q),None if False else e*(8-q)+1.2,g=(.50 if q==0 else .30)*(.75+.25*full[b]),pan=-.18+.03*q/8,rel=1.4,send=.36,lp=6500)
    # --- piano, right hand
    for q,n,l,v in MEL[b]: play('piano',n,at(b,q),l*e+1.6,g=.62*v*(1.3 if b==0 else 1.08),pan=.14,rel=1.6,send=.42,lp=8500)
    # --- strings, breathing with every chord
    lev=[.40,.46,.50,.46,.54,.58,.66,.70,.70,.58][b]; parts=[(st,0,8)] if b!=9 else [(st,0,4),(CH['Em'][1],4,4)]
    for s,q0,ql in parts:
        t=at(b,q0)-.35; du=ql*e+.55; t=t if t>0 else 0
        for k,(n,ins,pan,w) in enumerate(zip(s,['cello','cello','viola','violin','violin'],[.10,.20,-.02,-.34,-.44],[.9,.72,.62,.62,.50])):
            if b==0 and k==1: continue
            play(ins,n,t+k*.03,du,g=lev*w,pan=pan,att=1.3 if ql==8 else .8,rel=1.5,send=.75,lp=9500 if k>2 else 7000)
    for q0,n,l in ([(0,bs,8)] if b!=9 else [(0,41,4),(4,40,4)]):
        if b: play('bass',n if n>=34 else n,max(at(b,q0)-.1,0),l*e+.2,g=.30*lev/.5,pan=.05,att=.9,rel=1.3,send=.5,lp=900)
# --- colours for single shots
for b,g in ((1,.34),(6,.40)):                       # reindeer: a horn from far across the fell
    play('horn',60,at(b,2),2.6*BARS[b]/8,g=g*.9,pan=-.1,att=.5,rel=1.2,send=1.,lp=1700); play('horn',57,at(b,4.6),3*BARS[b]/8,g=g,pan=-.1,att=.5,rel=1.6,send=1.,lp=1700)
for b,g in ((3,.30),(8,.36)):                       # glass igloo: harp climbing to the stars, two small bells
    for k,n in enumerate([55,62,67,71,74,79,83,86]): play('harp',n,at(b,.5+k*.5),None,g=g*(1-.05*k),pan=-.45+.11*k,send=.7)
    play('glock',91,at(b,5),None,g=.055,pan=.35,send=1.); play('glock',86,at(b,6.5),None,g=.045,pan=-.3,send=1.)
for b,ns in ((4,[53,57,60,65]),(7,[60,64,67,72]),(9,[53,60,65])):  # soft harp under the warm car
    for k,n in enumerate(ns): play('harp',n,at(b,0)+.045*k,None,g=.26,pan=-.3+.1*k,send=.6)
for b in range(5,10):                               # second pass: one violin sings the melody with the piano
    for q,n,l,v in MEL[b]:
        if l>=2: play('solo',n,at(b,q)+.02,l*BARS[b]/8+.1,g=.30*v,pan=-.22,att=.28,rel=.8,send=.7,lp=9000)
for b,(q,n,l) in ((4,(3,60,5)),(9,(0,57,4))): play('cello',n,at(b,q),l*BARS[b]/8+.2,g=.55,pan=.12,att=.6,rel=1.3,send=.6,lp=6000)
# --- a hall: early reflections and a tail that loses its brightness
n=int(4.2*SR); t=np.arange(n)/SR; ir=np.zeros((n,2))
for c in range(2):
    w=rng.normal(size=n); lo=sosfilt(butter(2,900,fs=SR,output='sos'),w); mi=sosfilt(butter(2,[900,3500],'band',fs=SR,output='sos'),w); hi=sosfilt(butter(2,3500,'high',fs=SR,output='sos'),w)
    ir[:,c]=(lo*1.5*np.exp(-t*6.9/3.6)+mi*np.exp(-t*6.9/2.7)+hi*.45*np.exp(-t*6.9/1.3))*np.clip((t-.018)/.05,0,1)
    for d in rng.uniform(.012,.075,9): ir[int(d*SR),c]+=rng.choice([-1,1])*rng.uniform(4,9)*np.exp(-d*14)
ir/=np.sqrt((ir**2).sum(0)); hall=np.stack([fftconvolve(wet[:,c],ir[:,c])[:len(wet)] for c in range(2)],1)
mix=dry+hall*.62
loop=mix[:N].copy(); loop[:TAIL]+=mix[N:N+TAIL]     # what still rings at the end belongs to the beginning
# --- wind over open snow, very quiet, in slow gusts that also close the loop
w=rng.normal(size=(N,2)); W=np.fft.rfft(w,axis=0); fr=np.fft.rfftfreq(N,1/SR); W*=(np.exp(-((np.log2(np.maximum(fr,1)/330))/1.1)**2))[:,None]; w=np.fft.irfft(W,N,axis=0); w/=w.std()
ph=np.arange(N)/N*2*np.pi; gust=(.55+.25*np.sin(3*ph+1)+.2*np.sin(7*ph))[:,None]; loop+=w*gust*.0028
loop=np.stack([np.fft.irfft(np.fft.rfft(loop[:,c])*(1/np.sqrt(1+(35/np.maximum(fr,1e-3))**6)),N) for c in range(2)],1)
bal=np.sqrt((loop**2).mean(0)); loop*=(bal.mean()/bal)**.85
np.save('loop.npy',loop); g=float(sys.argv[2]) if len(sys.argv)>2 else 1.
y=loop*g; y=np.where(np.abs(y)>.6,np.sign(y)*(.6+.35*np.tanh((np.abs(y)-.6)/.35)),y); sf.write('loop.wav',y,SR,subtype='PCM_24'); R=int(.5*SR); sf.write('theme.wav',np.concatenate([y[-R:],y,y[:R]]),SR,subtype='PCM_24')  # half a second more on both ends, so that the loop points can lie inside; print('peak before limiter',round(float(np.abs(loop*g).max()),3),'seconds',LOOP)
print('level of each instrument per shot (dB)'); 
for ins in ('piano','violin','viola','cello','bass','horn','harp','glock','solo'): print(ins.ljust(7),' '.join(f"{10*np.log10(EN[ins,b]*g*g/2/(BARS[b]*SR)):6.1f}" if (ins,b) in EN else '     .' for b in range(10)))
