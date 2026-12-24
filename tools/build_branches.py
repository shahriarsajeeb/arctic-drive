"""Snow-laden spruce branch sprites from CC0 Poly Haven fir sprays.
   blender -b fir_sapling_medium_1k.blend -P build_branches.py -- <spray object> <name> <outdir> <snow 0..1>"""
import bpy,sys,math,random
from mathutils import Vector,noise
objn,name,out,snow,res=sys.argv[sys.argv.index('--')+1:];res=int(res);snow=float(snow)
random.seed(sum(map(ord,name)))
src=bpy.data.objects[objn]
dg=bpy.context.evaluated_depsgraph_get()
for c in list(bpy.context.scene.collection.children_recursive)+[bpy.context.scene.collection]: c.hide_render=False
src.hide_set(False);src.hide_viewport=False
dg.update()
import bmesh
parts=[]
for inst in dg.object_instances:
    if inst.is_instance and inst.parent and inst.parent.original==src:
        parts.append((bpy.data.meshes.new_from_object(inst.object),src.matrix_world.inverted()@inst.matrix_world.copy()))
base=bpy.data.meshes.new_from_object(src.evaluated_get(dg),depsgraph=dg)
print('INST',name,len(parts),len(base.polygons))
bm=bmesh.new();bm.from_mesh(base)
for pm,mw in parts:
    pm.transform(mw);bm.from_mesh(pm)
me=bpy.data.meshes.new('m');bm.to_mesh(me);bm.free()
for m in base.materials: me.materials.append(m)
if not me.materials: me.materials.append(None)
for q in me.polygons: q.material_index=0
sc=bpy.data.scenes.new('S');bpy.context.window.scene=sc
xs=[v.co.x for v in me.vertices];ys=[v.co.y for v in me.vertices];zs=[v.co.z for v in me.vertices]
print('RAW',name,len(me.polygons),[round(f,2) for f in(min(xs),max(xs),min(ys),max(ys),min(zs),max(zs))])
# grow along +X from the origin, normalise to length 1
if max(map(abs,ys))>max(map(abs,xs)): ax=1
else: ax=0
sg=1 if (max(ys if ax else xs)>-min(ys if ax else xs)) else -1
L=max(abs(c) for c in (ys if ax else xs))
cross=xs if ax else ys
for v in me.vertices:
    a=v.co[ax]*sg/L;b=v.co[1-ax]/L*(1 if (ax==0)==(sg>0) else -1);z=v.co.z/L
    b*=.72                                   # narrower sprays
    # snow load: branch arcs over and side twigs hang down
    z=z*.75-.26*max(a,0)**2-.55*abs(b)**1.5
    v.co=(a,b,z)
me.update()
from mathutils import Matrix
bm=bmesh.new();bm.from_mesh(me);src_me=me.copy()
for (x,ang,k,dz) in ((.10,38,.50,.0),(.14,-36,.52,-.01),(.30,30,.50,-.01),(.34,-31,.46,.0),(.50,24,.42,-.02),(.54,-25,.40,-.02),(.05,4,.62,-.035)):
    z=-.26*x*x
    c=src_me.copy();c.transform(Matrix.Translation((x,0,z+dz))@Matrix.Rotation(math.radians(ang+random.uniform(-6,6)),4,'Z')@Matrix.Rotation(math.radians(14+10*x+random.uniform(-4,6)),4,'Y')@Matrix.Diagonal((k,k*random.choice((-1,1)),k,1)))
    bm.from_mesh(c)
bm.to_mesh(me);bm.free();me.update()
ob=bpy.data.objects.new('spray',me);sc.collection.objects.link(ob)
# simple faithful material: diffuse+alpha
def mk(mode):
    for i,m in enumerate(me.materials):
        al=next((im for im in bpy.data.images if 'twigs_alpha' in im.name),None)
        dif=next((im for im in bpy.data.images if 'twigs_diff' in im.name),None)
        q=bpy.data.materials.new('q');q.use_nodes=True;t=q.node_tree;t.nodes.clear()
        o=t.nodes.new('ShaderNodeOutputMaterial');mx=t.nodes.new('ShaderNodeMixShader');tr=t.nodes.new('ShaderNodeBsdfTransparent')
        a=t.nodes.new('ShaderNodeTexImage');a.image=al;al.colorspace_settings.name='Non-Color'
        if mode=='col':
            s=t.nodes.new('ShaderNodeBsdfDiffuse');c=t.nodes.new('ShaderNodeTexImage');c.image=dif;t.links.new(c.outputs[0],s.inputs[0])
        else: s=normal_node(t)
        t.links.new(a.outputs[0],mx.inputs[0]);t.links.new(tr.outputs[0],mx.inputs[1]);t.links.new(s.outputs[0],mx.inputs[2]);t.links.new(mx.outputs[0],o.inputs[0])
        me.materials[i]=q
