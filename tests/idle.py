from pathlib import Path
import sys,os,time
pid=int(sys.argv[1])
pids={pid}
for _ in range(4):
 for p in list(pids):
  for path in Path('/proc/%s/task'%p).glob('*/children'):
   try:pids.update(map(int,path.read_text().split()))
   except FileNotFoundError:pass
def stat(p):
 root=Path('/proc/%s'%p)
 return [root.joinpath('comm').read_text().strip(),sum(map(int,root.joinpath('stat').read_text().split()[13:15])),*[int(x.split()[1]) for x in root.joinpath('smaps_rollup').read_text().splitlines() if x.startswith(('Rss:','Pss:'))]]
a={p:stat(p)for p in pids}
start=time.monotonic()
time.sleep(int(sys.argv[2]) if len(sys.argv)>2 else 60)
dt=time.monotonic()-start
totals=[0,0,0]
for p in sorted(pids):
 name,n,rss,pss=stat(p)
 cpu=(n-a[p][1])*100/os.sysconf('SC_CLK_TCK')/dt
 print(name,round(cpu,3),rss,pss)
 totals=[i+j for i,j in zip(totals,[cpu,rss,pss])]
print('Seconds CPU% RSS_KiB PSS_KiB',dt,*totals)
