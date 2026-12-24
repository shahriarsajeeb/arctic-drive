"""Frosted bare birch spray sprite (procedural). blender -b -P build_birch_twig.py -- outdir res"""
import bpy,sys,math,random
from mathutils import Vector
out,res=sys.argv[sys.argv.index('--')+1:];res=int(res);random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene
cu=bpy.data.curves.new('t','CURVE');cu.dimensions='3D';cu.bevel_depth=1;cu.bevel_resolution=1;cu.resolution_u=2
def grow(p,d,L,r,lv):
    n=max(3,int(L/.045));pts=[(p.copy(),r)];q=p.copy();dd=d.copy()
    for i in range(n):
        dd=(dd+Vector((random.gauss(0,.10),random.gauss(0,.10),random.gauss(0,.05)-.012*lv))).normalized();q=q+dd*(L/n);rr=r*(1-.72*(i+1)/n);pts.append((q.copy(),rr))
        if lv<4 and i>0 and random.random()<(.62,.62,.55,.42)[lv]:
            a=random.choice((-1,1))*random.uniform(.45,.85);c,s=math.cos(a),math.sin(a)
            e=Vector((dd.x*c-dd.y*s,dd.x*s+dd.y*c,dd.z+random.uniform(-.25,.25))).normalized()
            grow(q,e,L*random.uniform(.38,.62)*(1-.35*i/n),max(rr*.62,.0011),lv+1)
    sp=cu.splines.new('POLY');sp.points.add(len(pts)-1)
    for k,(v,w) in enumerate(pts):sp.points[k].co=(*v,1);sp.points[k].radius=w
grow(Vector((0,0,0)),Vector((1,0,0)),.95,.0085,0)
ob=bpy.data.objects.new('t',cu);sc.collection.objects.link(ob)
def mat(mode):
    q=bpy.data.materials.new('q');q.use_nodes=True;t=q.node_tree;t.nodes.clear();o=t.nodes.new('ShaderNodeOutputMaterial');g=t.nodes.new('ShaderNodeNewGeometry')
    if mode=='col':
        s=t.nodes.new('ShaderNodeBsdfDiffuse');x=t.nodes.new('ShaderNodeSeparateXYZ');t.links.new(g.outputs['Normal'],x.inputs[0])
        n=t.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=9;a=t.nodes.new('ShaderNodeMath');a.operation='MULTIPLY_ADD';a.inputs[1].default_value=.9;t.links.new(x.outputs[2],a.inputs[0]);t.links.new(n.outputs[0],a.inputs[2])
        r=t.nodes.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.35;r.color_ramp.elements[0].color=(.055,.040,.036,1);r.color_ramp.elements[1].position=.85;r.color_ramp.elements[1].color=(.80,.83,.88,1)
        t.links.new(a.outputs[0],r.inputs[0]);t.links.new(r.outputs[0],s.inputs[0])
    else:
        m=t.nodes.new('ShaderNodeVectorMath');m.operation='MULTIPLY_ADD';m.inputs[1].default_value=(.5,)*3;m.inputs[2].default_value=(.5,)*3;s=t.nodes.new('ShaderNodeEmission');t.links.new(g.outputs['Normal'],m.inputs[0]);t.links.new(m.outputs[0],s.inputs[0])
    t.links.new(s.outputs[0],o.inputs[0]);cu.materials.clear();cu.materials.append(q)
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True
sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.render.threads_mode='FIXED';sc.render.threads=2;sc.render.film_transparent=True;sc.render.image_settings.color_mode='RGBA'
c=bpy.data.cameras.new('c');c.type='ORTHO';c.ortho_scale=1.12;co=bpy.data.objects.new('c',c);sc.collection.objects.link(co);sc.camera=co;co.location=(.5,0,5)
sc.render.resolution_x=sc.render.resolution_y=res
for mode in('col','nor'):
    mat(mode);w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1) if mode=='col' else (0,0,0,1);sc.view_settings.view_transform='Standard' if mode=='col' else 'Raw';sc.cycles.samples=24
    sc.render.filepath=f"{out}/e_top_{mode}.png";bpy.ops.render.render(write_still=True)
mat('col');bpy.data.libraries.write(f"{out}/e.blend",{ob},fake_user=True)
