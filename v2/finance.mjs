// Hillcrest Ledger v2: isolated financial foundation. Integer cents.
export function scheduledPayment(principal, apr, months) {
 if(!Number.isSafeInteger(principal)||principal<0||!Number.isFinite(apr)||apr<0||!Number.isInteger(months)||months<1||months>1200) throw Error('Invalid terms');
 const r=apr/1200;
 return Math.round(r===0?principal/months:principal*r/(-Math.expm1(-months*Math.log1p(r))));
}
export function schedule({principal,apr,months,installment}) {
 scheduledPayment(principal,apr,months);
 if(!Number.isSafeInteger(installment)||installment<=0) throw Error('Invalid installment');
 let balance=principal; const rows=[];
 for(let period=1;period<=months&&balance>0;period++){
 const interest=Math.round(balance*apr/1200);
 const payment=period===months?balance+interest:Math.min(installment,balance+interest);
 if(payment<interest) throw Error('Negative amortization requires explicit agreement');
 const applied=payment-interest; balance-=applied;
 rows.push({period,payment,interest,principal:applied,balance});
 }
 return rows;
}
// Explicit period accrual; never accrue interest simply because a receipt exists.
export function allocate({balance,interestDue,feeDue,amount,principalOnly=false}){
 for(const v of [balance,interestDue,feeDue,amount]) if(!Number.isSafeInteger(v)||v<0) throw Error('Invalid cents');
 if(principalOnly&&(interestDue||feeDue)) throw Error('Resolve outstanding charges before principal-only payment');
 const fee=principalOnly?0:Math.min(amount,feeDue);
 const interest=principalOnly?0:Math.min(amount-fee,interestDue);
 const principal=Math.min(balance,amount-fee-interest);
 return {fee,interest,principal,unapplied:amount-fee-interest-principal,balance:balance-principal,interestDue:interestDue-interest,feeDue:feeDue-fee};
}
