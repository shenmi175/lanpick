import http.client as http,tempfile,subprocess as sp,os,time,hashlib,base64,threading,socket,sys
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
root=tempfile.TemporaryDirectory()
folder=Path(root.name)/'received'
addr='127.0.0.1:18787'
key='a'*64+'-123'
chunk=8<<20
def call(method,path,body=None,want=200,**extra):
 c=http.HTTPConnection(addr,timeout=30)
 c.request(method,'/api/'+path,body,{'Authorization':'Bearer '+auth,'Tus-Resumable':'1.0.0','X-Key':key,**extra})
 r=c.getresponse();data=r.read()
 assert r.status==want,(method,path,r.status,data[:300])
 return data.decode(),r.headers
def start():
 global proc,auth,url
 proc=sp.Popen(['bin/receiver','-root',root.name,'-addr',addr],stdout=sp.PIPE,stderr=log,text=True)
 url=proc.stdout.readline().strip()
 auth=url.split('#')[1];auth=call('POST','login')[0]
def create(name,n,want=201):
 _,h=call('POST','files/',want=want,**{'Upload-Length':str(n),'Upload-Metadata':'name '+base64.b64encode(name.encode()).decode()})
 if want==201:return 'files/'+h['Location'].split('/')[-1]
def patch(path,pos,b,want=204):
 return call('PATCH',path,b,want,**{'Content-Type':'application/offset+octet-stream','Upload-Offset':str(pos)})
def upload(name,n):
 b=os.urandom(chunk);sha=hashlib.sha256()
 path=create(name,n*chunk)
 for i in range(n):patch(path,i*chunk,b);sha.update(b)
 with (folder/name).open('rb') as f:assert hashlib.file_digest(f,'sha256').digest()==sha.digest()
def measure(pid):
 rows=Path(f'/proc/{pid}/smaps_rollup').read_text().splitlines()
 return [int(x.split()[1])for x in rows if x.startswith(('Rss:','Pss:'))]
def ticks():return sum(map(int,Path(f'/proc/{proc.pid}/stat').read_text().split()[13:15]))
with tempfile.TemporaryFile() as log:
 start()
 try:
  old=auth;auth='invalid';call('GET','find',want=401);auth=old
  for bad in ['../x','/tmp/x','a\\b','..']:create(bad,5,400)
  for i in range(2):patch(create('same',1),0,bytes([i]))
  assert (folder/'same').read_bytes()==b'\0' and (folder/'same (1)').read_bytes()==b'\1'
  path=create('resume',chunk)
  c=http.HTTPConnection(addr);c.putrequest('PATCH','/api/'+path)
  for k,v in {'Authorization':'Bearer '+auth,'X-Key':key,'Tus-Resumable':'1.0.0','Upload-Offset':'0','Content-Type':'application/offset+octet-stream','Content-Length':str(chunk)}.items():c.putheader(k,v)
  c.endheaders();c.send(b'a'*2345678);c.close();time.sleep(.4)
  proc.kill();proc.wait();start()
  new=auth;auth=old;call('HEAD',path,want=401);auth=new
  n=int(call('HEAD',path)[1]['Upload-Offset']);assert 0<n<chunk
  print('disconnect/restart offset',n)
  def action(op):call('POST','action/'+path.split('/')[-1]+'?op='+op)
  action('pause');patch(path,n,b'b',423);action('resume')
  patch(path,n,b'b'*(chunk-n));assert (folder/'resume').read_bytes()==b'a'*n+b'b'*(chunk-n)
  path=create('cancel',4);patch(path,0,b'1');action('cancel');assert not list((folder/'.lanpick').iterdir())
  print('auth, traversal, collision, pause, resume, cancel, cleanup PASS')
  sp.run(['node','tests/mobile.cjs',url],check=True)
  sp.run(["node","tests/reselect.cjs",url],check=True)
  assert (folder/'山间漫步.mp4').read_bytes()==bytes([2])*10000000
  a=ticks();time.sleep(5);print('idle RSS/PSS KiB',measure(proc.pid),'CPU %',(ticks()-a)*100/os.sysconf('SC_CLK_TCK')/5)
  peak=[0,0];a=ticks();starttime=time.monotonic()
  with ThreadPoolExecutor(2) as pool:
   jobs=[pool.submit(upload,'test'+str(i),128)for i in range(2)]
   while not all(j.done() for j in jobs):
    peak=list(map(max,peak,measure(proc.pid)));time.sleep(.04)
   for j in jobs:j.result()
  dt=time.monotonic()-starttime
  print('2 x 1 GiB SHA256 PASS peak RSS/PSS KiB',peak,'MiB/s incl both hashes',round(2048/dt,2),'CPU %',round((ticks()-a)*100/os.sysconf('SC_CLK_TCK')/dt,2))
 finally:
  proc.kill();proc.wait();log.seek(0);print(log.read().decode()[-350:])
