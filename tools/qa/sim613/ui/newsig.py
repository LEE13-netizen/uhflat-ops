# 새 회차에서 처음 나온 것만: python3 newsig.py 새폴더 앞폴더...
import sys,json,glob
def rd(D):
    for f in glob.glob(D+'/w*.jsonl'):
        for l in open(f):
            try: yield json.loads(l)
            except Exception: pass
old={(d['type'],d.get('sig','')[:90]) for D in sys.argv[2:] for d in rd(D)}
SK={'EP','small','clip','en-ko','covered','covered-sos','click-lost','heap','slow'}; seen=set()
for d in rd(sys.argv[1]):
    k=(d['type'],d.get('sig','')[:90])
    if d['type'] in SK or k in old or k in seen or 'audit_undo' in k[1]: continue
    seen.add(k); print('['+d['type']+']',d['role'],d['dev'],d['lang'],d['seed'],d['step'],d['sig'][:130],'|',json.dumps(d['detail'],ensure_ascii=False)[:150],'|',' ← '.join(x[:48] for x in d['trail'][-3:]))
