import test from 'node:test'
import assert from 'node:assert/strict'
import {schedule,scheduledPayment,replay,month,cents} from '../finance.mjs'
const a={mode:'Sale',start:'2024-01-31',principal:3100000,price:3500000,down:400000,apr:12,months:180,installment:37239,fee:2500,grace:10}
const p=(amount,kind='Payment',date=a.start)=>({amount,kind,date})
const run=(events,d=a.start,terms=a)=>replay(terms,events,d)
const eq=(n,x,y)=>test(n,()=>assert.deepEqual(x,y))
eq('formula',scheduledPayment(a.principal,12,180),37205)
eq('final',schedule(a).at(-1).payment,20360)
eq('first principal',schedule(a)[0].principal,6239)
eq('zero',schedule({...a,apr:0})[0].interest,0)
eq('partial',run([p(10000)]).interestDue,21000)
eq('split',run([p(10000),p(27239)]).balance,3093761)
eq('missed',run([],'2024-02-29').interestDue,62000)
eq('fee',run([p(2500,'Fee'),p(2600)]).interestDue,30900)
eq('extra',run([p(37239),p(5000,'Extra')]).balance,3088761)
eq('early payoff',run([p(3131000)]).forecast,[])
eq('credit',run([p(3131001)]).receipts[0].unapplied,1)
eq('leap',month(a.start,1),'2024-02-29')
eq('anchor',month(a.start,2),'2024-03-31')
eq('reversal',run([{...p(100),void:true}]).total,0)
eq('backdate',run([p(200,'Payment','2024-02-01'),p(100)],'2024-02-01').receipts[0].amount,100)
eq('rent',run([p(200)],a.start,{...a,mode:'Rent',price:0,down:0,principal:0,apr:0}).due,37039)
test('reject duplicates and precision',()=>{assert.throws(()=>run([p(100),p(100)]));assert.throws(()=>cents('0.001'))})
test('independent BigInt schedule and replay',()=>{
for(let rate of [0,1,777,1200,1225]){
const t={...a,apr:rate/100},events=[]
let b=3100000n
for(const r of schedule(t)){
const interest=(b*BigInt(rate)+60000n)/120000n
b+=interest
const pay=b<37239n||r.period===180?b:37239n
b-=pay
assert.equal(BigInt(r.balance),b)
events.push(p(Number(pay),'Payment',month(a.start,r.period-1)))
assert.equal(run(events,events.at(-1).date,t).balance,Number(b))
}
}})
