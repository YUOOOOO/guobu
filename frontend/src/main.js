import {createApp} from 'vue'
import ElementPlus from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import 'element-plus/dist/index.css'
import App from './App.vue'
import './style.css'
createApp(App).use(ElementPlus,{locale:zhCn,size:'large'}).mount('#app')
// Retire the previous combined app's offline shell on the admin origin.
if('serviceWorker' in navigator){
 navigator.serviceWorker.getRegistration('/').then(r=>{
  if(r?.active?.scriptURL===location.origin+'/sw.js')return r.unregister()
 }).catch(console.error)
}