def normal_node(t):
    g=t.nodes.new('ShaderNodeNewGeometry');m=t.nodes.new('ShaderNodeVectorMath');m.operation='MULTIPLY_ADD';m.inputs[1].default_value=(.5,)*3;m.inputs[2].default_value=(.5,)*3
    e=t.nodes.new('ShaderNodeEmission');t.links.new(g.outputs['Normal'],m.inputs[0]);t.links.new(m.outputs[0],e.inputs[0]);return e
# snow: settles on up-facing twigs as pillows, heaviest along the spine
G=.026;cells={}
for v in me.vertices:
    k=(round(v.co.x/G),round(v.co.y/G))
    if k not in cells or v.co.z>cells[k].z: cells[k]=v.co.copy()
def load(p):
    cov=noise.noise(Vector((p.x*3.6,p.y*4.4,snow*9+len(name)+ord(name[0]))))*.5+.5
    return cov*.9+math.exp(-(p.y/.13)**2)*.42-.10*p.x
keep={k:p for k,p in cells.items() if .015<p.x<.99 and load(p)>1.02-snow*.52}
def nb(k):return sum((k[0]+i,k[1]+j) in keep for i in(-1,0,1) for j in(-1,0,1))-1
mb=bpy.data.metaballs.new('snow');mb.resolution=.0075;mb.render_resolution=.0075;mb.threshold=.5
n=0
for k,p in keep.items():
    c=nb(k)
    if c<3: continue                          # no stray balls
    r=(.012+.0034*c)*(.85+.3*random.random())*(.7+snow*.45)
    e=mb.elements.new();e.type='ELLIPSOID';e.co=p+Vector((0,0,r*.35));e.radius=r*1.7;e.size_x=1.2;e.size_y=1.1;e.size_z=.72;n+=1
mo=bpy.data.objects.new('snow',mb);sc.collection.objects.link(mo)
sc.view_layers[0].update();dg=bpy.context.evaluated_depsgraph_get()
sm=bpy.data.meshes.new_from_object(mo.evaluated_get(dg));bpy.data.objects.remove(mo)
bm=bmesh.new();bm.from_mesh(sm)
for _ in range(5):bmesh.ops.smooth_vert(bm,verts=bm.verts,factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
bm.to_mesh(sm);bm.free()
for v in sm.vertices:
    f=noise.noise(v.co*28)*.006+noise.noise(v.co*70)*.0025;v.co+=v.normal*f
for p in sm.polygons:p.use_smooth=True
so=bpy.data.objects.new('snow',sm);sc.collection.objects.link(so)
print('SNOW',name,n,len(sm.polygons))
def snowmat(mode):
    q=bpy.data.materials.new('sn');q.use_nodes=True;t=q.node_tree;t.nodes.clear();o=t.nodes.new('ShaderNodeOutputMaterial')
    if mode=='col': s=t.nodes.new('ShaderNodeBsdfDiffuse');s.inputs[0].default_value=(.9,.92,.95,1)
    else: s=normal_node(t)
    t.links.new(s.outputs[0],o.inputs[0]);sm.materials.clear();sm.materials.append(q)
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True
sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.render.threads_mode='FIXED';sc.render.threads=3
sc.render.film_transparent=True;sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA'
sc.cycles.transparent_max_bounces=48;sc.cycles.diffuse_bounces=3
c=bpy.data.cameras.new('c');c.type='ORTHO';c.ortho_scale=1.12;c.clip_end=20;co=bpy.data.objects.new('c',c);sc.collection.objects.link(co);sc.camera=co
sc.render.resolution_x=res;sc.render.resolution_y=res
V={'top':((.5,0,5),(0,0,0)),'side':((.5,-5,-.10),(math.pi/2,0,0)),'front':((5,0,-.10),(math.pi/2,0,math.pi/2))}
for mode in('col','nor'):
    mk(mode);snowmat(mode)
    w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1) if mode=='col' else (0,0,0,1)
    sc.view_settings.view_transform='Standard' if mode=='col' else 'Raw'
    sc.cycles.samples=24*res//1024+4 if mode=='col' else 8;sc.cycles.use_denoising=(mode=='col')
    for v,(p,r) in V.items():
        co.location=p;co.rotation_euler=r;sc.render.filepath=f"{out}/{name}_{v}_{mode}.png";bpy.ops.render.render(write_still=True)
# keep the 3D branch for impostor renders
for o in(ob,so):o.select_set(True)
mk('col');snowmat('col')
bpy.data.libraries.write(f"{out}/{name}.blend",{ob,so},fake_user=True)
