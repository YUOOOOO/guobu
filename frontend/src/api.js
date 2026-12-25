export async function api(path,data){
 const response=await fetch('/api/'+path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
 if(response.status===401)location.reload()
 const result=await response.json()
 if(!response.ok)throw Error(result.error||'请求失败')
 return result
}
