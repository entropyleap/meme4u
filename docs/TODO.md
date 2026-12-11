# 开发进度

> 阶段定义与已完成里程碑以 `DESIGN.md` 为准；本文件只维护当前焦点、待办队列与已知问题。本文档不记录服务器拓扑或运维手册细节。

## 当前焦点（Active Handoff）

- **阶段锚点**：DESIGN.md 第 8 节 M1 静态图编辑已完成浏览器验收与修复，进入 M2 贴纸与表情
- **Git 状态**：main；公开仓库 `https://github.com/entropyleap/meme4u`
- **代码断点**：M1 验收通过并已修复多项问题（多行顶部/底部字幕自动防裁切、Undo/Redo 保留选中状态、字号滑块按画布宽度自适应上限、375px 窄屏顶栏零横向溢出、Anton 混排中文强制加载思源黑体 900、导出弹窗点遮罩关闭、非图片拖放错误提示）。`pnpm typecheck` 0 错误、`pnpm test` 30 个通过、`pnpm build` 成功
- **避坑备忘**：TypeScript 7 与 svelte-check 不配套，保持 6.x；Tailwind `@theme inline` 里的变量名不能和 `:root` 语义令牌同名（会自引用失效），语义令牌已改为 `--color-text-on-accent`、`--color-status-danger`；字体 CSS 若并进主样式表会让首屏 CSS 变成 131KB gzip，必须保持 `src/lib/font-faces.ts` 异步加载
- **M1 浏览器验收（本机 Chrome 无头模式，构建产物 + CSP）**：800×600 PNG 导入与原分辨率 PNG/JPG 导出一致；中英混排换行与思源黑体加载正常；顶部配文栏自动扩展画布到 800×750 并保持已有图层相对位置；文本框聚焦时 Delete 不误删图层；方向键微调/复制/撤销/重做/删除均正常；SVG 拖放被拒并弹错；双击文字聚焦输入框；375px 窄屏无横向溢出；控制台零报错、零 CSP 违规
- **下一步第一件事**：实现 M2（Fluent Emoji Flat 托盘、个人贴纸 IndexedDB 持久化、关于页许可证）

## 待办队列

- [x] M0：依赖与配置骨架（7 天规则、版本写死、runes 强制、CSP 插件、WOFF2-only）
- [x] M0：三件套文档、MIT LICENSE、中英 README、父级 `AGENTS.md` 登记
- [x] M0：浏览器验收空状态页、主题与语言切换、构建产物 CSP
- [x] M0：首次提交，建 GitHub 公开仓库 `entropyleap/meme4u` 并推送
- [x] M1：浏览器逐项验收 DESIGN 第 2 节第 1–5、8–11 条，修复问题
- [ ] M2：Fluent Emoji Flat 托盘、个人贴纸、关于页
- [ ] M3：GIF 管线（DESIGN 5.4）
- [ ] M4：评审、截图验收、响应头、部署（入口待定：独立子域名或 `tools.37degsi.com/meme4u/`）

## 已知问题

- 主 JS 约 130KB（gzip 46KB），M4 再看是否需要拆分
