<script setup>
import {Search,Calendar,ArrowDown,Plus,Box,Setting,Camera,ArrowRight,ArrowLeft} from '@element-plus/icons-vue'
import Customers from './Customers.vue'
import {regions} from './address'
function parseAddress(address){
 let rest=address.trim()
 const out={province:'',city:'',area:'',town:'',street:''}
 let node=regions
 for(const key of ['province','city','area','town']){
  const names=Array.isArray(node)?node:Object.keys(node||{})
  let value=names.filter(n=>rest.startsWith(n)).sort((a,b)=>b.length-a.length)[0]
  if(value)rest=rest.slice(value.length).trim()
  else if(names.length===1&&['市辖区','县',out.city].includes(names[0]))value=names[0]
  else if(key==='province'||key==='city'){
   const hits=names.filter(n=>Object.keys(node[n]||{}).some(c=>rest.startsWith(c)))
   if(hits.length===1)value=hits[0]
  }
  if(!value)break
  out[key]=value;node=node[value]
 }
 out.street=rest
 return out
}

import Photos from './Photos.vue'
import Workspace from './Workspace.vue'
import {nextTick,ref,onMounted,computed} from 'vue'
import {api} from './api'
import Signature from './Signature.vue'
import PrintSlip from './PrintSlip.vue'
import OrderInfo from './OrderInfo.vue'
import AddressFields from './AddressFields.vue'
import Products from './Products.vue'
import Catalog from './Catalog.vue'
import {initial,full} from './address'
import {validNumber} from './identity'
const config=ref({})
const online=ref(navigator.onLine)

