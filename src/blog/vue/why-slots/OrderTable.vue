<script setup lang="ts">
import type { OrderRow } from './mock'

defineProps<{ rows: OrderRow[] }>()
</script>

<template>
  <table class="order-table">
    <caption>采购订单</caption>
    <thead>
      <tr>
        <th scope="col">订单编号</th>
        <th scope="col">供应商</th>
        <th scope="col">金额</th>
        <th scope="col">状态</th>
        <th scope="col">操作</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="row in rows" :key="row.id">
        <td>{{ row.id }}</td>
        <td>{{ row.supplier }}</td>
        <!-- 只留插槽出口，把当前行的 row 传给父组件 -->
        <td><slot name="amount" :row="row" /></td>
        <td><slot name="status" :row="row" /></td>
        <td><slot name="actions" :row="row" /></td>
      </tr>
    </tbody>
  </table>
</template>
