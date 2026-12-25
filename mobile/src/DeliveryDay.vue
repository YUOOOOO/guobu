<script setup>
import {ref,computed,watch,onMounted,onBeforeUnmount} from 'vue'
const props=defineProps({defaults:Boolean})
const value=defineModel()
function today(){const d=new Date();return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())}
const base=ref(today())
const offset=()=>props.defaults?value.value:Math.round((Date.parse(value.value)-base.value)/86400000)
const mode=ref(offset()>=0&&offset()<=2?offset():'custom')
const count=ref(offset())
const date=n=>new Date(base.value+n*86400000).toISOString().slice(0,10)
const label=computed(()=>{
 if(!Number.isInteger(count.value))return '请输入天数'
 const iso=date(count.value)
 return iso+'　星期'+'日一二三四五六'[new Date(iso).getUTCDay()]
})
function apply(n){
 count.value=n
 value.value=Number.isInteger(n)?(props.defaults?n:date(n)):(props.defaults?null:'')
}
function choose(v){apply(v==='custom'?(count.value>2?count.value:3):v)}
function sync(){
 count.value=offset()
 mode.value=count.value>=0&&count.value<=2?count.value:'custom'
}
watch(value,()=>{if(value.value!==null&&value.value!==''&&offset()!==count.value)sync()})
let timer
onMounted(()=>{timer=setInterval(()=>{if(today()!==base.value){base.value=today();sync()}},30000)})
onBeforeUnmount(()=>clearInterval(timer))
</script>
<template>
<el-form-item :label="defaults?'默认送货日期':'送货日期'" required>
 <div class="deliveryDay">
  <el-radio-group v-model="mode" @change="choose">
   <el-radio-button v-for="(t,i) in ['今天','明天','后天','自定义']" :key="t" :value="i===3?'custom':i">{{t}}</el-radio-button>
  </el-radio-group>
  <div v-if="mode==='custom'" class="custom"><el-input-number aria-label="自定义天数" :model-value="count" :min="0" :max="365" :precision="0" @update:model-value="apply"/> 天后</div>
  <b>{{label}}</b>
  <el-input v-if="!defaults" type="date" name="day" :model-value="value" :min="date(0)" :max="date(365)" @change="v=>{if(v){value=v;sync()}}"/>
 </div>
</el-form-item>
</template>
<style scoped>
.deliveryDay{max-width:100%;width:100%}.deliveryDay b{display:block;color:#11755e;font-size:16px}.custom{margin-top:10px}
.deliveryDay :deep(.el-radio-button__inner){padding-inline:clamp(8px,2.5vw,17px)}
</style>