window.addEventListener('online',()=>online.value=true)
window.addEventListener('offline',()=>online.value=false)
const products=ref([]), histories=ref([]), selected=ref(''), looking=ref(false)
const previewPaper=ref(false)
const draft=ref(null),drafts=ref([]),drawer=ref(false)
function saveDraft(){
 run(async()=>{
  draft.value=await api('drafts',{order:order.value,editing:editing.value,draft:draft.value})
  message('已暂存到草稿箱')
 })
}
function openDrafts(){
 run(async()=>{drafts.value=await api('drafts');drawer.value=true})
}
function resumeDraft(d){
 run(async()=>{
  const data=await api('drafts?id='+d.id)
  await loadSettings()
  seq++;autoPhone='';looking.value=false;histories.value=[];selected.value=''
  order.value=data.order;editing.value=data.editing;draft.value={id:d.id,version:data.version}
  drawer.value=false;show('edit')
 })
}
const editing=ref(null)
let seq=0,autoPhone=''
const page=ref('loading'), shop=ref(''), setup=ref(false), busy=ref(false)
const credentials=ref({}), q=ref(''), rows=ref([]), order=ref({})
const receiptPad=ref(),receiving=ref(false)
const pad=ref(), confirmed=ref(false), notice=ref('')
const code=id=>id.slice(0,8).toUpperCase()
let timer
function message(text){
 notice.value=text
 clearTimeout(timer)
 timer=setTimeout(()=>notice.value='',4000)
}
function show(name){
 if(name!=='home')clearTimeout(queryTimer)
 page.value=name
 notice.value=''
 window.scrollTo(0,0)
}
async function run(task){
 if(busy.value)return
 busy.value=true
 try{await task()}catch(e){message(e.message==='Failed to fetch'?'无法连接服务，请检查启动窗口':e.message)}
 finally{busy.value=false}
}
const tab=ref('dash'), stats=ref({}), category=ref('defaults'), dates=ref([]),pageNo=ref(1),total=ref(0),datePanel=ref(false),fromDay=ref(""),toDay=ref("")
const dayOptions=computed(()=>[
 {label:'全部',value:'',count:stats.value.total},
 {label:'今天',value:stats.value.day,count:stats.value.due},
 {label:'明天',value:stats.value.next,count:stats.value.tomorrow}
])
const chosenDay=computed(()=>!dates.value?.length?'':dates.value[0]===dates.value[1]?dates.value[0]:null)
function pickDay(day){
 dates.value=day?[day,day]:[]
 searchNow()
}
let queryTimer
function queueSearch(){clearTimeout(queryTimer);queryTimer=setTimeout(searchNow,350)}
function searchNow(){
 clearTimeout(queryTimer)
 if(page.value!=='home'||tab.value!=='orders')return
 if(busy.value){queueSearch();return}
 run(home)
}
const settingsLinks=[['defaults',Setting],['catalog',Box],['watermark',Camera]]
const labels={customers:'客户管理',dash:'工作台',orders:'送货单',settings:'设置',catalog:'商品管理',defaults:'开单设置',watermark:'水印设置',detail:'送货单详情',edit:'填写送货单',capture:'现场照片'}
const active=computed(()=>page.value==='customers'?'customers':page.value==='settings'?'defaults':page.value==='home'?tab.value:'orders')
const title=computed(()=>page.value==='settings'?(labels[category.value]||'设置'):labels[page.value]||labels[active.value])
function go(key){
 if(busy.value)return
 if(page.value==='edit'&&!window.confirm('离开后未保存的填写内容会丢失。确认离开？'))return
 if(key==='customers'){order.value={};show('customers');return}
 if(key==='settings'){category.value='';show('settings');return}
 if(key==='logout')return logout()
 if(key==='new')return edit()
 if(['defaults','catalog','watermark'].includes(key)){
  run(async()=>{await loadSettings();category.value=key;show('settings')})
  return
 }
 run(async()=>{
  if(key!=='orders'||tab.value!=='orders'){q.value='';dates.value=[]}
  await openTab(key)
 })
}
function chooseRange(){
 fromDay.value=dates.value[0]||''
 toDay.value=dates.value[1]||''
 datePanel.value=true
}
function applyRange(){
 const a=fromDay.value||toDay.value,b=toDay.value||a
 dates.value=a?[a,b].sort():[]
 datePanel.value=false
 searchNow()
}
async function openTab(key,n=1){
 const params={q:q.value.trim(),start:dates.value[0],end:dates.value[1],grouped:true,page:n}
 const [info,result]=await Promise.all([api('overview'),key==='dash'?null:api('order-report',params)])
 stats.value=info.stats
 pageNo.value=result?.page||1
 total.value=result?.total||0
 if(n>1){
  rows.value=Array.from(new Map([...rows.value,...result.rows].map(o=>[o.id,o])).values())
  return
 }
 rows.value=result?.rows||info.recent
 order.value={};tab.value=key
 show('home')
}
function shoot(o){
 run(async()=>{
  await detail(o.id)
  await nextTick()
  document.getElementById('order-photos')?.scrollIntoView({block:'start'})
 })
}
function backToList(){
 run(()=>openTab(tab.value==='dash'?'orders':tab.value))
}
async function home(){await openTab('orders')}
async function init(){
 const state=await api('state')
 setup.value=false
 shop.value=state.shop
 if(shop.value)await openTab('dash')
 else show('login')
}
onMounted(()=>run(init))
function login(){
 if(setup.value&&credentials.value.repeat!==credentials.value.pass)return message('两次密码不一致')
 run(async()=>{
  await api(setup.value?'register':'login',credentials.value)
  credentials.value={}
  await init()
 })
}
function logout(){run(async()=>{await api('logout',{});location.reload()})}
async function loadSettings(){
 const [cfg,list]=await Promise.all([api('settings'),api('products')])
 config.value=cfg;products.value=list
}

