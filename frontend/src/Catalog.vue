<script setup>
import DeliveryDay from './DeliveryDay.vue'
import MarkSettings from './MarkSettings.vue'
import {ref,computed} from 'vue'
import Papa from 'papaparse'
import {api} from './api'
import AddressFields from './AddressFields.vue'
const props=defineProps({startTab:String,shop:String,config:Object,products:Array})
const emit=defineEmits(['saved','imported','notify'])
const cfg=ref(JSON.parse(JSON.stringify(props.config)))
const fileInput=ref()
const tab=ref(props.startTab||'defaults')
const raw=ref(''),preview=ref([]),busy=ref(false),error=ref('')
const ids=computed({
 get:()=>cfg.value.items.map(p=>p.id),
 set:values=>cfg.value.items=values.map(id=>cfg.value.items.find(p=>p.id===id)||{id,qty:cfg.value.qty})
})
async function run(fn){
 if(busy.value)return
 busy.value=true;error.value=''
 try{await fn()}catch(e){error.value=e.message}
 finally{busy.value=false}
}
function saveDefaults(){
 run(async()=>{
  if(!cfg.value.region.area)throw Error('请选择默认省、市和区县')
  const data=await api('settings',cfg.value)
  emit('saved',data)
  emit('notify','开单设置已保存')
 })
}
function parse(text){
 const result=Papa.parse(text.trim(),{skipEmptyLines:'greedy',delimitersToGuess:[',','\t','，',';']})
 if(result.errors.some(e=>e.type==='Quotes'))throw Error('请检查引号和分隔符')
 return result.data
}
function prepare(rows){
 preview.value=[]
 rows=rows.map(r=>r.map(v=>String(v??'').trim())).filter(r=>r.some(Boolean))
 if(!rows.length)throw Error('没有可导入的商品')
 const head=rows[0]
 let name=head.findIndex(v=>['商品名称','名称','品名','商品','产品名称'].includes(v))
 let code=head.findIndex(v=>['商品编号','编号','货号','编码','商品编码','SKU','条码'].includes(v))
 let spec=head.findIndex(v=>['规格型号','规格','型号','商品型号','产品型号','规格/型号'].includes(v))
 let unit=head.findIndex(v=>['单位','计量单位'].includes(v))
 if(name>=0)rows.shift()
 else{
  if(head.length>4)throw Error('请添加表头，至少包含「商品名称」')
  name=0;code=1;unit=2;spec=3
 }
 if(!rows.length||rows.length>3000)throw Error('每次请导入 1 至 3000 行商品')
 preview.value=rows.map((r,i)=>{
  const p={name:r[name]||'',code:r[code]||'',spec:r[spec]||'',unit:r[unit]||''}
  if(!p.name||p.name.length>100||p.code.length>50||p.spec.length>80||p.unit.length>12)throw Error('请检查第 '+(i+1)+' 行商品的名称、编号、规格型号和单位')
  return p
 })
}
function fileChanged(e){
 const file=e.target.files[0]
 if(!file)return
 e.target.value=''
 raw.value='';preview.value=[]
 run(async()=>{
  if(file.size>5000000)throw Error('文件请控制在 5 MB 内')
  if(/\.xlsx$/i.test(file.name)){
   const {default:read}=await import('read-excel-file')
   prepare(await read(file))
  }else{
   const bytes=await file.arrayBuffer()
   let text=new TextDecoder().decode(bytes)
   if(text.includes('�'))text=new TextDecoder('gb18030').decode(bytes)
   prepare(parse(text))
  }
 })
}
function upload(){
 run(async()=>{
  const result=await api('products',{rows:preview.value})
  emit('imported',await api('products'))
  raw.value='';preview.value=[]
  emit('notify','已处理 '+result.count+' 行商品')
 })
}
const filter=ref('')
const list=computed(()=>props.products.filter(p=>[p.name,p.code,...(p.models||[])].join(' ').toLowerCase().includes(filter.value.trim().toLowerCase())).slice(0,50))
</script>
<template>
<section class="panel" :class="{grouped:tab==='defaults'}">
<el-tabs v-model="tab" @tab-change="error=''">
 <el-tab-pane label="开单默认值" name="defaults">
 <el-form class="defaultsForm" label-position="top" @submit.prevent="saveDefaults">
  <section><h2>送货安排</h2>
   <AddressFields v-model="cfg.region" config/>
   <DeliveryDay v-model="cfg.days" defaults/>
  </section>
  <section><h2>商品默认值</h2>
   <div class="grid">
   <el-form-item label="新增行数量"><el-input-number v-model="cfg.qty" :min="1" :max="999999" :precision="0"/></el-form-item>
   <el-form-item label="手输商品单位"><el-input v-model="cfg.unit" maxlength="12" placeholder="件、箱、套等"/></el-form-item>
   </div>
  <el-form-item label="新单默认商品"><el-select multiple filterable clearable v-model="ids" placeholder="从商品库选择，可多选" :multiple-limit="100">
   <el-option v-for="p in products" :key="p.id" :value="p.id" :label="[p.name,p.code,p.unit].join(' ')"/>
  </el-select></el-form-item>
  <div v-for="i in cfg.items" :key="i.id" class="bar preset"><span>{{products.find(p=>p.id===i.id)?.name}}</span><el-input-number v-model="i.qty" :min="1" :max="999999" :precision="0"/></div>
  </section>
  <section><h2>老客户回填</h2>
  <p>匹配到历史记录时优先使用客户姓名、证件和地址。关闭下列选项后，对应内容使用开单默认值。</p>
  <div class="bar"><span>带入上次的商品和数量</span><el-switch v-model="cfg.historyGoods"/></div>
  <div class="bar"><span>带入上次的备注</span><el-switch v-model="cfg.historyNote"/></div>
  </section>
  <section><h2>打印信息</h2>
  <div class="grid">
   <el-form-item label="公司名称"><el-input v-model="cfg.company" maxlength="60" :placeholder="shop"/></el-form-item>
   <el-form-item label="默认送货员"><el-input v-model="cfg.driver" maxlength="40" placeholder="送货员姓名"/></el-form-item>
  </div>
  <p>标题预览　{{cfg.company||shop}}销售送货单</p>
  <el-form-item label="表格下方的收货说明"><el-input type="textarea" :rows="3" maxlength="300" v-model="cfg.notice"/></el-form-item>
  <el-form-item label="默认备注"><el-input v-model="cfg.note" type="textarea" maxlength="300" show-word-limit/></el-form-item>
  </section>
  <footer><span>设置将用于新建送货单</span><el-button type="primary" native-type="submit" :loading="busy">保存设置</el-button></footer>
 </el-form>
 </el-tab-pane>
 <el-tab-pane label="商品库" name="catalog">
 <h3>导入商品</h3><p>支持 XLSX 第一张表、CSV 或粘贴。无表头时依次为商品名称、编号、单位、规格型号，后三列可省略。带表头可自定列顺序。同编号或无编号同名同单位的商品可添加多个型号。</p>
 <input hidden ref="fileInput" type="file" accept=".xlsx,.csv,.txt" @change="fileChanged">
 <el-button :disabled="busy" @click="fileInput.click()">选择文件</el-button>
 <el-input type="textarea" :rows="4" v-model="raw" :disabled="busy" @input="preview=[]" placeholder="从表格粘贴，或每行输入一个商品名"/>
 <el-button :disabled="busy||!raw.trim()" @click="run(()=>prepare(parse(raw)))">预览粘贴内容</el-button>
 <template v-if="preview.length">
 <h3>导入预览 · {{preview.length}} 行</h3>
 <el-table :data="preview" max-height="300"><el-table-column prop="name" label="名称"/><el-table-column prop="spec" label="规格型号"/><el-table-column prop="code" label="编号"/><el-table-column prop="unit" label="单位"/></el-table>
 <footer><el-button type="primary" :loading="busy" @click="upload">确认导入</el-button></footer>
 </template>
 <el-divider/><h3>商品库 · {{products.length}} 种</h3>
 <el-input clearable v-model="filter" placeholder="按名称、型号或编号查询，显示前 50 条"/>
 <el-table :data="list" max-height="440"><el-table-column prop="name" label="名称"/><el-table-column label="规格型号"><template #default="{row}">{{row.models?.join('、')}}</template></el-table-column><el-table-column prop="code" label="编号"/><el-table-column prop="unit" label="单位"/></el-table>
 </el-tab-pane>
 <el-tab-pane label="照片水印" name="watermark" lazy>
  <MarkSettings :shop="shop" @notify="v=>emit('notify',v)"/>
 </el-tab-pane>
 <el-tab-pane label="手机安装"  name="mobile">
 <h3>国补管理 · 手机端</h3>
 <p v-if="cfg.mobileOrigin">手机端访问 <a :href="cfg.mobileOrigin">{{cfg.mobileOrigin}}</a></p>
 <el-alert v-else type="warning" :closable="false" title="当前仅限本机访问。手机连接需要先配置受信任的 HTTPS 地址，详见项目使用说明。"/>
 <p>iPhone 请在 Safari 中打开，点分享，再选「添加到主屏幕」。安卓请在浏览器菜单中选择「安装应用」或「添加到主屏幕」。</p>
 <p>查询和提交需要连接服务器。离线时不会保存客户信息或排队提交。</p>
 </el-tab-pane>
</el-tabs>
<el-alert v-if="error" :title="error" type="error" @close="error=''"/>
</section>
</template>