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
