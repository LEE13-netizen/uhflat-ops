import json,sys
for o in json.load(open(sys.argv[1])):
  if len(sys.argv)>2 and str(o['N']) not in sys.argv[2].split(','): continue
  print('==',o['db'],o['N'],{k:o[k] for k in('reqPerSec','read','write','first','boot','rtLag','rtCheck','cpuPct','memAnonMB','activeMax','lockWaitMax','deadlocks','tempMB','hit','MBout','sync','rtLeft','errors','locks')})
  for t in o['top'][:6]: print('  T',t['calls'],t['ms'],t['mean'],t['q'][:140])
  for k,v in list(o['by'].items())[:12]: print('  ',k,v)
