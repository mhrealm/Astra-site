export interface Article {
  title: string
  summary: string
  author: string
  coverUrl: string
  avatarUrl: string
}

// 两种骨架屏方案共用的演示数据，不调用业务接口。
export const demoArticles: Article[] = [
  {
    title: '在雪山脚下，等一场日出',
    summary: '天还没亮就出发，沿着山路走到观景台。带上保温杯和相机，看第一束阳光慢慢照亮雪峰。',
    author: '林川 · 12 月 12 日',
    coverUrl: 'https://images.unsplash.com/photo-1639213276698-63e3df0030ff?fm=jpg&q=75&w=1200',
    avatarUrl:
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&crop=faces&w=96&h=96&q=80',
  },
  {
    title: '把周末交给一片森林',
    summary:
      '离开城市的喧闹，沿着林间小径慢慢走。这里没有赶路的行程，只有树影、鸟鸣和一顿简单的野餐。',
    author: '苏禾 · 12 月 10 日',
    coverUrl:
      'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=1200&q=80',
    avatarUrl:
      'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&crop=faces&w=96&h=96&q=80',
  },
  {
    title: '海边的傍晚',
    summary: '找一家靠海的小店坐下来，等夕阳落进海平线。听着潮声，给忙碌的一周留一个安静的句号。',
    author: '陈一 · 12 月 08 日',
    coverUrl:
      'https://images.unsplash.com/photo-1475924156734-496f6cac6ec1?auto=format&fit=crop&w=1200&q=80',
    avatarUrl:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&crop=faces&w=96&h=96&q=80',
  },
]
