# meme4u

[English](./README.md) | **简体中文**

> 做个梗图，用完就走。

meme4u 是一个梗图与动图制作工具：拖入图片或 GIF，加上文字、表情和自己的贴图，然后导出。日常编辑和导出完全在浏览器里完成，不上传、不需要账号——你的图片不会离开你的设备。唯一的例外是可选的 AI 功能，它会经过 meme4u 自带的轻量 Node 服务端（见下文「AI 后端」）。

## 核心特性

- **经典梗图字幕**：一键生成上下字幕，白字黑描边，字号自动适配宽度
- **配文栏**：在图片或 GIF 上方/下方加白色或自定义颜色留白，做现在流行的“配文梗图”
- **自由排版**：文字、表情和图片图层可移动、缩放、旋转、对齐中线；支持撤销和重做
- **表情与个人贴纸**：全套同源按需加载的 Fluent Emoji Flat 表情托盘（分类 + 中英搜索），个人贴纸保存在浏览器本地 IndexedDB
- **GIF 动图编辑**：在 Web Worker 内解码、播放与逐帧合成，导出前预览实际大小，可调尺寸、帧率与颜色数
- **中英混排**：中英文都能正确折行；字体同源打包，导出效果在任何设备上都一致
- **导出**：按原图分辨率导出 PNG 或 JPG，PNG 可直接复制到剪贴板，GIF 本地编码下载
- **中英双语与双主题**：默认跟随浏览器语言与系统浅色/深色主题
- **隐私优先**：编辑和导出都在浏览器本地完成、不上传；只有可选的 AI 请求会经过同源的轻量 Node 服务端代理（自定义 BYOK 地址需通过 Turnstile 验证）。无第三方 CDN，带构建期严格 CSP

## 技术栈

- Svelte 5 + Runes
- Vite
- Tailwind CSS v4
- TypeScript strict
- Canvas 2D

## 本地运行

环境要求：

- Node.js 24+
- pnpm 12+（建议通过 Corepack 启用）

```bash
git clone https://github.com/entropyleap/meme4u.git
cd meme4u
corepack enable
pnpm install
pnpm dev
```

然后打开 http://127.0.0.1:5175 。

## 检查与构建

```bash
pnpm typecheck
pnpm test
pnpm build
```

生产构建输出到 `dist/`，是使用相对路径的纯静态文件，可以挂在域名根目录，也可以挂在子路径下（如 `/meme4u/`）。

## AI 后端：BYOK 地址与 Turnstile

- 预设服务商（DeepSeek、OpenRouter、SiliconFlow、OpenAI、DashScope）无需人工验证。
- 在 AI 设置里手动填写的自定义 API Base URL，每次请求都要先通过 Cloudflare Turnstile 验证；并且仍须是 443 端口的 HTTPS、不带凭据，服务端在连接时会拦截内网/保留地址。
- 服务端需同时设置 `TURNSTILE_SITE_KEY`（公开，运行时读取并注入页面，不需要构建期变量）和 `TURNSTILE_SECRET_KEY`。未设置时自定义地址会被拒绝，设置页会给出提示。
- `BYOK_EXTRA_HOSTS`（可选，逗号分隔的主机名）允许运维在不经过 Turnstile 的情况下信任额外主机。

## 部署

合并到 `main` 后自动部署：`main` 上的 CI 成功后，`.github/workflows/deploy.yml` 在 GitHub Actions 构建 Docker 镜像并推送到 GHCR（`ghcr.io/entropyleap/meme4u:sha-<shortsha>`），随后只把 `docker-compose.prod.yml` 同步到 VPS 的 `/opt/meme4u/`，拉取这个固定镜像、重启容器，并带重试检查 `http://127.0.0.1:8789/healthz`。只有健康检查通过后才更新 `latest` 标签。

- 手动运行（`workflow_dispatch`）只能在 `main` 上，且要求该提交最新一次 CI 成功。
- 需要的仓库 Secrets：`VPS_HOST`、`VPS_USER`（非 root 部署用户 `deploy`）、`VPS_DEPLOY_KEY`（该用户的私钥）、`VPS_KNOWN_HOSTS`（固定主机指纹）。任一项缺失、`VPS_USER` 为 `root` 或主机指纹不匹配时，部署直接失败。
- GHCR 登录使用 workflow 短期的 `GITHUB_TOKEN`；在 VPS 上只写入临时 `DOCKER_CONFIG` 目录用于本次 pull，结束后删除，不在服务器长期保存 registry token。
- 服务器准备：`/opt/meme4u`（含 `.env.production`）归 `deploy` 所有，`deploy` 在 `docker` 组，部署公钥写入 `deploy` 的 `authorized_keys`。流程不使用 `sudo`。
- `.env.production` 只保留在服务器。workflow 不再同步整仓源码，也不再让 VPS 现场构建生产镜像。
- 回滚到此前已拉取镜像：`cd /opt/meme4u && MEME4U_IMAGE=ghcr.io/entropyleap/meme4u:sha-<previous> docker compose -f docker-compose.prod.yml up -d`，然后重新做健康检查。

## 自托管安全与缓存响应头示例

`index.html` 已内置构建期生成的 CSP meta；生产 Web 服务器 / 反向代理建议补充边缘安全响应头与分级缓存策略：

```caddyfile
header {
    X-Content-Type-Options "nosniff"
    X-Frame-Options "DENY"
    Referrer-Policy "no-referrer"
    Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()"
    Strict-Transport-Security "max-age=31536000; includeSubDomains"
}
@immutable path /assets/* /emoji/svg/*
header @immutable Cache-Control "public, max-age=31536000, immutable"
@html path / /index.html
header @html Cache-Control "no-cache"
```

## 资源与许可证

- [Anton](https://fonts.google.com/specimen/Anton)、[Noto Sans SC](https://fonts.google.com/noto/specimen/Noto+Sans+SC)（思源黑体）和 [ZCOOL KuaiLe](https://fonts.google.com/specimen/ZCOOL+KuaiLe)（站酷快乐体）通过 [Fontsource](https://fontsource.org/) 打包，采用 SIL Open Font License 1.1。
- [Microsoft Fluent Emoji（Flat 扁平版）](https://github.com/microsoft/fluentui-emoji) SVG 同源打包，采用 MIT 协议（`Copyright (c) Microsoft Corporation`）。
- GIF 编解码使用 `gifuct-js` 与 `gifenc`（MIT）；本地贴纸存储使用 `idb-keyval`（Apache-2.0）。

## 许可证

[MIT](./LICENSE)
