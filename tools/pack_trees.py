"""Packs branch sprites + impostor strips into atlases and tree meshes into one binary.
   blender -b -P pack_trees.py -- <branchdir> <treedir> <outdir>"""
import bpy,sys,json,numpy as np,struct
br,tr,out=sys.argv[sys.argv.index('--')+1:]
def load(p):
    im=bpy.data.images.load(p);im.colorspace_settings.name='Non-Color';im.alpha_mode='CHANNEL_PACKED'
    w,h=im.size;a=np.empty(w*h*4,np.float32);im.pixels.foreach_get(a);bpy.data.images.remove(im);return a.reshape(h,w,4)[::-1].copy()   # top-down
def save(a,p):
    h,w=a.shape[:2];im=bpy.data.images.new('o',w,h,alpha=True);im.colorspace_settings.name='Non-Color';im.alpha_mode='CHANNEL_PACKED'
    im.pixels.foreach_set(a[::-1].astype(np.float32).ravel());im.filepath_raw=p;im.file_format='PNG';im.save();bpy.data.images.remove(im)
def half(a):return (a[0::2,0::2]+a[1::2,0::2]+a[0::2,1::2]+a[1::2,1::2])/4
def bleed(a):
    # push-pull: fill colour under transparent texels so mips never darken edges
    lv=[np.dstack([a[...,:3]*a[...,3:],a[...,3:]])]
    while min(lv[-1].shape[:2])>1 and lv[-1].shape[0]%2==0 and lv[-1].shape[1]%2==0: lv.append(half(lv[-1]))
    f=lv[-1][...,:3]/np.maximum(lv[-1][...,3:],1e-5)
    for q in lv[-2::-1]:
        f=np.repeat(np.repeat(f,2,0),2,1);w=np.minimum(q[...,3:],1);f=np.where(w>1e-4,q[...,:3]/np.maximum(w,1e-5),f)
    return np.dstack([np.clip(f,0,1),a[...,3]])
def fit(a,n):
    p=a.copy();p[...,:3]*=p[...,3:]
    while p.shape[0]>n:p=half(p)
    p[...,:3]/=np.maximum(p[...,3:],1e-5);return p
def swz(n,v):
    x,y,z=n[...,0]*2-1,n[...,1]*2-1,n[...,2]*2-1
    r={'top':(x,y,z),'side':(x,z,-y),'front':(y,z,x)}[v]
    r=[*r];r[2]=np.abs(r[2]);return np.dstack([c*.5+.5 for c in r]+[n[...,3]])
def view(n,v):
    a=v/8*2*np.pi;x,y,z=n[...,0]*2-1,n[...,1]*2-1,n[...,2]*2-1
    return np.dstack([(x*np.cos(a)+y*np.sin(a))*.5+.5,z*.5+.5,np.abs(x*np.sin(a)-y*np.cos(a))*.5+.5,n[...,3]])
S=512;C=np.zeros((S*3,S*4,4),np.float32);N=C.copy();N[...,:3]=(.5,.5,1)
cells=[(t,'top',i,0) for i,t in enumerate('abcd')]+[(t,'side',i,1) for i,t in enumerate('abcd')]+[('e','top',0,2),('a','front',1,2),('b','front',2,2),('d','front',3,2)]
for t,v,c,r in cells:
    q=fit(load(f'{br}/{t}_{v}_col.png'),S);n=fit(load(f'{br}/{t}_{v}_nor.png'),S)
    C[r*S:r*S+S,c*S:c*S+S]=bleed(q);N[r*S:r*S+S,c*S:c*S+S]=bleed(swz(n,v))
save(C,f'{out}/branch_col.png');N[...,3]=1;save(N,f'{out}/branch_nor.png')
names=['spruce1','spruce2','spruce3','spruce4','pine1','pine2','birch1','birch2']
IC=np.zeros((512*8,256*8,4),np.float32);IN=IC.copy();blob=b'';meta=[]
for r,nm in enumerate(names):
    for v in range(8):
        IC[r*512:r*512+512,v*256:v*256+256]=bleed(load(f'{tr}/v_{nm}_col_{v}.png'));IN[r*512:r*512+512,v*256:v*256+256]=bleed(view(load(f'{tr}/v_{nm}_nor_{v}.png'),v))
    j=json.load(open(f'{tr}/{nm}.json'));L=[]
    for l in j['lod']:
        d={}
        for k,ty,sc in(('p','<f4',1),('n','i1',127),('t','i1',127),('u','<f4',1),('c','u1',255),('i','<u2',1)):
            a=np.array(l[k],np.float64)
            if k in'nt':a=a.reshape(-1,4 if k=='t' else 3);a=np.hstack([a,np.zeros((len(a),1))]) if k=='n' else a
            if k=='c':a=a.reshape(-1,3);a=np.hstack([a,np.ones((len(a),1))])
            b=(np.round(np.clip(a*sc,-128 if ty=='i1' else 0,None)) if sc>1 or k=='i' else a).astype(ty).tobytes();blob+=b'\0'*(-len(blob)%4);d[k]=[len(blob),a.size];blob+=b
        L.append(d)
    meta.append(dict(name=nm,kind=j['kind'],H=j['H'],R=round(j['R'],3),size=round(j['size'],3),lod=L))
save(IC,f'{out}/imp_col.png');IN[...,3]=1;save(IN,f'{out}/imp_nor.png')
open(f'{out}/trees.bin','wb').write(blob);json.dump(meta,open(f'{out}/trees.json','w'))
print('PACKED',len(blob))
