import fs from 'node:fs'
import {createHash} from 'node:crypto'
const files=['/','/manifest.webmanifest','/icon-192.png','/icon-180.png','/icon-512.png',...fs.readdirSync('dist/assets').map(n=>'/assets/'+n)]
const version=createHash('sha256').update(JSON.stringify(files)+fs.readFileSync('dist/index.html')).digest('hex').slice(0,16)
fs.writeFileSync('dist/sw.js','const assets='+JSON.stringify(files)+',version="qs-'+version+'"\n'+fs.readFileSync('worker.txt','utf8'))
