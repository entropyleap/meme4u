# 开发进度

> 阶段定义与已完成里程碑以 `DESIGN.md` 为准；本文件只维护当前焦点、待办队列与已知问题。本文档不记录服务器拓扑或运维手册细节。

## 当前焦点（Active Handoff）

- **阶段锚点**：DESIGN.md 第 8 节 M2 贴纸与表情已完成浏览器验收，进入 M3 GIF 管线
- **Git 状态**：main；公开仓库 `https://github.com/entropyleap/meme4u`
- **代码断点**：M2 全部完成并通过验收：`vite.config.ts` 的 `fluentEmojiAssets` 插件将全套约 1,594 个去重后的 Fluent Emoji Flat SVG（含 `index.json`）同源按需输出到 `dist/emoji/`，支持中英双语搜索与 9 分类浏览；个人贴纸经 `createImageBitmap` + Canvas 缩至 ≤ 1024px 重编码为 PNG（剥离 EXIF、拒 SVG）存入 IndexedDB（`idb-keyval`，上限 60 张 / 单张 5MB / 总 60MB）；关于页展示 meme4u、Microsoft Fluent Emoji（完整 MIT 文本）、字体 OFL 与依赖许可证。`pnpm typecheck` 0 错误、`pnpm test` 38 个通过、`pnpm build` 成功
- **避坑备忘**：TypeScript 7 与 svelte-check 不配套，保持 6.x；Tailwind `@theme inline` 里的变量名不能和 `:root` 语义令牌同名（会自引用失效）；字体 CSS 保持 `src/lib/font-faces.ts` 异步加载；Fluent Emoji SVG 显式写入 `width="128" height="128"` 并栅格化为 512px `ImageBitmap`，规避跨浏览器 SVG `drawImage` 空白问题
- **M2 浏览器验收（本机 Chrome 无头模式，构建产物 + CSP）**：中文搜索“小丑”精准命中并添加至画布；个人贴纸上传后刷新页面仍在、可再次添加与删除；关于页完整展示 Microsoft Fluent Emoji MIT 文本；全程零第三方网络请求、零 CSP 违规
- **下一步第一件事**：实现 M3 GIF 管线（预算预检、Worker 解码与帧合成、播放与时间轴、分批渲染 + Worker 编码、导出弹窗支持尺寸/帧率/颜色数与取消）

## 待办队列

- [x] M0：依赖与配置骨架（7 天规则、版本写死、runes 强制、CSP 插件、WOFF2-only）
- [x] M0：三件套文档、MIT LICENSE、中英 README、父级 `AGENTS.md` 登记
- [x] M0：浏览器验收空状态页、主题与语言切换、构建产物 CSP
- [x] M0：首次提交，建 GitHub 公开仓库 `entropyleap/meme4u` 并推送
- [x] M1：浏览器逐项验收 DESIGN 第 2 节第 1–5、8–11 条，修复问题
- [x] M2：Fluent Emoji Flat 托盘、个人贴纸、关于页
- [ ] M3：GIF 管线（DESIGN 5.4）
- [ ] M4：评审、截图验收、响应头、部署（入口待定：独立子域名或 `tools.37degsi.com/meme4u/`）

## 已知问题

- 主 JS 约 130KB（gzip 46KB），M4 再看是否需要拆分
