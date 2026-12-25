<script>
export function slipPages(o){
 const items=JSON.parse(o.items||'[]')
 for(const text of (o.goods||'').split('\n').slice(items.length)){
  if(text.trim())items.push({name:text})
 }
 const result=[]
 for(let i=0;i<Math.max(1,items.length);i+=4){
  result.push(Array.from({length:4},(_,j)=>items[i+j]||{}))
 }
 return result
}
</script>
<script setup>
import {computed} from 'vue'
import Signature from './Signature.vue'
const props=defineProps({order:Object,shop:String,part:Object})
const pages=computed(()=>props.part?[props.part.rows]:slipPages(props.order))
const pageNumber=i=>props.part?.index??i
const pageCount=computed(()=>props.part?.total??pages.value.length)
</script>
<template>
<div class="paperWrap">
<section v-for="(rows,n) in pages" :key="n" class="paper">
 <div class="pageLine"><span v-if="pageCount>1">{{pageNumber(n)+1}} / {{pageCount}}</span></div>
 <div class="paperTitle">{{order.company||shop}}销售送货单</div>
 <div class="customer"><div>客户名称：{{order.name}}</div><div>联系电话：{{order.phone}}</div><div>日期：{{order.day.replaceAll('-','.')}}</div></div>
 <div class="address">送货地址：{{order.address}}</div>
 <table>
  <colgroup><col style="width:11%"><col style="width:17%"><col style="width:36%"><col style="width:10%"><col style="width:11%"><col style="width:15%"></colgroup>
  <thead><tr><th v-for="label in ['序号','名称','规格型号','单位','数量','备注']" :key="label">{{label}}</th></tr></thead>
  <tbody><tr v-for="(p,i) in rows" :key="i"><td>{{pageNumber(n)*4+i+1}}</td><td>{{p.name}}</td><td>{{p.spec||p.code}}</td><td>{{p.unit}}</td><td>{{p.qty}}</td><td>{{p.memo}}</td></tr></tbody>
 </table>
 <div class="notice" v-if="order.notice">{{order.notice}}</div>
 <div class="remark" v-if="order.note">备注：{{order.note}}</div>
 <div class="signatures" :class="{withReceipt:!order.revision&&order.receiptLines?.length}">
  <div>送货员：{{order.driver}}</div>
  <div class="customerSign"><span>客户签字：</span><div class="signatureBox" v-if="!order.revision&&order.lines?.length"><Signature :saved="order.lines"/></div>
   <div v-if="!order.revision&&order.receiptLines?.length" class="signatureBox"><Signature :saved="order.receiptLines" label="手写收货确认"/></div>
  </div>
 </div>
</section>
</div>
</template>
<style scoped>
.paperWrap{overflow-x:auto;background:#e6eceb;padding:14px;border-radius:12px;margin:20px auto}
.paper{width:194mm;min-height:131mm;padding:2mm 12mm 0;margin:auto;background:white;color:#111;font:11pt/1.45 SimSun,'Songti SC',serif;overflow-wrap:anywhere}
.paper+.paper{margin-top:14px}
.pageLine{position:relative;min-height:7mm}
.pageLine span{position:absolute;right:0;font-size:9pt}
.paperTitle{text-align:center;font-size:15pt;font-weight:bold;letter-spacing:.35mm;margin:3mm auto 4mm}
.customer{display:grid;grid-template-columns:1fr 1.25fr 1fr;column-gap:1mm;align-items:end}
.customer>div:last-child{text-align:right}
.address{margin:3mm 0 1.5mm}
.paper table{width:100%;border-collapse:collapse;table-layout:fixed;font-family:inherit;font-size:10.5pt;line-height:1.2}
.paper td,.paper th{border:.28mm solid #111;padding:1mm 1.5mm;font-weight:normal;text-align:left;height:10.8mm;vertical-align:middle}
.paper th{height:8.5mm;vertical-align:top}
.paper td:nth-child(4),.paper td:nth-child(5){text-align:center}
.notice,.remark{white-space:pre-wrap;font-size:10.5pt;margin-top:2mm;line-height:1.45;break-inside:avoid}
.notice{text-indent:2em;margin-top:4mm}
.signatures{display:grid;grid-template-columns:52% 48%;align-items:center;min-height:17mm;break-inside:avoid}
.signatures>div{display:flex;align-items:center}
.signatures.withReceipt{grid-template-columns:30% 70%}
.signatures .customerSign{min-width:0;gap:1mm}
.customerSign>span{flex:none;white-space:nowrap}
.customerSign>.signatureBox{flex:0 1 48mm;min-width:0}
.signatures :deep(canvas){width:100%;height:auto}
@media print{
 .paperWrap{display:block!important;padding:0;margin:0;border-radius:0;background:white;overflow:visible}
 .paper{width:100%;min-height:0;padding:8mm 18mm 7mm;break-after:page}
 .paper:last-child{break-after:auto}
 .paper+.paper{margin-top:0}
 .paper tr{break-inside:avoid}
}
</style>