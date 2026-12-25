const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const {DatabaseSync} = require('node:sqlite')
const {randomBytes,scryptSync,timingSafeEqual} = require('node:crypto')
const port = Number(process.env.DELIVERY_PORT || 3621)
const host = '127.0.0.1:'+port
const dir = process.env.DELIVERY_DATA || path.join(__dirname,'..','data')
fs.mkdirSync(dir,{recursive:true})
const mobilePath=path.join(dir,'mobile.json')
const mobile=fs.existsSync(mobilePath)?JSON.parse(fs.readFileSync(mobilePath,'utf8')):null
const adminOrigin=process.env.ADMIN_ORIGIN||'http://127.0.0.1:3620'
const mobileOrigin=process.env.MOBILE_ORIGIN||(mobile?new URL(mobile.origin).origin:null)
for(const origin of [process.env.ADMIN_ORIGIN,process.env.MOBILE_ORIGIN].filter(Boolean)){
 if(!origin.startsWith('https://')||new URL(origin).origin!==origin)throw Error('请填写规范的 HTTPS 来源，不加末尾斜杠')
}
if(adminOrigin===mobileOrigin)throw Error('请分别配置两个域名')
const sessions = new Map()
let failures=[]
const token=()=>randomBytes(32).toString('hex')
function check(ok,message='请检查填写的资料',status=400){
 if(!ok) throw Object.assign(new Error(message),{status})
}
function field(x,max,min=1){
 check(typeof x==='string' && x.trim().length>=min && x.length<=max)
 return x.trim()
}

