import sys, soundfile as sf, numpy as np, glob, re, json
SR=44100; D=sys.argv[1].rstrip('/')+'/'
N={'C':0,'Cs':1,'D':2,'Ds':3,'E':4,'F':5,'Fs':6,'G':7,'Gs':8,'A':9,'As':10,'B':11}
def f0(x,lo,hi):
    x=x-x.mean(); n=1<<17; w=np.hanning(len(x)); X=np.abs(np.fft.rfft(x*w,n)); fr=np.fft.rfftfreq(n,1/SR); best=(0,0)
    c=np.arange(np.log2(lo),np.log2(hi),1/1200); L=np.log(X+X.max()*1e-4)
    s=np.zeros(len(c))
    for h,wt in ((1,1.),(2,.9),(3,.7),(4,.5),(5,.3)):
        f=2**c*h; s+=wt*np.interp(f,fr,L)
        s-=wt*.5*np.interp(f*(1-.5/h),fr,L)      # valleys between the partials
    return 2**c[np.argmax(s)]
out={}
for f in sorted(glob.glob(D+'*.wav')):
    k=f.split('/')[-1][:-4]; x,sr=sf.read(f,always_2d=True); assert sr==SR; m=x.mean(1)
    e=np.sqrt(np.convolve(m**2,np.ones(441)/441,'same')); pk=e.max(); on=int(np.argmax(e>pk*.06)); 
    ins=('piano' if 'Upright' in k else 'horn' if 'Horn' in k else 'cello' if 'Cello' in k else 'bass' if 'Contrabass' in k else 'harp' if 'Harp' in k else 'glock' if 'glock' in k else 'viola' if 'Viola' in k else 'solo' if 'Solo_Violin' in k else 'violin')
    if ins=='piano': nom=21+int(k[-3:])*2  if False else None; midi0=None
    r=re.search(r'_([A-G]s?)(\d)(?:_|$)',k.split('__')[-1])
    seg=m[on+int(.25*SR):on+int(1.6*SR)]
    if ins=='piano': n=int(k[-3:]); guess=21+n*2
    else: guess=N[r.group(1)]+12*(int(r.group(2))+1)
    # the library names octaves differently per instrument: look one octave around, fit within a semitone
    cand=[]
    for o in ((0,12,-12) if ins!='piano' else tuple(range(-6,7))):
        g=440*2**((guess+o-69)/12); f_=f0(seg,g*2**(-.6/12),g*2**(.6/12)); X=np.abs(np.fft.rfft(seg*np.hanning(len(seg)),1<<17)); fr=np.fft.rfftfreq(1<<17,1/SR)
        odd=sum(np.interp(f_*h,fr,X) for h in (1,3,5)); tot=sum(np.interp(f_*h,fr,X) for h in range(1,9)); sub=sum(np.interp(f_*(h+.5),fr,X) for h in range(0,6)); cand.append((tot-1.6*sub+odd*.5,o,f_))
    c=max(cand); midi=69+12*np.log2(c[2]/440); out[k]=dict(ins=ins,midi=round(float(midi),3),on=on,dur=round(len(m)/SR,2),rms=float(np.sqrt((m[on:on+2*SR]**2).mean())),peak=float(np.abs(x).max()),guess=guess)
json.dump(out,open('index.json','w'),indent=0)
for i in ('piano','violin','viola','cello','bass','harp','solo','glock','horn'):
    print(i,' '.join(f"{v['guess']}>{v['midi']:.2f}" for v in sorted((v for v in out.values() if v['ins']==i),key=lambda v:v['midi'])))
