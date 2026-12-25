import http from 'node:http'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
const dir=fileURLToPath(new URL('./dist/',import.meta.url))
const types={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json'}
function handle(origin){
 const host=new URL(origin).host
 return (req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
  res.setHeader('X-Content-Type-Options','nosniff')
  if(req.headers.host!==host||!req.url.startsWith('/')||req.url.startsWith('//'))return res.writeHead(403).end()
  if(req.url.startsWith('/api/')){
   if(req.method!=='GET'&&req.headers.origin!==origin)return res.writeHead(403).end()
   const upstream=http.request({hostname:'127.0.0.1',port:3621,path:req.url,method:req.method,
     headers:{...req.headers,host:'127.0.0.1:3621'}},reply=>{
      res.writeHead(reply.statusCode,reply.headers)
      reply.pipe(res)
     })
   upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'后端尚未启动，请检查服务后刷新'}))})
   req.pipe(upstream)
   return
  }
  const file=req.url.split('?')[0].slice(1)||'index.html'
  if(!/^(index\.html|sw\.js|manifest\.webmanifest|icon-(180|192|512)\.png|assets\/[a-zA-Z0-9_-]+\.(js|css))$/.test(file))return res.writeHead(404).end()
  fs.readFile(dir+file,(err,bytes)=>{
   if(err)return res.writeHead(404).end()
   res.writeHead(200,{'Content-Type':types[file.split('.').pop()]})
   res.end(bytes)
  })
 }
}
http.createServer(handle(process.env.ADMIN_ORIGIN||'http://127.0.0.1:3620')).listen(3620,process.env.DELIVERY_WEB_BIND||'127.0.0.1')