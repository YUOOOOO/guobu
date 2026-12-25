<script setup>
import {computed,ref,onMounted,watch,nextTick} from 'vue'
import {api} from './api'
import {paint,drag,positions,templates} from './watermark'
const props=defineProps({shop:String})
const emit=defineEmits(['notify'])
const sample=ref(),sampleInput=ref()
async function chooseSample(e){
 const file=e.target.files?.[0]
 if(!file)return
 e.target.value=''
 try{
  const {default:load}=await import('blueimp-load-image')
  sample.value=(await load(file,{canvas:true,orientation:true,maxWidth:1280,maxHeight:1280})).image
 }catch{error.value='预览图片无法打开'}
}
const cfg=ref(),preview=ref(),busy=ref(false),error=ref('')
function modeSwitch(key,other){
  return computed({
   get:()=>[key,'both'].includes(cfg.value.location),
   set:on=>{
    const keep=[other,'both'].includes(cfg.value.location)
    cfg.value.location=on?(keep?'both':key):(keep?other:'none')
   }
  })
}
const useArea=modeSwitch('area','coords'),useCoords=modeSwitch('coords','area')
function templateChanged(k){
 if(k==='geo')Object.assign(cfg.value,{location:'both',accuracy:true,detail:true})
}
async function load(){
 try{cfg.value=await api('photo-settings')}catch(e){error.value=e.message}
}
onMounted(load)
watch([cfg,sample],async()=>{
 await nextTick()
 if(!preview.value)return
 const source=document.createElement('canvas')
 source.width=960;source.height=540
 const c=source.getContext('2d')
 const gradient=c.createLinearGradient(0,0,960,540)
 gradient.addColorStop(0,'#a8c6bb');gradient.addColorStop(1,'#325d61')
 c.fillStyle=gradient;c.fillRect(0,0,960,540)
 c.fillStyle='#ffffff55';c.font='bold 50px sans-serif';c.fillText('水印预览',65,108)
 const area='浙江省杭州市萧山区'+(cfg.value.detail?'瓜沥镇东灵村':''),coords='纬度 30.18000  经度 120.26000'+(cfg.value.accuracy?'  ±25 米':'')
 paint(preview.value,sample.value||source,cfg.value,props.shop,'20261224-001','现场记录 2026-12-24 10:30:00',({area,coords,both:area+'\n'+coords})[cfg.value.location])
},{deep:true})
async function save(){
 busy.value=true;error.value=''
 try{cfg.value=await api('photo-settings',cfg.value);emit('notify','水印设置已保存')}
 catch(e){error.value=e.message}
 finally{busy.value=false}
}
</script>
<template>
 <el-form v-if="cfg" label-position="top" @submit.prevent="save">
  <el-form-item label="水印样式">
   <el-select v-model="cfg.style" @change="templateChanged"><el-option v-for="(v,k) in templates" :key="k" :value="k" :label="v"/></el-select>
  </el-form-item>
  <canvas ref="preview"  style="border-radius:12px;max-width:500px;touch-action:none;cursor:move" @pointerdown="drag($event,cfg)"></canvas>
  <input ref="sampleInput" type="file" hidden accept="image/*" @change="chooseSample">
  <el-button text type="primary" @click="sampleInput.click()">用自己的照片预览</el-button>
  <el-button v-if="sample" text @click="sample=null">恢复示例</el-button>
  <p>直接拖动水印调整位置。预览图片仅在当前设备处理。预览中的时间和位置是示例。更改只用于后续照片。</p>
  <el-form-item label="自定义文字"><el-input v-model="cfg.text" maxlength="60" show-word-limit placeholder="例如：送货现场留档"/></el-form-item>
  <el-checkbox v-model="cfg.shop">门店名称</el-checkbox><el-checkbox v-model="cfg.code">单号</el-checkbox><el-checkbox v-model="cfg.time">记录时间</el-checkbox>
  <el-form-item label="定位内容">
   <el-checkbox v-model="useArea">省市区</el-checkbox>
   <el-checkbox v-model="cfg.detail" :disabled="!useArea">乡镇、村或社区</el-checkbox>
   <el-checkbox v-model="useCoords">经纬度</el-checkbox>
   <el-checkbox v-model="cfg.accuracy" :disabled="!useCoords">定位精度</el-checkbox>
  </el-form-item>
  <div class="grid">
   <el-form-item label="水印位置"><el-select v-model="cfg.position"><el-option v-for="(v,k) in positions" :key="k" :value="k" :label="v"/></el-select></el-form-item>
   <el-form-item label="字号（图片短边百分比）"><el-slider v-model="cfg.size" :min="2" :max="5" show-stops/></el-form-item>
   <el-form-item label="背景浓度"><el-slider v-model="cfg.opacity" :step="5"/></el-form-item>
  </div>
  <el-form-item label="文字颜色"><input type="color" v-model="cfg.color" aria-label="文字颜色">　{{cfg.color}}</el-form-item>
  <p>定位只在设备授权后获取。村镇按附近坐标点离线估算，可能与所在村镇不同。无匹配时仅显示省市区，可在拍照时手填地址。原文件可能自带位置等信息。</p>
  <footer class="markSave"><el-button type="primary" native-type="submit" :loading="busy">保存水印设置</el-button></footer>
 </el-form>
 <el-alert v-if="error" :title="error" type="error" @close="error=''"/>
</template>
<style scoped>
.markSave{justify-content:center;width:100%;max-width:none}
.markSave .el-button{width:min(100%,220px);margin:0}
</style>
