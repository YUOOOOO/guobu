<script setup>
import {House,Tickets,Camera,Setting,Box,EditPen,Picture,Cellphone,SwitchButton,ArrowRight,Location,Calendar,User,Plus,Search} from '@element-plus/icons-vue'
const props=defineProps({section:String,active:String,shop:String,stats:Object,rows:Array,busy:Boolean})
const emit=defineEmits(['go','open','edit','again','shoot'])
const nav=[['dash','工作台',House],['orders','送货单',Tickets],['customers','客户管理',User],['catalog','商品管理',Box],['defaults','开单设置',Setting],['watermark','水印设置',Picture],['mobile','手机安装',Cellphone]]
const actions=[['new','新建送货单',EditPen],['customers','客户管理',User],['orders','送货单查询',Search],['catalog','商品管理',Box]]
const date=new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'})
</script>
<template>
<nav v-if="section==='nav'" class="rail" aria-label="主菜单">
  <div class="brand"><img width="35" height="35" style="filter:none" alt="" src="/icon-192.png?v=blue">国补管理</div>
 <template v-for="[key,label,icon] in nav" :key="key">
  <small v-if="key==='dash'">门店业务</small>
  <small v-if="key==='defaults'">系统设置</small>
  <button :disabled="busy" :class="{chosen:active===key}" :aria-current="active===key?'page':undefined" @click="emit('go',key)">
   <el-icon><component :is="icon"/></el-icon>{{label}}
  </button>
 </template>
 <div class="storeUser"><span>{{shop?.slice(0,1)}}</span><div>{{shop}}<small>管理员</small></div><button class="exit" @click="emit('go','logout')" title="退出登录" aria-label="退出登录"><el-icon><SwitchButton/></el-icon></button></div>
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
  <section v-for="o in rows" :key="o.id" class="orderCard">
   <button class="openOrder" @click="emit('open',o)">
    <div class="who"><b>{{o.name}}</b><span>{{o.phone.slice(0,3)}}****{{o.phone.slice(-4)}}</span><el-icon><ArrowRight/></el-icon></div>
    <div class="where"><el-icon><Location/></el-icon>{{o.address}}</div>
    <div class="when"><el-icon><Calendar/></el-icon>{{o.day}} 送货 <span>#{{o.id.slice(0,8).toUpperCase()}}</span></div>
   </button>
   <div class="cardActions">
    <el-button v-if="section==='orders'" text @click="emit('edit',o)">编辑</el-button>
    <el-button v-if="section==='orders'" text @click="emit('again',o)">再开一单</el-button>
    <el-button v-else text @click="emit('open',o)">查看单据</el-button>
    <el-button class="photoAction" type="primary" @click="emit('shoot',o)"><el-icon><Camera/></el-icon> 拍照{{o.photos?" · "+o.photos:""}}</el-button>
   </div>
  </section>
 </div>
 <el-empty v-if="!rows.length" :image-size="78" description="暂无送货单"><el-button type="primary" @click="emit('go','new')">新建送货单</el-button></el-empty>
</template>
</template>