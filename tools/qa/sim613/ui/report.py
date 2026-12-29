# 찾은 것 모아 보기: python3 report.py 폴더 [종류,종류] [줄 수]
import sys,json,glob,collections
D=sys.argv[1]; T=set(sys.argv[2].split(',')) if len(sys.argv)>2 and sys.argv[2]!='-' else None; N=int(sys.argv[3]) if len(sys.argv)>3 else 60
tot=collections.Counter(); 
for f in glob.glob(D+'/stat-*.json'):
    s=json.load(open(f))
    for k,v in s.items():
        if isinstance(v,(int,float)): tot[k]+=v
print(dict(tot)); G={}; ep=collections.Counter()
for f in glob.glob(D+'/w*.jsonl'):
    for l in open(f):
        try: d=json.loads(l)
        except: continue
        if d['type']=='EP': ep[d['role']]+=d['steps']; continue
        if T and d['type'] not in T: continue
        G.setdefault((d['type'],d['sig'][:130]),[]).append(d)
print(dict(ep))
c=collections.Counter(k[0] for k in G); print(dict(c))
for k,L in sorted(G.items(),key=lambda x:(x[0][0],-len(x[1])))[:N]:
    d=L[0]; roles=','.join(sorted({x['role'] for x in L})); print(f"[{k[0]}] x{len(L)} {k[1]} | {roles} | seed {d['seed']}@{d['step']} {d['dev']} {d['lang']} | {json.dumps(d['detail'],ensure_ascii=False)[:230]} | ← {d['trail'][-1] if d['trail'] else ''}")
