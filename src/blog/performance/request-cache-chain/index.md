---
title: '从浏览器到数据库：一次请求会经过哪些缓存？'
description: '以一次 HTTP 请求为切入点，从浏览器缓存出发，逐步串联 CDN 缓存、反向代理缓存与应用缓存，理解缓存是如何在整个请求链路中发挥作用的。'
pubDate: '2026-12-10'
category: '性能优化'
categorySlug: 'performance'
tags: ['HTTP', '缓存', 'CDN', 'Nginx', 'Redis']
---

相信多数的前端同学都有一种直观的感觉就是对于浏览器的 http 请求的全链路很难有一个比较直观的认识，这是由于大多数时候前端同学接触的都是浏览器相关内容，对于请求是如何进入后端的服务，很少去关注。

但随着 AI 技术的发展，前端与后端之间的边界正在逐渐模糊，全栈能力也变得越来越重要。这意味着，我们不仅要理解浏览器端的运行机制，还需要逐步建立对整个请求链路的认知。

本文暂时不展开讨论 HTTP 请求的完整链路，而是以一次 HTTP 请求为切入点，聚焦其中的缓存机制，带你从浏览器缓存出发，逐步串联 CDN 缓存与服务端缓存，理解缓存是如何在整个请求链路中发挥作用的。

## 一、缓存的完整链路

下面是多级缓存的协作流程：

![多级缓存协作流程：从浏览器缓存、CDN 缓存、反向代理缓存、应用缓存到数据库缓存，五层缓存共同加速](./cache-chain.png)

注意：这个流程是概念示意。实际项目中，HTML 页面、静态 JSON 和动态 API 可以走不同的缓存链路，不一定全部经过同一个 CDN，也不一定全部经过 Redis。从图中可以看出不同的缓存的目的是不同的，下面就是介绍每种缓存的目的和实践。

## 二、常见的缓存

### 浏览器缓存（Browser Cache）

作用：减少重复请求，把已经下载过的资源保存在用户本地，下次访问时尽可能直接使用。这也是离前端最近的缓存。

浏览器缓存常见的有两种：

- 强缓存
- 协商缓存

#### 强缓存

强制缓存就是服务器告诉浏览器，在一段时间内使用缓存的内容，不会再次向服务器发送请求。

例如：单个接口设置强制缓存：

```java
@GetMapping("/strong")
public ResponseEntity<JsonResult<LocalDateTime>> strong() {
    return ResponseEntity.ok()
            .cacheControl(CacheControl.maxAge(10, TimeUnit.SECONDS))
            .body(JsonResult.success(LocalDateTime.now()));
}
```

浏览器中 10 秒内再次请求则从缓存中拿数据：

![浏览器 DevTools 中的强缓存响应：Status Code 显示 200 OK (from disk cache)，响应头 Cache-Control: max-age=10](./strong-cache-header.png)

关键响应头是 `Cache-Control: max-age=秒数`。旧写法 `Expires: 某个时间点` 已被取代。

命中缓存时，DevTools 里会显示 `200 (memory cache)` 或 `200 (disk cache)`。

优点：最快，零网络请求。

缺点：在有效期内服务器改了数据，浏览器也不知道，只能等过期。

强缓存的流程图：

![强缓存流程：首次请求服务端返回 200 与 Cache-Control: max-age，浏览器缓存数据；有效期内直接命中本地缓存，过期后重新请求](./strong-cache-flow.png)

#### 协商缓存

服务端在响应里返回 ETag，浏览器把它存起来。下次请求同一个 URL 时，浏览器自动把这个 ETag 放进 `If-None-Match` 请求头发给服务端。服务端拿它和最新生成的 ETag 比较：

- 相同：返回 304，浏览器使用本地缓存。
- 不同：返回 200、最新资源和新的 ETag，浏览器更新缓存。

