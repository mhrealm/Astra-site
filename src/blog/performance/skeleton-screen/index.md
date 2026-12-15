---
title: '封装通用骨架屏：从占位布局到两种切换写法'
description: '用 Vue 3 把骨架屏拆成 Skeleton 与 SkeletonItem 两个组件，聊清楚占位尺寸与 CLS、扫光动画的实现，以及整卡切换和局部切换两种写法的取舍。'
pubDate: '2026-12-15'
category: '性能优化'
categorySlug: 'performance'
tags: ['Vue 3', '骨架屏', 'CLS', 'Skeleton']
difficulty: 3
demoSlug: 'performance-skeleton-screen'
---

骨架屏看起来只是几块灰色占位，但写起来会发现：占位尺寸不对，内容加载后页面会跳；骨架和真实内容各写一套，修改布局又得改两遍。

这篇文章用 Vue 3 封装一个通用骨架屏，从占位布局、扫光动画到两种切换写法，看看这些问题怎么处理。

![通用骨架屏效果预览：三张骨架卡片，封面、标题、摘要与头像位置均以灰色块占位](./preview-effect.svg)

> 在线预览：[打开效果预览页面](https://mhrealm.top/demos/performance-skeleton-screen)

## 骨架屏和 Loading 有什么区别？

Loading 只表示正在加载，骨架屏还会展示内容的布局。保存按钮可以用 Loading，文章列表可以用骨架屏，具体看加载的内容是什么。

![Loading 与骨架屏的差别：左侧 Loading 只提示正在加载，右侧骨架屏提前展示图片、文字和头像的布局](./loading-vs-skeleton.png)

骨架屏不会缩短接口的加载时间，扫光也不代表加载进度。如果页面已经有内容，只是刷新数据，可以保留原来的内容，不必重新显示骨架屏。

## 占位尺寸要与真实内容一致

占位卡片太矮，真实内容出来后就会把下面的内容挤下去，这也是造成 CLS（累积布局偏移）的原因之一。

CLS 的全称是 Cumulative Layout Shift，用来衡量页面的布局稳定性，分数越低，页面越稳定。比如准备点击"阅读下一篇"时，上方图片加载出来，把按钮挤到了下面，这就是一次布局偏移。

![CLS 示意：图片未加载时按钮在上方，图片加载完成后挤占空间，按钮被推到下方](./cls-layout-shift.png)

CLS 关注内容移动对可视区域的影响，移动越远、影响范围越大，偏移分数就越高。正常滚动不算，点击展开后立即发生的布局变化通常也不会计入。

所以骨架屏的尺寸要尽量接近真实内容，包括图片比例、文字区域高度、头像尺寸和间距，避免切换时影响其他内容的位置。

![占位尺寸是否一致决定切换时跳不跳：左侧占位太矮把下一条内容往上挤，右侧尺寸一致则位置不动](./stable-placeholder.png)

这个 Demo 的骨架和真实内容使用相同的尺寸。灰条可以比文字短，但卡片切换前后要尽量保持一样高，图片加载前也要预留空间。

标题和摘要只展示两行，是文章卡片的设计要求。如果是完整正文，不应该为了适应骨架屏而截断内容。

## 拆成两个组件

内容的布局由页面决定，骨架组件只负责占位和切换：

- **Skeleton**：通过 `loading` 切换骨架和真实内容，不处理接口请求。
- **SkeletonItem**：显示灰色占位，可以设置 `width`、`height` 和 `radius`。

![组件职责划分：业务页面决定布局，Skeleton 负责 loading 切换，SkeletonItem 提供灰色占位与扫光](./component-roles.png)

`SkeletonItem` 的默认样式如下：

```css
:where(.skeleton-item) {
  width: 100%;
  height: 16px;
  border-radius: 4px;
}
```

`:where()` 的优先级低，方便页面样式覆盖默认尺寸。例如给骨架头像加上 `.avatar`，就可以与真实头像共用宽高和圆角；需要单独调整时，也可以传入 `width="75%"` 等属性。

扫光通过移动 `::after` 上的渐变层实现，不会改变灰块的尺寸。当前动画从左向右水平扫过，`animated` 可以控制是否开启。用户设置了"减少动态效果"时，动画会关闭。组件也提供读屏加载提示，灰块不会被当成正文读取。

## 扫光实现

扫光由两部分组成：`SkeletonItem` 用 `::after` 画出渐变光带，`Skeleton` 控制光带的移动。灰色背景保持不动，移动的只是上面的渐变层。

先给灰块设置 `position: relative` 和 `overflow: hidden`，再用绝对定位让伪元素覆盖灰块：

```css
.skeleton-item::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    90deg,
    transparent,
    var(--skeleton-highlight, rgb(255 255 255 / 65%)),
    transparent
  );
  transform: translateX(-100%);
  pointer-events: none;
}
```

`inset: 0` 让渐变层与灰块一样大。`90deg` 表示从左到右渐变，两端透明，中间是半透明白色，看起来就是一条柔和的亮带。没有设置 `--skeleton-highlight` 时，默认使用不透明度为 65% 的白色。

渐变层默认向左移出灰块，超出的部分由 `overflow: hidden` 隐藏。接着在 `Skeleton` 中添加动画，让它从左边移到右边：

```css
.skeleton-animated :deep(.skeleton-item::after) {
  animation: skeleton-shimmer 1.6s ease-in-out infinite;
}

@keyframes skeleton-shimmer {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(100%);
  }
}
```

`translateX` 的百分比相对于渐变层自身的宽度。`-100%` 时在灰块左侧，移动到 `0` 时与灰块重合，`100%` 时移到右侧。配合裁切，就能看到亮带从左向右扫过，灰块的宽高和页面布局不会变化。

一次动画持续 1.6s，`ease-in-out` 让开始和结束较慢、中间较快，`infinite` 表示循环播放。这里使用 `:deep()`，是因为动画写在父组件的 scoped 样式中，需要选中子组件的伪元素。

`animated` 默认为 `true`，开启时才给容器添加 `.skeleton-animated`。传入 `:animated="false"` 可以关闭扫光，灰色占位仍会保留。

用户在系统中开启"减少动态效果"时，也会停止动画：

```css
@media (prefers-reduced-motion: reduce) {
  .skeleton-animated :deep(.skeleton-item::after) {
    animation: none;
  }
}
```

这个媒体查询检测的是用户的动画偏好，不是屏幕宽度。局部切换版本使用相同的渐变层，只将动画放在 `LocalSkeleton` 中，通过 `.local-skeleton` 控制，移动过程不变。

## 两种切换写法

Demo 中有两套文章卡片，使用相同的数据和加载状态。下面以封面为例进行对比，完整代码可以查看对应组件。

### 整张卡片切换

`WholeSkeleton` 将骨架和真实内容分别放在两个插槽中，加载结束后切换整张卡片。封面的写法如下：

```vue
<Skeleton :loading="loading" label="文章加载中">
  <template #skeleton>
    <div class="cover-slot">
      <SkeletonItem height="100%" />
    </div>
  </template>
  <template #default>
    <div class="cover-slot">
      <img :src="article.coverUrl" alt="" />
    </div>
  </template>
</Skeleton>
```

这种写法统一管理加载状态，适合整块内容一起加载，或者骨架与真实内容结构不同的情况。缺点是布局需要写两遍，修改容器和间距时要同步修改。

### 区域内部切换

`LocalSkeleton` 保留外层容器，只切换内部的灰块和真实内容：

```vue
<div class="cover-slot">
  <SkeletonItem v-if="loading" height="100%" />
  <img v-else :src="article.coverUrl" alt="" />
</div>
```

这种写法只需要维护一份布局，适合骨架和真实内容结构相同的情况。加载状态由页面的 `v-if` 控制，`SkeletonItem` 不需要增加 `loading` 属性。

## 如何选择？

[Element Plus](https://element-plus.org/zh-CN/component/skeleton.html) 使用容器切换插槽；[Material UI](https://mui.com/material-ui/react-skeleton) 的示例在内容位置做条件切换。两种方式都有使用，`Skeleton` 也可以放在封面容器内部，只控制封面的加载状态。

局部切换可以保留外层容器，但会增加条件分支。两种写法中，被 `v-if` 替换的内容都会卸载。这个 Demo 没有做性能测试，不能直接判断哪种更快；布局是否偏移，主要取决于占位尺寸是否准确。

可以根据布局选择：结构相同，用局部切换减少重复模板；结构差异较大，用整块切换分别定义。

## 参考资料

- [Vue 官方文档：插槽](https://cn.vuejs.org/guide/components/slots.html)
- [web.dev：优化 CLS](https://web.dev/articles/optimize-cls)

## 源码

完整源码可在演示页查看：[查看源码](https://mhrealm.top/demos/performance-skeleton-screen/source)
