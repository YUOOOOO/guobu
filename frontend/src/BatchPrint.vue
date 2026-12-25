<script setup>
import {computed,ref} from 'vue'
import PrintSlip,{slipPages} from './PrintSlip.vue'
const props=defineProps({orders:Array,shop:String})
const root=ref()
const sheets=computed(()=>{
 const result=[]
 for(const order of props.orders){
  const pages=slipPages(order)
  pages.forEach((rows,index)=>{
   if(!result.length||result.at(-1).length===2)result.push([])
   result.at(-1).push({order,rows,index,total:pages.length})
  })
 }
 return result
})
async function print(){
 await document.fonts.ready
 // Measure the same physical layout off screen before opening the print dialog.
 const sizes=Array.from(root.value.querySelectorAll('.paper'),paper=>{
  const slot=paper.closest('.slipSlot')
  return [paper,Math.min(1,(slot.clientHeight-2)/paper.scrollHeight,(slot.clientWidth-2)/paper.scrollWidth)]
 })
 for(const [paper,scale] of sizes)paper.style.transform='scale('+scale+')'
 const rule=document.createElement('style')
 rule.textContent='@page { size: A4 portrait; margin: 0; }'
 document.head.appendChild(rule)
 try{window.print()}finally{rule.remove()}
}
defineExpose({print})
</script>
<template>
 <div class="batchPrint" ref="root" aria-hidden="true">
  <div class="a4Sheet" v-for="(sheet,i) in sheets" :key="i">
   <div class="slipSlot" v-for="part in sheet" :key="part.order.id+'-'+part.index">
    <PrintSlip :order="part.order" :shop="shop" :part="part"/>
   </div>
  </div>
 </div>
</template>
<style>
@media screen{
 .batchPrint{position:fixed;left:-300mm;top:0;visibility:hidden;pointer-events:none}
}
.batchPrint .a4Sheet{position:relative;width:210mm;height:296.8mm;overflow:hidden;break-inside:avoid}
.batchPrint .a4Sheet+.a4Sheet{break-before:page}
.batchPrint .slipSlot{position:absolute;top:8mm;left:8mm;width:194mm;height:132.5mm;overflow:hidden}
.batchPrint .slipSlot+.slipSlot{top:156.5mm}
.batchPrint .slipSlot .paperWrap{margin:0;padding:0;border-radius:0;background:white;overflow:visible}
.batchPrint .slipSlot .paperWrap .paper{width:194mm;min-height:0;padding:1mm 11mm 0;transform-origin:top center;break-after:auto}
@media print{
 #app>.batchPrint~main,body>*:not(#app){display:none!important}
 #app>.batchPrint{display:block;background:white}
}
</style>
