import {defineConfig} from 'vite'
import vue from '@vitejs/plugin-vue'
export default defineConfig({
 plugins:[vue()],
 server:{host:'127.0.0.1',port:3622,strictPort:true,proxy:{
  '/api':{target:'http://127.0.0.1:3621',changeOrigin:true,configure(proxy){
    proxy.on('proxyReq',(out,req)=>{
     const m=(req.headers.cookie||'').match(/(?:^|; *)guobuPhone=([a-f0-9]+)/)
     out.setHeader('cookie',m?'deliveryVue='+m[1]:'')
    })
    proxy.on('proxyRes',reply=>{
     if(reply.headers['set-cookie'])reply.headers['set-cookie']=reply.headers['set-cookie'].map(c=>c.replace(/^deliveryVue=/,'guobuPhone='))
    })
   }}
 }}
})
