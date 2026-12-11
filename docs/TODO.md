# 开发进度

> 阶段定义与已完成里程碑以 `DESIGN.md` 为准；本文件只维护当前焦点、待办队列与已知问题。本文档不记录服务器拓扑或运维手册细节。

## 当前焦点（Active Handoff）

- **阶段锚点**：DESIGN.md 第 8 节 M0 已完成（仓库、骨架、三件套文档、主题、i18n、空状态页、CSP、浏览器验收与首次推送全部完成）；下一阶段为 M1 静态图编辑验收
- **Git 状态**：main；公开仓库 `https://github.com/entropyleap/meme4u`；首提交 `84cffc6` 已推送
- **代码断点**：骨架完成，`pnpm typecheck` 0 错误、`pnpm test` 30 个通过、`pnpm build` 成功。M1 的代码已提前写成草稿（`src/lib/editor.svelte.ts`、`src/components/Workspace.svelte` 等），**从未在浏览器中打开验证**
- **避坑备忘**：TypeScript 7 与 svelte-check 不配套，保持 6.x；Tailwind `@theme inline` 里的变量名不能和 `:root` 语义令牌同名（会自引用失效），语义令牌已改为 `--color-text-on-accent`、`--color-status-danger`；字体 CSS 若并进主样式表会让首屏 CSS 变成 131KB gzip，必须保持 `src/lib/font-faces.ts` 异步加载
- **M0 浏览器验收（本机 Chrome 无头模式，构建产物 + CSP）**：浅/深色、中/英文空状态截图正常；无存储时跟随系统深色；存储的主题优先于系统且防闪烁脚本在 CSP 下正常执行；主题/语言切换同步 `data-theme`、`<html lang>`、标题、`localStorage` 和按钮标签；Anton 与思源黑体中文切片都已加载；390px 无横向溢出；拖入文件时贴纸变黄底“松手即可打开”；减弱动态效果时只淡入；Tab 键焦点环浅色黑 / 深色黄；控制台零报错、零 CSP 违规
- **下一步第一件事**：进入 M1 浏览器逐项验收（`pnpm dev`，打开 `http://127.0.0.1:5175`，按 `DESIGN.md` 第 2 节第 1–5、8–11 条逐项检查并修复问题）

## 待办队列

- [x] M0：依赖与配置骨架（7 天规则、版本写死、runes 强制、CSP 插件、WOFF2-only）
- [x] M0：三件套文档、MIT LICENSE、中英 README、父级 `AGENTS.md` 登记
- [x] M0：浏览器验收空状态页、主题与语言切换、构建产物 CSP
- [x] M0：首次提交，建 GitHub 公开仓库 `entropyleap/meme4u` 并推送
- [ ] M1：浏览器逐项验收 DESIGN 第 2 节第 1–5、8–11 条，修复问题
- [ ] M2：Fluent Emoji Flat 托盘、个人贴纸、关于页
- [ ] M3：GIF 管线（DESIGN 5.4）
- [ ] M4：评审、截图验收、响应头、部署（入口待定：独立子域名或 `tools.37degsi.com/meme4u/`）

## 已知问题

- 主 JS 约 130KB（gzip 46KB），M4 再看是否需要拆分
