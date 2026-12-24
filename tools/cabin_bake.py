"""Stage 2: path-trace each light that reaches the cabin into its own greyscale map.
   blender -b cabin.blend -P cabin_bake.py -- outdir size samples pass [pass...]
   passes: front left right back (sky and snow, weighted by direction) road warm screen"""
import bpy,sys,math,time
import numpy as np
from mathutils import Vector
A=sys.argv[sys.argv.index('--')+1:];OUT,SZ,SPP,PASS=A[0],int(A[1]),int(A[2]),A[3:]
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.samples=SPP;sc.cycles.use_denoising=False;sc.cycles.max_bounces=5;sc.cycles.diffuse_bounces=4;sc.cycles.sample_clamp_indirect=4;sc.cycles.use_adaptive_sampling=False
find=lambda n:next(o for o in sc.objects if o.name.split('.')[0]==n)
ALB={'JUST_BLACK.0':.035,'movsteer_1.0.0':.04,'movsteer_1.0.1':.35,'Putih.0':.42,'Seat_Leather_white.0':.55,'Carpet_Light.0':.05,'Carpet.0':.03,'Plastic.0':.035,'black_lights.0':.02,'dvorright.0':.04,'hitam.0':.02,'belt.0':.03,'aluminium2.0':.4,'satin_red.0':.1,'door_lf.0':.05,'door_lf.5':.02}
def diffuse(n,a):
    m=bpy.data.materials.new(n);m.use_nodes=True;t=m.node_tree;t.nodes.clear();o=t.nodes.new('ShaderNodeOutputMaterial');b=t.nodes.new('ShaderNodeBsdfDiffuse');b.inputs[0].default_value=(a,a,a,1);t.links.new(b.outputs[0],o.inputs[0]);return m
def emit(n,e):
    m=bpy.data.materials.new(n);m.use_nodes=True;t=m.node_tree;t.nodes.clear();o=t.nodes.new('ShaderNodeOutputMaterial');b=t.nodes.new('ShaderNodeEmission');b.inputs[1].default_value=e;t.links.new(b.outputs[0],o.inputs[0]);return m,t,b
img=bpy.data.images.new('bake',SZ,SZ,float_buffer=True,alpha=False);img.colorspace_settings.name='Non-Color'
for n in list(sc.objects):
    if n.type!='MESH':continue
    g=n.name.split('.')[0]
    if g in('glass','windscreen') or g.startswith(('wheel','l_')):n.hide_render=True;continue
    for i,m in enumerate(n.data.materials):
        k='B_'+m.name if m else 'B_none'
        if k not in bpy.data.materials:
            q=diffuse(k,ALB.get(m.name,.3 if g in('interior','steering') else .5) if m else .3);t=q.node_tree.nodes.new('ShaderNodeTexImage');t.image=img;q.node_tree.nodes.active=t
        n.data.materials[i]=bpy.data.materials[k]
    if g=='screen':
        for i in range(len(n.data.materials)):n.data.materials[i]=diffuse('scr',.02)
W=bpy.data.worlds.new('W');sc.world=W;W.use_nodes=True;nt=W.node_tree;nt.nodes.clear();wo=nt.nodes.new('ShaderNodeOutputWorld');bg=nt.nodes.new('ShaderNodeBackground');nt.links.new(bg.outputs[0],wo.inputs[0]);bg.inputs[0].default_value=(1,1,1,1)
def sky(axis):  # cos^2 lobes in azimuth: front+back+left+right = 1 everywhere
    g=nt.nodes.new('ShaderNodeNewGeometry');s=nt.nodes.new('ShaderNodeSeparateXYZ');nt.links.new(g.outputs['Incoming'],s.inputs[0])
    def M(op,a,b=None):
        m=nt.nodes.new('ShaderNodeMath');m.operation=op
        for i,v in enumerate((a,b)):
            if v is None:continue
            if isinstance(v,(int,float)):m.inputs[i].default_value=v
            else:nt.links.new(v,m.inputs[i])
        return m.outputs[0]
    x,y,z=(M('MULTIPLY',s.outputs[i],-1.) for i in range(3))   # Incoming points back at the eye
    c={'front':y,'back':M('MULTIPLY',y,-1.),'right':x,'left':M('MULTIPLY',x,-1.)}[axis]
    h=M('ADD',M('MULTIPLY',x,x),M('ADD',M('MULTIPLY',y,y),1e-5));w=M('DIVIDE',M('POWER',M('MAXIMUM',c,0.),2.),h)
    gnd=M('ADD',M('MULTIPLY',M('LESS_THAN',z,0.),-.25),1.);nt.links.new(M('MULTIPLY',w,gnd),bg.inputs[1])
