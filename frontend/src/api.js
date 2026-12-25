let context=''
export const companyHeaders=()=>context?{'X-Company-Context':context}:{}
export async function api(path,data){
 const response=await fetch('/api/'+path,data?{method:'POST',headers:{...companyHeaders(),'Content-Type':'application/json'},body:JSON.stringify(data)}:{headers:companyHeaders()})
 if(response.status===401)location.reload()
 const result=await response.json()
 if(!response.ok)throw Error(result.error||'请求失败')
 if(path==='state')context=result.context||''
 return result
}
