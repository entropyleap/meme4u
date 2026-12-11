# meme4u

[English](./README.md) | **简体中文**

> 做个梗图，用完就走。

meme4u 是一个完全在浏览器里运行的梗图与动图制作工具：拖入图片或 GIF，加上文字、表情和自己的贴图，然后导出。没有服务端处理、不上传、不需要账号——你的图片不会离开你的设备。

## 核心特性

- **经典梗图字幕**：一键生成上下字幕，白字黑描边，字号自动适配宽度
- **配文栏**：在图片或 GIF 上方/下方加白色或自定义颜色留白，做现在流行的“配文梗图”
- **自由排版**：文字、表情和图片图层可移动、缩放、旋转、对齐中线；支持撤销和重做
- **表情与个人贴纸**：全套同源按需加载的 Fluent Emoji Flat 表情托盘（分类 + 中英搜索），个人贴纸保存在浏览器本地 IndexedDB
- **GIF 动图编辑**：在 Web Worker 内解码、播放与逐帧合成，导出前预览实际大小，可调尺寸、帧率与颜色数
- **中英混排**：中英文都能正确折行；字体同源打包，导出效果在任何设备上都一致
- **导出**：按原图分辨率导出 PNG 或 JPG，PNG 可直接复制到剪贴板，GIF 本地编码下载
- **中英双语与双主题**：默认跟随浏览器语言与系统浅色/深色主题
- **隐私优先**：纯静态网站，无后端、无第三方 CDN，带构建期严格 CSP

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
