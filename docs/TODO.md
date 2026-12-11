# 开发进度

> 阶段定义与已完成里程碑以 `DESIGN.md` 为准；本文件只维护当前焦点、待办队列与已知问题。本文档不记录服务器拓扑或运维手册细节。

## 当前焦点（Active Handoff）

- **阶段锚点**：DESIGN.md 第 8 节 M0–M3 全部完成，M4 的 `better-interface` 评审、无障碍与对比度实测、多端/子路径浏览器截图验收及安全/缓存响应头示例全部完成；**仅剩实际服务器部署（待创始人拍板入口）**
- **Git 状态**：main；公开仓库 `https://github.com/entropyleap/meme4u`；M0–M4 所有代码、测试与文档均已提交推送
- **代码断点**：无半成品。`pnpm typecheck` 0 错误、`pnpm test` 9 文件 42 个测试全通过、`pnpm build` 成功（含 1,594 个同源 Fluent Emoji Flat SVG、WOFF2 字体切片、GIF 解码/编码双 Worker）；零 Svelte 4 遗留语法
- **避坑备忘**：TypeScript 7 与 svelte-check 不配套，保持 6.x；Tailwind `@theme inline` 里的变量名不能和 `:root` 语义令牌同名；字体 CSS 保持 `src/lib/font-faces.ts` 异步加载；组件键盘事件处理后需 `stopPropagation()` 并在全局 `onKeydown` 检查 `event.defaultPrevented` 避免方向键误微调图层
- **M4 浏览器验收（本机 Chrome 无头模式，构建产物挂载 `/meme4u/` 子路径 + 响应头 + CSP）**：13 组浅/深色对比度实测全通过；所有可见按钮均有可访问名称、所有输入均有绑定标签；ARIA 标签页支持方向键切换且不触发图层误微调；`prefers-reduced-motion` 下 GIF 默认不自动播放；个人贴纸删除按钮达 24×24px；375px 与 320px 窄屏均零横向溢出；`/meme4u/` 子路径零 404；全程零第三方网络请求、零控制台报错、零 CSP 违规
- **下一步第一件事**：请创始人确认部署入口（`tools.37degsi.com/meme4u/` 或独立子域名 `meme4u.37degsi.com`）及目标服务器，确认后再同步 `dist/` 并配置边缘反代响应头上线

## 待办队列

- [x] M0：依赖与配置骨架（7 天规则、版本写死、runes 强制、CSP 插件、WOFF2-only）
- [x] M0：三件套文档、MIT LICENSE、中英 README、父级 `AGENTS.md` 登记
- [x] M0：浏览器验收空状态页、主题与语言切换、构建产物 CSP
- [x] M0：首次提交，建 GitHub 公开仓库 `entropyleap/meme4u` 并推送
- [x] M1：浏览器逐项验收 DESIGN 第 2 节第 1–5、8–11 条，修复问题
- [x] M2：Fluent Emoji Flat 托盘、个人贴纸、关于页
- [x] M3：GIF 管线（DESIGN 5.4）
- [x] M4：better-interface 评审、无障碍与对比度实测、多端/子路径截图验收、安全响应头与缓存策略文档
- [ ] M4：确认部署入口与目标服务器后同步 `dist/` 上线（不经创始人同意不碰主站 VPS）

## 已知问题

- 主 JS 约 130KB（gzip 46KB），M4 再看是否需要拆分
