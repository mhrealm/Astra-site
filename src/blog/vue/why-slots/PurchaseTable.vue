<script setup lang="ts">
import { orderStatus, type OrderRow } from './mock'

defineProps<{ rows: OrderRow[] }>()

const emit = defineEmits<{ approve: [order: OrderRow] }>()

function formatAmount(order: OrderRow) {
  return new Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency: order.currency
  }).format(order.amount)
}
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
        <!-- 金额怎么显示、含税说明写什么，组件自己说了算 -->
        <td>
          <span class="amount">{{ formatAmount(row) }}</span>
          <small class="amount-note">含税金额</small>
        </td>
        <!-- 状态文案和样式也写死在组件里 -->
        <td>
          <span class="order-status" :class="row.status">{{ orderStatus[row.status] }}</span>
        </td>
        <!-- 只有待审批的订单显示审批按钮 -->
        <td>
          <button
            v-if="row.status === 'pending'"
            class="text-button"
            type="button"
            @click="emit('approve', row)"
          >
            审批
          </button>
          <span v-else class="muted">已处理</span>
        </td>
      </tr>
    </tbody>
  </table>
</template>
