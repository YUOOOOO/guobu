<script setup>
import {computed} from 'vue'
const items=defineModel()
const props=defineProps({products:Array,qty:Number,unit:String})
function blank(){return {name:'',code:'',unit:props.unit,qty:props.qty}}
const normalize=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[\s-]+/g,'')
const catalog=computed(()=>{
 const names=new Map(),models=[]
 for(const {id,name,unit,code,models:specs=[]} of props.products){
  if(!names.has(name))names.set(name,{name,products:[],models:[],match:normalize(name)})
  const group=names.get(name)
  const product={id,name,unit,code}
  group.products.push(product)
  group.match+=' '+normalize(code)
  for(const spec of new Set(specs)){
   if(!spec)continue
   const option={...product,spec,match:normalize(spec)+' '+normalize(code)}
   group.models.push(option)
   models.push({...option,match:option.match+' '+normalize(name)})
  }
 }
 return {names,models}
})
function suggest(row,key,q,cb){
 const {names,models}=catalog.value
 const name=row.name.trim()
 const source=key==='name'?names.values():name?(names.get(name)?.models||[]):models
 const words=(q||'').trim().split(/\s+/).map(normalize)
 const result=[]
 for(const option of source){
  if(words.every(word=>option.match.includes(word)))result.push(option)
  if(result.length===40)break
 }
 cb(result)
}
function unlink(row){
 delete row.id
 row.code=''
}
function change(row,key,value){
 if(key==='name'){
  if(value===row.name)return
  if(row.name)row.spec=''
  if(row.id)row.unit=props.unit
  unlink(row)
  row.name=value
 }else{
  row.spec=value
  const group=catalog.value.names.get(row.name.trim())
  if(group?.products.length>1)unlink(row)
 }
}
function select(row,key,option){
 if(key==='name'){
  change(row,'name',option.name)
  if(option.products.length===1)Object.assign(row,option.products[0])
  else if(!row.id&&option.products.every(p=>p.unit===option.products[0].unit))row.unit=option.products[0].unit
  return
 }
 const {id,name,unit,code,spec}=option
 Object.assign(row,{id,name,unit,code,spec})
}
</script>
<template>
<h3>送货商品及数量</h3>
<div class="itemScroller" v-if="items.length">
 <div class="itemGrid lineHead"><span>商品名称</span><span>规格型号</span><span>数量</span><span>单位</span><span>本行备注</span><span>操作</span></div>
 <div v-for="(row,i) in items" :key="i" class="itemGrid">
  <el-autocomplete v-for="key in ['name','spec']" :key="key==='name'?key:'spec-'+row.name" clearable :model-value="row[key]||''"
   :fetch-suggestions="(q,cb)=>suggest(row,key,q,cb)" :value-key="key" :trigger-on-focus="true" :debounce="120"
   :maxlength="key==='name'?100:80" :placeholder="key==='name'?'输入或搜索商品':'输入或搜索型号'"
   :aria-label="key==='name'?'商品名称':'规格型号'" popper-class="productMatches"
   @update:model-value="v=>change(row,key,v)" @select="p=>select(row,key,p)" @keydown.enter.prevent>
   <template #default="{item}">
    <span v-if="key==='name'||!row.name.trim()">{{item.name}}</span>
    <span v-if="key==='spec'" class="matchSpec">{{item.spec}}</span>
   </template>
  </el-autocomplete>
  <el-input-number v-model="row.qty" :min="1" :max="999999" :precision="0" :controls="false" aria-label="数量"/>
  <el-input v-model="row.unit" maxlength="12" :readonly="!!row.id" placeholder="单位"/>
  <el-input v-model="row.memo" maxlength="80" placeholder="备注"/>
  <el-button link type="danger" @click="items.splice(i,1)">移除</el-button>
 </div>
</div>
<el-button plain type="primary" :disabled="items.length>=100" @click="items.push(blank())">＋ 新增行</el-button>
<p>可先选商品再选型号，也可直接搜索型号。手输新品和新型号在提交后加入商品库。</p>
</template>

<style scoped>
.itemScroller{overflow-x:auto;margin:0 0 12px}
.itemGrid{display:grid;min-width:610px;grid-template-columns:minmax(158px,1.6fr) minmax(119px,1.2fr) 72px 68px minmax(93px,1fr) 42px;align-items:center;gap:9px;padding:5px 0}
.lineHead{color:#59677d;font-size:13px}
.itemGrid .el-input-number,.itemGrid .el-autocomplete{width:100%;min-width:0}
.itemGrid :deep(.el-input__wrapper){padding-inline:9px}
</style>
<style>
.productMatches.el-popper{min-width:min(280px,86vw);max-width:92vw}
.productMatches .el-autocomplete-suggestion__wrap li{white-space:normal;overflow-wrap:anywhere;line-height:1.5;padding:10px 14px}
.productMatches .matchSpec{color:#225de5;margin-left:6px}
</style>