def quad(n,pts,m):
    me=bpy.data.meshes.new(n);me.from_pydata([tuple(p) for p in pts],[],[(0,1,2,3)]);o=bpy.data.objects.new(n,me);sc.collection.objects.link(o);me.materials.append(m);return o
obs=[find('interior'),find('steering')];uvs=[]
lum={}
for P in PASS:
    t0=time.time();extra=[]
    for l in list(bg.inputs[1].links):nt.links.remove(l)
    bg.inputs[1].default_value=0
    if P in('front','back','left','right'):sky(P)
    elif P=='road':   # headlit snow ahead of the bonnet, brightest 6-25 m out
        for a,b,e in((3.2,6,1.2),(6,14,1.),(14,28,.55),(28,60,.3)):
            m,_,_=emit(f'rd{a}',e);w=2.2+a*.28;W2=2.2+b*.28;extra.append(quad('r',[(-w,a,.02),(w,a,.02),(W2,b,.02),(-W2,b,.02)],m))
        for s in(-1,1):
            m,_,_=emit('bk',.35);extra.append(quad('b',[(s*5,4,0),(s*5,4,1.1),(s*9,40,1.1),(s*9,40,0)],m))
    elif P=='warm':   # slim strip under the dash trim, door pockets, footwells, dimmed map lamp
        m,_,_=emit('st',9.);extra.append(quad('s',[(-.74,.512,.716),(.74,.512,.716),(.74,.520,.712),(-.74,.520,.712)],m))
        for s in(-1,1):extra.append(quad('d',[(s*.735,-.35,.60),(s*.735,.35,.62),(s*.742,.35,.608),(s*.742,-.35,.588)],m))
        m2,_,_=emit('fw',1.4)
        for x in(-.42,.42):extra.append(quad('f',[(x-.09,.62,.66),(x+.09,.62,.66),(x+.09,.70,.66),(x-.09,.70,.66)],m2))
        m3,_,_=emit('mp',7.)
        for x in(-.06,.06):extra.append(quad('m',[(x-.02,.03,1.262),(x+.02,.03,1.262),(x+.02,.075,1.258),(x-.02,.075,1.258)],m3))
    elif P=='screen':
        m,_,_=emit('sc',1.);s=find('screen');keep=list(s.data.materials);b=[v.co+s.location for v in s.data.vertices];x0,x1=min(v.x for v in b),max(v.x for v in b);z0,z1=min(v.z for v in b),max(v.z for v in b);yt=min(v.y for v in b if v.z>z1-.03);yb=min(v.y for v in b if v.z<z0+.03);extra.append(quad('q',[(x0,yb-.003,z0),(x1,yb-.003,z0),(x1,yt-.003,z1),(x0,yt-.003,z1)],m))
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:o.select_set(True)
    bpy.context.view_layer.objects.active=obs[0]
    for o in obs:o.data.uv_layers.active=o.data.uv_layers['LM']
    bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=6,margin_type='EXTEND',use_clear=True)
    px=np.empty(SZ*SZ*4,'f');img.pixels.foreach_get(px);px=px.reshape(SZ,SZ,4)[:,:,0].copy();np.save(f'{OUT}/lm_{P}.npy',px);print('BAKED',P,'mean',round(float(px[px>0].mean()),4),'p99',round(float(np.percentile(px[px>0],99)),3),'max',round(float(px.max()),3),'t',round(time.time()-t0,1),flush=True)
    for o in extra:bpy.data.objects.remove(o)
