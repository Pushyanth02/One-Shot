"""Generate the modular miniature cast. Run blender -b -t 2 -P tools/models.py."""
import bpy,math,os
from math import sin,cos,pi
b=bpy
b.ops.wm.read_factory_settings(use_empty=True)
def material(name,color):
 m=b.data.materials.new(name);m.diffuse_color=tuple((int(color[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
 m.metallic=.25;m.roughness=.55
 return m
ink=material('Ink','141923');steel=material('Steel','697886');suit=material('Coat','283042');scarlet=material('Scarf','fc3524')
gold=material('Glow','ffb324');chrome=material('Trim','e4e7dc');skin=material('Skin','d39260');plate=material('Plate','f33a31');finish=material('Finish','334862')
def group(name,parent=None,x=0,y=0,z=0):
 o=b.data.objects.new(name,None);b.context.collection.objects.link(o);o.parent=parent;o.location=(x,-z,y);return o
def part(p,m,x,y,z,w,h,d,r=0,shape='box',angle=0):
 if shape=='box': b.ops.mesh.primitive_cube_add(size=1)
 elif shape=='orb': b.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=.5)
 else:b.ops.mesh.primitive_cone_add(vertices=10,radius1=.5,radius2=float(shape)*.5,depth=1)
 o=b.context.object;o.parent=p;o.location=(x,-z,y);o.scale=(w,d,h);o.rotation_euler=(angle,0,r)
 b.ops.object.transform_apply(location=False,rotation=False,scale=True)
 if shape=='box' and min(w,d,h)>.06:
  mod=o.modifiers.new('Bevel','BEVEL');mod.width=min(.055,min(w,d,h)*.18);mod.segments=1;b.ops.object.modifier_apply(modifier=mod.name)
 o.data.materials.append(m)
 return o
def join(p):
 objs=[o for o in p.children if o.type=='MESH']
 if not objs:return
 b.ops.object.select_all(action='DESELECT')
 for o in objs:o.select_set(True)
 b.context.view_layer.objects.active=objs[0];b.ops.object.join()
def actor(name):
 p=group(name);hero=name=='Ace'
 coat=suit if hero else plate
 part(p,coat,0,1.01,0,.66,.63,.45,shape=1.24)
 part(p,ink,0,.78,0,.76,.15,.49)
 part(p,gold,0,.79,.25,.16,.105,.04)
 for i in [-1,1]:
  leg=group(name+('Left' if i<0 else 'Right'),p,i*.2,.74,0)
  part(leg,ink,0,-.31,0,.3,.62,.34)
  part(leg,steel,0,-.42,.16,.235,.19,.08)
  part(leg,ink,0,-.63,.06,.32,.21,.5);join(leg)
  arm=group(name+('Off' if i<0 else 'Hand'),p,i*.433,1.19,0)
  part(arm,coat,0,-.22,0,.25,.52,.34)
  part(arm,steel,0,-.45,0,.26,.09,.31)
  part(arm,ink,0,-.58,0,.24,.24,.29);join(arm)
  if not hero:part(p,ink,i*.44,1.33,0,.31,.17,.46)
 if hero:
  part(p,suit,0,.61,-.17,.91,.52,.39,shape=.68,angle=-.27)
  part(p,scarlet,0,1.33,0,.81,.22,.66,shape=1.14)
  scarf=group('Ribbon',p,-.19,1.39,-.25)
  part(scarf,scarlet,0,-.13,-.58,.26,.08,1.24,angle=-.21)
  part(scarf,scarlet,.11,-.21,-1.28,.23,.055,.5,r=-.42,angle=.2);join(scarf)
  part(p,skin,0,1.66,.015,.68,.59,.61,shape='orb')
  part(p,ink,0,1.55,.08,.69,.3,.61,shape=.95)
  part(p,ink,0,1.88,-.05,.86,.57,.81,shape='orb')
  for j in range(9):
   a=j*2.4
   part(p,ink,.31*cos(a),2+.07*cos(a),.28*sin(a),.27,.44,.34,r=.65,shape=0,angle=-.64)
  part(p,gold,0,1.72,.297,.735,.115,.138)
  part(p,chrome,0,1.749,.366,.45,.023,.01)
 else:
  part(p,ink,0,1.64,0,.84,.68,.74)
  part(p,plate,0,1.85,-.035,.93,.37,.81)
  part(p,gold,0,1.626,.38,.59,.115,.06)
  part(p,chrome,0,1.046,.255,.18,.18,.07)
  if name=='Dot':part(p,plate,0,2.08,0,.24,.24,.24,shape='orb')
  if name=='King':
   for i in range(7):part(p,gold,.39*cos(i*.898),2.21,.39*sin(i*.898),.28,.58,.26,shape=0)
  if name=='Brick':part(p,steel,0,1.94,0,1.14,.29,.88)
  if name=='Dash':
   for i in [-1,1]:part(p,chrome,i*.29,2,-.12,.105,.16,.93,angle=-.25)
  if name=='Twins':
   for i in [-1,1]:part(p,gold,i*.22,2.14,0,.13,.4,.14)
  if name=='Blink':part(p,plate,0,2.18,0,1,.63,.85,shape=.12)
  if name=='Flip':part(p,chrome,0,2,0,1.36,.16,1.36,shape=.9)
  if name=='Guard':
   for i in [-1,1]:part(p,plate,i*.68,1.5,0,.44,1.05,.7)
 join(p)
for n in ['Ace','Dot','Dash','Brick','Twins','Flip','Blink','Guard','King']:actor(n)
for i,n in enumerate(['Pip','Drift','Zip','Echo','Loop','Ray']):
 p=group(n);length=[.79,1.08,.67,1.16,.84,1.32][i]
 part(p,ink,0,-.08,0,.18,.41,.22,angle=-.18)
 part(p,finish,0,.152,length*.34,.26,.246,length)
 part(p,gold,0,.16,length*.34,.272,.045,length*.76)
 part(p,ink,0,.154,length*.8,.28,.29,.144)
 if i==1:part(p,steel,0,.014,.53,.25,.17,.5)
 if i==2:part(p,scarlet,0,.3,.2,.28,.09,.41)
 if i==3:part(p,steel,0,.36,.33,.2,.2,.5,shape=1,angle=pi/2)
 if i==4:part(p,chrome,0,.09,.25,.39,.36,.36,shape=.95)
 if i==5:
  for j in [-1,1]:part(p,steel,j*.15,.25,.6,.1,.11,1.25)
 join(p)
b.ops.export_scene.gltf(filepath=os.path.abspath('public/cast.glb'),export_format='GLB',export_animations=False)