```java
/**
 * 协商缓存：ETag + If-None-Match，数据没变返回 304（无响应体）
 */
@GetMapping("/etag")
public ResponseEntity<JsonResult<List<User>>> etag(
        @RequestHeader(value = "If-None-Match", required = false) @Nullable String ifNoneMatch) {
    List<User> users = userService.list();
    String etag = "\"" + Integer.toHexString(users.hashCode()) + "\"";

    if (etag.equals(ifNoneMatch)) {
        return ResponseEntity.status(HttpStatus.NOT_MODIFIED).eTag(etag).build();
    }
    return ResponseEntity.ok()
            .cacheControl(CacheControl.noCache())
            .eTag(etag)
            .body(JsonResult.success(users));
}
```

在浏览器第一次请求的时候服务端返回 ETag，浏览器存入响应头中：

![第一次请求 etag 接口：Status Code 为 200 OK，响应头中返回 Etag: "8d9844b67"](./etag-response-header.png)

在第二次请求的时候浏览器会将上次的 ETag 的值存入请求头的 `If-None-Match` 去请求服务，服务端进行判断：

![第二次请求 etag 接口：Status Code 为 304 Not Modified，请求头 If-None-Match 带上上次返回的 Etag](./etag-304-request.png)

协商缓存的流程图：

![协商缓存流程（ETag + If-None-Match）：首次请求生成 ETag，再次请求带上 If-None-Match，相同返回 304，不同返回 200 与新 ETag](./etag-flow.png)

### CDN 缓存（Content Delivery Network）

作用：减少跨地域访问延迟，降低源站压力。将静态资源缓存到不同地区的边缘节点，让用户从距离更近的节点获取资源。

常见缓存内容：

- JS、CSS、图片、字体、视频。
- 多语言 JSON 文件。
- 可以公开缓存的接口响应。

例如：上海用户访问上海附近的 CDN 节点，东京用户访问东京附近的 CDN 节点。两者都不需要每次跨地域请求你的源站。

CDN 缓存的流程图：

![CDN 缓存流程：用户请求经 DNS 解析到最近的 CDN 边缘节点，命中则直接返回，未命中则回源并缓存一份](./cdn-cache-flow.png)

### 反向代理缓存（Nginx / Varnish）

作用：在请求进入应用服务器之前，直接返回已有响应。代理服务器可以缓存符合条件的 HTTP 响应，减少应用服务器处理请求的次数。

常见技术：

- Nginx Proxy Cache
- Varnish
- API Gateway 缓存

实现一个 nginx 的反向代理缓存：

在 `docker-compose.yml` 里定义了一个名叫 nginx 的服务。执行 `docker compose up -d nginx` 时，Docker 会按这段配置启动一个运行 Nginx 的容器。

```yaml
nginx:
  image: public.ecr.aws/nginx/nginx:1.27-alpine # 官方镜像的 AWS 镜像源，避免 Docker Hub 限流 429
  container_name: spring-practice-nginx
  ports:
    - "5678:80"                         # 前端 Vite 代理指向 5678，Nginx 再转发给 1234
  volumes:
    - ./nginx/default.conf:/etc/nginx/conf.d/default.conf:ro
  extra_hosts:
    - "host.docker.internal:host-gateway" # 让容器能访问宿主机
```

在 `nginx/default.conf` 中设置缓存的规则，前端的请求会先进入 Nginx 服务，Nginx 会用请求地址生成一个「缓存 key」，拿这个 key 去缓存里查。查不到就是 MISS；查到了，再看有没有过期，没过期是 HIT，过期了是 EXPIRED。

配置内容如下：

