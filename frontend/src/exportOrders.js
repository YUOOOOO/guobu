import ExcelJS from 'exceljs'
function dateNumber(day){return Math.floor(Date.parse(day)/86400000)+25569}
export async function downloadOrders(rows,range){
 const book=new ExcelJS.Workbook()
 function sheet(name,columns){
  const s=book.addWorksheet(name,{views:[{state:'frozen',ySplit:1,xSplit:1}],pageSetup:{orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0}})
  s.columns=columns.map(([header,width])=>({header,width}))
  const first=s.getRow(1)
  first.height=28
  first.eachCell(c=>{
   c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF2552AE'}}
   c.font={name:'微软雅黑',bold:true,color:{argb:'FFFFFFFF'}}
   c.alignment={vertical:'middle',horizontal:'center'}
  })
  return s
 }
 const summary=sheet('送货单',[['单号',15],['送货日期',16],['收货人',16],['手机号',17],['送货地址',43],['商品及数量',44],['送货员',16],['备注',32],['公司名称',32],['照片数',11]])
 const lines=sheet('商品明细',[['单号',15],['送货日期',16],['收货人',16],['商品编号',19],['商品名称',28],['规格型号',27],['数量',12],['单位',10],['商品备注',30]])
 function add(s,data){
  const r=s.addRow(data)
  let n=1
  r.eachCell((c,i)=>{
   if(i===2)c.numFmt='yyyy-mm-dd'
   else if(typeof c.value==='string'){
    c.numFmt='@'
    n=Math.max(n,c.value.split('\n').reduce((a,x)=>a+Math.max(1,Math.ceil(x.length*2/(s.getColumn(i).width-2))),0))
   }
   c.alignment={vertical:'middle',wrapText:true}
   if(r.number%2===0)c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF1F5FC'}}
  })
  r.height=Math.min(400,Math.max(24,n*17+6))
 }
 for(const o of rows){
  const base=[o.id.slice(0,8).toUpperCase(),dateNumber(o.day),o.name]
  add(summary,[...base,o.phone,o.address,o.goods.slice(0,32767),o.driver,o.note,o.company,o.photos])
  const items=JSON.parse(o.items||'[]')
  for(const p of items)add(lines,[...base,p.code,p.name,p.spec||'',p.qty,p.unit,p.memo||''])
  for(const extra of o.goods.split('\n').slice(items.length).filter(Boolean))add(lines,[...base,'',extra,'','','',''])
 }
 for(const s of [summary,lines])s.autoFilter={from:{row:1,column:1},to:{row:Math.max(1,s.rowCount),column:s.columnCount}}
 const blob=new Blob([await book.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download='送货单_'+(range?.length?range.join('_')+'_':'')+rows.length+'单.xlsx'
 document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}