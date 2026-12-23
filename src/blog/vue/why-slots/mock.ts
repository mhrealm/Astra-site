export interface OrderRow {
  id: string
  supplier: string
  amount: number
  currency: 'CNY' | 'USD'
  status: 'pending' | 'approved' | 'rejected'
}

export const orderStatus: Record<OrderRow['status'], string> = {
  pending: '待审批',
  approved: '已通过',
  rejected: '已驳回'
}

// 两种写法共用的演示数据，不调用业务接口。
export const purchaseOrders: OrderRow[] = [
  {
    id: 'PO20261222001',
    supplier: '苏州恒远精密制造有限公司',
    amount: 28600,
    currency: 'CNY',
    status: 'pending'
  },
  {
    id: 'PO20261222002',
    supplier: '宁波启航电子有限公司',
    amount: 4250,
    currency: 'USD',
    status: 'approved'
  },
  {
    id: 'PO20261222003',
    supplier: '杭州嘉禾包装有限公司',
    amount: 9600,
    currency: 'CNY',
    status: 'pending'
  }
]
