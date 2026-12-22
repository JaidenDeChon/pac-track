"""Build the gun-policy issue fixture from FEC pas226 (Dec 20, 2026 file) and the BSCA Senate roll call."""
import sys, json, collections, yaml
D = sys.argv[1]
leg = yaml.safe_load(open(f'{D}/legislators-current.yaml'))
NO = {'Barrasso','Blackburn','Boozman','Braun','Crapo','Cruz','Daines','Fischer','Grassley','Hagerty','Hawley','Hoeven','Hyde-Smith','Inhofe','Johnson','Kennedy','Lankford','Lee','Lummis','Marshall','Moran','Paul','Risch','Rounds','Rubio','Sasse','Shelby','Sullivan','Thune','Tuberville','Wicker'}
NO_SCOTT = {'FL','SC'}  # Scott (FL), Scott (SC)
NV = {'Cotton','Cramer'}
VOTE_DATE = '2022-06-23'
sen = []
for p in leg:
    ts = [t for t in p['terms'] if t['type']=='sen' and t['start'] <= VOTE_DATE <= t['end']]
    if not ts: continue
    cur = p['terms'][-1]
    if cur['type'] != 'sen': continue
    t = ts[0]; last = p['name']['last']
    if last in NV: vote = 'not_voting'
    elif last == 'Scott': vote = 'nay' if t['state'] in NO_SCOTT else 'yea'
    elif last == 'Johnson' and t['state'] != 'WI': vote='yea'
    elif last in NO and t['party']=='Republican': vote = 'nay'
    else: vote = 'yea'
    sen.append(dict(bioguide=p['id']['bioguide'], name=p['name'].get('official_full') or f"{p['name']['first']} {last}", last=last, state=cur['state'], party=cur['party'], fec=p['id'].get('fec', []), vote=vote, party_then=t['party']))
c = collections.Counter((s['vote'], s['party_then']) for s in sen); print(c, len(sen), file=sys.stderr)
PACS = {'C00053553':'NRA', 'C00640086':'EVERYTOWN', 'C00540443':'GIFFORDS', 'C00674093':'BRADY', 'C00688655':'EVERYTOWN_VF'}
fec2 = {f: s for s in sen for f in s['fec']}
direct = collections.defaultdict(float); dcount=collections.Counter(); outside=collections.defaultdict(float)
pac_tot = collections.defaultdict(lambda: collections.defaultdict(float)); pac_files = collections.defaultdict(set); pac_last = {}
pac_cands = collections.defaultdict(set)
state_tot = collections.defaultdict(float)
cand_state = {}
for line in open(f'{D}/cn.txt', encoding='latin-1'):
    f=line.split('|'); cand_state[f[0]] = f[4]
for line in open(f'{D}/itpas2.txt', encoding='latin-1'):
    f=line.rstrip('\n').split('|')
    if f[0] not in PACS or f[19]=='X': continue
    t=f[5]; amt=float(f[14] or 0); cand=f[16]
    kind = 'direct' if t=='24K' else 'supporting' if t=='24E' else 'opposing' if t=='24A' else None
    if not kind: continue
    pac_tot[f[0]][kind]+=amt; pac_files[f[0]].add(f[18]); d=f[13]; d=d[4:]+'-'+d[:2]+'-'+d[2:4]
    pac_last[f[0]] = max(pac_last.get(f[0],''), d)
    if kind=='direct':
        pac_cands[f[0]].add(cand); st = cand_state.get(cand,'')
        state_tot[(f[0], st)] += amt
    s = fec2.get(cand)
    if s:
        if kind=='direct': direct[(f[0], s['bioguide'])]+=amt; dcount[(f[0], s['bioguide'])]+=1
        else: outside[(f[0], s['bioguide'], kind)]+=amt
out = dict(
  senators=[{k:v for k,v in s.items() if k not in ('fec','last')} for s in sen],
  direct=[dict(committee=k[0], bioguide=k[1], amount=round(v,2), count=dcount[k]) for k,v in direct.items()],
  outside=[dict(committee=k[0], bioguide=k[1], kind=k[2], amount=round(v,2)) for k,v in outside.items()],
  pacs={c: dict(totals={k:round(v,2) for k,v in pac_tot[c].items()}, recipients=len(pac_cands[c]), last=pac_last.get(c), files=sorted(pac_files[c])[-1:] ) for c in PACS},
  by_state=[dict(committee=k[0], state=k[1], amount=round(v,2)) for k,v in state_tot.items() if k[1]],
)
json.dump(out, sys.stdout, indent=1)
