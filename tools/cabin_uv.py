"""Stage 1 of the cabin light bake: group the car, orient panels, find what the driver sees, unwrap it, save a .blend.
   blender -b -P cabin_uv.py -- source.glb out.blend"""
import bpy,sys,os,time
import numpy as np
A=sys.argv[sys.argv.index('--')+1:];T0=time.time()
head=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'car_parts.py')).read().replace("src,out=sys.argv[sys.argv.index('--')+1:]","src,out=A")
exec(head)
from mathutils.bvhtree import BVHTree
import bmesh
find=lambda n:next(o for o in sc.objects if o.name.split('.')[0]==n)
# steering turns about its column: put the origin on the rim's centre, axis goes into the runtime
st=find('steering');co=np.array([v.co for v in st.data.vertices]);r=np.linalg.norm(co-co.mean(0),axis=1);rim=co[r>np.percentile(r,60)];c=Vector(((rim.max(0)+rim.min(0))/2).tolist());c.x=(co[:,0].max()+co[:,0].min())/2
st.data.transform(Matrix.Translation(-c));st.location+=c
EYE=Vector((-.385,-.21,1.125))
def tree(names):
    V=[];F=[];own=[]
    for n in names:
        o=find(n);b=len(V);V+=[tuple(v.co+o.location) for v in o.data.vertices];F+=[tuple(b+i for i in p.vertices) for p in o.data.polygons];own+=[(n,i) for i in range(len(o.data.polygons))]
    return BVHTree.FromPolygons(V,F),own
occ=[n for n in('interior','steering','screen','body','mirror_mid')]
tr,own=tree(occ);off={};k=0
for n in occ:off[n]=k;k+=len(find(n).data.polygons)
for n in('interior','steering'):
    o=find(n);me=o.data;L=o.location;N=len(me.polygons);vis=np.zeros(N,bool);sgn=np.zeros(N);area=np.zeros(N)
    # a face is seen when a ray from the eye reaches its centre or a point near a corner
    for p in me.polygons:
        i=p.index;area[i]=p.area;c0=p.center+L;vs=[me.vertices[j].co+L for j in p.vertices]
        for q in (c0,*[c0.lerp(v,.82) for v in vs]):
            d=q-EYE;l=d.length;h=tr.ray_cast(EYE,d/l,l+.002)
            if h[0] is None or h[2]==off[n]+i or (h[0]-q).length<.0012:vis[i]=True;break
        sgn[i]=p.normal.dot(EYE-c0)
    # parts whose visible side is back to front get turned round as a whole
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.00005) if False else None
    key={};par=np.arange(N)
    def root(a):
        while par[a]!=a:par[a]=par[par[a]];a=par[a]
        return a
    for p in me.polygons:
        ks=[tuple(np.round(np.array(me.vertices[j].co)*20000).astype(int)) for j in p.vertices]
        for a in range(3):
            e=tuple(sorted((ks[a],ks[(a+1)%3])))
            if e in key:
                x,y=root(key[e]),root(p.index)
                if x!=y:par[y]=x
            else:key[e]=p.index
    bm.free();rt_=np.array([root(i) for i in range(N)]);flip=np.zeros(N,bool)
    for c_ in np.unique(rt_[vis]):
        m=(rt_==c_);w=vis&m
        if (np.sign(sgn[w])*area[w]).sum()<0:flip[m]=True
    wrong=vis&((sgn<0)^flip)
    print(n,'faces',N,'visible',vis.sum(),'area',round(area.sum(),2),'visible area',round(area[vis].sum(),2),'flipped',flip.sum(),'still backwards',wrong.sum(),round(area[wrong].sum(),3),'t',round(time.time()-T0,1))
    # flip while keeping the authored smooth normals
    cn=np.empty(len(me.corner_normals)*3,'f');me.corner_normals.foreach_get('vector',cn);cn=cn.reshape(-1,3,3);vi=np.empty(N*3,'i');me.loops.foreach_get('vertex_index',vi);vi=vi.reshape(-1,3);fl=flip|wrong
    uvs=[]
    for u in me.uv_layers:
        a=np.empty(N*6,'f');u.data.foreach_get('uv',a);uvs.append(a.reshape(-1,3,2))
    nv=vi.copy();nc=cn.copy();nv[fl]=vi[fl][:,::-1];nc[fl]=-cn[fl][:,::-1]
    mi=np.empty(N,'i');me.polygons.foreach_get('material_index',mi);vc=np.empty(len(me.vertices)*3,'f');me.vertices.foreach_get('co',vc)
    m2=bpy.data.meshes.new(n);m2.vertices.add(len(me.vertices));m2.vertices.foreach_set('co',vc);m2.loops.add(N*3);m2.loops.foreach_set('vertex_index',nv.ravel());m2.polygons.add(N);m2.polygons.foreach_set('loop_start',np.arange(0,N*3,3));m2.polygons.foreach_set('material_index',mi)
    for u,a in zip(me.uv_layers,uvs):
        a=a.copy();a[fl]=a[fl][:,::-1];q=m2.uv_layers.new(name=u.name);q.data.foreach_set('uv',a.ravel())
    m2.update();m2.validate(clean_customdata=False)
    for m in me.materials:m2.materials.append(m)
    m2.normals_split_custom_set([tuple(v) for v in nc.reshape(-1,3).tolist()])
    lm=m2.uv_layers.new(name='LM');lm.data.foreach_set('uv',np.full(N*6,-1.,'f'));m2.uv_layers.active=lm
    o.data=m2
    # one ring of neighbours so no sliver is left unlit
    seen=set(nv[vis].ravel().tolist());grow=np.array([any(int(j) in seen for j in f) for f in nv])
    at=m2.attributes.new('seen','BOOLEAN','FACE');at.data.foreach_set('value',grow)
    m2.polygons.foreach_set('select',grow)
print('orient done',round(time.time()-T0,1))
bpy.ops.object.select_all(action='DESELECT')
for n in('interior','steering'):find(n).select_set(True)
bpy.context.view_layer.objects.active=find('interior');bpy.ops.object.mode_set(mode='EDIT');bpy.context.tool_settings.mesh_select_mode=(False,False,True);bpy.context.tool_settings.use_uv_select_sync=True
bpy.ops.uv.smart_project(angle_limit=math.radians(62),island_margin=.0012,area_weight=.3,correct_aspect=False,scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
u=np.concatenate([np.array([d.uv for d in find(n).data.uv_layers['LM'].data]) for n in('interior','steering')]);w=u[:,0]>=0;t=u.reshape(-1,3,2);a=np.abs(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]))/2;print('LM range',u[w].min(0),u[w].max(0),'fill',round(a[w.reshape(-1,3)[:,0]].sum(),3),'t',round(time.time()-T0,1))
bpy.ops.wm.save_as_mainfile(filepath=out)