```nginx
# 缓存存放目录：keys_zone 是共享内存区（存 key），max_size 限制磁盘占用，inactive 内没被访问就删除
proxy_cache_path /var/cache/nginx/api keys_zone=api_cache:10m max_size=100m inactive=10m;

server {
    listen 80;

    # 公共转发配置：容器里用 host.docker.internal 访问宿主机上的 Spring Boot
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;

    # 纯反向代理：只转发，不缓存
    location / {
        proxy_pass http://host.docker.internal:1234;
    }

    # 反向代理 + 缓存：缓存时长按后端返回的 Cache-Control（s-maxage 优先于 max-age）
    # 只在这里开启，因为开启后 Nginx 会去掉转发给后端的 If-None-Match，影响 /cache/etag 的演示
    location /cache/proxy {
        proxy_pass http://host.docker.internal:1234;
        proxy_cache api_cache;
        add_header X-Cache-Status $upstream_cache_status always;
    }
}
```

设置缓存控制响应头，比如浏览器不进行缓存，共享缓存（Nginx、CDN）缓存 30 秒，同时允许共享缓存存储这个响应：

```java
/**
 * 反向代理缓存：s-maxage=30 只给 Nginx 等共享缓存用，max-age=0 让浏览器不缓存
 * Nginx 命中时请求到不了这里，控制台不会打印日志
 */
@GetMapping("/proxy")
public ResponseEntity<JsonResult<LocalDateTime>> proxy() {
    log.info("/cache/proxy 请求到达后端");
    return ResponseEntity.ok()
            .cacheControl(CacheControl.maxAge(0, TimeUnit.SECONDS).sMaxAge(30, TimeUnit.SECONDS).cachePublic())
            .body(JsonResult.success(LocalDateTime.now()));
}
```

在浏览器中看到的缓存记录如下：

![浏览器 DevTools 中 proxy 接口的缓存记录：响应头 Cache-Control: max-age=0, public, s-maxage=30，X-Cache-Status: HIT](./nginx-proxy-header.png)

nginx 缓存的全流程：

![Nginx 反向代理缓存流程：按请求地址生成 key，查内存索引，HIT 直接读缓存返回，MISS/EXPIRED 转发 Spring Boot 后写入或覆盖缓存](./nginx-proxy-flow.png)

反向代理缓存和 CDN 缓存的区别：

![CDN 缓存与反向代理缓存所处位置对比：CDN 是全国多个边缘节点、离用户近；反向代理是自己的机房/服务器里、离后端近](./cdn-vs-proxy.png)

实际项目里两者经常一起用：用户 → CDN（静态资源）→ Nginx 反向代理（接口）→ Spring Boot → MySQL，每一层都能挡掉一部分请求。

## 三、应用缓存（Application Cache）

这是后端开发中非常重要的一层。常见分为两种：

### ① 本地缓存 / 进程内缓存

数据保存在应用服务器自身的内存中。

常见技术：

- Java：Caffeine、Guava Cache
- Node.js：Map、LRU Cache
- Go：进程内缓存库

优点：读取速度非常快，没有网络通信开销。

缺点：每台服务器的数据相互独立，多实例之间可能出现数据不一致。

Caffeine 本地缓存的实现：

在 `pom.xml` 里声明项目依赖：

```xml
<!-- 本地缓存：Spring Cache 注解 + Caffeine（进程内缓存实现） -->
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-cache</artifactId>
</dependency>
<dependency>
    <groupId>com.github.ben-manes.caffeine</groupId>
    <artifactId>caffeine</artifactId>
</dependency>
```

在 `application.yaml` 配置全局的缓存容量和过期时间：

```yaml
# 本地缓存（Caffeine）：最多 100 条，写入 30 秒后过期
cache:
  caffeine:
    spec: maximumSize=100,expireAfterWrite=30s
```

开启缓存注解。（`@EnableCaching` 就是缓存注解的总开关，只有开启了 `@EnableCaching`，当 Spring 读到 `@Cacheable` 的时候才会去处理缓存）：

```java
/**
 * 开启缓存注解（@Cacheable），缓存实现和过期时间在 application.yaml 里配置
 */
@Configuration
@EnableCaching
public class CacheConfig {
}
```

接收请求，返回结果（对外提供一个接口 `GET /local-cache/users`）：

