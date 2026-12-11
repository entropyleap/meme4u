# meme4u

[English](./README.md) | **简体中文**

> 做个梗图，用完就走。

meme4u 是一个完全在浏览器里运行的梗图制作工具：拖入图片或 GIF，加上文字、表情和自己的贴图，然后导出。没有服务端处理、不上传、不需要账号——你的图片不会离开你的设备。

> 状态：早期开发中。正在完成静态图编辑；表情、个人贴纸和 GIF 编辑随后推出。

## 核心特性

- **经典梗图字幕**：一键生成上下字幕，白字黑描边，字号自动适配宽度
- **配文栏**：在图片上方或下方加白色留白，做现在流行的“配文梗图”
- **自由排版**：文字和图片图层可移动、缩放、旋转、对齐中线；支持撤销和重做
- **中英混排**：中英文都能正确折行；字体随网站提供，导出效果在任何设备上都一致
- **导出**：按原图分辨率导出 PNG 或 JPG，也可以直接复制到剪贴板
- **中英双语界面**：默认跟随浏览器语言
- **浅色与深色主题**
- **隐私优先**：纯静态网站，没有后端；图片只在本地处理，绝不上传

计划中：表情托盘（Fluent Emoji Flat）、保存在浏览器本地的个人贴纸、在 GIF 动图上加字。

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

生产构建输出到 `dist/`，是使用相对路径的纯静态文件，可以挂在域名根目录，也可以挂在子路径下。

## 字体与许可证

- [Anton](https://fonts.google.com/specimen/Anton)、[Noto Sans SC](https://fonts.google.com/noto/specimen/Noto+Sans+SC)（思源黑体）和 [ZCOOL KuaiLe](https://fonts.google.com/specimen/ZCOOL+KuaiLe)（站酷快乐体）通过 [Fontsource](https://fontsource.org/) 打包，采用 SIL Open Font License 1.1。

## 许可证

[MIT](./LICENSE)
