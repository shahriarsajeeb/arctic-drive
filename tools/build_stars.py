"""Bakes naked-eye stars into local sky directions for Inari (68.9N 27.0E), 28 Jan 2026, 00:00 EET.
   python3 build_stars.py hygdata.csv out.bin     x=east y=up z=south, per star: int16 xyz, uint8 mag, uint8 colour"""
import csv,sys,math,struct,datetime
lat=math.radians(68.9);lon=27.0
t=datetime.datetime(2026,1,27,22,0);d=(t-datetime.datetime(2000,1,1,12)).total_seconds()/86400
lst=math.radians((280.46061837+360.98564736629*d+lon)%360);n=0;o=b''
for r in csv.DictReader(open(sys.argv[1])):
    if r['id']=='0':continue
    m=float(r['mag'])
    if m>6.3:continue
    ra=math.radians(float(r['ra'])*15);de=math.radians(float(r['dec']));h=lst-ra
    e=-math.cos(de)*math.sin(h);no=math.sin(de)*math.cos(lat)-math.cos(de)*math.cos(h)*math.sin(lat);u=math.sin(de)*math.sin(lat)+math.cos(de)*math.cos(h)*math.cos(lat)
    if u<-.02:continue
    ci=float(r['ci'] or .5);o+=struct.pack('<hhhBB',*(int(round(v*32767)) for v in(e,u,-no)),int(max(0,min(255,(m+1.6)/8*255))),int(max(0,min(255,(ci+.4)/2.4*255))));n+=1
open(sys.argv[2],'wb').write(o);print('stars',n,len(o))