```java
@RestController
@RequestMapping("/local-cache")
@RequiredArgsConstructor
public class LocalCacheController {

    private final LocalCacheService localCacheService;

    @GetMapping("/users")
    public JsonResult<UserCache> users() {
        return JsonResult.success(localCacheService.getUsers());
    }
}
```

实现业务逻辑及缓存：

```java
/**
 * 本地缓存（Caffeine，存在 JVM 内存里）
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class LocalCacheService {

    private final UserService userService;

    /**
     * 先查缓存 users::all，命中直接返回、方法体不执行；没命中才查库，并把返回值放进缓存
     */
    @Cacheable(cacheNames = "users", key = "'all'")
    public UserCache getUsers() {
        log.info("本地缓存未命中，查询数据库");
        return new UserCache(LocalDateTime.now(), userService.list());
    }

    /**
     * 缓存的值：查库时间 + 用户列表，命中缓存时查库时间不变
     */
    public record UserCache(LocalDateTime queriedAt, List<User> users) {
    }
}
```

一次请求的完整流程：

```text
前端 GET /local-cache/users
  → Controller.users()
  → localCacheService.getUsers()
      ├ 缓存命中：直接返回缓存，不查库
      └ 未命中：执行方法查库 → 存入缓存 → 返回
  → 包成 JsonResult 返回给前端
```

### ② 分布式缓存（Redis）

什么是 Redis 缓存？

多台应用服务器可以共享同一份缓存数据，适合跨实例共享业务数据。

本地缓存与分布式缓存的区别：

![共享同一份缓存：多台应用服务器读写的是同一个 Redis，而不是各存各的。左边本地缓存每台各存一份可能不一致，右边 Redis 所有服务器共用一份](./local-vs-redis.png)

这里为什么会存在多个 JVM 进程呢？

举个简单的例子：

平时 1 个商品服务就够了。双 11 流量翻 10 倍，运维就把同一个 jar 在 3 台服务器上各启动一份，得到 3 个 JVM 进程。

Nginx 把 `/api/product/1001` 的请求轮流分给这 3 台。

用户在 A 上登录，token 只存在 A 的内存里。

下一个请求被分到 B，B 不认识这个 token，接口返回 401，用户被踢回登录页。

所以线上都把 token 存在 Redis，任何一台都能校验。

如何实现 Redis 缓存？

**1. 启动 Redis 服务**

本地用 Docker：`docker-compose.yml` 里加一个 redis 服务，暴露 6379 端口，然后 `docker compose up -d`。

**2. 加依赖**

在 `pom.xml` 里加 `spring-boot-starter-data-redis`：

```xml
<!-- Redis 缓存：独立的缓存服务，多个后端实例共享 -->
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-data-redis</artifactId>
</dependency>
```

**3. 配置连接**

在 `application.yaml` 里写：

```yaml
# Redis 缓存：连接 docker-compose 里的 Redis
data:
  redis:
    host: localhost
    port: 6379
```

**4. 写缓存逻辑（核心）**

注入 `StringRedisTemplate`，按「先查缓存，没有再查库」来写：

```java
/**
 * 先查 Redis，命中就把 JSON 转回对象；没命中才查库，转成 JSON 存进 Redis，30 秒后过期
 */
public UserCache getUsers() {
    String json = redisTemplate.opsForValue().get(KEY);
    if (json != null) {
        return jsonMapper.readValue(json, UserCache.class);
    }

    log.info("Redis 缓存未命中，查询数据库");
    UserCache cache = new UserCache(LocalDateTime.now(), userService.list());
    redisTemplate.opsForValue().set(KEY, jsonMapper.writeValueAsString(cache), TTL);
    return cache;
}
```

对应文件：`services/RedisCacheService.java`。

## 最后

缓存的本质是用一致性换速度。层级越多，命中越快，但数据更新时要清理的地方也越多。

所以不是每一层都要用上。先用浏览器缓存和 CDN 把静态资源处理好，接口确实慢了再加 Redis，最后才考虑本地缓存。
