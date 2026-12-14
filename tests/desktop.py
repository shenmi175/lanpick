import gi,subprocess as sp,time,os,re,sys
gi.require_version('Gdk','3.0')
from gi.repository import Gdk
from pathlib import Path
def sample(pid):
 rows=[]
 for p in [pid]+[int(n) for n in Path(f'/proc/{pid}/task/{pid}/children').read_text().split()]:
  try:
   m=Path(f'/proc/{p}/smaps_rollup').read_text().splitlines()
   rows.append([p,Path(f'/proc/{p}/comm').read_text().strip(),*[int(x.split()[1]) for x in m if x.startswith(('Rss:','Pss:'))],sum(map(int,Path(f'/proc/{p}/stat').read_text().split()[13:15]))])
  except OSError: pass
 return rows
pid=int(sys.argv[1])
if len(sys.argv)<3:
 for i in range(20):
  time.sleep(1)
  tree=sp.check_output(['xwininfo','-root','-tree']).decode()
  match=re.search(r'(0x[0-9a-f]+) "轻收 · LanPick".*? (\d+)x(\d+)\+',tree)
  if match:break
 assert match
 time.sleep(3)
 w=GdkX11=None
 gi.require_version("GdkX11","3.0")
 from gi.repository import GdkX11
 w=GdkX11.X11Window.foreign_new_for_display(Gdk.Display.get_default(),int(match[1],16))
 pix=Gdk.pixbuf_get_from_window(w,0,0,w.get_width(),w.get_height());pix.savev("report/desktop.png","png",[],[])
def group():
 tree=sp.check_output(['ps','-eo','pid,ppid']).decode().splitlines()[1:]
 ids={pid}
 for _ in range(5):
  for row in tree:
   child,parent=map(int,row.split())
   if parent in ids:ids.add(child)
 return [sample(p)[0] for p in sorted(ids) if Path(f'/proc/{p}').exists()]
a=group();time.sleep(10);b=group()
print('pid name rss_kib pss_kib ticks',b)
print('total RSS PSS KiB',sum(x[2] for x in b),sum(x[3] for x in b),'CPU %',(sum(x[4] for x in b)-sum(x[4] for x in a))*10/os.sysconf('SC_CLK_TCK'))
