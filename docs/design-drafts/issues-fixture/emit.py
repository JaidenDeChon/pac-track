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
print(json.dumps(dict(members=members, pacs=raw['pacs'], byState=raw['by_state'], recip=rc), indent=1))