function blank(phone=''){
 const cfg=config.value
 const now=new Date()
 now.setDate(now.getDate()+cfg.days)
 const day=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10)
 const items=cfg.items.map(i=>{
  const p=products.value.find(p=>p.id===i.id)
  if(!p)return null
  const {models,...product}=p
  return {...product,qty:i.qty,spec:models?.length===1?models[0]:''}
 }).filter(Boolean)
 if(!items.length)items.push({name:'',code:'',unit:cfg.unit,qty:cfg.qty})
 return {company:cfg.company,driver:cfg.driver,notice:cfg.notice,name:'',phone,address:'',day,goods:'',note:cfg.note,region:{...cfg.region,street:''},items,number:'',masked:'',reuse:''}
}
function modify(id){
 draft.value=null
 run(async()=>{
  const [row]=await Promise.all([api('detail?id='+id),loadSettings()])
  seq++;looking.value=false;autoPhone='';histories.value=[];selected.value=''
  editing.value={id,revision:row.revision}
  order.value=blank(row.phone)
  fillCustomer(row,true)
  Object.assign(order.value,{company:row.company,driver:row.driver,notice:row.notice})
  show('edit')
 })
}
function edit(o={}){
 draft.value=null
 editing.value=null
 run(async()=>{
  await loadSettings()
  autoPhone='';histories.value=[];selected.value='';looking.value=false
  order.value=blank(o.phone)
  show('edit')
  if(o.phone)await lookup(o.id)
 })
}
function clearID(){
 Object.assign(order.value,{number:'',masked:'',reuse:''})
}
function applyHistory(){
 const o=histories.value.find(h=>h.id===selected.value)
 const phone=order.value.phone
 order.value=blank(phone)
 autoPhone=phone
 if(!o)return
 fillCustomer(o,false)
}
function fillCustomer(o,exact){
 const items=JSON.parse(o.items||'[]')
 const remaining=o.goods.split('\n').slice(items.length)
 const current=[]
 for(const i of items){
  const p=products.value.find(x=>x.id===i.id)
  if(p&&p.name===i.name&&p.code===i.code&&p.unit===i.unit)current.push(i)
  else remaining.push((i.code?'['+i.code+'] ':'')+i.name+' × '+i.qty+i.unit)
 }
 for(const line of remaining.filter(x=>x.trim())){
  const match=line.match(/^(.+?)\s*[×xX*]\s*(\d{1,6})([^\d]{0,12})$/)
  current.push({name:match?match[1].trim():line.trim(),qty:match?Number(match[2]):1,unit:match?match[3].trim():'',code:''})
 }
 const region=JSON.parse(o.region||'null')||(o.profile?parseAddress(o.address):null)
 Object.assign(order.value,{name:o.name,address:o.address,region:region||{...initial(),province:'',city:'',area:''},legacy:region?'':o.address,day:exact?o.day:order.value.day,note:exact||config.value.historyNote&&(!o.profile||o.sourceId)?o.note:config.value.note,
  items:exact?current:config.value.historyGoods&&current.length?current:order.value.items,masked:o.masked,docVersion:o.docVersion,reuse:o.masked?o.id:''})
}
async function lookup(id=''){
 const n=++seq,phone=order.value.phone
 if(editing.value){if(order.value.reuse)clearID();return}
 if(autoPhone&&phone!==autoPhone){order.value=blank(phone);autoPhone=''}
 histories.value=[];selected.value='';looking.value=false
 if(!/^1[0-9]{10}$/.test(phone))return
 looking.value=true
 try{
  const data=await api('history?phone='+phone+(id?'&id='+id:''))
  if(seq!==n||order.value.phone!==phone||page.value!=='edit')return
  histories.value=data
  if(data.length){
   selected.value=id||data[0].id
   applyHistory()
  }
 }catch{message('查询失败，请检查连接后重新输入手机号')}
 finally{if(seq===n)looking.value=false}
}
function sign(){
 const o=order.value
 if(looking.value)return
 if(!/^1\d{10}$/.test(o.phone))return message('请填写 11 位手机号')
 o.name=o.name.trim()
 o.region.street=o.region.street.trim()
 if(!o.region.area||!o.region.city||!o.region.province)return message('请选择省、市和区县')
 if(!o.day)return message('请选择送货日期')
 o.address=full(o.region)
 if(!o.name||!o.address||o.region&&!o.region.street)return message('请填写收货人和地址')
 if(o.address.length>250)return message('完整地址最多 250 字')
 o.number=o.number.trim().toUpperCase()
 if(!o.reuse&&!validNumber(o.number))return message('请检查身份证号码、出生日期和校验位')
 if(!o.reuse)o.masked=o.number?o.number.slice(0,3)+'***********'+o.number.slice(-4):''
 const chosen=[]
 for(const item of o.items){
  item.name=item.name.trim()
  if(!item.name&&item.spec?.trim())return message('请先选择型号对应的商品或补充商品名称')
  if(!item.name)continue
  item.unit=item.unit.trim()
  if(!Number.isInteger(item.qty)||item.qty<1)return message('请填写正确的商品数量')
  if(item.name.length>100)return message('商品名称最多 100 字，请修改后提交')
  if(!item.id){
   const same=products.value.filter(p=>p.name===item.name&&(!item.unit||p.unit===item.unit))
   const matching=same.filter(p=>p.models?.includes(item.spec?.trim()))
   // A new model must not inherit an arbitrary SKU from a same-name product.
   const matches=matching.length?matching:item.spec?.trim()&&same.length>1?same.filter(p=>!p.code):same
   if(matches.length===1){
    const {id,code,unit}=matches[0]
    Object.assign(item,{id,code,unit})
   }
   else if(matches.length>1)return message('有多个同名商品，请在搜索结果中选择对应型号')
  }
  item.spec=(item.spec||'').trim()
  item.memo=(item.memo||'').trim()
  const prev=chosen.find(p=>p.spec===item.spec&&p.memo===item.memo&&(item.id?p.id===item.id:!p.id&&p.name===item.name&&p.unit===item.unit))
  if(prev)prev.qty+=item.qty
  else chosen.push({...item})
 }
 if(chosen.some(p=>p.qty>999999)||chosen.length>100)return message('请检查商品种类和数量')
 o.items=chosen
 o.note=o.note.trim()
 o.company=o.company.trim()||config.value.company
 o.driver=o.driver.trim()
 o.notice=o.notice.trim()
 const lines=o.items.map(p=>(p.code?'['+p.code+'] ':'')+p.name+' × '+p.qty+p.unit+(p.spec?' · '+p.spec:'')+(p.memo?' · '+p.memo:''))

 o.goods=lines.join('\n')
 if(editing.value){
  run(async()=>{
   const {id}=await api('edit',{...o,...editing.value,draft:draft.value,confirmed:true})
   editing.value=null
   tab.value='orders'
   await detail(id)
   message('已保存')
  })
  return
 }
 order.value.id=crypto.randomUUID()
 confirmed.value=false
 receiving.value=false
 show('sign')
}
async function detail(id,revision){
 order.value=await api('detail?id='+id+(revision===undefined?'':'&revision='+revision))
 previewPaper.value=false
 show('detail')
}
function nextSignature(){
 if(!pad.value.complete())return message('请先完整签写姓名')
 notice.value=''
 receiving.value=true
}
function save(){
 if(!pad.value.complete())return message('请先完整签写姓名')
 if(!receiptPad.value?.complete())return message('请手写“货已收”三个字')
 if(!confirmed.value)return message('请勾选确认信息无误')
 run(async()=>{
  const {id}=await api('orders',{...order.value,lines:pad.value.lines,receiptLines:receiptPad.value.lines,draft:draft.value,confirmed:true})
  q.value='';dates.value=[];tab.value='orders'
  await detail(id)
  message('送货单已保存')
 })
}
function copy(){
 const {name,phone,address}=order.value
 run(async()=>{await navigator.clipboard.writeText([name,phone,address].join(' '));message('已复制收货信息')})
}
const printOrder=()=>window.print()
const dayChoices=['今天','明天','后天'].map((text,i)=>({text,value:()=>{
 const date=new Date();date.setDate(date.getDate()+i);return date
}}))
</script>
<template>
<Workspace v-if="shop&&page!=='sign'&&['home','settings','customers'].includes(page)" section="nav" :active="active" :busy="busy" @go="key=>go(key==='defaults'?'settings':key)"/>
<header v-if="shop&&page!=='sign'" class="workHeader"><div>
 <el-button v-if="page==='settings'&&category" link :icon="ArrowLeft" aria-label="返回设置" @click="go('settings')"/>
 <strong>{{page==='home'&&tab==='dash'?'首页':page==='edit'?(editing?'编辑送货单':'新建送货单'):title}}</strong>
 <aside><b v-if="page==='home'||page==='customers'" class="companyLabel" :title="shop">{{shop}}</b><el-button v-if="page==='home'||page==='customers'" :icon="Plus" type="primary" @click="edit()">开单</el-button>
 <el-button v-if="page==='settings'&&!category" text @click="logout">退出登录</el-button>

 </aside>
