<script setup>
import {ref,computed,watch,onMounted,onBeforeUnmount,nextTick} from 'vue'
import loadImage from 'blueimp-load-image'
import gcoord from 'gcoord'
import {api,companyHeaders} from './api'
import {paint,jpeg,drag,positions,templates} from './watermark'
const props=defineProps({idAnchor:String,studio:Boolean,shop:String,id:String})
const emit=defineEmits(['notify'])
const camera=ref(),album=ref(),canvas=ref(),list=ref([]),cfg=ref(),status=ref(''),error=ref(''),busy=ref(false),locating=ref(false),pending=ref(false)
const queue=ref([]),index=ref(0),progress=ref(''),active=computed(()=>queue.value[index.value])
let source,alive=true
const url=(p,part)=>'/api/photo?id='+p.id+'&part='+part+'&v='+(p.version||0)
onBeforeUnmount(()=>{alive=false;source=null})
async function load(){
 error.value=''
 try{const [settings,rows]=await Promise.all([api('photo-settings'),api('photos?id='+props.id)]);cfg.value=settings;list.value=rows}
 catch(e){error.value=e.message}
}
onMounted(load)
function draw(){
 const item=active.value
 if(!item||!source||!canvas.value)return
 const style=item.address?{...item.cfg,location:'area'}:item.cfg
 paint(canvas.value,source,style,props.shop,props.id.slice(0,8).toUpperCase(),item.when,item.address?['手填地址 '+item.address,...item.place.split('\n').filter(v=>v.startsWith('纬度 '))].join('\n'):item.place)
}
watch(active,draw,{deep:true,flush:'post'})
function reset(){
 queue.value=[];source=null;index.value=0;error.value='';progress.value=''
}
async function render(i){
 source=null;index.value=i
 await nextTick()
 if(!active.value)return
 const result=await loadImage(active.value.file,{canvas:true,orientation:true,maxWidth:2560,maxHeight:2560})
 if(!result.image?.width)throw Error('图片无法解码，请移除此张再试')
 source=result.image;draw()
}
async function show(i){
 if(busy.value)return
 error.value='';busy.value=true
 try{await render(i)}catch{error.value='第 '+(i+1)+' 张无法解码，请移除或更换格式'}
 finally{busy.value=false}
}
function remove(){
 queue.value.splice(index.value,1)
 if(!queue.value.length)return reset()
 show(Math.min(index.value,queue.value.length-1))
}
async function pick(e,isCamera){
 const files=Array.from(e.target.files);e.target.value=''
 if(!files.length)return
 if(files.length+queue.value.length>20){error.value='每批最多 20 张，请先保存本批照片';return}
 if(files.some(f=>f.size>20*1024*1024)){error.value='单张原图不能超过 20 MB';return}
 const now=new Date(),start=queue.value.length
 const when=(isCamera?'现场记录 ':'选图记录 ')+[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')+' '+now.toTimeString().slice(0,8)
 for(const file of files){
  queue.value.push({file,when,token:crypto.randomUUID(),address:'',place:'',locating:false,request:0,msg:'',cfg:{...cfg.value}})
 }
 await show(start)
 if(isCamera&&cfg.value.location!=='none'&&active.value)locate()
}
function omit(){
 const item=active.value
 item.request++;item.locating=false;item.place='';item.msg='已跳过定位'
}
async function locate(){
 const item=active.value,n=++item.request
 item.locating=true;item.msg='正在定位…';item.place=''
 try{
  if(!navigator.geolocation||!window.isSecureContext)throw Error()
  const pos=await new Promise((ok,fail)=>navigator.geolocation.getCurrentPosition(ok,fail,{enableHighAccuracy:true,timeout:12000,maximumAge:0}))
  if(n!==item.request||!alive)return
  const {longitude:x,latitude:y,accuracy}=pos.coords
  const coordinates='纬度 '+y.toFixed(5)+'  经度 '+x.toFixed(5)+(item.cfg.accuracy?'  ±'+Math.round(accuracy)+' 米':'')
  const mode=item.cfg.location
  let area=''
  if(mode!=='coords'){
   const [lon,lat]=gcoord.transform([x,y],gcoord.WGS84,gcoord.GCJ02)
   const info=await api('photo-area',{lon,lat,detail:item.cfg.detail&&accuracy<=1500})
   area=(info.area||'')+(info.nearby||'')
  }
  if(n!==item.request)return
  item.place=[area?'设备定位约在 '+area:'',mode!=='area'?coordinates:''].filter(Boolean).join('\n')
  item.msg=item.place||'未识别所在区县，可手填地址'
 }catch{if(n===item.request)item.msg='定位不可用，可手填地址'}
 finally{if(n===item.request)item.locating=false}
}
function applyAll(){
 for(const p of queue.value){
  p.cfg={...active.value.cfg}
  p.address=active.value.address
 }
 emit('notify','已应用样式、位置和手填地址，自动定位仍按每张照片单独保留')
}
async function editPhoto(p){
 if(busy.value||active.value)return
 busy.value=true;error.value=''
 try{
  const res=await fetch(url(p,'original'))
  if(!res.ok)throw Error('原图读取失败，请刷新后重试')
  const file=await res.blob()
  const meta=JSON.parse(p.meta||'null')
  const time=new Date(p.saved)
  const stamp=new Date(time.getTime()-time.getTimezoneOffset()*60000).toISOString().slice(0,19).replace('T',' ')
  queue.value=[{file,edit:true,token:p.id,version:p.version,when:meta?.when||'保存时间 '+stamp,
   cfg:{...cfg.value,...meta?.cfg},place:meta?.place||'',address:meta?.address||'',
   locating:false,request:0,msg:meta?.place||'',legacy:!meta}]
  await render(0)
  canvas.value?.scrollIntoView({block:'center'})
 }catch(e){reset();error.value=e.message||'无法编辑该照片'}
 finally{busy.value=false}
}
async function deletePhoto(p){
 if(busy.value||active.value||!window.confirm('确定删除这张现场照片？原图和水印图将一并删除，无法撤销。'))return
 busy.value=true;error.value=''
 try{
  await api('photo-delete?id='+props.id,{token:p.id,version:p.version})
  list.value=list.value.filter(x=>x.id!==p.id)
  emit('notify','照片已删除')
 }catch(e){error.value=e.message}
 finally{busy.value=false}
}
async function save(){
 const editing=active.value.edit
 busy.value=true;error.value=''
 const total=queue.value.length
 try{
  while(queue.value.length&&alive){
   progress.value='正在保存 '+(total-queue.value.length+1)+' / '+total
   await render(0)
   const {file,token,cfg:style,place,address}=active.value
   if(!place&&!address&&!style.shop&&!style.time&&!style.code&&!style.text)throw Error('请补充水印地址或其他内容')
   const data=new FormData()
   data.append('token',token)
   data.append('meta',JSON.stringify({cfg:style,place,address,when:active.value.when}))
   if(editing){
    data.append('edit','1')
    data.append('version',String(active.value.version))
   }else data.append('original',file,'original')
   const c=canvas.value
   data.append('marked',await jpeg(c,.91),'marked.jpg')
   const t=document.createElement('canvas')
   const ratio=Math.min(1,480/Math.max(c.width,c.height))
   t.width=Math.max(1,Math.round(c.width*ratio));t.height=Math.max(1,Math.round(c.height*ratio))
   t.getContext('2d').drawImage(c,0,0,t.width,t.height)
   data.append('thumb',await jpeg(t,.74),'thumb.jpg')
   const res=await fetch('/api/photos?id='+props.id,{method:'POST',headers:companyHeaders(),body:data})
   if(res.status===401)throw Error('登录已过期，请在新标签页登录后重试')
   const row=await res.json()
   if(!res.ok)throw Error(row.error||'保存失败')
   if(editing)list.value=list.value.map(p=>p.id===row.id?row:p)
   else list.value.unshift(row)
   queue.value.shift();source=null
  }
  if(alive){reset();emit('notify',editing?'已更新水印图，原图已保留':'已保存 '+total+' 组原图和水印图')}
 }catch(e){error.value='剩余 '+queue.value.length+' 张待保存。'+(e.message||'请检查照片格式后重试')}
 finally{busy.value=false;progress.value=''}
}
</script>
<template>
<section id="order-photos" class="panel photos" :class="{studio}">
 <div class="bar"><h2>现场照片 · {{list.length}}</h2><el-button v-if="!cfg" @click="load">重新加载</el-button></div>
 <input hidden ref="camera" type="file" accept="image/*" capture="environment" @change="pick($event,true)">
 <input hidden multiple ref="album" type="file" accept="image/jpeg,image/png,image/webp,image/heic" @change="pick($event,false)">
 <div v-if="cfg&&!active" class="cameraStart">
  <el-button type="primary" :loading="busy" @click="camera.click()">现场拍照</el-button>
  <el-button :disabled="busy" @click="album.click()">从相册选择</el-button>
  <p>可连续拍照或从相册多选，每批最多 20 张，原图上限 20 MB。{{cfg.location==='none'?'已关闭定位。':'拍照后将请求设备定位，可跳过。'}}原图可能保留设备和位置元数据。</p>
 </div>
 <div v-if="active" class="review">
  <div class="bar"><b>{{progress||('照片 '+(index+1)+' / '+queue.length)}}</b><el-button text :disabled="busy" @click="remove">{{active.edit?'取消编辑':'移除此张'}}</el-button></div>
  <div v-if="!active.edit" class="batchTabs"><button v-for="(p,i) in queue" :key="p.token" :disabled="busy" :class="{selected:i===index}" @click="show(i)">{{i+1}}{{p.locating?'…':''}}</button></div>
  <canvas ref="canvas" aria-label="可拖动水印预览" style="touch-action:none;cursor:move" @pointerdown="!busy&&drag($event,active.cfg)"></canvas>
  <small v-if="active.edit">{{active.legacy?'旧照片使用当前模板与原保存时间，请核对地址。':'拖动水印调整位置。'}}保存仅更新水印图。</small>
  <small v-else>拖动图片上的水印调整位置。可逐张设置，也可统一应用。</small>
  <div class="markTools">
   <el-select v-model="active.cfg.style" :disabled="busy"><el-option v-for="(v,k) in templates" :key="k" :value="k" :label="v"/></el-select>
   <el-select v-model="active.cfg.position" :disabled="busy"><el-option v-for="(v,k) in positions" :key="k" :value="k" :label="v"/></el-select>
  </div>
  <el-input v-model="active.address" :disabled="busy" maxlength="100" clearable placeholder="手动输入水印地址，留空使用定位"/>
  <p v-if="active.address">已使用手填地址，仅影响照片水印。</p>
  <p v-else-if="active.msg">{{active.msg}}</p>
  <div v-if="active.cfg.location!=='none'">
   <el-button text :disabled="busy" :loading="active.locating" @click="locate">重新定位</el-button>
   <el-button text :disabled="busy" @click="omit">跳过定位</el-button>
  </div>
  <el-input v-model="active.cfg.text" :disabled="busy" maxlength="60" clearable placeholder="自定义水印文字"/>
  <div v-if="!active.edit" class="batchButtons">
   <el-button :disabled="busy" @click="camera.click()">继续拍照</el-button>
   <el-button :disabled="busy" @click="album.click()">追加照片</el-button>
   <el-button v-if="queue.length>1" :disabled="busy" @click="applyAll">应用到全部</el-button>
  </div>
  <el-alert v-if="error" :title="error" type="error" @close="error=''"/>
  <footer><el-button :disabled="busy" @click="reset">{{active.edit?'取消':'取消本批'}}</el-button><el-button type="primary" :loading="busy" :disabled="queue.some(p=>p.locating)" @click="save">{{active.edit?'保存修改':'保存全部（'+queue.length+'）'}}</el-button></footer>
 </div>
 <el-alert v-if="error&&!active" type="error" :title="error" @close="error=''"/>
 <div v-if="!active" class="gallery">
  <div v-for="p in list"  :key="p.id+'-'+p.version">
   <el-image lazy fit="contain" :src="url(p,'thumb')" :preview-src-list="[url(p,'marked'),url(p,'original')]" preview-teleported/>
   <small>保存于 {{new Date(p.saved).toLocaleString('zh-CN')}}</small>
   <div class="photoActions"><el-button :disabled="busy" @click="editPhoto(p)">编辑水印</el-button><el-button type="danger" plain :disabled="busy" @click="deletePhoto(p)">删除</el-button></div>
   <a :href="url(p,'original')+'&download'" download>下载原图</a>
   <a :href="url(p,'marked')+'&download'" download>下载水印图</a>
  </div>
 </div>
</section>
</template>
<style scoped>
.photoActions{display:flex;gap:10px;margin-top:10px}
.photos{margin-top:22px}.photos h2{margin:0}.photos canvas{max-height:62vh;object-fit:contain;touch-action:auto;cursor:auto}
.photos p{white-space:pre-line}.photos div>.el-button+.el-button{margin-left:8px}
.gallery{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr));gap:18px;margin-top:20px}
.el-image{width:100%;height:200px;background:#eff5f3;border-radius:12px}
a{display:inline-block;margin:8px 20px 0 0;color:var(--el-color-primary)}
@media print{.photos{display:none}}
.batchTabs,.batchButtons{display:flex;gap:7px;overflow-x:auto;margin:10px 0;min-height:42px;align-items:center}
.batchTabs button{border:none;background:#f1f4fa;border-radius:9px;color:#315077;min-width:38px;height:36px;font-size:15px}
.batchTabs .selected{background:#235cc5;color:white}
.batchButtons{flex-wrap:wrap}.batchButtons .el-button{padding-inline:10px;margin-left:0!important}
.review canvas{display:block;max-width:100%;margin:auto}
.review .el-input{flex-shrink:0}
.review footer{position:sticky;bottom:0;background:white;padding-block:10px;z-index:4}
</style>