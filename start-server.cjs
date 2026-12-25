const fs=require('node:fs')
const path=require('node:path')
process.chdir(__dirname)
if(fs.existsSync('server.env'))process.loadEnvFile('server.env')
process.env.DELIVERY_PORT='3621'
const {ADMIN_ORIGIN:admin,MOBILE_ORIGIN:mobile}=process.env
if(Boolean(admin)!==Boolean(mobile))throw Error('请同时设置管理端和手机端的 HTTPS 来源')
const dir=path.resolve(process.env.DELIVERY_DATA||'data')
process.env.DELIVERY_DATA=dir
require('./backend/server.js')
Promise.all([import('./frontend/serve.js'),import('./mobile/serve.js')]).then(()=>{
 console.log('Admin',admin||'http://127.0.0.1:3620')
 console.log('Mobile',mobile||'http://127.0.0.1:3622')
})
