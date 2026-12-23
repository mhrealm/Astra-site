---
title: '既然有组件了，尤雨溪为什么还要设计插槽？'
description: '从一张采购订单表格出发，对比纯组件与作用域插槽两种写法，聊清楚插槽解决了什么问题、编译后是怎么调用的，以及它在 React 里对应什么。'
pubDate: '2026-12-23'
category: 'Vue'
categorySlug: 'vue'
tags: ['Vue 3', '插槽', '作用域插槽', 'React']
demoSlug: 'vue-why-slots'
---

你有没有想过一个问题：既然已经有组件了，为什么还要设计插槽呢？🤷

组件和插槽到底差在哪？插槽有什么是组件不具备的能力？

以前学插槽，我只关心它是什么、有几种、怎么用。现在再回头看，更想弄明白尤雨溪团队为什么要设计它、它解决了什么问题、背后又是怎么实现的。如果你也有类似的疑问，希望这篇文章能帮到你。

> 在线预览：[打开效果预览页面](https://mhrealm.top/demos/vue-why-slots)

## 举个🌰：组件也能解决，但插槽更合适

假设现在要做一个采购订单列表，页面大概长下面这样，如果交给你，你会怎么设计？

![采购订单列表示意：订单编号、供应商、金额、状态、操作五列，金额带币种与含税说明，状态为彩色标签，待审批订单带审批按钮](./order-table-preview.png)

下面拿两种写法对比一下，一种只用组件，一种用插槽：

### 🧩 1. 组件的实现

`PurchaseTable.vue`（样式先省略）：所有单元格怎么显示，都写在这个组件里。

```vue
<script setup lang="ts">
import type { OrderRow } from './mock'

defineProps<{ rows: OrderRow[] }>()

const emit = defineEmits<{ approve: [order: OrderRow] }>()

const orderStatus = {
  pending: '待审批',
  approved: '已通过',
  rejected: '已驳回',
}

function formatAmount(order: OrderRow) {
  return new Intl.NumberFormat('zh-CN', { style: 'currency', currency: order.currency }).format(
    order.amount,
  )
}
</script>

<template>
  <table class="order-table">
    <caption>
      采购订单
    </caption>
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
```

父组件用起来很省事，传数据、监听审批事件就行：

```vue
<PurchaseTable :rows="orders" @approve="openApproval" />
```

### 🪄 2. 插槽的实现

`OrderTable.vue`（样式先省略）：只负责表头和按行循环，金额、状态、操作这三列通过作用域插槽交给父组件。

```vue
<script setup lang="ts">
import type { OrderRow } from './mock'

defineProps<{ rows: OrderRow[] }>()
</script>

<template>
  <table class="order-table">
    <caption>
      采购订单
    </caption>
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
        <td>
          <slot name="amount" :row="row" />
        </td>
        <td>
          <slot name="status" :row="row" />
        </td>
        <td>
          <slot name="actions" :row="row" />
        </td>
      </tr>
    </tbody>
  </table>
</template>
```

父组件从插槽里拿到当前行的 `row`，三个单元格怎么显示，由父组件自己决定：

```vue
<script setup lang="ts">
import { ref } from 'vue'
import OrderTable from './OrderTable.vue'
import { purchaseOrders, orderStatus } from './mock'
import type { OrderRow } from './mock'

const orders = ref(purchaseOrders.map((order) => ({ ...order })))
const selectedOrder = ref<OrderRow>()
const opinion = ref('')
const approvalOpen = ref(false)

function openApproval(order: OrderRow) {
  selectedOrder.value = order
  opinion.value = ''
  approvalOpen.value = true
}

function formatAmount(order: OrderRow) {
  return new Intl.NumberFormat('zh-CN', { style: 'currency', currency: order.currency }).format(
    order.amount,
  )
}
</script>

<template>
  <OrderTable :rows="orders">
    <!-- 三个单元格怎么显示，交给父组件决定 -->
    <template #amount="{ row }">
      <span class="amount">{{ formatAmount(row) }}</span>
      <small class="amount-note">含税金额</small>
    </template>
    <template #status="{ row }">
      <span class="order-status" :class="row.status">{{ orderStatus[row.status] }}</span>
    </template>
    <template #actions="{ row }">
      <!-- 只有待审批的订单显示审批按钮 -->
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
</template>
```

看完上面的对比，你可能会觉得：🤔 组件写法不是更简单吗？插槽好像也没体现出什么优势。

确实，如果这张表只在这一个页面用，直接把判断写在组件里反而更省事。但要是订单表格会被多个页面复用呢？

比如：

- 采购订单的金额要带币种，还要注明含税；
- 销售订单的状态要显示成不同颜色的标签；
- 售后单的操作列要根据权限决定按钮显不显示。

不用插槽的话，一般就两种做法：👇

😵 每个页面各写一份 `<table>`：结构和公共样式重复写，页面之间没法复用。

🤯 把表格做成通用组件，用 props 控制变化：组件里就得堆 `currencyType`、`showTax`、`showAction`、`permission` 这些开关和一堆 `v-if`。时间一长，通用表格被迫知道了采购、销售、售后的业务规则，每来一个新页面还要再加 prop。

![用 props 控制变化的通用表格：每个业务的差异都变成组件里的开关和 v-if，props 与分支越来越多](./props-explosion.png)

✨ 作用域插槽是第三种做法：表格组件只负责循环行、把每行的 `row` 给出去，单元格长什么样由用到它的页面自己写。组件不需要知道"含税""权限"这些概念，各个页面之间也不会互相影响，新增业务页面时不用回头改表格组件。

![两种复用方式对比：每个页面各写一份表格要重复定义结构和样式，共用 Table 组件加插槽则结构样式只写一份、单元格内容交给页面决定](./reuse-vs-slots.png)

所以不是说普通表格非得套一层插槽。只有表格多处复用、而且各处单元格内容不一样时，作用域插槽才真正体现出价值。这个案例展示的就是这种情况。

## 源码与在线预览

完整代码可以在演示页查看：[查看源码](https://mhrealm.top/demos/vue-why-slots/source)

## 组件和插槽在调用和执行方面有哪些差异呢？🔍

![组件与插槽的调用执行差异：组件由子组件实例自己渲染整块 UI，插槽则是子组件在插槽出口调用父组件编译出的渲染函数](./component-vs-slot-call.png)

先看组件。父组件写 `<OrderTable :rows="orders" />` 时，本质上是创建了一个子组件实例。子组件会走一遍自己的 setup、渲染函数和生命周期，最后由它自己的模板决定整张表格长什么样。父组件能传进去的主要是 props 和事件，组件内部怎么渲染，父组件通常管不着。

插槽不太一样。父组件写在 `<template #amount="{ row }">` 里的内容，编译后其实是一段函数，会挂到 slots 对象上一起传给子组件。简化一下，大概是这样：

```js
// 父组件：把"怎么渲染"写成函数
{
  amount: ({ row }) => [h('span', formatAmount(row))]
}

// 子组件：在插槽出口调用
renderSlot(slots, 'amount', { row })
```

真正调用这个函数的，是子组件 `OrderTable`。它通过 `<slot name="amount" :row="row" />` 决定什么时候调、把哪一行的 `row` 传进去；但函数体里写什么、用到父组件里的哪些方法，都是父组件自己的事。

所以差别可以简单记成：

- 组件：子组件负责整块 UI 的渲染，父组件主要通过 props 把数据交进去。
- 插槽：子组件负责提供位置和 `row`，父组件负责提供展示函数；子组件调用，但内容由父组件写。

插槽内容本身不会再单独创建一个子组件实例，它就是父组件模板编译出来的渲染函数，只是被放到了子组件的插槽出口执行。

也正因为插槽内容写在父组件的模板里，它里面可以直接用父组件的数据和方法，比如 `formatAmount`、`openApproval`。

## vue中的插槽对应的react中的是什么？

![Vue 插槽与 React 的对应关系：默认插槽对应 children，具名插槽对应传 ReactNode 的 props，作用域插槽对应传函数的 render prop](./vue-slots-in-react.png)

React 里没有"插槽"这个叫法，但 Vue 插槽想解决的问题，React 也能解决，只是写法不一样。

先记个对应关系：

- 默认插槽：对应 React 的 `children`。
- 具名插槽：对应给组件传一个普通 prop，值一般是一段 `ReactNode`。
- 作用域插槽：对应传一个函数 prop，也就是常说的 render prop / children as function，由子组件调用并传入参数。

默认插槽在 React 里基本就是：

```jsx
<Card>
  <p>订单内容</p>
</Card>

// Card 内部通过 children 渲染
function Card({ children }: { children: ReactNode }) {
  return <div>{children}</div>
}
```

具名插槽在 React 里就是普通 prop：

```jsx
<Card header={<h3>收货信息</h3>} />
```

作用域插槽对应的是函数 prop：

```jsx
<OrderTable rows={orders} renderAmount={(row) => <span>{formatAmount(row)}</span>} />
```

子组件在需要渲染金额的地方，调用 `renderAmount(row)`，把返回的 `ReactNode` 放进去。行为上和作用域插槽很像：子组件提供数据，父组件决定怎么显示。

所以可以这么理解：Vue 把插槽单独做成了一套模板语法；React 没有单独发明"插槽"，而是全部当成 props 处理——要么传一段内容（ReactNode），要么传一个返回内容的函数。

## 总结

回到最开始的问题：既然有组件了，为什么还要设计插槽？

组件解决的是"整块 UI 怎么复用"，插槽解决的是"复用的时候，其中一部分内容怎么交给外面决定"。像订单表格，公共组件负责表头、结构和每行数据；金额怎么格式化、状态怎么显示、操作列放什么按钮，每个页面可能都不一样，这部分就通过插槽交回页面自己写。组件不用堆一堆 props 和 `v-if`，各个页面之间也不会互相牵制。

调用执行上，组件会创建子组件实例，由子组件自己渲染整块 UI；插槽内容更像父组件传给子组件的一个函数，子组件在插槽出口调用它，并把当前行的 `row` 传回去。React 里没有单独的插槽语法，children、传递 ReactNode 的 props、render prop，本质上也是在解决同一件事。

最后用一句话总结：组件把能复用的部分封装起来，插槽把该由外部决定的部分留出去。

## 参考文章

- [Vue 官方文档：插槽](https://cn.vuejs.org/guide/components/slots.html)
- [Vue 官方文档：渲染函数 - 渲染插槽](https://cn.vuejs.org/guide/extras/render-function.html#rendering-slots)
- [Vue 源码：renderSlot.ts](https://github.com/vuejs/core/blob/main/packages/runtime-core/src/helpers/renderSlot.ts)
- [React 官方文档：向组件传递 props（把 JSX 作为 children 传递）](https://zh-hans.react.dev/learn/passing-props-to-a-component#passing-jsx-as-children)
