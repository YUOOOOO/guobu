import regions from './regions.json'
export {regions}
export const towns=regions['浙江省']['杭州市']['萧山区']
export function initial(town=''){
 return {province:'浙江省',city:'杭州市',area:'萧山区',town,street:''}
}
export function full(r){
 return [r.province,r.city,r.area,r.town,r.street]
  .filter((v,i,a)=>i>=3||(!i||v!==a[i-1])&&!['市辖区','县','省直辖县级行政区划','自治区直辖县级行政区划'].includes(v)).join('')
}
