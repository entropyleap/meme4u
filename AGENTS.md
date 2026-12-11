# meme4u 项目规则

- 设计基座：`docs/DESIGN.md`。所有开发以它为准；改动决策先更新该文档，并登记到“决策记录”。
- 当前进度：`docs/TODO.md` 顶部【当前焦点】是唯一事实来源；阶段定义见 `docs/DESIGN.md` 第 8 节。
- 技术栈：纯前端静态站，无后端；TypeScript strict + Svelte 5 Runes（`compilerOptions.runes: true`）+ Vite + Tailwind CSS v4 + `@lucide/svelte`；部署为静态文件。
- 创始人通过 AI 编写代码，属于编程初学者：解释改动时用直白的语言，避免一次引入过多概念。

## 命令

- 安装依赖：`pnpm install`（Node 24+，见 `.nvmrc`；pnpm 12，见 `packageManager`）
- 本地开发：`pnpm dev`（`127.0.0.1:5175`）
- 类型检查：`pnpm typecheck`；测试：`pnpm test`；构建：`pnpm build`（产物在 `dist/`）
- 阶段完成标准：以上三条全部通过，并按 DESIGN 第 8 节做浏览器验收

## 收尾与接力（跨会话协议，勿删）

- 收尾交接：重开对话或完成阶段节点时，先 `git status`/`git diff` 核对（diff 只看文件级摘要，出现 `.env`/凭证文件即停），再覆盖更新 `docs/TODO.md` 顶部【当前焦点】。只改文档不改代码，不自动 `git commit`
- 开局接力：用户说“接力”时，先读 `docs/TODO.md` 顶部【当前焦点】及指向的 DESIGN 章节，用 3–5 句复述断点、限制条件、第一步动作与验证方式，等用户确认后再写代码

## 硬性规则

- 密钥与部署安全以 `../meta/security-baseline.md` 与本项目 `docs/DESIGN.md` 第 4 节为准；含 IP/SSH 路径的运维手册（`docs/OPS.md`）不入库；同步命令写死绝对源路径，禁止 `./` 配 `--delete`
- 保持纯静态：不新增后端、不新增接收用户文件的接口、不引入会把图片或页面内容发往第三方的脚本（含分析脚本）；图片只在浏览器本地处理
- 只写 Svelte 5 Runes：禁止 `export let`、`$:`、`on:` 指令、`<slot>`、`createEventDispatcher`、为本地 UI 状态建 store
- 所有静态资源同源：字体、emoji 等不走第三方 CDN；CSP 由 `vite.config.ts` 构建时生成，新增资源类型先改 CSP 并登记决策
- 预览与导出共用 `src/lib/render/render.ts` 的 `drawScene`，不要另写一套导出绘制
- 颜色只用 `src/app.css` 的语义令牌；荧光黄 `#FFD400` 只能做“实心底 + 黑字”或“黑黄双色选框/手柄”，不得作为白底上的边框、焦点环或文字色
- 依赖只选发布超过 7 天的版本并写死版本号；不要放宽 `pnpm-workspace.yaml` 的 `minimumReleaseAge`，也不要为通过安装而批准依赖构建脚本，先问创始人
- 不要把代码仓库放进 Syncthing 同步目录；不要在父级产品目录根目录执行 git 写操作