function openCompany(dir){
 fs.mkdirSync(dir,{recursive:true,mode:0o700})
const db = new DatabaseSync(path.join(dir,'store.sqlite'))
db.exec(`CREATE TABLE IF NOT EXISTS merchant(id INTEGER PRIMARY KEY CHECK(id=1),shop TEXT,user TEXT,salt TEXT,hash BLOB);
CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,created TEXT,name TEXT,phone TEXT,address TEXT,day TEXT,goods TEXT,note TEXT,signature TEXT)`)
db.exec(`
 PRAGMA busy_timeout=3000;
 CREATE INDEX IF NOT EXISTS orders_day ON orders(day);
 CREATE INDEX IF NOT EXISTS orders_phone ON orders(phone,created DESC);\n CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY CHECK(id=1),town TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY,code TEXT NOT NULL,name TEXT NOT NULL,unit TEXT NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS sku ON products(code COLLATE NOCASE) WHERE code<>'';
 CREATE UNIQUE INDEX IF NOT EXISTS product_name ON products(name,unit) WHERE code='';
 CREATE TABLE IF NOT EXISTS order_info(orderId TEXT PRIMARY KEY REFERENCES orders(id),region TEXT,items TEXT);
`)
function atomic(fn){
 db.exec('BEGIN IMMEDIATE')
 try{const result=fn();db.exec('COMMIT');return result}
 catch(e){db.exec('ROLLBACK');throw e}
}
// A catalog entry can be sold in more than one specification.
if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='product_models'").get()){
 atomic(()=>{
  db.exec('CREATE TABLE product_models(productId INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,spec TEXT NOT NULL,PRIMARY KEY(productId,spec))')
  db.exec(`INSERT OR IGNORE INTO product_models(productId,spec)
   SELECT p.id,trim(j.value ->> '$.spec')
   FROM order_info i, json_each(CASE WHEN json_valid(i.items) THEN i.items ELSE '[]' END) j
   JOIN products p ON p.id=(j.value ->> '$.id') AND p.name=(j.value ->> '$.name')
   WHERE length(trim(j.value ->> '$.spec')) BETWEEN 1 AND 80`)
 })
}
const rememberModel=db.prepare('INSERT OR IGNORE INTO product_models(productId,spec) VALUES(?,?)')
function listOrder({items,...order}){
 const lines=JSON.parse(items||'[]')
 const summary=lines.map(p=>[p.name,p.spec,String(p.qty)+(p.unit||'')].filter(Boolean).join('·'))
 const extra=(order.goods||'').split('\n').slice(lines.length).filter(Boolean)
 return {...order,listGoods:[...summary,...extra].join('、')}
}
function productLabel(p){return (p.code?'['+p.code+'] ':'')+p.name}
const {createCipheriv,createDecipheriv}=require('node:crypto')
db.exec('CREATE TABLE IF NOT EXISTS identity_docs(orderId TEXT PRIMARY KEY REFERENCES orders(id),sealed BLOB NOT NULL)')
db.exec('CREATE TABLE IF NOT EXISTS drafts(id TEXT PRIMARY KEY,version INTEGER NOT NULL,updated TEXT NOT NULL,sealed BLOB NOT NULL)')
const keyPath=path.join(dir,'identity.key')
function identityKey(){
 if(!fs.existsSync(keyPath)){
  check(!db.prepare('SELECT 1 FROM identity_docs UNION ALL SELECT 1 FROM drafts UNION ALL SELECT 1 FROM customer_docs LIMIT 1').get(),'身份证密钥缺失，请恢复备份')
  fs.writeFileSync(keyPath,randomBytes(32),{flag:'wx',mode:0o600})
 }
 return fs.readFileSync(keyPath)
}
function seal(number,id){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',identityKey(),iv)
 cipher.setAAD(Buffer.from(id))
 return Buffer.concat([iv,cipher.update(number,'utf8'),cipher.final(),cipher.getAuthTag()])
}
function readNumber(id){
 const row=db.prepare('SELECT sealed FROM identity_docs WHERE orderId=?').get(id)
 if(!row)return ''
 return unseal(row.sealed,id)
}
function unseal(data,id){
 const buf=Buffer.from(data)
 const decipher=createDecipheriv('aes-256-gcm',identityKey(),buf.subarray(0,12))
 decipher.setAAD(Buffer.from(id))
 decipher.setAuthTag(buf.subarray(-16))
 return Buffer.concat([decipher.update(buf.subarray(12,-16)),decipher.final()]).toString()
}
function masked(n){return n?n.slice(0,3)+'***********'+n.slice(-4):''}
const {validNumber}=require('./identity.cjs')
db.exec('CREATE TABLE IF NOT EXISTS preferences(id INTEGER PRIMARY KEY CHECK(id=1),config TEXT NOT NULL)')
db.exec('CREATE TABLE IF NOT EXISTS print_fields(orderId TEXT PRIMARY KEY REFERENCES orders(id), company TEXT NOT NULL, driver TEXT NOT NULL, notice TEXT NOT NULL)')
function printDefaults(){
 const pref=preferences()
 return {company:pref.company||db.prepare('SELECT shop FROM merchant').get()?.shop||'',driver:pref.driver||'',notice:pref.notice??'收货后请及时核实，验收无误后，签字确认。如有问题，请在24小时内与我们联系，逾期视为验收合格。'}
}
function printFields(b){
 const d=printDefaults()
 return {company:field(b.company||d.company,60),driver:field(b.driver??d.driver,40,0),notice:field(b.notice??d.notice,300,0)}
}
function preferences(){
 const old=db.prepare('SELECT town FROM settings WHERE id=1').get()
 const saved=db.prepare('SELECT config FROM preferences WHERE id=1').get()
 return saved?JSON.parse(saved.config):{region:{province:'浙江省',city:'杭州市',area:'萧山区',town:old?.town||''},days:0,qty:1,unit:'',note:'',items:[],historyGoods:true,historyNote:true}
}
function integer(n,min,max){
 check(Number.isInteger(n)&&n>=min&&n<=max,'请检查默认日期和商品数量')
 return n
}
const firstDirectory=!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='customers'").get()
atomic(()=>{
 db.exec("CREATE TABLE IF NOT EXISTS customers(id INTEGER PRIMARY KEY,name TEXT NOT NULL,phone TEXT NOT NULL,address TEXT NOT NULL,memo TEXT NOT NULL DEFAULT '',updated TEXT NOT NULL,UNIQUE(phone,name))")
 if(firstDirectory)db.exec("INSERT OR IGNORE INTO customers(name,phone,address,updated) SELECT name,phone,address,created FROM orders ORDER BY created DESC")
})
db.exec('CREATE TABLE IF NOT EXISTS customer_docs(customerId INTEGER PRIMARY KEY REFERENCES customers(id),sealed BLOB NOT NULL,version TEXT NOT NULL)')
function saveCustomerNumber(id,number,replace=true){
 const sql=replace?'INSERT OR REPLACE':'INSERT OR IGNORE'
 db.prepare(sql+' INTO customer_docs VALUES(?,?,?)').run(id,seal(number,'customer:'+id),randomBytes(8).toString('hex'))
}
function customerNumber(id){
 const doc=db.prepare('SELECT sealed FROM customer_docs WHERE customerId=?').get(id)
 return doc?unseal(doc.sealed,'customer:'+id):''
}
// Backfill once, ignoring ambiguous name/phone matches and unrelated records.
if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='customer_docs_initialized'").get()){
 atomic(()=>{
  const candidates=new Map()
  for(const row of db.prepare('SELECT c.id customerId,o.id orderId,d.sealed FROM customers c JOIN orders o ON c.phone=o.phone AND c.name=o.name JOIN identity_docs d ON d.orderId=o.id').iterate()){
   const number=unseal(row.sealed,row.orderId)
   const prev=candidates.get(row.customerId)
   candidates.set(row.customerId,validNumber(number)&&(!candidates.has(row.customerId)||prev===number)?number:null)
  }
  for(const [id,number] of candidates)if(number)saveCustomerNumber(id,number,false)
  db.exec('CREATE TABLE customer_docs_initialized(done INTEGER)')
 })
}
function signature(lines,receipt=false){
 const prompt=receipt?'请手写“货已收”三个字':'请在签名框内完整签名'
 check(Array.isArray(lines)&&lines.length<=500,prompt)
 let length=0,count=0
 for(const line of lines){
  check(Array.isArray(line)&&line.length)
  line.forEach((p,i)=>{
   check(Array.isArray(p)&&p.length===2&&p.every(v=>Number.isInteger(v)&&v>=0&&v<=10000))
   if(i) length+=Math.hypot(p[0]-line[i-1][0],p[1]-line[i-1][1])
   count++
  })
 }
 check(count>=3&&length>=500,prompt)
 return lines
}
const photoRoutes=require('./photos.cjs')(db,check,field,integer)
db.exec('CREATE TABLE IF NOT EXISTS order_versions(orderId TEXT NOT NULL,revision INTEGER NOT NULL,saved TEXT NOT NULL,snapshot TEXT NOT NULL,document BLOB,PRIMARY KEY(orderId,revision))')
// Keep UUIDs for references and retries. Public numbers use the first issue date in China.
atomic(()=>{
 if(!db.prepare('PRAGMA table_info(orders)').all().some(c=>c.name==='orderNo')){
  db.exec('ALTER TABLE orders ADD COLUMN orderNo TEXT')
  db.exec(`WITH issued AS (
   SELECT o.id,o.rowid AS position,coalesce(json_extract(v.snapshot,'$.created'),o.created) AS stamp
   FROM orders o LEFT JOIN order_versions v ON v.orderId=o.id AND v.revision=0
  ), dated AS (
   SELECT *,strftime('%Y%m%d',stamp,'+8 hours') AS prefix FROM issued
  ), numbered AS (
   SELECT id,prefix||'-'||printf('%03d',row_number() OVER (PARTITION BY prefix ORDER BY stamp,position)) AS serial
   FROM dated
  )
  UPDATE orders SET orderNo=numbered.serial FROM numbered WHERE orders.id=numbered.id`)
 }
 db.exec('CREATE UNIQUE INDEX IF NOT EXISTS orders_number ON orders(orderNo)')
})
function nextOrderNo(stamp){
 const prefix=new Date(Date.parse(stamp)+8*3600000).toISOString().slice(0,10).replaceAll('-','')+'-'
 const {n}=db.prepare('SELECT coalesce(max(cast(substr(orderNo,10) AS INTEGER)),0)+1 AS n FROM orders WHERE orderNo>=? AND orderNo<?').get(prefix,prefix+':')
 return prefix+String(n).padStart(3,'0')
}
function revision(id){
 return db.prepare('SELECT count(*) AS n FROM order_versions WHERE orderId=?').get(id).n
}
function currentOrder(id){
 const row=db.prepare('SELECT orders.*,region,items FROM orders LEFT JOIN order_info ON orders.id=orderId WHERE id=?').get(id)
 check(row,'未找到送货单',404)
 const print=db.prepare('SELECT company,driver,notice FROM print_fields WHERE orderId=?').get(id)||printDefaults()
 const saved=JSON.parse(row.signature)
 // Legacy orders stored just the customer's name strokes.
 const lines=Array.isArray(saved)?saved:saved.lines
 return {...row,...print,revision:revision(id),masked:masked(readNumber(row.id)),lines,receiptLines:saved.receiptLines||[],signature:undefined}
}

 async function handle(req,res,url,send,b){
  const route=url.pathname,post=req.method==='POST'
  if(route.startsWith('/api/photo'))return await photoRoutes(req,res,url,send,b)
  if(route==='/api/drafts'){
   if(post){
    check(b.order&&typeof b.order==='object')
    const id=b.draft?field(b.draft.id,36):require('node:crypto').randomUUID()
    const payload=seal(JSON.stringify({order:b.order,editing:b.editing||null}),'draft:'+id)
    const now=new Date().toISOString()
    if(b.draft){
     check(Number.isInteger(b.draft.version))
     check(db.prepare('UPDATE drafts SET sealed=?,updated=?,version=version+1 WHERE id=? AND version=?').run(payload,now,id,b.draft.version).changes,'草稿已更新或已提交，请重新打开',409)
    }else db.prepare('INSERT INTO drafts VALUES(?,1,?,?)').run(id,now,payload)
    return send({id,version:(b.draft?.version||0)+1})
   }
   const id=url.searchParams.get('id')
   if(id){
    const r=db.prepare('SELECT * FROM drafts WHERE id=?').get(id)
    check(r,'草稿已提交或不存在',404)
    const data=JSON.parse(unseal(r.sealed,'draft:'+id))
    if(data.editing?.id)data.editing.orderNo=db.prepare('SELECT orderNo FROM orders WHERE id=?').get(data.editing.id)?.orderNo
    return send({...data,version:r.version})
   }
   const list=[]
   for(const r of db.prepare('SELECT * FROM drafts ORDER BY updated DESC').iterate()){
    const {order,editing}=JSON.parse(unseal(r.sealed,'draft:'+r.id))
    list.push({id:r.id,updated:r.updated,name:order.name,phone:order.phone,edit:!!editing})
   }
   return send(list)
  }
  if(route==='/api/customer-number'&&post){
   check(Number.isInteger(b.id))
   return send({number:customerNumber(b.id)})
  }
  if(route==='/api/customers'){
   if(!post){
    const list=db.prepare('SELECT c.*,d.sealed FROM customers c LEFT JOIN customer_docs d ON d.customerId=c.id ORDER BY c.updated DESC,c.id DESC').all()
    return send(list.map(({sealed,...c})=>({...c,masked:sealed?masked(unseal(sealed,'customer:'+c.id)):''})))
   }
   check(Array.isArray(b.rows)&&b.rows.length>0&&b.rows.length<=1000,'每次最多导入 1000 位客户')
   const write=db.prepare("INSERT INTO customers(name,phone,address,memo,updated) VALUES(?,?,?,?,?) ON CONFLICT(phone,name) DO "+(b.replace===true?"UPDATE SET address=excluded.address,memo=excluded.memo,updated=excluded.updated":"NOTHING"))
   const saved=atomic(()=>{
    let count=0
    for(const r of b.rows){
     check(r&&typeof r==='object')
     const name=field(r.name,50),phone=field(r.phone,11),address=field(r.address,250),memo=field(r.memo,300,0)
     check(/^1[0-9]{10}$/.test(phone),'手机号格式不正确')
     const number=field(r.number||'',18,0).toUpperCase()
     check(!number||validNumber(number),'请检查身份证号码')
     const before=count
     const values=[name,phone,address,memo,new Date().toISOString()]
     if(b.editId!==undefined){
      check(b.rows.length===1&&Number.isInteger(b.editId))
      check(!db.prepare('SELECT 1 FROM customers WHERE phone=? AND name=? AND id<>?').get(phone,name,b.editId),'同名同号客户已存在')
      count+=db.prepare('UPDATE customers SET name=?,phone=?,address=?,memo=?,updated=? WHERE id=?').run(...values,b.editId).changes
     }else count+=write.run(...values).changes
     if(count>before&&number){
      const customer=db.prepare('SELECT id FROM customers WHERE phone=? AND name=?').get(phone,name)
      saveCustomerNumber(customer.id,number)
     }
    }
    return count
   })
   return send({saved,skipped:b.rows.length-saved})
  }
  if(route==='/api/history'&&!post){
   const phone=url.searchParams.get('phone')
   check(/^1[0-9]{10}$/.test(phone))
   const history=db.prepare('SELECT id,orderNo,created,name,address,day,goods,note,region,items FROM orders LEFT JOIN order_info ON orders.id=orderId WHERE phone=? ORDER BY created DESC LIMIT 30').all(phone)
   const specific=url.searchParams.get('id')
   if(specific&&!history.some(h=>h.id===specific)){
    const older=db.prepare('SELECT id,orderNo,created,name,address,day,goods,note,region,items FROM orders LEFT JOIN order_info ON orders.id=orderId WHERE phone=? AND id=?').get(phone,specific)
    if(older)history.push(older)
   }
   const orders=history.map(o=>({...o,masked:masked(readNumber(o.id))}))
   const profiles=db.prepare('SELECT c.id,c.name,c.address,c.updated,d.version FROM customers c LEFT JOIN customer_docs d ON d.customerId=c.id WHERE c.phone=? ORDER BY updated DESC').all(phone)
   const contacts=profiles.map(p=>{
    const old=orders.find(o=>o.name===p.name)
    return {...old,masked:masked(customerNumber(p.id)),docVersion:p.version,id:'profile-'+p.id,sourceId:old?.id,profile:true,name:p.name,address:p.address,region:old?.address===p.address?old.region:null,goods:old?.goods||'',note:old?.note||'',created:p.updated}
   })
   return send([...contacts,...orders].sort((a,b)=>b.created.localeCompare(a.created)))
  }
  if(route==='/api/settings'){
   if(post){
    const r=b.region
    check(r&&Array.isArray(b.items)&&b.items.length<=100)
    const region={province:field(r.province,60),city:field(r.city,60),area:field(r.area,60),town:field(r.town||'',60,0)}
    const seen=new Set()
    const items=b.items.map(i=>{
     check(i&&Number.isInteger(i.id)&&!seen.has(i.id)&&db.prepare('SELECT id FROM products WHERE id=?').get(i.id),'请检查默认商品')
     seen.add(i.id)
     return {id:i.id,qty:integer(i.qty,1,999999)}
    })
    const value={...printFields(b),region,days:integer(b.days,0,365),qty:integer(b.qty,1,999999),unit:field(b.unit,12,0),note:field(b.note,300,0),items,historyGoods:!!b.historyGoods,historyNote:!!b.historyNote}
    db.prepare('INSERT OR REPLACE INTO preferences(id,config) VALUES(1,?)').run(JSON.stringify(value))
   }
   return send({...preferences(),...printDefaults(),mobileOrigin})
  }
  if(route==='/api/products'){
   if(!post){
    const products=db.prepare('SELECT * FROM products ORDER BY id DESC').all()
    const byId=new Map(products.map(p=>[p.id,p]))
    for(const p of products)p.models=[]
    for(const row of db.prepare('SELECT productId,spec FROM product_models ORDER BY rowid DESC').iterate()){
     byId.get(row.productId)?.models.push(row.spec)
    }
    return send(products)
   }
   check(Array.isArray(b.rows)&&b.rows.length>0&&b.rows.length<=3000,'每次请导入 1 至 3000 行商品')
   const upsert=db.prepare('INSERT INTO products(code,name,unit) VALUES(?,?,?) ON CONFLICT DO UPDATE SET name=excluded.name,unit=excluded.unit RETURNING id')
   atomic(()=>{
    for(const r of b.rows){
     check(r&&typeof r==='object')
     const spec=field(r.spec||'',80,0)
     const {id}=upsert.get(field(r.code,50,0),field(r.name,100),field(r.unit,12,0))
     if(spec)rememberModel.run(id,spec)
    }
   })
   return send({count:b.rows.length})
  }
  if((route==='/api/orders'||route==='/api/edit')&&post){
   const editing=route==='/api/edit'
   const name=field(b.name,50),phone=field(b.phone,11),address=field(b.address,250)
   check(/^1\d{10}$/.test(phone),'请填写 11 位手机号')
   const day=field(b.day,10)
   check(/^\d{4}-\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().startsWith(day),'日期无效')
   check(b.confirmed===true,'请核对送货信息')
   const id=field(b.id,36)
   check(/^[a-f0-9-]{36}$/.test(id))
   let number=field(b.number||'',18,0).toUpperCase()
   if(b.reuse){
    const reuse=field(b.reuse,36)
    if(/^profile-\d+$/.test(reuse)){
     const cid=Number(reuse.slice(8))
     check(db.prepare('SELECT 1 FROM customers c JOIN customer_docs d ON d.customerId=c.id WHERE c.id=? AND c.phone=? AND c.name=? AND d.version=?').get(cid,phone,name,b.docVersion||''),'客户证件已变化，请重新查询或填写')
     number=customerNumber(cid)
    }else{
     check(db.prepare('SELECT 1 FROM orders WHERE id=? AND phone=? AND name=?').get(reuse,phone,name),'收货资料已变化，请重新输入证件号码')
     number=readNumber(reuse)
    }
   }
   check(number&&validNumber(number),'请检查身份证号码')
   check((b.masked||'')===masked(number),'请核对身份证号码')
   const region=b.region||null
   check(region&&region.province&&region.city&&region.area,'请选择送货地区')
   if(region){
    const parts=['province','city','area','town','street'].map(k=>field(region[k],250,0))
    check(parts[4]&&address===parts.filter((v,i)=>i>=3||(!i||v!==parts[i-1])&&!['市辖区','县','省直辖县级行政区划','自治区直辖县级行政区划'].includes(v)).join(''),'请检查送货地址')
   }
   const items=b.items||[]
   check(Array.isArray(items)&&items.length<=100,'每单最多 100 种商品')
   const ids=new Set()
   const find=db.prepare('SELECT * FROM products WHERE id=?')
   const print=printFields(b)
   const lines=items.map(p=>{
    check(p&&typeof p==='object')
    p.spec=field(p.spec||'',80,0)
    p.memo=field(p.memo||'',80,0)
    const suffix=(p.spec?' · '+p.spec:'')+(p.memo?' · '+p.memo:'')
    check(p&&Number.isInteger(p.qty)&&p.qty>=1&&p.qty<=999999,'请检查商品和数量')
    if(p.id==null){
     p.name=field(p.name,100)
     p.unit=field(p.unit,12,0)
     check(p.code==='','请检查商品编号')
     return productLabel(p)+' × '+p.qty+p.unit+suffix
    }
    const lineKey=JSON.stringify([p.id,p.spec,p.memo])
    check(Number.isInteger(p.id)&&!ids.has(lineKey),'请合并重复商品')
    ids.add(lineKey)
    const current=find.get(p.id)
    check(current&&current.name===p.name&&current.code===p.code&&current.unit===p.unit,'商品已变更，请重新选择后签字')
    return productLabel(current)+' × '+p.qty+current.unit+suffix
   })
   const goods=field(b.goods,40000,0)

   check(lines.join('\n')===goods,'请核对商品')
   const values=[name,phone,address,day,goods,field(b.note,300,0),editing?'[]':JSON.stringify({lines:signature(b.lines),receiptLines:signature(b.receiptLines,true)})]
   atomic(()=>{
    let inserted
    const stamp=new Date().toISOString()
    if(editing){
     const old=currentOrder(id)
     check(b.revision===old.revision,'这张送货单已被修改，请重新打开后编辑',409)
     const doc=db.prepare('SELECT sealed FROM identity_docs WHERE orderId=?').get(id)
     db.prepare('INSERT INTO order_versions VALUES(?,?,?,?,?)').run(id,old.revision,stamp,JSON.stringify(old),doc?.sealed||null)
     inserted=db.prepare('UPDATE orders SET created=?,name=?,phone=?,address=?,day=?,goods=?,note=?,signature=? WHERE id=?').run(stamp,...values,id)
    }else{
     inserted=db.prepare('INSERT INTO orders(id,created,name,phone,address,day,goods,note,signature,orderNo) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING').run(id,stamp,...values,nextOrderNo(stamp))
    }
    if(inserted.changes&&b.draft){
     check(db.prepare('DELETE FROM drafts WHERE id=? AND version=?').run(field(b.draft.id,36),b.draft.version).changes,'草稿已更新或提交，请从草稿箱重新打开',409)
    }
    if(inserted.changes){
     db.prepare('INSERT INTO customers(name,phone,address,updated) VALUES(?,?,?,?) ON CONFLICT(phone,name) DO UPDATE SET address=excluded.address,updated=excluded.updated').run(name,phone,address,stamp)
     const customer=db.prepare('SELECT id FROM customers WHERE phone=? AND name=?').get(phone,name)
     saveCustomerNumber(customer.id,number,false)
     const insertProduct=db.prepare("INSERT OR IGNORE INTO products(code,name,unit) VALUES('',?,?)")
     const lookupProduct=db.prepare("SELECT id FROM products WHERE code='' AND name=? AND unit=?")
     for(const p of items){
      if(p.id==null){
       insertProduct.run(p.name,p.unit)
       p.id=lookupProduct.get(p.name,p.unit).id
      }
      if(p.spec)rememberModel.run(p.id,p.spec)
     }
    }
    if(inserted.changes)db.prepare('INSERT OR REPLACE INTO print_fields VALUES(?,?,?,?)').run(id,print.company,print.driver,print.notice)
    if(inserted.changes&&number)db.prepare('INSERT OR REPLACE INTO identity_docs VALUES(?,?)').run(id,seal(number,id))
    if(inserted.changes)db.prepare('INSERT OR REPLACE INTO order_info VALUES(?,?,?)').run(id,JSON.stringify(region),JSON.stringify(items))
   })
   return send({id,orderNo:db.prepare('SELECT orderNo FROM orders WHERE id=?').get(id).orderNo})
  }
  if(route==='/api/overview'&&!post){
   const day=new Date(Date.now()+8*3600000).toISOString().slice(0,10)
   const stats=db.prepare(`SELECT count(*) total,count(CASE WHEN day=? THEN 1 END) due,
    count(CASE WHEN date(coalesce(json_extract(v.snapshot,'$.created'),o.created),'+8 hours')=? THEN 1 END) today
    FROM orders o LEFT JOIN order_versions v ON v.orderId=o.id AND v.revision=0`).get(day,day)
   stats.day=day
   stats.next=new Date(Date.parse(day)+86400000).toISOString().slice(0,10)
   stats.tomorrow=db.prepare('SELECT count(*) n FROM orders WHERE day=?').get(stats.next).n
   const recent=db.prepare('SELECT id,orderNo,name,phone,address,day,goods,(SELECT items FROM order_info WHERE orderId=orders.id) items,(SELECT count(*) FROM photos WHERE orderId=orders.id) AS photos FROM orders ORDER BY created DESC LIMIT 6').all().map(listOrder)
   stats.drafts=db.prepare('SELECT count(*) AS n FROM drafts').get().n
   return send({stats,recent})
  }
  if(route==='/api/order-report'&&post){
   const q=field(b.q||'',250,0)
   const start=b.start||'0001-01-01',end=b.end||'9999-12-31'
   check([start,end].every(d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d))&&start<=end,'请检查送货日期范围')
   const where=' FROM orders o WHERE o.day BETWEEN ? AND ? AND (instr(o.name,?) OR instr(o.phone,?) OR instr(o.address,?) OR instr(o.orderNo,?) OR instr(upper(substr(o.id,1,8)),upper(?)))'
   const args=[start,end,q,q,q,q,q]
   const grouped=b.grouped===true&&b.export!==true
   const sort=grouped?" ORDER BY (o.day<date('now','+8 hours')), CASE WHEN o.day>=date('now','+8 hours') THEN o.day END ASC,o.day DESC,o.created DESC,o.id":' ORDER BY o.created DESC,o.id'
   const columns='SELECT o.id,o.orderNo,o.name,o.phone,o.address,o.day,(SELECT count(*) FROM photos WHERE orderId=o.id) AS photos,o.goods'
   if(b.export===true){
    let filter=''
    if(b.ids!==undefined){
     check(Array.isArray(b.ids)&&b.ids.length&&b.ids.every(id=>typeof id==='string'&&id.length===36))
     filter=' AND o.id IN (SELECT value FROM json_each(?))'
     args.push(JSON.stringify(b.ids))
    }
    const defaults=printDefaults()
    const extra=',o.note,(SELECT items FROM order_info WHERE orderId=o.id) items,(SELECT company FROM print_fields WHERE orderId=o.id) company,(SELECT driver FROM print_fields WHERE orderId=o.id) driver'
    const orders=db.prepare(columns+extra+where+filter+sort).all(...args)
    for(const o of orders){o.company??=defaults.company;o.driver??=defaults.driver}
    return send(orders)
   }
   const total=db.prepare('SELECT count(*) total'+where).get(...args).total
   const page=Math.min(integer(b.page||1,1,10000000),Math.max(1,Math.ceil(total/30)))
   return send({page,total,rows:db.prepare(columns+', (SELECT items FROM order_info WHERE orderId=o.id) items'+(grouped?',count(*) OVER (PARTITION BY o.day) dayCount':'')+where+sort+' LIMIT 30 OFFSET ?').all(...args,(page-1)*30).map(listOrder)})
  }
  if(route==='/api/orders'){
   const q=(url.searchParams.get('q')||'').trim()
   const due=url.searchParams.get('today')==='1'?new Date(Date.now()+28800000).toISOString().slice(0,10):null
   return send(db.prepare('SELECT id,orderNo,created,name,phone,address,day,region,(SELECT count(*) FROM photos WHERE orderId=orders.id) AS photos,(SELECT count(*) FROM order_versions v WHERE v.orderId=orders.id) AS revision FROM orders LEFT JOIN order_info ON orders.id=orderId WHERE (? IS NULL OR day=?) AND (instr(name,?) OR instr(phone,?) OR instr(address,?) OR instr(orderNo,?) OR instr(upper(substr(id,1,8)),upper(?))) ORDER BY created DESC LIMIT 100').all(due,due,q,q,q,q,q))
  }
  if(route==='/api/detail'){
   const id=url.searchParams.get('id')
   const latest=currentOrder(id)
   const versions=db.prepare('SELECT revision,saved FROM order_versions WHERE orderId=? ORDER BY revision DESC').all(id)
   const wanted=url.searchParams.get('revision')
   if(wanted!==null&&Number(wanted)!==latest.revision){
    const row=db.prepare('SELECT snapshot FROM order_versions WHERE orderId=? AND revision=?').get(id,Number(wanted))
    check(row,'未找到历史版本',404)
    return send({...JSON.parse(row.snapshot),orderNo:latest.orderNo,historical:true,versions})
   }
   return send({...latest,versions})
  }
  send({},404)

 }
 return {db,handle,merchant:db.prepare('SELECT * FROM merchant').get()}
}
const {createHash}=require('node:crypto')
const digest=value=>createHash('sha256').update(value).digest()
const inviteHash=Buffer.from('f5ef41c1f9fb57945ba7780b6fdea95e30bd6ec9bb35065eb941b2e4a2c4c9ab','hex')
const original=openCompany(dir)
const companies=new Map()
if(original.merchant)companies.set(original.merchant.user,original)
function findCompany(user,create){
 if(companies.has(user))return companies.get(user)
 const folder=path.join(dir,'companies',digest(user).toString('hex'))
 if(!create&&!fs.existsSync(path.join(folder,'store.sqlite')))return null
 const company=openCompany(folder)
 if(company.merchant)companies.set(user,company)
 return company
}
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
 res.setHeader('X-Content-Type-Options','nosniff')
 function send(data,status=200){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
  res.end(JSON.stringify(data))
 }
 try{
  check(req.headers.host===host,'地址无效',403)
  const url=new URL(req.url,'http://'+host), route=url.pathname
  check(route.startsWith('/api/'),'接口不存在',404)
  const post=req.method==='POST'
  check(post||req.method==='GET','请求无效',405)
  let b={}
  if(post){
   check((req.headers.origin===adminOrigin||(!process.env.MOBILE_ORIGIN&&req.headers.origin==='http://127.0.0.1:3622')||(mobileOrigin&&req.headers.origin===mobileOrigin))&&(route==='/api/photos'||req.headers['content-type']==='application/json'),'请求无效',403)
   if(route!=='/api/photos'){
   let body=''
   req.setEncoding('utf8')
   for await(const part of req){body+=part;check(body.length<(route==='/api/customers'?1500000:600000),'提交内容过大，请减少数据量')}
   try{b=JSON.parse(body)}catch{check(false)}
   check(b&&typeof b==='object')
   }
  }
  const now=Date.now()
  for(const [key,session] of sessions)if(session.expiry<=now)sessions.delete(key)
  const sid=(req.headers.cookie||'').match(/(?:^|; *)deliveryVue=([a-f0-9]+)/)?.[1]
  const session=sessions.get(sid)
  const secure=req.headers.origin?.startsWith('https://')?'; Secure':''
  if(route==='/api/state')return send({shop:session?.company.merchant.shop||null,context:session?.context})
  if(post&&(route==='/api/login'||route==='/api/register')){
   const user=field(b.user,40),pass=field(b.pass,128,8)
   failures=failures.filter(t=>now-t<60000)
   check(failures.length<8,'尝试次数过多，请一分钟后再试',429)
   const registering=route==='/api/register'
   if(registering&&!timingSafeEqual(digest(field(b.invite||'',80,0)),inviteHash)){
    failures.push(now)
    check(false,'邀请码不正确')
   }
   const shop=registering?field(b.shop,60):''
   const company=findCompany(user,registering)
   if(registering){
    check(!company.merchant,'该登录账号已注册')
    const salt=token()
    company.db.prepare('INSERT INTO merchant VALUES(1,?,?,?,?)').run(shop,user,salt,scryptSync(pass,salt,64))
    company.merchant=company.db.prepare('SELECT * FROM merchant').get()
    companies.set(user,company)
   }else{
    const account=company?.merchant
    const hash=scryptSync(pass,account?.salt||token(),64)
    if(!account||account.user!==user||!timingSafeEqual(hash,account.hash)){
     failures.push(now);check(false,'账号或密码错误')
    }
   }
   sessions.delete(sid)
   const key=token()
   sessions.set(key,{company,expiry:now+12*3600000,context:token()})
   res.setHeader('Set-Cookie','deliveryVue='+key+'; HttpOnly; SameSite=Strict; Path=/'+secure)
   return send({})
  }
  check(session,'请重新登录',401)
  if(req.headers['x-company-context'])check(req.headers['x-company-context']===session.context,'登录账号已变化，请刷新页面',401)
  if(post&&route==='/api/logout'){
   sessions.delete(sid)
   res.setHeader('Set-Cookie','deliveryVue=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'+secure)
   return send({})
  }
  return await session.company.handle(req,res,url,send,b)
 }catch(e){
  if(!e.status)console.error(e.code||'Server error')
  send({error:e.status?e.message:'保存或读取失败，请检查数据库和磁盘空间'},e.status||500)
 }
})
server.listen(port,'127.0.0.1',()=>console.log('API http://'+host+'/api/state'))
