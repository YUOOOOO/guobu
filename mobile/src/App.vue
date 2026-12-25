<script setup>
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
import {nextTick,ref,onMounted,shallowRef,computed} from 'vue'
import {api} from './api'
import Signature from './Signature.vue'
import PrintSlip from './PrintSlip.vue'
import OrderInfo from './OrderInfo.vue'
import AddressFields from './AddressFields.vue'
import Products from './Products.vue'
import Catalog from './Catalog.vue'
import {initial,full} from './address'
import {validNumber} from './identity'
const config=ref({}), install=shallowRef(null)
const online=ref(navigator.onLine)

window.addEventListener('online',()=>online.value=true)
window.addEventListener('offline',()=>online.value=false)
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();install.value=e})
window.addEventListener('appinstalled',()=>install.value=null)
async function installApp(){if(install.value){await install.value.prompt();install.value=null}}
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
const pad=ref(), confirmed=ref(false), notice=ref('')
const code=id=>id.slice(0,8).toUpperCase()
let timer
function message(text){
 notice.value=text
 clearTimeout(timer)
 timer=setTimeout(()=>notice.value='',4000)
}
function show(name){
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
const tab=ref('dash'), stats=ref({}), category=ref('defaults'), todayOnly=ref(false)
const labels={customers:'客户管理',dash:'工作台',orders:'送货单',settings:'设置',catalog:'商品管理',defaults:'开单设置',watermark:'水印设置',mobile:'手机安装',detail:'送货单详情',edit:'填写送货单',capture:'现场照片'}
const active=computed(()=>page.value==='customers'?'customers':page.value==='settings'?'defaults':page.value==='home'?tab.value:'orders')
const title=computed(()=>page.value==='settings'?'设置':labels[page.value]||labels[active.value])
function go(key){
 if(busy.value)return
 if(page.value==='edit'&&!window.confirm('离开后未保存的填写内容会丢失。确认离开？'))return
 if(key==='customers'){order.value={};show('customers');return}
 if(key==='logout')return logout()
 if(key==='new')return edit()
 if(['defaults','catalog','watermark','mobile'].includes(key)){
  run(async()=>{await loadSettings();category.value=key;show('settings')})
  return
 }
 run(async()=>{
  if(key!=='orders'||tab.value!=='orders'){q.value='';todayOnly.value=false}
  await openTab(key)
 })
}
async function openTab(key){
 const [info,result]=await Promise.all([api('overview'),key==='dash'?null:api('orders?q='+encodeURIComponent(q.value)+'&today='+Number(todayOnly.value))])
 stats.value=info.stats;rows.value=result||info.recent
 order.value={};tab.value=key
 show('home')
}
function filterDay(today){
 if(busy.value)return
 todayOnly.value=today
 run(home)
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
 setup.value=state.setup
 shop.value=state.shop
 if(shop.value)await openTab('dash')
 else show('login')
}
onMounted(()=>run(init))
function login(){
 if(setup.value&&credentials.value.repeat!==credentials.value.pass)return message('两次密码不一致')
 run(async()=>{
  await api('login',credentials.value)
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
 const items=cfg.items.map(i=>({...products.value.find(p=>p.id===i.id),qty:i.qty})).filter(i=>i.name)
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
  items:exact?current:config.value.historyGoods&&current.length?current:order.value.items,masked:o.masked,reuse:o.masked?(o.sourceId||o.id):''})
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
  if(!item.name)continue
  item.unit=item.unit.trim()
  if(!Number.isInteger(item.qty)||item.qty<1)return message('请填写正确的商品数量')
  if(item.name.length>100)return message('商品名称最多 100 字，请修改后提交')
  if(!item.id){
   const matches=products.value.filter(p=>p.name===item.name&&(!item.unit||p.unit===item.unit))
   if(matches.length===1)Object.assign(item,matches[0])
   else if(matches.length>1)return message('有多个同名商品，请从商品库选择对应编号')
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
 show('sign')
}
async function detail(id,revision){
 order.value=await api('detail?id='+id+(revision===undefined?'':'&revision='+revision))
 previewPaper.value=false
 show('detail')
}
function save(){
 if(!pad.value.lines.length)return message('请先手写签名')
 if(!confirmed.value)return message('请勾选确认信息无误')
 run(async()=>{
  const {id}=await api('orders',{...order.value,lines:pad.value.lines,draft:draft.value,confirmed:true})
  q.value='';todayOnly.value=false;tab.value='orders'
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
<Workspace v-if="shop&&page!=='sign'&&['home','settings','customers'].includes(page)" section="nav" :active="active" :busy="busy" @go="go"/>
<header v-if="shop&&page!=='sign'" class="workHeader"><div>
 <strong><img width="30" height="30" src="/icon-192.png" alt=""/>{{page==='home'&&tab==='dash'?'国补管理':title}}</strong>
 <aside><b>{{shop}}</b><el-button v-if="page==='home'&&tab==='orders'" text type="primary" @click="edit()">＋ 新建</el-button>
 <el-button v-if="page==='settings'" text @click="logout">退出登录</el-button>
 <el-button v-else-if="page==='home'&&tab==='dash'" text type="primary" @click="go('defaults')">设置</el-button>
 </aside>
</div></header>
<main :class="{workspace:shop&&page!=='sign',withDock:['home','settings','customers'].includes(page)}">
 <el-alert v-if="!online" type="warning" title="网络已断开，请恢复连接后再查询或提交" :closable="false"/>
 <section v-if="page==='loading'" class="panel">{{busy?'正在连接门店服务…':'无法连接门店服务，请检查网络。'}} <el-button v-if="!busy" @click="run(init)">重试</el-button></section>
 <section v-else-if="page==='login'&&setup" class="panel"><h2>请先在管理端创建商家账号</h2><el-button @click="run(init)">已创建，刷新</el-button></section>
 <el-form v-else-if="page==='login'" class="panel login" label-position="top" @submit.prevent="login">
  <small>国补管理 / 手机端</small><h1>{{setup?'创建商家账号':'商家登录'}}</h1>
  <el-form-item v-if="setup" label="门店名称"><el-input name="shop" required maxlength="60" v-model="credentials.shop"/></el-form-item>
  <el-form-item label="商家账号"><el-input name="user" required maxlength="40" autocomplete="username" v-model="credentials.user"/></el-form-item>
  <el-form-item label="登录密码"><el-input name="pass" type="password" show-password required minlength="8" maxlength="128" placeholder="至少 8 位" :autocomplete="setup?'new-password':'current-password'" v-model="credentials.pass"/></el-form-item>
  <el-form-item v-if="setup" label="再次输入密码"><el-input type="password" required autocomplete="new-password" v-model="credentials.repeat"/></el-form-item>
  <el-button type="primary" native-type="submit" :loading="busy">{{setup?'创建并登录':'登录'}}</el-button>
 </el-form>
 <Customers v-else-if="page==='customers'" @notify="message" @new-order="o=>edit({phone:o.phone,id:'profile-'+o.id})"/>
 <template v-else-if="page==='home'">
  <section v-if="tab!=='dash'">
   <form class="bar filterBar" @submit.prevent="run(home)"><el-input clearable v-model="q" placeholder="姓名、手机号、地址或单号" aria-label="查询资料" @clear="run(home)"/><el-button type="primary" native-type="submit" :loading="busy">查询</el-button></form>

   <div class="orderTabs"><button :class="{on:!todayOnly}" @click="filterDay(false)">全部</button><button :class="{on:todayOnly}" @click="filterDay(true)">今日送货 {{stats.due}}</button><button @click="openDrafts">草稿箱 {{stats.drafts}}</button></div>
   <p v-if="rows.length===100" class="resultCount">共显示 {{rows.length}} 条记录{{rows.length===100?'（仅显示最近 100 条）':''}}</p>
  </section>
  <Workspace :section="tab"  :shop="shop" :busy="busy" :stats="stats" :rows="rows" @go="go" @edit="o=>modify(o.id)" @again="edit" @open="o=>run(()=>detail(o.id))" @shoot="shoot"/>
 </template>
 <template v-else-if="page==='settings'">
  
  <Catalog :key="category" :start-tab="category" class="settingsPanel" :shop="shop" :config="config" :products="products" :install="install" @install="installApp" @notify="message" @saved="config=$event" @imported="products=$event"/>
 </template>
 <template v-else-if="page==='edit'">
  <div class="bar tools"><h1>{{editing?'编辑送货单':'新建送货单'}}</h1><el-button text @click="backToList">返回列表</el-button></div>
  <el-form class="panel" label-position="top" @submit.prevent="sign"><small v-if="!editing">01 / 02　填写资料</small><small v-else>单号 #{{code(editing.id)}} · 直接保存修改，原签名保留在历史版本</small><h2>收货信息</h2>
   <el-form-item label="手机号码" required><el-input name="phone" type="tel" inputmode="numeric" maxlength="11" placeholder="输入 11 位手机号查询历史资料" :model-value="order.phone" @input="v=>{order.phone=v;lookup()}"/></el-form-item>
   <p v-if="looking">正在查询…</p>
   <el-form-item v-else-if="histories.length" label="已找到历史资料，请核对本次送货信息">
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
  <Signature ref="pad" :disabled="busy"/>
  <el-checkbox class="check" :disabled="busy" v-model="confirmed">我已核对以上送货信息，确认无误。</el-checkbox>
  <footer><el-button :disabled="busy" @click="show('edit')">返回修改</el-button>
  <el-button type="primary" id="save" :disabled="busy" @click="save">确认签字并提交</el-button></footer>
 </section>
 <template v-else-if="page==='detail'">
  <div class="bar tools"><el-button text id="home" @click="backToList">← 返回列表</el-button><el-button type="primary" @click="printOrder">打印 / 保存 PDF</el-button></div>
  <div class="versions" v-if="order.versions.length">
    <el-button v-if="order.historical" @click="run(()=>detail(order.id))">返回最新版</el-button>
    <el-dropdown @command="v=>run(()=>detail(order.id,v))">
     <el-button>历史版本 ▾</el-button>
     <template #dropdown><el-dropdown-menu>
      <el-dropdown-item v-for="v in order.versions" :key="v.revision" :command="String(v.revision)">{{v.revision?'第 '+(v.revision+1)+' 版':'原始签字版'}} · {{new Date(v.saved).toLocaleString('zh-CN')}} 前</el-dropdown-item>
     </el-dropdown-menu></template>
    </el-dropdown>
  </div>
  <div class="versions"><el-button text type="primary" @click="previewPaper=!previewPaper">{{previewPaper?'收起打印预览':'查看打印预览'}}</el-button></div>
  <PrintSlip v-show="previewPaper" :key="'print'+order.id+'-'+order.revision" :order="order" :shop="shop"/>
  <article class="panel"  :key="order.id+'-'+order.revision"><small>{{shop}}</small><h1>{{order.revision?'送货单':'送货信息确认单'}}</h1><b v-if="order.historical">历史版本 · 非当前送货单</b><p>单号 #{{code(order.id)}}</p>
   <OrderInfo :order="order"/>
   <section v-if="!order.revision"><b>客户签名</b>　已核对以上送货信息，确认无误。<Signature :saved="order.lines"/>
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