function validNumber(n){
 if(!/^[1-9][0-9]{16}[0-9X]$/.test(n))return false
 const day=n.slice(6,10)+'-'+n.slice(10,12)+'-'+n.slice(12,14)
 const t=Date.parse(day)
 if(day<'1800-01-01'||!Number.isFinite(t)||t>Date.now()||!new Date(t).toISOString().startsWith(day))return false
 const sum=[7,9,10,5,8,4,2,1,6,3,7,9,10,5,8,4,2].reduce((a,b,i)=>a+b*Number(n[i]),0)
 return '10X98765432'[sum%11]===n[17]
}
module.exports={validNumber}
