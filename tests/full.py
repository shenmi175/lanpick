import tempfile,os,time,sqlite3,subprocess as sp,sys,http.client as http,hashlib,base64
from pathlib import Path
import cv2
with tempfile.TemporaryDirectory() as d:
 data=Path(d)/"LanPick";data.mkdir()
 target=Path(d)/"incoming"
 db=sqlite3.connect(data/"state.db")
 db.execute("CREATE TABLE config(k TEXT PRIMARY KEY,v TEXT)")
 db.execute("INSERT INTO config VALUES('dir',?)",(str(target),))
 db.commit();db.close()
 proc=sp.Popen(["bin/lanpick"],env=dict(os.environ,XDG_CONFIG_HOME=d,GDK_BACKEND="x11"),stderr=sp.DEVNULL)
 try:
  sp.run(['/usr/bin/python3','tests/desktop.py',str(proc.pid)],check=True,env=dict(os.environ,GDK_BACKEND="x11"))
  assert proc.poll() is None and target.exists()
  url=cv2.QRCodeDetector().detectAndDecode(cv2.imread("report/desktop.png"))[0]
  addr=url.split('/')[2];auth=url.split('#')[1]
  def req(method,path,body=None,**headers):
   c=http.HTTPConnection(addr,timeout=10)
   c.request(method,path,body,{'Authorization':'Bearer '+auth,'X-Key':'b'*64+'-2','Tus-Resumable':'1.0.0',**headers})
   r=c.getresponse();data=r.read()
   assert r.status<300,r.status
   return r.headers.get('Location') or data.decode()
  auth=req("POST","/api/login")
  b=os.urandom(8<<20)
  path=req("POST","/api/files/",**{"Upload-Length":str(1<<30),"Upload-Metadata":"name "+base64.b64encode(b"large.bin").decode()}).split(addr)[1]
  pids=[proc.pid]+[int(p) for p in sp.check_output(["pgrep","-P",str(proc.pid)]).split()]
  peak=[0,0];by={}
  start=time.monotonic()
  for i in range(128):
   req("PATCH",path,b,**{"Content-Type":"application/offset+octet-stream","Upload-Offset":str(i*len(b))})
   total=[0,0]
   for pid in pids:
    root=Path('/proc')/str(pid)
    m=[int(x.split()[1])for x in (root/'smaps_rollup').read_text().splitlines() if x.startswith(('Rss:','Pss:'))]
    name=(root/'comm').read_text().strip()
    by[name]=list(map(max,by.get(name,[0,0]),m));total=list(map(sum,zip(total,m)))
   peak=list(map(max,peak,total))
  print('desktop MiB/s',1024/(time.monotonic()-start),'peak RSS PSS KiB',peak,by,flush=True)
  assert (target/'large.bin').stat().st_size==1<<30
  time.sleep(8)
  sp.run(['python3','tests/idle.py',str(proc.pid)],check=True)
 finally:
  proc.terminate();proc.wait()
