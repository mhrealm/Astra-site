<template>
  <main class="demo-shell">
    <header class="demo-header">
      <div>
        <p class="demo-eyebrow">Vue / Slots</p>
        <h1>组件与作用域插槽</h1>
      </div>
      <div class="demo-actions">
        <button type="button" class="btn-ghost" @click="resetOrders">重置数据</button>
      </div>
    </header>

    <div class="mode-switch-wrap">
      <div class="mode-switch" role="tablist" aria-label="切换写法">
        <button
          type="button"
          role="tab"
          :aria-selected="mode === 'component'"
          :class="{ active: mode === 'component' }"
          @click="mode = 'component'"
        >
          只用组件
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="mode === 'slot'"
          :class="{ active: mode === 'slot' }"
          @click="mode = 'slot'"
        >
          用作用域插槽
        </button>
      </div>
    </div>

    <p class="demo-hint">
      {{
        mode === 'component'
          ? '所有单元格规则都写在 PurchaseTable 内部，父组件只传 rows 并监听 approve 事件。'
          : '金额、状态、操作三列由父组件通过作用域插槽提供，可直接调用父组件的 formatAmount 和 openApproval。'
      }}
    </p>

    <div class="table-wrap">
      <PurchaseTable v-if="mode === 'component'" :rows="orders" @approve="openApproval" />
      <OrderTable v-else :rows="orders">
        <template #amount="{ row }">
          <span class="amount">{{ formatAmount(row) }}</span>
          <small class="amount-note">含税金额</small>
        </template>
        <template #status="{ row }">
          <span class="order-status" :class="row.status">{{ orderStatus[row.status] }}</span>
        </template>
        <template #actions="{ row }">
          <button
            v-if="row.status === 'pending'"
            class="text-button"
            type="button"
            @click="openApproval(row)"
          >
            审批
          </button>
          <span v-else class="muted">已处理</span>
        </template>
      </OrderTable>
    </div>

    <div v-if="approvalOpen" class="dialog-mask" @click.self="closeApproval">
      <div class="dialog" role="dialog" aria-modal="true" aria-label="审批订单">
        <h2>审批订单</h2>
        <p class="dialog-order">{{ selectedOrder?.id }} · {{ selectedOrder?.supplier }}</p>
        <label class="dialog-label" for="opinion">审批意见</label>
        <textarea id="opinion" v-model="opinion" rows="3" placeholder="可以填，也可以不填" />
        <div class="dialog-actions">
          <button type="button" class="btn-ghost" @click="closeApproval">取消</button>
          <button type="button" class="btn-primary" @click="approve">确认通过</button>
        </div>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import PurchaseTable from './PurchaseTable.vue'
import OrderTable from './OrderTable.vue'
import { orderStatus, purchaseOrders, type OrderRow } from './mock'

type Mode = 'component' | 'slot'

const mode = ref<Mode>('component')
const orders = ref<OrderRow[]>(purchaseOrders.map((order) => ({ ...order })))
const approvalOpen = ref(false)
const selectedOrder = ref<OrderRow>()
const opinion = ref('')

function resetOrders() {
  orders.value = purchaseOrders.map((order) => ({ ...order }))
  closeApproval()
}

function formatAmount(order: OrderRow) {
  return new Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency: order.currency
  }).format(order.amount)
}

function openApproval(order: OrderRow) {
  selectedOrder.value = order
  opinion.value = ''
  approvalOpen.value = true
}

function closeApproval() {
  approvalOpen.value = false
  selectedOrder.value = undefined
}

function approve() {
  if (selectedOrder.value) {
    selectedOrder.value.status = 'approved'
  }
  closeApproval()
}
</script>

<style>
.demo-shell {
  width: min(1100px, calc(100% - 32px));
  margin: 0 auto;
  padding: 28px 0 64px;
  color: #1e293b;
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
}

.demo-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.demo-eyebrow {
  margin: 0 0 6px;
  color: #64748b;
  font-size: 13px;
}

.demo-header h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
  line-height: 1.4;
  color: #172033;
}

.demo-actions {
  display: flex;
  gap: 8px;
  flex: 0 0 auto;
}

.btn-ghost,
.btn-primary {
  padding: 8px 16px;
  border-radius: 8px;
  font-size: 13px;
  cursor: pointer;
  font-family: inherit;
}

.btn-ghost {
  border: 1px solid #e2e8f0;
  background: #fff;
  color: #334155;
}

.btn-primary {
  border: 1px solid #1d4ed8;
  background: #1d4ed8;
  color: #fff;
}

.mode-switch-wrap {
  width: 100%;
  margin-top: 24px;
}

.mode-switch {
  display: inline-flex;
  gap: 4px;
  padding: 4px;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  background: #fff;
}

.mode-switch button {
  padding: 8px 16px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: #475569;
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;
}

.mode-switch button.active {
  background: #e8efff;
  color: #1d4ed8;
  font-weight: 600;
}

.demo-hint {
  margin: 16px 0 20px;
  color: #64748b;
  font-size: 13px;
  line-height: 1.7;
}

.table-wrap {
  overflow-x: auto;
  border: 1px solid #edf0f5;
  border-radius: 12px;
  background: #fff;
  padding: 8px 20px 20px;
}

.order-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}

.order-table caption {
  padding: 14px 0 18px;
  text-align: left;
  font-size: 15px;
  font-weight: 600;
  color: #172033;
}

.order-table th {
  padding: 14px 16px;
  text-align: left;
  font-size: 13px;
  font-weight: 600;
  color: #475569;
  background: #f6f8fc;
  white-space: nowrap;
}

.order-table td {
  padding: 18px 16px;
  border-bottom: 1px solid #eef1f6;
  color: #334155;
  vertical-align: middle;
}

.order-table tbody tr:last-child td {
  border-bottom: 0;
}

.amount {
  display: block;
  font-weight: 600;
  color: #1e293b;
}

.amount-note {
  display: block;
  margin-top: 4px;
  color: #94a3b8;
  font-size: 12px;
}

.order-status {
  display: inline-block;
  padding: 5px 10px;
  border-radius: 6px;
  font-size: 13px;
  white-space: nowrap;
}

.order-status.pending {
  background: #fff4d6;
  color: #b45309;
}

.order-status.approved {
  background: #dcfce7;
  color: #15803d;
}

.order-status.rejected {
  background: #fee2e2;
  color: #b91c1c;
}

.text-button {
  padding: 0;
  border: 0;
  background: transparent;
  color: #1d4ed8;
  font-size: 14px;
  font-family: inherit;
  cursor: pointer;
}

.muted {
  color: #94a3b8;
  font-size: 13px;
}

.dialog-mask {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgb(15 23 42 / 40%);
  z-index: 40;
}

.dialog {
  width: min(400px, calc(100% - 32px));
  padding: 24px;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 18px 48px rgb(15 23 42 / 18%);
}

.dialog h2 {
  margin: 0 0 8px;
  font-size: 18px;
  color: #172033;
}

.dialog-order {
  margin: 0 0 20px;
  color: #64748b;
  font-size: 13px;
}

.dialog-label {
  display: block;
  margin-bottom: 8px;
  font-size: 13px;
  color: #334155;
}

.dialog textarea {
  box-sizing: border-box;
  width: 100%;
  padding: 10px 12px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  font-size: 14px;
  font-family: inherit;
  resize: vertical;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
}
</style>
