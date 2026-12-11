# 开发进度

> 阶段定义与已完成里程碑以 `DESIGN.md` 为准；本文件只维护当前焦点、待办队列与已知问题。本文档不记录服务器拓扑或运维手册细节。

## 当前焦点（Active Handoff）

- **阶段锚点**：DESIGN.md 第 8 节 M3 GIF 管线已完成浏览器验收，进入 M4 打磨与上线准备
- **Git 状态**：main；公开仓库 `https://github.com/entropyleap/meme4u`
- **代码断点**：M3 全部完成并通过验收：`decode.worker.ts` 预检文件头并在 Worker 内用 `gifuct-js` 解码与按 disposal（0/1/2/3）合成完整帧（`delay <= 10ms` 归一化为 `100ms`）；超出预算（300 帧 / 1080px / 160MB）先弹 `GifBudgetDialog` 提供缩放/抽帧方案；`GifTimeline` 支持播放/暂停（含空格键）与拖拽进度；`encode.worker.ts` 用 `gifenc` 构建多帧采样全局调色板并支持透明 `rgba4444`/`oneBitAlpha`/`dispose: 2`，主线程分批渲染+背压传输+可取消；`ExportDialog` 支持尺寸（100%/75%/50%）、帧率（1×/1/2/1/3，抽帧累加延迟保总时长）、颜色数（256/128/64）与线性进度条。`pnpm typecheck` 0 错误、`pnpm test` 42 个通过、`pnpm build` 成功
- **避坑备忘**：TypeScript 7 与 svelte-check 不配套，保持 6.x；Tailwind `@theme inline` 里的变量名不能和 `:root` 语义令牌同名（会自引用失效）；字体 CSS 保持 `src/lib/font-faces.ts` 异步加载；Fluent Emoji SVG 显式写入 `width="128" height="128"` 并栅格化为 512px `ImageBitmap`
- **M3 浏览器验收（本机 Chrome 无头模式，构建产物 + CSP）**：320×240 12 帧透明+`dispose: 2` 动图正常播放、叠字与 emoji 后导出 12 帧透明 GIF（43.8 KB，总时长 960ms 不变，无拖影花屏）；切换 50% + 1/2 帧率 + 64 色导出为 160×120 6 帧（9.5 KB，总时长仍为 960ms）；1200×1200×35 帧超大 GIF 预检弹窗正常并缩至 600×600 平滑打开；控制台零报错、零 CSP 违规
- **下一步第一件事**：完成 M4（`better-interface` 整体评审、无障碍与对比度检查、多端 375px/桌面截图验收、响应头与缓存部署示例、更新 README 状态）

## 待办队列

- [x] M0：依赖与配置骨架（7 天规则、版本写死、runes 强制、CSP 插件、WOFF2-only）
- [x] M0：三件套文档、MIT LICENSE、中英 README、父级 `AGENTS.md` 登记
- [x] M0：浏览器验收空状态页、主题与语言切换、构建产物 CSP
- [x] M0：首次提交，建 GitHub 公开仓库 `entropyleap/meme4u` 并推送
- [x] M1：浏览器逐项验收 DESIGN 第 2 节第 1–5、8–11 条，修复问题
- [x] M2：Fluent Emoji Flat 托盘、个人贴纸、关于页
- [x] M3：GIF 管线（DESIGN 5.4）
- [ ] M4：评审、截图验收、响应头、部署（入口待定：独立子域名或 `tools.37degsi.com/meme4u/`）

## 已知问题

- 主 JS 约 130KB（gzip 46KB），M4 再看是否需要拆分
