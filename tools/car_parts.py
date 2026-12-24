"""Regroups the CC-BY Model 3 into controllable parts, in metres. Run by cabin_uv.py."""
import bpy,sys,re,math
from mathutils import Vector,Matrix
src,out=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc=bpy.context.scene
ms=[o for o in sc.objects if o.type=='MESH']
def bb(o):
    vs=[v.co for v in o.data.vertices]
    return [min(v[i] for v in vs) for i in range(3)],[max(v[i] for v in vs) for i in range(3)]
# bake world transforms
for o in ms:
    mw=o.matrix_world.copy()
    if o.data.users>1:o.data=o.data.copy()
    o.data.transform(mw)
    if mw.determinant()<0:o.data.flip_normals()
for o in ms:o.parent=None;o.matrix_world=Matrix()
drop=('chassis_chassis','door_lf_ok','door_lr_ok','door_rf_ok','door_rr_ok')
for o in list(ms):
    if o.name.startswith(drop) : ms.remove(o);bpy.data.objects.remove(o)
W=[o for o in ms if o.name.startswith('wheels')]
ty=[o for o in W if 'wheels.3' in o.name]
ax=[]
for o in ty:
    a,b=bb(o);ax.append(((a[1]+b[1])/2,(a[2]+b[2])/2,(b[2]-a[2])/2));print('AXLE',o.name,ax[-1])
front=max(a[0] for a in ax);rear=min(a[0] for a in ax);S=2.875/(front-rear)
print('SCALE',S,'tyre R',ax[0][2]*S)
gz=min(a[1]-a[2] for a in ax);cy=(front+rear)/2
M=Matrix.Scale(S,4)@Matrix.Translation(Vector((0,-cy,-gz)))
for o in ms:o.data.transform(M)
def matname(o):return o.data.materials[0].name.split('.')[0]+'.'+'.'.join(o.data.materials[0].name.split('.')[1:]) if o.data.materials else ''
groups={}
def put(g,o):groups.setdefault(g,[]).append(o)
def split_lr(o,g):
    # separate by x sign
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
    import bmesh
    for sgn,sfx in((-1,'l'),(1,'r')):
        c=o.copy();c.data=o.data.copy();sc.collection.objects.link(c)
        bm=bmesh.new();bm.from_mesh(c.data)
        bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.calc_center_median().x*sgn<=0],context='FACES')
        bm.to_mesh(c.data);bm.free();put(g+sfx,c)
    bpy.data.objects.remove(o)
INT=('dvorright_','dvorleft_','base_','Plastic_','belt_','black_black','satin_red','paint_black','hitam.001','hitam.002','hitam.005','hitam.006','texture_Leather','aluminium2','aluminium_mov','Putih','whiteleather','Carpet','black.001','black.002','black.003','black.005','chromeBELT','chrome__','texture_Buttons','Seat Leather','Leather_white','interiorlights','_plastic_black')
for o in list(ms):
    n=o.name;m=o.data.materials[0].name if o.data.materials else ''
    if o in W:
        a,b=bb(o);split_lr(o,'wheel_f' if (a[1]+b[1])/2>0 else 'wheel_r');continue
    if n.startswith('hub_'):
        put('body',o);continue
    if n.startswith('movsteer_1.0_'):put('steering',o)
    elif n.startswith('LCDs'):put('screen',o)
    elif n.startswith('windscreen'):put('windscreen',o)
    elif n.startswith('mirror_inside'):put('mirror_mid',o)
    elif n.startswith('door_l') and 'mirror_inside' in n:put('mirror_l',o)
    elif n.startswith('door_r') and 'mirror_inside' in n:put('mirror_r',o)
    elif m.startswith('glass'):put('glass',o)
    elif 'breaklight' in m:put('l_brake',o)
    elif 'rear_light' in m or 'rear light' in m:put('l_tail',o)
    elif 'indicator' in m:put('l_ind',o)
    elif 'front_light' in m or 'front light' in m or 'foglight' in m:put('l_front',o)
    elif 'tembus' in m:put('l_lens',o)
    elif n.startswith('door_') and not m.startswith('primary'):put('interior',o)
    elif n.startswith(INT):put('interior',o)
    else:put('body',o)
for g,obs in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:o.select_set(True)
    bpy.context.view_layer.objects.active=obs[0]
    if len(obs)>1:bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active;o.name=g;o.data.name=g
    if g.startswith('wheel_') or g=='steering' or g.startswith('mirror') or g=='screen':
        a,b=bb(o)
        c=Vector([(a[i]+b[i])/2 for i in range(3)])
        if g.startswith('wheel_'):
            c.y=(2.875/2)*(1 if g[6]=='f' else -1);c.z=ax[0][2]*S
        o.data.transform(Matrix.Translation(-c));o.location=c
    a,b=bb(o)
    print('GRP',g,len(o.data.polygons),[round(v,3) for v in o.location],[round(v,3) for v in a],[round(v,3) for v in b],[m.name for m in o.data.materials][:6])
for o in list(sc.objects):
    if o.type!='MESH':bpy.data.objects.remove(o)
