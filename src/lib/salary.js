// Salary statement for one employee and month. Money is summed in tiyin (0.01).
const money=v=>Math.round(Number(v||0)*100);
export const monthStart=ym=>`${ym}-01`;
// Salary valid for a month: the latest raise that starts on or before it.
export function rateForMonth(history,employeeId,month){
 const own=history.filter(h=>h.employee_id===employeeId&&h.effective_month<=month).sort((a,b)=>String(a.effective_month).localeCompare(String(b.effective_month))||String(a.created_at).localeCompare(String(b.created_at)));
 return own.length?money(own.at(-1).amount):null;
}
export function salaryStatement({employeeId,month,history,payroll,entries}){
 const row=payroll.find(p=>p.employee_id===employeeId&&p.month===month);
 const rate=rateForMonth(history,employeeId,month);
 const amount=row?money(row.amount):rate;
 const mine=entries.filter(e=>e.employee_id===employeeId&&e.month===month);
 const advance=mine.filter(e=>e.kind==='advance').reduce((s,e)=>s+money(e.amount),0);
 const paid=row?money(row.paid):0;
 return {amount,advance,salaryPaid:paid-advance,paid,remaining:amount===null?null:amount-paid,hasRate:rate!==null||!!row,entries:mine.sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)))};
}
