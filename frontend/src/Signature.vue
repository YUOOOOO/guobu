<script setup>
import {ref,onMounted} from 'vue'
const props=defineProps({saved:Array,disabled:Boolean,label:{type:String,default:"客户签名"},hint:{type:String,default:"请在此处手写签名"}})
const canvas=ref()
const lines=[]
const empty=ref(true)
let active=null
function draw(lines){
 const c=canvas.value,ctx=c.getContext('2d')
 ctx.clearRect(0,0,c.width,c.height)
 ctx.lineWidth=5;ctx.lineCap=ctx.lineJoin='round';ctx.strokeStyle='#12213a'
 for(const line of lines){
  ctx.beginPath()
  for(const [x,y] of line)ctx.lineTo(x*c.width/10000,y*c.height/10000)
  ctx.stroke()
 }
}

onMounted(()=>{if(props.saved)draw(props.saved)})
function point(e){
 const r=canvas.value.getBoundingClientRect()
 return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height].map(n=>Math.round(Math.max(0,Math.min(1,n))*10000))
}
function start(e){
 if(props.disabled||props.saved||active!==null||e.button!==0)return
 active=e.pointerId
 canvas.value.setPointerCapture(active)
 lines.push([point(e)])
 empty.value=false
}
function move(e){
 if(active!==e.pointerId||props.disabled)return
 lines.at(-1).push(point(e))
 draw(lines)
}
function end(e){if(active===e.pointerId)active=null}
function clear(){active=null;lines.length=0;draw(lines);empty.value=true}
function complete(){
 let count=0,distance=0
 for(const stroke of lines){
  count+=stroke.length
  for(let i=1;i<stroke.length;i++){
   distance+=Math.hypot(stroke[i][0]-stroke[i-1][0],stroke[i][1]-stroke[i-1][1])
  }
 }
 return count>=3&&distance>=500
}
defineExpose({lines,complete})
</script>
<template>
 <div v-if="!saved" class="bar"><h2>{{label}}</h2><el-button text type="primary" :disabled="disabled" @click="clear">清除重签</el-button></div>
 <div :class="{pad:!saved}">
  <canvas ref="canvas" width="1500" height="500" :aria-label="label"
   @pointerdown="start" @pointermove="move" @pointerup="end" @pointercancel="end" @lostpointercapture="end"></canvas>
  <span v-if="!saved&&empty">{{hint}}</span>
 </div>
</template>
