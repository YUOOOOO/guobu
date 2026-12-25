<script setup>
import {House,Tickets,Camera,Setting,Box,EditPen,Picture,Cellphone,SwitchButton,ArrowRight,Location,Calendar,User,Plus,Search} from '@element-plus/icons-vue'
const props=defineProps({section:String,active:String,shop:String,stats:Object,rows:Array,busy:Boolean})
const emit=defineEmits(['go','open','edit','again','shoot'])
const tabs=[['dash','首页',House],['orders','送货单',Tickets],['customers','客户',User],['defaults','设置',Setting]]
const actions=[['new','新建送货单',EditPen],['customers','客户管理',User],['orders','送货单查询',Search],['catalog','商品管理',Box]]
const date=new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'})
function dayLabel(day){
 if(day===props.stats.day)return '今天'
 if(day===props.stats.next)return '明天'
 if(Date.parse(day)-Date.parse(props.stats.day)===172800000)return '后天'
 return day.slice(0,4)+' 年'
}
</script>
<template>
<nav v-if="section==='nav'" class="dock" aria-label="主菜单">
 <template v-for="[key,label,icon] in tabs" :key="key">
  <button :disabled="busy" :class="{chosen:active===key}" :aria-current="active===key?'page':undefined" @click="emit('go',key)">
   <el-icon><component :is="icon"/></el-icon>{{label}}
  </button>
 </template>
</nav>
<template v-else>
 <template v-if="section==='dash'">
  <div class="summary">
   <div class="summaryHead"><b>{{shop}}</b><span>{{date}}</span></div>
   <div class="totals">
    <div><span>今日开单</span><b>{{stats.today}}</b></div>
    <div><span>累计开单</span><b>{{stats.total}}</b></div>
    <div><span>今日送货</span><b>{{stats.due}}</b></div>
   </div>
  </div>
  <div class="quick">
   <button v-for="[key,label,icon] in actions" :key="key" :disabled="busy" @click="emit('go',key)">
    <el-icon><component :is="icon"/></el-icon>{{label}}
   </button>
  </div>
  <div class="bar recentTitle"><h3>最近送货单</h3><el-button link type="primary" @click="emit('go','orders')">查看全部 <el-icon><ArrowRight/></el-icon></el-button></div>
 </template>
 <div class="cards">
  <template v-for="(o,i) in rows" :key="o.id">
   <div v-if="section==='orders'&&(!i||rows[i-1].day!==o.day)" class="deliveryGroup">
    <b>{{dayLabel(o.day)}}</b><span>{{+o.day.slice(5,7)}} 月 {{+o.day.slice(8)}} 日</span><span>{{o.dayCount}} 单</span>
   </div>
   <section class="deliveryItem">
    <div class="contact"><b>{{o.name}}</b><a :href="'tel:'+o.phone" :aria-label="'拨打电话 '+o.phone">{{o.phone.slice(0,3)}} **** {{o.phone.slice(-4)}}</a><span>{{o.id.slice(0,8).toUpperCase()}}</span></div>
    <button class="cardLink" @click="emit('open',o)" :aria-label="'查看'+o.name+'的送货单'">
     <span v-if="section==='dash'">{{o.day}} 送货</span>
     <span class="deliveryAddr"><el-icon><Location/></el-icon>{{o.address}}</span>
    </button>
    <div class="deliveryFoot">
     <el-icon><Box/></el-icon><span>{{o.goods?.split('\n').join('、')}}</span>
     <el-button class="takePhoto" :disabled="busy" @click="emit('shoot',o)"><el-icon><Camera/></el-icon> {{o.photos?'照片 '+o.photos:'拍照'}}</el-button>
    </div>
   </section>
  </template>
 </div>
 <el-empty v-if="!rows.length" :image-size="78" description="暂无送货单"><el-button type="primary" @click="emit('go','new')">新建送货单</el-button></el-empty>
</template>
</template>