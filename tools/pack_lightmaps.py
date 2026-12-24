"""Stage 2b: denoise the baked maps (bilateral, inside islands only) and store sqrt(value/scale). Scales match LM_A / LM_B in src/gfx.js.
   blender -b -P pack_lightmaps.py -- bakedir   (writes PNG)"""
import sys,numpy as np,bpy
D=sys.argv[sys.argv.index('--')+1];S={'front':.5,'left':.5,'right':.5,'back':.5,'road':.14,'warm':1.6,'screen':.22}
import os
for k,s in S.items():
    if not os.path.exists(f'{D}/lm_{k}.npy'): continue
    a=np.load(f'{D}/lm_{k}.npy');m=a>0;v=np.sqrt(np.clip(a/s,0,1)).astype('f')
    for it,(sr) in enumerate((.10,.06)):
        o=np.zeros_like(v);w=np.zeros_like(v)
        for dy in range(-2,3):
            for dx in range(-2,3):
                q=np.roll(v,(dy,dx),(0,1));n=np.roll(m,(dy,dx),(0,1));g=np.exp(-(dx*dx+dy*dy)/4.5)*np.exp(-((q-v)/sr)**2/2)*n;o+=q*g;w+=g
        v=np.where(w>0,o/np.maximum(w,1e-6),v)
    H,W=v.shape;im=bpy.data.images.new(k,W,H,alpha=False);im.colorspace_settings.name='Non-Color';p=np.ones((H,W,4),'f');p[:,:,:3]=v[:,:,None];im.pixels.foreach_set(p.ravel());im.filepath_raw=f'{D}/lm_{k}.png';im.file_format='PNG';im.save();print('PACK',k,'clipped',round(float((a>s).mean()*100),3),'%')
