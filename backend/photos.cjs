const {gunzipSync}=require('node:zlib')
const fs=require('node:fs')
const path=require('node:path')
const defaultMark={style:"clock",shop:true,code:true,time:true,detail:true,accuracy:true,location:'area',text:'',position:'bl',size:3,opacity:70,color:'#FFFFFF'}
function kind(f){
 if(f[0]===255&&f[1]===216&&f[2]===255)return 'jpeg'
 if(f.subarray(0,8).toString('hex')==='89504e470d0a1a0a')return 'png'
 if(f.toString('ascii',0,4)==='RIFF'&&f.toString('ascii',8,12)==='WEBP')return 'webp'
 if(f.toString('ascii',4,8)==='ftyp'&&/^(heic|heix|mif1|hevc|hevx)$/.test(f.toString('ascii',8,12)))return 'heic'
 return ''
}
let places
function nearby(area,x,y){
 if(!area)return ''
 places??=JSON.parse(gunzipSync(fs.readFileSync(path.join(__dirname,'places.json.gz'))))
 let town='',village='',dt=5000,dv=1200
 const k=Math.cos(y*Math.PI/180)
 for(const [lon,lat,t,v] of places[area]||[]){
  const d=111320*Math.hypot((lon-x)*k,lat-y)
  if(v&&d<dv){dv=d;village=t+v}
  if(!v&&d<dt){dt=d;town=t}
 }
 return village||town
}
let areas
function inside(r,x,y){
 let c=false
 for(let i=0,j=r.length-1;i<r.length;j=i++){
  const [a,b]=r[i],[d,e]=r[j]
  if((b>y)!==(e>y)&&x<(d-a)*(y-b)/(e-b)+a)c=!c
 }
 return c
}
function district(x,y){
 areas??=JSON.parse(gunzipSync(fs.readFileSync(path.join(__dirname,'areas.json.gz'))))
 for(const [name,l,b,r,t,rings] of areas){
  if(x>=l&&x<=r&&y>=b&&y<=t&&inside(rings[0],x,y)&&!rings.slice(1).some(a=>inside(a,x,y)))return name
 }
 return ''
}
module.exports=function setup(db,check,field,integer){
 db.exec("CREATE TABLE IF NOT EXISTS photo_settings(id INTEGER PRIMARY KEY, config TEXT NOT NULL);CREATE TABLE IF NOT EXISTS photos(id TEXT PRIMARY KEY,orderId TEXT NOT NULL REFERENCES orders(id),saved TEXT NOT NULL,kind TEXT NOT NULL,original BLOB NOT NULL,marked BLOB NOT NULL,thumb BLOB NOT NULL);CREATE INDEX IF NOT EXISTS photo_order ON photos(orderId,saved DESC)")
 db.exec('CREATE TABLE IF NOT EXISTS photo_marks(photoId TEXT PRIMARY KEY REFERENCES photos(id) ON DELETE CASCADE,version INTEGER NOT NULL,meta TEXT NOT NULL)')
 const photoSelect='SELECT p.id,p.saved,p.kind,coalesce(m.version,0) version,m.meta FROM photos p LEFT JOIN photo_marks m ON m.photoId=p.id'
 function transaction(fn){
  db.exec('BEGIN IMMEDIATE')
  try{fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
 }
 function verify(id,token,version){
  const photo=db.prepare(photoSelect+' WHERE p.id=? AND p.orderId=?').get(token,id)
  check(photo,'照片已删除，请刷新',404)
  check(photo.version===version,'照片已修改，请刷新后再操作',409)
 }
 return async function photos(req,res,url,send,b){
  const post=req.method==='POST', route=url.pathname
  if(route==='/api/photo-settings'){
   if(post){
    const cfg={style:['card','clock','simple','ticket','seal','geo'].includes(b.style)?b.style:'clock',x:integer(b.x??0,0,100),y:integer(b.y??100,0,100),shop:!!b.shop,code:!!b.code,time:!!b.time,text:field(b.text,60,0),detail:b.detail!==false,accuracy:b.accuracy!==false,location:b.location,position:b.position,size:integer(b.size,2,5),opacity:integer(b.opacity,0,100),color:field(b.color,7)}
    check(['tl','tc','tr','ml','mr','bl','bc','br','center','free'].includes(cfg.position)&&['none','area','coords','both'].includes(cfg.location)&&/^#[a-f0-9]{6}$/i.test(cfg.color),'请检查水印配置')
    check(cfg.text||cfg.shop||cfg.code||cfg.time||cfg.location!=='none','至少选择一项水印内容')
    db.prepare('INSERT OR REPLACE INTO photo_settings VALUES(1,?)').run(JSON.stringify(cfg))
   }
   const row=db.prepare('SELECT config FROM photo_settings WHERE id=1').get()
   return send(row?{...defaultMark,...JSON.parse(row.config)}:defaultMark)
  }
  if(route==='/api/photo-area'&&post){
   check(Number.isFinite(b.lon)&&Number.isFinite(b.lat)&&Math.abs(b.lon)<=180&&Math.abs(b.lat)<=90)
   const area=district(b.lon,b.lat)
   return send({area,nearby:b.detail?nearby(area,b.lon,b.lat):''})
  }
  const id=url.searchParams.get('id')
  if(route==='/api/photo-delete'&&post){
   const token=field(b.token,36)
   transaction(()=>{
    verify(id,token,b.version)
    db.prepare('DELETE FROM photo_marks WHERE photoId=?').run(token)
    db.prepare('DELETE FROM photos WHERE id=? AND orderId=?').run(token,id)
   })
   return send({deleted:true})
  }
  if(route==='/api/photo'&&!post){
   const part=url.searchParams.get('part')
   check(['original','marked','thumb'].includes(part))
   const row=db.prepare('SELECT kind,'+part+' AS bytes FROM photos WHERE id=?').get(id)
   check(row,'照片不存在',404)
   const type=part==='original'?row.kind:'jpeg'
   res.setHeader('Content-Type','image/'+type)
   res.setHeader('Cross-Origin-Resource-Policy','same-origin')
   res.setHeader('Content-Disposition',(url.searchParams.has('download')?'attachment':'inline')+'; filename="'+id+'-'+part+'.'+type+'"')
   return res.end(row.bytes)
  }
  check(route==='/api/photos'&&db.prepare('SELECT 1 FROM orders WHERE id=?').get(id),'送货单不存在',404)
  if(!post)return send(db.prepare(photoSelect+' WHERE p.orderId=? ORDER BY p.saved DESC').all(id))
  const limit=32*1024*1024
  const data=[],mime=req.headers['content-type']||''
  check(mime.startsWith('multipart/form-data;')&&Number(req.headers['content-length'])<=limit,'上传文件过大或格式不正确')
  let length=0
  for await(const part of req){
   length+=part.length
   check(length<=limit,'上传文件过大')
   data.push(part)
  }
  let form
  try{form=await new Response(Buffer.concat(data),{headers:{'content-type':mime}}).formData()}catch{check(false,'无法读取上传的照片')}
  const token=field(form.get('token'),36)
  check(/^[a-f0-9-]{36}$/.test(token))
  async function file(key,mb){
   const f=form.get(key)
   check(f&&f.size>0&&f.size<=mb*1024*1024,'照片大小超限')
   return Buffer.from(await f.arrayBuffer())
  }
  const edit=form.get('edit')==='1'
  const marked=await file('marked',10),thumb=await file('thumb',1)
  check(kind(marked)==='jpeg'&&kind(thumb)==='jpeg','请检查水印图格式')
  const original=edit?null:await file('original',20)
  const format=edit?null:kind(original)
  check(edit||format,'请选择 JPG、PNG、WebP 或设备支持的 HEIC 照片')
  const meta=form.get('meta')
  if(meta!==null){
   check(typeof meta==='string'&&meta.length<4096,'水印信息过长')
   let value
   try{value=JSON.parse(meta)}catch{check(false)}
   check(value?.cfg&&typeof value.cfg==='object'&&['when','place','address'].every(k=>typeof value[k]==='string'),'水印信息无效')
  }
  transaction(()=>{
   if(edit){
    verify(id,token,Number(form.get('version')))
    check(meta,'请提供水印信息')
    db.prepare('UPDATE photos SET marked=?,thumb=? WHERE id=? AND orderId=?').run(marked,thumb,token,id)
   }else{
    const result=db.prepare('INSERT OR IGNORE INTO photos VALUES(?,?,?,?,?,?,?)').run(token,id,new Date().toISOString(),format,original,marked,thumb)
    if(!result.changes)return
   }
   if(meta)db.prepare('INSERT INTO photo_marks VALUES(?,1,?) ON CONFLICT(photoId) DO UPDATE SET version=version+1,meta=excluded.meta').run(token,meta)
  })
  const row=db.prepare(photoSelect+' WHERE p.id=? AND p.orderId=?').get(token,id)
  check(row,'照片编号冲突，请重试')
  send(row)
 }
}