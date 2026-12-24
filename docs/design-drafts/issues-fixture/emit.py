import json, sys
raw=json.load(open('raw.json')); rc=json.load(open('recip.json'))
side={'C00053553':'opposed','C00640086':'favor','C00540443':'favor','C00674093':'favor'}
sen={s['bioguide']:s for s in raw['senators']}
members=[]
for b,s in sen.items():
    fav=sum(d['amount'] for d in raw['direct'] if d['bioguide']==b and side.get(d['committee'])=='favor')
    opp=sum(d['amount'] for d in raw['direct'] if d['bioguide']==b and side.get(d['committee'])=='opposed')
    members.append(dict(bioguide=b, name=s['name'], state=s['state'], party=s['party'], partyThen=s['party_then'], vote=s['vote'], fromFavor=fav, fromOpposed=opp))
members.sort(key=lambda m:(m['state'],m['name']))
byvote={}
for d in raw['direct']:
    s_=sen.get(d['bioguide'])
    if not s_: continue
    k=(d['committee'], s_['vote']); a=byvote.setdefault(k,[0,set()]); a[0]+=d['amount']; a[1].add(d['bioguide'])
by_vote=[dict(committee=k[0], vote=k[1], amount=v[0], members=len(v[1])) for k,v in byvote.items()]
print(json.dumps(dict(byVote=by_vote, members=members, pacs=raw['pacs'], byState=raw['by_state'], recip=rc), indent=1))
