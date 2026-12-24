"""Stage 3: vertex occlusion for unmapped surfaces, then export.
   blender -b cabin.blend -P export_car.py -- out.glb"""
import bpy,sys,math
from mathutils import Vector
out=sys.argv[sys.argv.index('--')+1];sc=bpy.context.scene
for n in('interior','steering'):
    me=next(o for o in sc.objects if o.name.split('.')[0]==n).data
    if 'UVMap.001' in me.uv_layers:me.uv_layers.remove(me.uv_layers['UVMap.001'])
    me.attributes.remove(me.attributes['seen'])
# ---- bake cabin ambient occlusion into vertex colours (rays reach 0.5 m, normals face the driver's eye)
from mathutils.bvhtree import BVHTree
import random,numpy as np
random.seed(3);V=[];F=[]
find=lambda n:next(o for o in sc.objects if o.name.split('.')[0]==n)
for n in('interior','steering','screen','body','mirror_mid'):
    o=find(n);b=len(V);V+=[tuple(v.co+o.location) for v in o.data.vertices];F+=[tuple(b+i for i in p.vertices) for p in o.data.polygons]
tree=BVHTree.FromPolygons(V,F);eye=Vector((-.3,-.1,1.12))
dirs=[]
for i in range(24):
    z=(i+.5)/24;a=i*2.399963;r=math.sqrt(1-z);dirs.append(Vector((r*math.cos(a),r*math.sin(a),math.sqrt(z))))
for n in('interior','steering','screen'):
    o=find(n);me=o.data;N=len(me.vertices);co=np.empty(N*3,'f');no=np.empty(N*3,'f');me.vertices.foreach_get('co',co);me.vertices.foreach_get('normal',no)
    co=co.reshape(-1,3)+np.array(o.location);no=no.reshape(-1,3);out_=np.ones((N,4),'f');memo={}
    for i in range(N):
        p=Vector(co[i]);nn=Vector(no[i])
        if nn.length<.5:nn=Vector((0,0,1))
        if nn.dot(eye-p)<0:nn=-nn
        key=(round(p.x*250),round(p.y*250),round(p.z*250),round(nn.x*3),round(nn.y*3),round(nn.z*3));a=memo.get(key)
        if a is None:
            t=nn.orthogonal().normalized();b=nn.cross(t);q=p+nn*.004;s=0
            for d in dirs:
                h=tree.ray_cast(q,t*d.x+b*d.y+nn*d.z,.5)
                s+=1 if h[0] is None else (h[3]/.5)**.7
            a=memo[key]=s/len(dirs)
        out_[i,:3]=a
    ca=me.color_attributes.new('AO','BYTE_COLOR','POINT');me.color_attributes.active_color=ca;ca.data.foreach_set('color',out_.ravel())
    print('AO',n,len(me.vertices))
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',export_yup=True,export_animations=False,export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=True)
