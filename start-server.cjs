const fs=require('node:fs')
const path=require('node:path')
process.chdir(__dirname)
if(fs.existsSync('server.env'))process.loadEnvFile('server.env')
process.env.DELIVERY_PORT='3621'
const {ADMIN_ORIGIN:admin,MOBILE_ORIGIN:mobile}=process.env
if(Boolean(admin)!==Boolean(mobile))throw Error('请同时设置管理端和手机端的 HTTPS 来源')
const dir=path.resolve(process.env.DELIVERY_DATA||'data')
process.env.DELIVERY_DATA=dir
if(admin){
 const {DatabaseSync}=require('node:sqlite')
 const file=path.join(dir,'store.sqlite')
 const msg='请先按部署说明在本机创建商家账号，再配置域名'
 if(!fs.existsSync(file))throw Error(msg)
 const db=new DatabaseSync(file,{readOnly:true})
 if(!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='merchant'").get()||!db.prepare('SELECT id FROM merchant').get())throw Error(msg)
 db.close()
}
require('./backend/server.js')
Promise.all([import('./frontend/serve.js'),import('./mobile/serve.js')]).then(()=>{
 console.log('Admin',admin||'http://127.0.0.1:3620')
 console.log('Mobile',mobile||'http://127.0.0.1:3622')
})
