# 开发进度

> 阶段定义与已完成里程碑以 `DESIGN.md` 为准；本文件只维护当前焦点、待办队列与已知问题。本文档不记录服务器拓扑或运维手册细节。

## 当前焦点（Active Handoff）

- **阶段锚点**：DESIGN.md 第 8 节 M0–M4 全部完成，已完成与同域兄弟工具 Xgrab 的顶栏切换、共享主题/语言偏好及同源 IndexedDB 一键交接联动，上线于 `https://tools.37degsi.com/meme4u/`
- **Git 状态**：main；公开仓库 `https://github.com/entropyleap/meme4u`；多阶段 Docker 静态镜像（`Dockerfile` + `infra/Caddyfile` + `docker-compose.prod.yml`）已入库
- **代码断点**：无半成品。`pnpm typecheck` 0 错误、`pnpm test` 9 文件 42 个测试全通过、`pnpm build` 成功；同源端到端实测通过（Xgrab 切换深色中文并点击「做成梗图」后，meme4u 自动同步深色中文、加载原图或 GIF 时间轴并立即清除本地交接记录）
- **部署状态**：`https://tools.37degsi.com/meme4u/` 已上线运行（独立只读非 root `caddy:2-alpine` 静态容器，仅绑定回环端口，由共享边缘反代按子路径剥离前缀转发；`/meme4u` 自动 308 跳转 `/meme4u/`）。线上已核验 HSTS、`Permissions-Policy`、`Referrer-Policy`、`X-Content-Type-Options`、`X-Frame-Options`、`/assets/*` 与 `/emoji/svg/*` 的 `immutable` 缓存及 `index.html` 的 `no-cache`；原有 `brain.37degsi.com` 与 `tools.37degsi.com/xgrab/` 均正常不受影响。注意：边缘自动注入的 Cloudflare Web Analytics beacon 被严格 CSP 拦截（符合零第三方分析脚本承诺；如希望控制台连该条拦截提示也不出现，可在 Cloudflare 后台对该路径关闭自动注入，或更新 DESIGN 决策后放行）
- **避坑备忘**：TypeScript 7 与 svelte-check 不配套，保持 6.x；Tailwind `@theme inline` 里的变量名不能和 `:root` 语义令牌同名；字体 CSS 保持 `src/lib/font-faces.ts` 异步加载；组件键盘事件处理后需 `stopPropagation()` 并在全局 `onKeydown` 检查 `event.defaultPrevented`；单文件 bind-mount 的 Caddyfile 须原地覆写并重启容器避免旧 inode
- **下一步第一件事**：长期实际使用验证 V1，收集反馈后再规划 V1.x（如视频转 GIF、多图合成 GIF、模板库等）

## 待办队列

- [x] M0：依赖与配置骨架（7 天规则、版本写死、runes 强制、CSP 插件、WOFF2-only）
- [x] M0：三件套文档、MIT LICENSE、中英 README、父级 `AGENTS.md` 登记
- [x] M0：浏览器验收空状态页、主题与语言切换、构建产物 CSP
- [x] M0：首次提交，建 GitHub 公开仓库 `entropyleap/meme4u` 并推送
- [x] M1：浏览器逐项验收 DESIGN 第 2 节第 1–5、8–11 条，修复问题
- [x] M2：Fluent Emoji Flat 托盘、个人贴纸、关于页
- [x] M3：GIF 管线（DESIGN 5.4）
- [x] M4：better-interface 评审、无障碍与对比度实测、多端/子路径截图验收、安全响应头与缓存策略文档
- [x] M4：部署上线 `https://tools.37degsi.com/meme4u/` 并完成线上复核
- [x] 同域联动：与 Xgrab 共享主题/语言偏好、统一顶栏切换器，并支持 `?from=xgrab` 同源 IndexedDB 一键接收图片/GIF

## 已知问题

- 主 JS 约 130KB（gzip 46KB），M4 再看是否需要拆分
