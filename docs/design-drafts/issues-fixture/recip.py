import sys, json, collections
D=sys.argv[1]
side = {'C00053553':'opposed','C00640086':'favor','C00540443':'favor','C00674093':'favor','C00688655':'favor'}
cn={}
for line in open(f'{D}/cn.txt', encoding='latin-1'):
    f=line.split('|'); cn[f[0]]=dict(name=f[1], party=f[2], state=f[4], office=f[5], district=f[6], ici=f[7])
rec=collections.defaultdict(float); cnt=collections.Counter(); out=collections.defaultdict(float)
for line in open(f'{D}/itpas2.txt', encoding='latin-1'):
    f=line.rstrip('\n').split('|')
    if f[0] not in side or f[19]=='X': continue
    amt=float(f[14] or 0)
    if f[5]=='24K': rec[(side[f[0]], f[16])]+=amt; cnt[(side[f[0]],f[16])]+=1
    elif f[5] in ('24E','24A'): out[(f[0], f[16], f[5])]+=amt
res={}
for s in ('favor','opposed'):
    rows=sorted([(v,k[1]) for k,v in rec.items() if k[0]==s], reverse=True)
    res[s]=dict(n=len(rows), total=sum(v for v,_ in rows), top=[dict(cand=c, amount=v, count=cnt[(s,c)], **cn.get(c,{})) for v,c in rows[:10]])
res['outside']=sorted([dict(committee=k[0], cand=k[1], tp=k[2], amount=v, **cn.get(k[1],{})) for k,v in out.items()], key=lambda r:-r['amount'])[:12]
json.dump(res, sys.stdout, indent=1)
