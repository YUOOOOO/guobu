<script setup>
import {ref,computed} from 'vue'
const items=defineModel()
const props=defineProps({products:Array,qty:Number,unit:String})
const open=ref(false),search=ref('')
const filtered=computed(()=>props.products.filter(p=>search.value.toLowerCase().trim().split(/\s+/).every(w=>(p.name+' '+p.code).toLowerCase().includes(w))).slice(0,60))
function blank(){return {name:'',code:'',unit:props.unit,qty:props.qty}}
function suggest(q,cb){cb(props.products.filter(p=>(p.name+' '+p.code).toLowerCase().includes(q.toLowerCase().trim())).slice(0,40))}
function change(row,name){
 if(row.id){delete row.id;row.code='';row.unit=props.unit}
 row.name=name
}
function has(p){return items.value.some(x=>x.id===p.id)}
function toggle(p){
 if(has(p))items.value=items.value.filter(x=>x.id!==p.id)
 else{
  const row=items.value.find(x=>!x.name.trim())
  if(row)Object.assign(row,p)
  else items.value.push({...p,qty:props.qty})
 }
}
</script>
<template>
<div class="bar"><h3>送货商品及数量</h3><el-button text type="primary" @click="open=!open">{{open?'收起':'商品库多选'}}</el-button></div>
<div v-if="open" class="options">
 <el-input v-model="search" clearable placeholder="搜索商品名或编号" @keydown.enter.prevent/>
 <el-scrollbar max-height="210px"><el-checkbox v-for="p in filtered" :key="p.id" :model-value="has(p)" @change="toggle(p)">{{p.name}} {{p.code}} {{p.unit}}</el-checkbox>
 <p v-if="!filtered.length">没有匹配的商品，可在下方直接输入。</p></el-scrollbar>
</div>
<div class="itemScroller" v-if="items.length">
 <div class="itemGrid lineHead"><span>商品名称</span><span>规格型号</span><span>数量</span><span>单位</span><span>本行备注</span><span>操作</span></div>
 <div v-for="(row,i) in items" :key="i" class="itemGrid">
  <el-autocomplete :model-value="row.name" :fetch-suggestions="suggest" value-key="name" :maxlength="100" placeholder="输入或搜索商品" @update:model-value="v=>change(row,v)" @select="p=>Object.assign(row,p)" @keydown.enter.prevent>
   <template #default="{item}">{{item.name}} {{item.code}} {{item.unit}}</template>
  </el-autocomplete>
  <el-input v-model="row.spec" maxlength="80" :placeholder="row.code||'规格型号'"/>
  <el-input-number v-model="row.qty" :min="1" :max="999999" :precision="0" :controls="false" aria-label="数量"/>
  <el-input v-model="row.unit" maxlength="12" :readonly="!!row.id" placeholder="单位"/>
  <el-input v-model="row.memo" maxlength="80" placeholder="备注"/>
  <el-button link type="danger" @click="items.splice(i,1)">移除</el-button>
 </div>
</div>
<el-button plain type="primary" :disabled="items.length>=100" @click="items.push(blank())">＋ 新增行</el-button>
<p>手输新品将在签字提交后加入商品库。</p>
</template>

<style scoped>
.itemScroller{overflow-x:auto;margin:0 0 12px}
.itemGrid{display:grid;min-width:610px;grid-template-columns:minmax(158px,1.6fr) minmax(119px,1.2fr) 72px 68px minmax(93px,1fr) 42px;align-items:center;gap:9px;padding:5px 0}
.lineHead{color:#59677d;font-size:13px}
.itemGrid .el-input-number,.itemGrid .el-autocomplete{width:100%;min-width:0}
.itemGrid :deep(.el-input__wrapper){padding-inline:9px}
</style>