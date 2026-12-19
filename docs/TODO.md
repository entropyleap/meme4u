# 开发进度

> 阶段定义与已完成里程碑以 `DESIGN.md` 为准；本文件只维护当前焦点、待办队列与已知问题。本文档不记录服务器拓扑或运维手册细节。

## 当前焦点（Active Handoff）

- **阶段锚点**：V2 AI 做梗图功能开发与验收完成（AI 看图写梗 + AI 一句话生图成梗 + 混合免费额度与 BYOK 设置），待上线后在服务器 `.env.production` 填入真实 API Key 开启站点免费额度
- **Git 状态**：main；公开仓库 `https://github.com/entropyleap/meme4u`；多阶段 `node:24-alpine` 容器（同时托管静态产物与零依赖 `/api/ai/*` 代理）
- **代码断点**：无半成品。`pnpm typecheck` 0 错误、`pnpm test` 10 文件 48 个测试全通过、`pnpm build` 成功；无头 Chrome 端到端实测通过（320px 零溢出、AI 一句话生图并自动套用中文字幕、AI 看图写 4 条梗一键切换、AI 设置预设切换、控制台 0 报错）
- **部署状态**：`https://tools.37degsi.com/meme4u/` 运行独立只读非 root `node:24-alpine` 容器（`127.0.0.1:8789`），由共享边缘反代透传真实访客 IP（`CF-Connecting-IP`）用于限流与每日额度分桶；`.env.production` 仅宿主机 `600` 权限存放、通过 `env_file` 启动注入。部署改为 GHCR 镜像化 CD：合并到 main 且 CI 通过后，`.github/workflows/deploy.yml` 在 GitHub Actions 构建并推送 `ghcr.io/entropyleap/meme4u:sha-<shortsha>`，VPS 只同步 compose 文件、拉取固定镜像并重启（需在仓库 Secrets 配置 `VPS_HOST`、`VPS_USER`=deploy、`VPS_DEPLOY_KEY`、`VPS_KNOWN_HOSTS`；以非 root 用户 deploy 部署）；`.env.production` 只留在服务器，回滚通过切换 `MEME4U_IMAGE` 到上一版镜像完成
- **避坑备忘**：TypeScript 保持 6.x；Tailwind `@theme inline` 里的变量名不能和 `:root` 语义令牌同名；全站统一 `2px` 圆角；CJK 字体按需加载（`src/lib/fonts.ts`）；组件键盘事件处理后需 `stopPropagation()` 并在全局 `onKeydown` 检查 `event.defaultPrevented`；BYOK 代理必须保持 `server/ssrf.ts` 的 HTTPS 与私网/回环 IP 拦截
- **下一步第一件事**：在服务器 `/opt/meme4u/.env.production` 填入 OpenAI 兼容服务商 Key 与模型名并重启容器，立即启用站点免费 AI 额度（未填前访客已可用自带 Key 模式）

## 待办队列

- [x] M0–M4：静态图/GIF 编辑、Fluent Emoji 托盘、个人贴纸、无障碍打磨与上线
- [x] 同域联动与视觉统一：与 Xgrab 共享主题/语言偏好、2px 圆角、顶栏切换器、IndexedDB 交接、1200×630 OG 卡片
- [x] V2 AI 做梗图：零依赖 Node 24 后端代理（OpenAI 兼容看图写梗 + 标准/OpenRouter 双协议生图 + SSRF 防护 + 单 IP/全站日额度与并发限流）
- [x] V2 AI 前端体验：空状态页 AI 一句话生图栏、编辑器左栏 AI 看图写 4 条梗与一键撤销套用、BYOK 预设与本地 Key 设置弹窗

## 已知问题

- 站点免费 AI 额度默认关闭，需在服务器 `.env.production` 填入 `AI_API_KEY`（及 `AI_IMAGE_MODEL`）并重启容器后生效；未填时前端自动引导用户使用自带 Key（BYOK）