</div></header>
<main :class="{workspace:shop&&page!=='sign',withDock:['home','settings','customers'].includes(page)}">
 <el-alert v-if="!online" type="warning" title="网络已断开，请恢复连接后再查询或提交" :closable="false"/>
 <section v-if="page==='loading'" class="panel">{{busy?'正在连接门店服务…':'无法连接门店服务，请检查网络。'}} <el-button v-if="!busy" @click="run(init)">重试</el-button></section>
 <el-form v-else-if="page==='login'" class="panel login accountForm" label-position="top" @submit.prevent="login">
  <div class="loginTitle"><img width="42" height="42" src="/icon-192.png?v=blue" alt="">国补管理</div>
  <h1>{{setup?'注册账号':'账号登录'}}</h1>
  <el-form-item v-if="setup" label="公司名称" required><el-input name="shop" required maxlength="60" autocomplete="organization" placeholder="请输入公司全称" v-model.trim="credentials.shop"/></el-form-item>
  <el-form-item label="登录账号" required><el-input name="user" required maxlength="40" autocomplete="username" placeholder="请输入登录账号" v-model.trim="credentials.user"/></el-form-item>
  <el-form-item label="密码" required><el-input name="pass" type="password" show-password required minlength="8" maxlength="128" placeholder="至少 8 位" :autocomplete="setup?'new-password':'current-password'" v-model="credentials.pass"/></el-form-item>
  <el-form-item v-if="setup" label="确认密码" required><el-input type="password" required show-password autocomplete="new-password" placeholder="再次输入密码" v-model="credentials.repeat"/></el-form-item>
  <el-form-item v-if="setup" label="邀请码" required><el-input v-model.trim="credentials.invite" maxlength="80" required autocomplete="off" placeholder="请输入邀请码"/></el-form-item>
  <el-button type="primary" native-type="submit" :loading="busy">{{setup?'注册并登录':'登录'}}</el-button>
  <el-button link type="primary" :disabled="busy" @click="setup=!setup;credentials={};notice=''">{{setup?'已有账号，返回登录':'还没有账号？注册账号'}}</el-button>
 </el-form>
 <Customers v-else-if="page==='customers'" @notify="message" @new-order="o=>edit({phone:o.phone,id:'profile-'+o.id})"/>
 <template v-else-if="page==='home'">
  <section v-if="tab==='orders'" class="orderFilters">
   <form class="phoneSearch" @submit.prevent="searchNow">
    <el-input v-model="q" :prefix-icon="Search" type="search" clearable maxlength="250" placeholder="搜索姓名、手机号、地址或单号" aria-label="查询送货单" @input="queueSearch" @keydown.enter.prevent="searchNow"/>
    <button type="button" :disabled="busy" @click="chooseRange"><el-icon><Calendar/></el-icon>送货日期<el-icon><ArrowDown/></el-icon></button>
   </form>
   <div class="dayNav" aria-label="送货日期快捷筛选">
    <button v-for="opt in dayOptions" :key="opt.label" :disabled="busy" :class="{selectedDay:chosenDay===opt.value}" @click="pickDay(opt.value)">{{opt.label}}<span>{{opt.count}}</span></button>
    <button :disabled="busy" @click="openDrafts">草稿箱<span>{{stats.drafts}}</span></button>
   </div>
   <el-tag v-if="dates.length&&!dayOptions.some(o=>o.value===chosenDay)" closable @close="pickDay('')">{{dates.join(' 至 ')}}</el-tag>
   <el-drawer v-model="datePanel" direction="btt" size="auto" title="送货日期" append-to-body class="phoneDates">
    <label>开始日期<input type="date" v-model="fromDay"></label>
    <label>结束日期<input type="date" v-model="toDay"></label>
    <footer><el-button @click="datePanel=false;pickDay('')">清空</el-button><el-button type="primary" @click="applyRange">确定</el-button></footer>
   </el-drawer>
  </section>
  <Workspace :section="tab"  :shop="shop" :busy="busy" :stats="stats" :rows="rows" @go="go" @edit="o=>modify(o.id)" @again="edit" @open="o=>run(()=>detail(o.id))" @shoot="shoot"/>
  <el-button class="loadOrders" v-if="tab==='orders'&&pageNo*30<total" :loading="busy" @click="run(()=>openTab('orders',pageNo+1))">加载更多（{{rows.length}} / {{total}}）</el-button>
 </template>
 <template v-else-if="page==='settings'">
  
  <section v-if="!category" class="settingsIndex">
   <div class="shopIdentity"><b>{{shop.slice(0,1)}}</b><div>{{shop}}<small>管理员</small></div></div>
   <button v-for="[key,icon] in settingsLinks" :key="key" :disabled="busy" @click="go(key)">
    <el-icon><component :is="icon"/></el-icon>{{labels[key]}}<el-icon><ArrowRight/></el-icon>
   </button>
  </section>
  <Catalog v-else :key="category" :start-tab="category" class="settingsPanel" :shop="shop" :config="config" :products="products" @notify="message" @saved="config=$event" @imported="products=$event"/>
 </template>
 <template v-else-if="page==='edit'">
  <div class="bar tools"><el-button text :icon="ArrowLeft" @click="backToList">返回列表</el-button></div>
  <el-form class="panel" label-position="top" @submit.prevent="sign"><small v-if="!editing">01 / 02　填写资料</small><small v-else>单号 #{{code(editing.id)}} · 直接保存修改，原签名保留在历史版本</small><h2>收货信息</h2>
   <el-form-item label="手机号码" required><el-input name="phone" type="tel" inputmode="numeric" maxlength="11" placeholder="输入 11 位手机号查询历史资料" :model-value="order.phone" @input="v=>{order.phone=v;lookup()}"/></el-form-item>
   <p v-if="looking">正在查询…</p>
   <el-form-item v-else-if="histories.length" label="当前客户已存在，下拉引入客户信息">
    <el-select v-model="selected" @change="applyHistory"><el-option value="" label="不使用历史资料"/>
     <el-option v-for="h in histories" :key="h.id" :value="h.id" :label="h.profile?'客户档案 · '+h.name+' · '+h.address:[h.day,h.name,h.address,'#'+code(h.id)].join(' · ')"/>
    </el-select>
   </el-form-item>
   <div class="grid">
    <el-form-item label="收货人" required><el-input name="name" maxlength="50" :disabled="looking" v-model="order.name" @input="order.reuse&&clearID()"/></el-form-item>
    <el-form-item label="身份证号码" required><el-input v-if="!order.reuse" :disabled="looking" name="number" maxlength="18" autocomplete="off" placeholder="18 位居民身份证号" v-model="order.number"/>
    <template v-else>{{order.masked}} <el-button text type="primary" @click="clearID">清除重填</el-button></template></el-form-item>
   </div>
   <p v-if="order.legacy">原地址 {{order.legacy}}，请重新选择地区并填写门牌详情。</p>
   <AddressFields v-model="order.region" :defaults="config.region"/>
   <el-form-item label="送货日期" required>
    <el-date-picker v-model="order.day" type="date" :shortcuts="dayChoices" :editable="false" :clearable="false" value-format="YYYY-MM-DD" format="YYYY年MM月DD日 dddd" placeholder="请选择送货日期" popper-class="deliveryCalendar" style="width:100%"/>
   </el-form-item>
   <Products v-model="order.items" :products="products" :qty="config.qty" :unit="config.unit"/>
   <el-form-item label="备注（选填）"><el-input type="textarea" name="note" maxlength="300" v-model="order.note"/></el-form-item>
   <footer class="draftBar"><el-button native-type="button" :disabled="busy" @click="saveDraft">暂存草稿</el-button><el-button type="primary" native-type="submit" :disabled="busy||looking">{{editing?'保存修改':'下一步 · 客户签字 →'}}</el-button></footer>
  </el-form>
 </template>
 <section v-else-if="page==='sign'" class="panel">
  <small>02 / 02　客户签字</small><h1>请核对送货信息</h1>
  <OrderInfo :order="order"/>
  <div v-show="!receiving">
   <Signature ref="pad" :disabled="busy" label="1 / 2　客户签名"/>
   <footer><el-button :disabled="busy" @click="show('edit')">返回修改</el-button>
    <el-button type="primary" :disabled="busy" @click="nextSignature">下一步 · 确认收货</el-button></footer>
  </div>
  <div v-if="receiving">
   <Signature ref="receiptPad" :disabled="busy" label="2 / 2　请手写“货已收”" hint="请在此处手写“货已收”"/>
   <el-checkbox class="check" :disabled="busy" v-model="confirmed">我已核对送货信息，确认已收到货物。</el-checkbox>
   <footer><el-button :disabled="busy" @click="receiving=false;confirmed=false;notice=''">返回签名</el-button>
    <el-button type="primary" id="save" :disabled="busy" @click="save">确认签字并提交</el-button></footer>
  </div>
 </section>
 <template v-else-if="page==='detail'">
  <div class="bar tools"><el-button text id="home" @click="backToList">← 返回列表</el-button></div>
  <div class="versions" v-if="order.versions.length">
    <el-button v-if="order.historical" @click="run(()=>detail(order.id))">返回最新版</el-button>
    <el-dropdown @command="v=>run(()=>detail(order.id,v))">
     <el-button>历史版本 ▾</el-button>
     <template #dropdown><el-dropdown-menu>
      <el-dropdown-item v-for="v in order.versions" :key="v.revision" :command="String(v.revision)">{{v.revision?'第 '+(v.revision+1)+' 版':'原始签字版'}} · {{new Date(v.saved).toLocaleString('zh-CN')}} 前</el-dropdown-item>
     </el-dropdown-menu></template>
    </el-dropdown>
  </div>
  <div class="tools printPair">
   <el-button type="primary" plain @click="previewPaper=!previewPaper">{{previewPaper?'收起打印预览':'查看打印预览'}}</el-button>
   <el-button type="primary" @click="printOrder">打印 / 保存 PDF</el-button>
  </div>
  <PrintSlip v-show="previewPaper" :key="'print'+order.id+'-'+order.revision" :order="order" :shop="shop"/>
  <article class="panel"  :key="order.id+'-'+order.revision"><small>{{shop}}</small><h1>{{order.revision?'送货单':'送货信息确认单'}}</h1><b v-if="order.historical">历史版本 · 非当前送货单</b><p>单号 #{{code(order.id)}}</p>
   <OrderInfo :order="order"/>
   <section v-if="!order.revision"><b>客户签名</b>　已核对以上送货信息，确认无误。<Signature :saved="order.lines"/>
    <template v-if="order.receiptLines?.length"><b>收货确认</b><Signature :saved="order.receiptLines" label="手写收货确认"/></template>
    <p>签字提交时间　{{new Date(order.created).toLocaleString('zh-CN',{hour12:false})}}</p>
   </section>
  </article>
  <footer v-if="!order.historical" class="detailActions"><el-button @click="modify(order.id)">编辑</el-button><el-button @click="copy">复制收货信息</el-button><el-button type="primary" @click="edit(order)">再开一单</el-button></footer>
  <Photos id-anchor="order-photos" v-if="!order.historical" :key="order.id" :shop="shop" :id="order.id" @notify="message"/>
 </template>
 <el-drawer v-model="drawer" title="送货单草稿" size="min(94vw,460px)" append-to-body>
  <el-empty v-if="!drafts.length" description="暂无草稿"/>
  <div v-for="d in drafts" :key="d.id" class="draftItem">
   <b>{{d.name||'未填写姓名'}}　{{d.phone}}</b>
   <p>{{d.edit?'编辑已有单据':'新建送货单'}} · {{new Date(d.updated).toLocaleString('zh-CN')}}</p>
   <el-button type="primary" plain :loading="busy" @click="resumeDraft(d)">继续填写</el-button>
  </div>
 </el-drawer>
</main>
<div role="alert" v-if="notice">{{notice}}</div>
</template>