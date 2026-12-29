# 직급 × 화면 성공률 · 한 번도 못 누른 단추: python3 cover.py 폴더...
import sys,json,glob,re,collections
S=collections.defaultdict(lambda:[0,0]); av=set(); pr=collections.Counter()
KO={'center':'커맨드 센터','work':'처리 대기','board':'운영판','svc':'청소표','rooms':'보관함','ctl':'운영 요약','desk':'재고','tpl':'템플릿','naudit':'정산','settings':'설정','audit':'감사 로그','shift':'인수인계 기록','nlog':'야간 기록','stats':'통계'}
def scr(s):
    m=re.search(r'·(\w+)',s); t=m.group(1) if m else ''
    h=re.sub(r' » 창|·sp| #','',s.split('·')[-1]).strip() if '·' in s else s
    n='정산 페이지' if s.startswith('settle') else '야간 검수' if s.startswith('na/') else h or KO.get(t,t)
    if re.match(r'[0-9a-z]*$',n) : n=KO.get(n,n) or '첫 화면'
    return n[:16]+(' 창' if '» 창' in s else '')
for D in sys.argv[1:]:
    for f in glob.glob(D+'/stat-*.json'):
        for k,v in json.load(open(f)).get('scr',{}).items():
            r,s=k.split('|',1); x=S[(r,scr(s))]; x[0]+=v['n']; x[1]+=v['bad']
    for f in glob.glob(D+'/press-*.json'):
        d=json.load(open(f))
        for k in d['av']: r,s,g=k.split('|',2); av.add((r,g))
        for k,n in d['pr'].items(): r,s,g=k.split('|',2); pr[(r,g)]+=n
R=sorted({k[0] for k in S}); print('직급 | 걸음 | 이상 없이 끝난 비율')
for r in R: n=sum(v[0] for k,v in S.items() if k[0]==r); b=sum(v[1] for k,v in S.items() if k[0]==r); print(r,'|',n,'|',f'{100*(n-b)/n:.1f}%')
scrs=collections.Counter()
for (r,s),v in S.items(): scrs[s]+=v[0]
print('\n화면 | 걸음 | 비율 | 직급별 비율')
for s,n in scrs.most_common(45):
    b=sum(v[1] for k,v in S.items() if k[1]==s); print(s,'|',n,'|',f'{100*(n-b)/n:.1f}%','|',' '.join(f"{r}:{100*(S[(r,s)][0]-S[(r,s)][1])/S[(r,s)][0]:.0f}%({S[(r,s)][0]})" for r in R if (r,s) in S))
gen=lambda g:re.sub(r'\|.*','',g) if 'data-' in g or '#' in g.split('|')[0] else g
A={gen(g) for r,g in av}; P={gen(g) for (r,g) in pr}
print('\n단추 종류:',len(A),'누른 종류:',len(A&P),'못 누른 종류:',len(A-P)); print(sorted(A-P))
print('직급×단추 글까지 나눈 조합:',len(av),'누른:',len(av&set(pr)))
