# Gun policy fixture

The issue page draft reads `app/utils/issue-fixtures/gun-policy.ts` (hand-checked bills, votes and
positions) and `gun-policy.data.ts` (generated money). Tags and roll calls are not loaded yet, so
these stand in for the database read.

To rebuild `gun-policy.data.ts`:

1. Download `pas226.zip`, `cm26.zip` and `cn26.zip` from the FEC bulk bucket (`ingest/lib/fec.ts`,
   `FEC_BULK/2026/`) and `legislators-current.yaml` from unitedstates/congress-legislators into one
   folder, and unzip them there.
2. `python3 build.py DIR > raw.json`, `python3 recip.py DIR > recip.json`, `python3 emit.py > fixture.json`
   (in one folder: `emit.py` reads `raw.json` and `recip.json` from the current folder), then `python3 gen_ts.py fixture.json > app/utils/issue-fixtures/gun-policy.data.ts`
   and `pnpm eslint --fix` that file.

`build.py` holds the Senate roll call on S. 2938 (117th Congress, vote 242) as the lists of nays and
non-voters from Ballotpedia's page on the act; every other senator serving on June 23, 2022 voted yea.
Memo entries (`MEMO_CD = X`) are left out. Outside spending comes from 24E/24A rows in pas2, not
from the deduplicated `outside_spending` table the real page will read.
