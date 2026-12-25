export const templates={clock:'经典时间',geo:'青绿定位卡',card:'送货信息卡',simple:'极简白字',ticket:'橙色工单',seal:'竖线记录'}
export const positions={tl:'左上',tc:'顶部居中',tr:'右上',ml:'左侧居中',center:'居中',mr:'右侧居中',bl:'左下',bc:'底部居中',br:'右下',free:'自由拖动'}
export function drag(e,cfg){
 const c=e.currentTarget,box=c.stampBox
 if(!box)return
 const r=c.getBoundingClientRect(),s=Math.min(r.width/c.width,r.height/c.height)
 const px=(e.clientX-r.left-(r.width-c.width*s)/2)/s,py=(e.clientY-r.top-(r.height-c.height*s)/2)/s
 if(px<box.x||px>box.x+box.w||py<box.y||py>box.y+box.h)return
 c.setPointerCapture(e.pointerId)
 c.onpointermove=v=>{
  if(v.pointerId!==e.pointerId)return
  const pct=(n,max)=>Math.round(Math.min(100,Math.max(0,n/max*100)))
  cfg.x=pct(box.x+(v.clientX-e.clientX)/s-box.edge,c.width-box.w-2*box.edge)
  cfg.y=pct(box.y+(v.clientY-e.clientY)/s-box.edge,c.height-box.h-2*box.edge)
  cfg.position='free'
 }
 c.onlostpointercapture=()=>{c.onpointermove=null}
}
export function paint(canvas,source,cfg,shop,code,when,place){
 const w=canvas.width=source.width,h=canvas.height=source.height
 const c=canvas.getContext('2d')
 c.fillStyle='#fff';c.fillRect(0,0,w,h);c.drawImage(source,0,0)
 const geo=cfg.style==='geo',ticket=cfg.style==='ticket',card=cfg.style==='card'||ticket||geo,simple=cfg.style==='simple',seal=cfg.style==='seal',accent=seal?'#51e6b3':'#ffcd38'
 const parts=when.match(/(\d{4}-\d\d-\d\d) (\d\d:\d\d)(:\d\d)/)
 const date=parts?.[1]||'',clock=parts?.[2]||'',seconds=parts?.[3]||''
 const weekday=date?'星期'+'日一二三四五六'[new Date(date).getUTCDay()]:''
 const album=when.startsWith('选图'),legacy=when.startsWith('保存时间')
 const family='Arial,"Microsoft YaHei","PingFang SC",sans-serif'
 const font=(n,weight=600)=>{c.font=weight+' '+n+'px '+family}
 const entries=[]
 if(!card&&cfg.text)entries.push(['',cfg.text])
 if((card||simple||seal)&&cfg.time)entries.push([legacy?'保存时间':album?'选图时间':'记录时间',date+' '+clock+seconds])
 if(cfg.location!=='none'){
  const lines=(place||'未获取定位').replace(/^设备定位约在 |^定位约在 /,'').split('\n')
  for(const line of lines)entries.push([line.startsWith('纬度')?'经纬度':line.startsWith('手填地址 ')?'手填地址':'当前位置',line.replace(/^手填地址 /,'')])
 }
 if(cfg.shop)entries.push(['门店名称',shop])
 if(cfg.code)entries.push(['送货单号','#'+code])
 const rows=[]
 font(26)
 function wrap(text,max){
  const result=[];let line=''
  for(const ch of text){
   if(c.measureText(line+ch).width>max){result.push(line);line=''}
   line+=ch
  }
  if(line)result.push(line)
  return result
 }
 for(const [key,value] of entries){
  const pin=key==='当前位置'||key==='经纬度'
  const label=card||pin||!key?'':key+'  '
  wrap(label+value,card?435:554).forEach((v,i)=>rows.push([i?'':key,v,pin&&!i]))
 }
 const header=card?70:simple||seal?12:cfg.time?104:12
 const width=card?640:Math.max(430,...rows.map(([,v])=>c.measureText(v).width+85))
 const height=header+rows.length*41+22
 const scale=Math.min(Math.min(w,h)*cfg.size/2600,w*.93/width,h*.8/height)
 const pos=cfg.position,edge=Math.min(w,h)*.033
 const dx=pos==='free'?(cfg.x??0)/100:pos.endsWith('r')&&pos!=='center'?1:pos.endsWith('l')?0:.5
 const dy=pos==='free'?(cfg.y??100)/100:pos.startsWith('b')?1:pos.startsWith('t')?0:.5
 const x=edge+dx*(w-2*edge-width*scale),y=edge+dy*(h-2*edge-height*scale)
 canvas.stampBox={x,y,w:width*scale,h:height*scale,edge}
 c.save();c.translate(x,y);c.scale(scale,scale);c.textBaseline='middle'
 const alpha=cfg.opacity/100
 function text(v,x,y,size,weight=600,color=cfg.color,max=width){
  font(size,weight);c.fillStyle=color;c.fillText(v,x,y,max)
 }
 if(card){
  c.beginPath()
  if(c.roundRect)c.roundRect(0,0,width,height,16)
  else c.rect(0,0,width,height)
  c.clip()
  c.fillStyle='rgba(7,24,45,'+alpha+')';c.fillRect(0,0,width,height)
  const g=c.createLinearGradient(0,0,width,0)
  g.addColorStop(0,geo?'#00645e':ticket?'#d95b10':'#1267db');g.addColorStop(1,geo?'#07a98c':ticket?'#ff9430':'#359ef8')
  c.fillStyle=g;c.fillRect(0,0,width,66)
  c.fillStyle='#fff';c.fillRect(24,17,6,31)
  text(cfg.text||(geo?'现场定位':ticket?'配送工单':'送货现场记录'),46,35,32,700,'#fff',width-70)
 }else{
  const g=c.createLinearGradient(0,-35,0,height+30)
  g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.38,'rgba(0,0,0,'+alpha*.5+')');g.addColorStop(.83,'rgba(0,0,0,'+alpha*.5+')');g.addColorStop(1,'rgba(0,0,0,0)')
  if(!simple&&!seal){c.fillStyle=g;c.fillRect(-14,-35,width+28,height+65)}
  if(seal){c.fillStyle='rgba(10,29,35,'+alpha+')';c.fillRect(0,0,width,height);c.fillStyle=accent;c.fillRect(0,0,9,height)}
  c.shadowColor='#000a';c.shadowBlur=4*scale;c.shadowOffsetY=2*scale
  if(cfg.time&&!simple&&!seal){
   text(clock,12,52,88,700)
   c.fillStyle=accent;c.fillRect(246,17,6,66)
   text(date.replaceAll('-','.'),270,35,29,700)
   text(weekday+(legacy?' · 保存':album?' · 选图':''),270,73,25,600)
  }
 }
 rows.forEach(([key,v,pin],i)=>{
  const y=header+26+i*41
  if(simple||seal){
   text(v,seal?30:8,y,i===0?30:26,600,cfg.color,width-38)
  }else if(card){
   if(key)text(key,25,y,24,500,geo?'#8cfadc':ticket?'#ffdbac':'#c2e2ff')
   text(v,165,y,26,600,cfg.color,450)
  }else{
   c.fillStyle=accent
   if(pin){
    c.beginPath();c.arc(24,y-4,11,Math.PI*.85,Math.PI*2.15);c.lineTo(24,y+14);c.closePath();c.fill()
    c.beginPath();c.arc(24,y-4,4,0,Math.PI*2);c.fillStyle='#41370c';c.fill()
   }else c.fillRect(16,y-11,5,22)
   text(v,45,y,26,600,cfg.color,width-52)
  }
 })
 c.restore()
}
export function jpeg(canvas,quality){
 return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('无法生成图片，请选择较小的照片')),'image/jpeg',quality))
}