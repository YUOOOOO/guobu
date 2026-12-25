<script setup>
const phoneUI=true
import {computed,onMounted,ref} from 'vue'
import Papa from 'papaparse'
import {api} from './api'
const emit=defineEmits(['newOrder','notify'])
const customers=ref([]), q=ref(''), page=ref(1), busy=ref(false), error=ref(''), dialog=ref(false), file=ref(), preview=ref([]), form=ref({}), replace=ref(false)
const fields=['name','phone','address','memo']
const headers=['客户姓名','手机号','送货地址','客户备注']
const filtered=computed(()=>{
 const terms=q.value.trim().toLowerCase().split(/\s+/)
 return customers.value.filter(r=>terms.every(t=>fields.some(f=>r[f].toLowerCase().includes(t))))
})
const current=computed(()=>filtered.value.slice((page.value-1)*20,page.value*20))
const key=p=>p.phone+'|'+p.name
const collisions=computed(()=>{
 const set=new Set(customers.value.map(key))
 return preview.value.filter(c=>set.has(key(c))).length
})
async function run(fn){
 if(busy.value)return
 busy.value=true;error.value=''
 try{await fn()}catch(e){error.value=e.message}
 finally{busy.value=false}
}
async function load(){customers.value=await api('customers');page.value=1}
onMounted(()=>run(load))
function edit(p){
 error.value='';form.value=p?{...p}:{name:'',phone:'',address:'',memo:''}
 dialog.value=true
}
function csv(name,data){
 const content=Papa.unparse([headers,...data.map(r=>fields.map(f=>r[f]))],{escapeFormulae:true})
 const url=URL.createObjectURL(new Blob(['\ufeff',content],{type:'text/csv;charset=utf-8'}))
 const a=document.createElement('a');a.href=url;a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
function validate(r,i){
 if(!r.name||r.name.length>50||!/^1\d{10}$/.test(r.phone)||!r.address||r.address.length>250||r.memo.length>300)throw Error((i?'第 '+i+' 行：':'')+'请检查姓名、11 位手机号、地址和备注长度')
}
async function readFile(e){
 const f=e.target.files[0];e.target.value=''
 if(!f)return
 preview.value=[];replace.value=false
 run(async()=>{
  if(f.size>5000000)throw Error('文件不能超过 5 MB')
  let matrix
  if(/\.xlsx$/i.test(f.name)){
   const {default:read}=await import('read-excel-file')
   matrix=await read(f)
  }else{
   const bytes=await f.arrayBuffer()
   let text=new TextDecoder().decode(bytes)
   if(text.includes('�'))text=new TextDecoder('gb18030').decode(bytes)
   const parsed=Papa.parse(text,{skipEmptyLines:'greedy'})
   if(parsed.errors.some(e=>e.type==='Quotes'))throw Error('CSV 引号格式不正确')
   matrix=parsed.data
  }
  const head=matrix.shift()?.map(v=>String(v??'').trim())||[]
  const index=[['客户姓名','姓名','客户名称','收货人','名称'],['电话','手机号','手机号码','联系电话','手机'],['地址','送货地址','收货地址','详细地址'],['备注','客户备注']].map(cols=>head.findIndex(h=>cols.includes(h)))
  if(index.slice(0,3).includes(-1))throw Error('首行需包含客户姓名、手机号和送货地址，请参考导入模板')
  const seen=new Set(), rows=[]
  matrix.forEach((row,i)=>{
   if(!row.some(v=>String(v??'').trim()))return
   const r=Object.fromEntries(fields.map((k,j)=>[k,String(row[index[j]]??'').trim()]))
   r.phone=r.phone.replace(/[\s-]/g,'').replace(/^\+86/,'')
   validate(r,i+2)
   if(seen.has(key(r)))throw Error('第 '+(i+2)+' 行姓名和手机号与前面重复，请合并后导入')
   seen.add(key(r));rows.push(r)
  })
  if(!rows.length||rows.length>1000)throw Error('每次请导入 1 至 1000 位客户')
  preview.value=rows
 })
}
function submit(single){
 run(async()=>{
  const rows=single?[Object.fromEntries(fields.map(k=>[k,form.value[k].trim()]))]:preview.value
  if(single)validate(rows[0])
  const result=await api('customers',{rows,editId:single?form.value.id:undefined,replace:!single&&replace.value})
  dialog.value=false;preview.value=[];q.value=''
  await load()
  emit('notify','已保存 '+result.saved+' 位客户，跳过 '+result.skipped+' 位')
 })
}
</script>
<template>
 <div class="bar"><h1>客户管理</h1><el-button type="primary" @click="edit()">＋ 新增客户</el-button></div>
 <section class="panel records clients">
  <el-input v-model="q" clearable placeholder="查询姓名、手机号、地址或备注" @input="page=1"/>
  <div class="actions">
   <input type="file" hidden accept=".csv,.xlsx" ref="file" @change="readFile">
   <el-button :disabled="busy" @click="file.click()">导入客户</el-button>
   <el-button :disabled="!filtered.length||busy" @click="csv('客户档案',filtered)">导出 {{filtered.length}} 条</el-button>
   <el-button link type="primary" @click="csv('客户导入模板',[])">下载模板</el-button>
  </div>
  <p>支持 Excel（.xlsx）与 CSV。导出当前全部匹配记录，不含身份证、签名和照片。</p>
  <el-alert v-if="error&&!dialog" :title="error" type="error" @close="error=''"/>
  <div class="importPanel" v-if="preview.length">
   <b>待导入 {{preview.length}} 位 · 已有同名同号 {{collisions}} 位</b>
   <el-table :data="preview" max-height="240">
    <el-table-column v-for="(k,i) in fields" :key="k" :prop="k" :label="headers[i]" min-width="118"/>
   </el-table>
   <el-checkbox v-model="replace">更新已有同名同号客户的地址和备注</el-checkbox>
   <div class="actions"><el-button @click="preview=[]">取消</el-button><el-button type="primary" :loading="busy" @click="submit(false)">确认导入</el-button></div>
  </div>
  <p>共 {{customers.length}} 位客户，匹配 {{filtered.length}} 位</p>
  <div v-if="phoneUI">
   <div class="customerCard" v-for="r in current" :key="r.id">
    <b>{{r.name}}</b>　<a :href="'tel:'+r.phone">{{r.phone}}</a>
    <p>{{r.address}}</p><small v-if="r.memo">{{r.memo}}</small>
    <div class="actions"><el-button @click="edit(r)">编辑</el-button><el-button type="primary" plain @click="emit('newOrder',r)">开送货单</el-button></div>
   </div>
  </div>
  <el-table v-else :data="current" empty-text="暂无匹配客户">
   <el-table-column prop="name" label="客户姓名" width="125"/><el-table-column prop="phone" label="手机号" width="145"/>
   <el-table-column prop="address" label="送货地址" min-width="190"/><el-table-column prop="memo" label="客户备注" min-width="125"/>
   <el-table-column label="操作" width="152" fixed="right"><template #default="{row}"><el-button link @click="edit(row)">编辑</el-button><el-button link type="primary" @click="emit('newOrder',row)">开送货单</el-button></template></el-table-column>
  </el-table>
  <el-pagination hide-on-single-page size="small" layout="prev,pager,next" :pager-count="5" :page-size="20" :total="filtered.length" v-model:current-page="page"/>
 </section>
 <el-dialog v-model="dialog" :title="form.id?'编辑客户':'新增客户'" width="min(92vw,480px)" append-to-body>
  <el-form label-position="top" @submit.prevent="submit(true)">
   <el-form-item v-for="(k,i) in fields" :key="k" :label="headers[i]" :required="i<3"><el-input v-model="form[k]" :maxlength="[50,11,250,300][i]" :type="i>1?'textarea':i===1?'tel':'text'"/></el-form-item>
   <el-alert v-if="error" :title="error" type="error" @close="error=''"/>
   <footer><el-button @click="dialog=false">取消</el-button><el-button native-type="submit" type="primary" :loading="busy">保存客户</el-button></footer>
  </el-form>
 </el-dialog>
</template>
<style scoped>
.actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:14px 0}
.customerCard,.importPanel{padding:15px 0;border-top:1px solid #e3e8ef}
.customerCard a{color:#2364bc;text-decoration:none}
.el-pagination{margin-top:16px}
</style>