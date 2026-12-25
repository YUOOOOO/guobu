<script setup>
import {computed} from 'vue'
import {regions,full} from './address'
const r=defineModel()
const props=defineProps({defaults:Object,config:Boolean})
const cities=computed(()=>regions[r.value.province]||{})
const areas=computed(()=>cities.value[r.value.city]||{})
const streets=computed(()=>areas.value[r.value.area]||[])
function changed(level){
 const a=r.value,d=props.defaults
 if(level===0)a.city=Object.keys(cities.value).length===1?Object.keys(cities.value)[0]:''
 if(level<=1)a.area=Object.keys(areas.value).length===1?Object.keys(areas.value)[0]:''
 a.town=d&&['province','city','area'].every(k=>a[k]===d[k])?d.town:''
}
</script>
<template>
<h3>{{config?'默认送货区域':'送货地址'}}</h3>
<div class="regions">
 <el-select v-for="(options,i) in [Object.keys(regions),Object.keys(cities),Object.keys(areas)]" :key="i"
  v-model="r[['province','city','area'][i]]" filterable :placeholder="['省份','城市','区县'][i]" :aria-label="['省份','城市','区县'][i]" @change="changed(i)">
  <el-option v-for="name in options" :key="name" :value="name"/>
 </el-select>
 <el-select v-model="r.town" filterable clearable placeholder="镇 / 街道" aria-label="镇街" :value-on-clear="''">
  <el-option v-for="name in streets" :key="name" :value="name"/>
 </el-select>
</div>
<el-input v-if="!config" v-model="r.street" name="address" :maxlength="Math.max(0,250-full({...r,street:''}).length)" placeholder="村、道路、小区、楼栋及门牌号" aria-label="详细地址"/>
</template>
