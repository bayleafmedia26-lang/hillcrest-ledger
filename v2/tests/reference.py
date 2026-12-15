"""Independent Decimal oracle for the legacy payment and rounded schedule."""
import json
import subprocess
from decimal import Decimal as D, ROUND_HALF_UP
from pathlib import Path

def rounded(n):
    return n.quantize(D("0.01"), rounding=ROUND_HALF_UP)

balance = D("31000.00")
rate = D("0.12") / 12
formula = balance * rate / (1 - (1 + rate) ** -180)
assert rounded(formula) == D("372.05")
rows = json.loads(subprocess.check_output(
    ["node", "--input-type=module", "-e",
     "import {schedule} from './finance.mjs'; import {legacyTerms} from './records.mjs'; console.log(JSON.stringify(schedule(legacyTerms)))"],
    cwd=Path(__file__).resolve().parents[1]))
assert len(rows) == 180
for month, record in enumerate(rows, 1):
    interest = rounded(balance * rate)
    payment = D("372.39") if month < 180 else balance + interest
    principal = payment - interest
    balance -= principal
    assert record == dict(period=month, payment=int(payment*100), interest=int(interest*100),
                          principal=int(principal*100), balance=int(balance*100))
assert payment == D("203.60") and balance == 0
print("180 rows match. Formula", formula, "final", payment)

# Independent calendar replay using Decimal dollars. Multiple receipts per month,
# partial coverage, skipped months, extra payments, fees, and shuffled input.
import random
from datetime import date, timedelta
rng = random.Random(7327925)
cases = []
for case in range(32):
    balance = D(31000)
    accrued = fees = billed = D(0)
    events = []
    expected = []
    for i in range(36):
        day = date(2021+i//12,1+i%12,1)
        accrued += rounded(balance*rate)
        billed += D("372.39")
        if i%7==0:
            fees += 25
            events.append(dict(kind="Fee",date=str(day),amount=2500))
        for j in range(rng.randrange(4)):
            kind = "Extra" if j and not fees and not accrued and i%3==0 else "Payment"
            amount = D(rng.randint(100,46000))/100
            events.append(dict(kind=kind,date=str(day+timedelta(days=j+1)),amount=int(amount*100)))
            fee = min(fees,amount)
            fees -= fee
            interest = min(accrued,amount-fee)
            accrued -= interest
            principal = amount-fee-interest
            balance -= principal
            if kind=="Payment":
                billed=max(D(0),billed-amount+fee)
            expected.append([int(n*100) for n in (fee,interest,principal,balance)])
    rng.shuffle(events)
    cases.append(dict(events=events,expected=expected,closing=[int(n*100) for n in (balance,fees,accrued,billed)]))
subprocess.run(["node","--input-type=module","-e","""
import {replay} from './finance.mjs'
import {legacyTerms} from './records.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
for (const c of JSON.parse(readFileSync(0,'utf8'))){
 const m=replay({...legacyTerms,start:'2021-01-01'},c.events,'2023-12-31')
 assert.deepEqual(m.receipts.map(r=>[r.fee,r.interest,r.principal,r.balance]),c.expected)
 assert.deepEqual([m.balance,m.feeDue,m.interestDue,m.due],c.closing)
}
"""],input=json.dumps(cases),text=True,cwd=Path(__file__).resolve().parents[1],check=True)
print(len(cases),"irregular histories matched,",sum(len(c["expected"]) for c in cases),"allocations")
