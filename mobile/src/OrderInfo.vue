<script setup>
defineProps({order:Object})
const labels={company:'公司名称',name:'收货人',phone:'手机号码',masked:'身份证号码',address:'送货地址',day:'送货日期',goods:'商品及数量',driver:'送货员',notice:'收货说明',note:'备注'}
</script>
<template>
 <dl><template v-for="(label,key) in labels" :key="key">
 <template v-if="order[key]"><dt>{{label}}</dt><dd>{{order[key]}}</dd></template>
 </template></dl>
</template>
