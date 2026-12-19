# meme4u 设计基座

> 本文档是项目的开发基座：所有已确定的产品决策、架构与开发路径以本文档为准。
> 修改决策时，先改本文档，并在末尾“决策记录”中登记。

- 版本：v0.2（V2 AI 加持）
- 日期：2026-12-13
- 状态：V1 已上线，V2 AI 功能开发中（`https://tools.37degsi.com/meme4u/`）

## 1. 产品定义

meme4u 是一个在浏览器里制作梗图（meme）和动图的小工具：导入图片或 GIF，加文字、表情和个人贴图，导出成图片或 GIF。图片只在用户自己的浏览器里处理，**不上传、不保存，用完就走**。

- 标语：中文“做个梗图，用完就走”；英文 “Make a meme. Leave no trace.”
- 目标用户：在桌面浏览器上做梗图的人，中英文用户都有
- 平台优先级：桌面优先；手机能打开、能用即可，第一版不专门优化触控手势
- 开源：GitHub 公开仓库 `entropyleap/meme4u`，MIT 协议

## 2. MVP 范围（V1）

做：

1. 导入：拖拽、`Ctrl/⌘+V` 粘贴、选择文件；支持 PNG / JPG / WebP / GIF / AVIF / BMP；可从空白画布开始。已有画布时，拖入或粘贴的图片作为图片图层加入
2. 上下留白配文栏：画布可加顶部/底部留白（高度、颜色可调），一键“顶部配文”生成白底黑字配文栏；静态图与 GIF 通用
3. 文字层：一键“上下字幕”（白字黑描边、全大写可开关、字号自动适配宽度）；可调字体、字号、颜色、描边颜色与粗细、对齐、行距、文本框宽度；中英混排自动折行
4. 画布交互：选中、拖动、四角等比缩放、文字左右边调宽度、旋转（按住 Shift 以 15° 吸附）；拖动时对齐画布中线的磁吸辅助线（阈值 6px）；双击文字跳到编辑框
5. 图层：选中、复制、删除、上移/下移、隐藏、锁定；撤销/重做
6. 贴纸与表情（M2）：内置 Fluent Emoji Flat 表情托盘（分类 + 搜索，同源按需加载）；用户上传的个人贴纸保存在浏览器本地（IndexedDB），可删除
7. GIF（M3）：导入动图后可播放/暂停/拖动进度；文字与贴纸叠加到每一帧；导出新 GIF（先编码再看实际大小，可调尺寸、帧率、颜色数后重导）
8. 导出：静态图导出 PNG / JPG（按原图分辨率），PNG 可复制到剪贴板；导出弹窗显示预览与实际文件大小
9. 中英双语；浅色 / 深色两套主题，默认跟随系统，可手动切换
10. 快捷键：撤销 `Ctrl/⌘+Z`、重做 `Ctrl/⌘+Shift+Z` 或 `Ctrl/⌘+Y`、复制图层 `Ctrl/⌘+D`、删除 `Delete`/`Backspace`、方向键微调 1px（加 Shift 为 10px）、`Esc` 取消选中
11. 画布有未导出的修改时，关闭页面前提醒

明确不做（V1）：

- 视频转 GIF、多张图片合成 GIF、裁剪与滤镜、文字逐帧动画
- 模板库、分享链接、账号、云端保存、任何服务端处理
- AI 功能（需要密钥就必须有后端，与“纯静态”冲突）

## 3. 技术栈

| 层 | 选择 | 说明 |
| --- | --- | --- |
| 框架 | Svelte 5 Runes + Vite + TypeScript strict | 单页应用，不用 SvelteKit；`svelte.config.js` 开启 `compilerOptions.runes: true` |
| 样式 | Tailwind CSS v4 + `src/app.css` 语义令牌 | 和 Xgrab 一致 |
| 图标 | `@lucide/svelte` | 和 Xgrab 一致 |
| 动效 | CSS transition / `@starting-style` + Canvas 内自绘 | 不引入动效库 |
| 画布 | 自研：Canvas 2D 渲染 + DOM 叠加的选框手柄 | 预览与导出共用 `drawScene` |
| 字体 | Fontsource 自托管：Anton、Noto Sans SC 900（思源黑体粗）、ZCOOL KuaiLe（站酷快乐体） | 中文按 unicode-range 切片，用到哪片下哪片；每款只放一个字重；构建只保留 WOFF2 |
| GIF（M3） | 解码 `gifuct-js`，编码 `gifenc`，二者都在 Web Worker 中运行 | 动手时按 7 天规则确认版本与许可证 |
| 本地存储（M2） | `idb-keyval` | 个人贴纸 |
| Emoji（M2） | Fluent Emoji Flat SVG（MIT） | 放在 `public/` 同源按需加载；关于页附 MIT 许可证文本 |
| 测试 | Vitest；Playwright 截图验收放到 M4 | 纯逻辑模块都有单测 |
| 包管理 | pnpm 12，`minimumReleaseAge: 10080`，依赖版本写死 | 不批准依赖构建脚本 |

## 4. 安全与部署底线

> 通用完整规范见 `../meta/security-baseline.md`，本项目默认继承并在下方补充项目专属要求。

- **密钥三不进**：本项目没有任何密钥。若将来出现，真实密钥只放 `.env*`（已写入 `.gitignore`），严禁写进前端或 `VITE_*` 变量；需要密钥的功能必须先改本文档并引入后端代理。
- **纯静态、零上传**：不新增后端接口；图片、贴纸、草稿只存在用户浏览器内存或 IndexedDB；不引入会把页面内容发往第三方的脚本。
- **同源资源**：字体、emoji、Worker 全部同源，不走第三方 CDN。
- **CSP（构建时生成，`vite.config.ts` 的 `meme4u-csp` 插件）**：`default-src 'self'`；`script-src 'self'` + 防闪烁内联脚本的 sha256；`style-src 'self' 'unsafe-inline'`（Svelte 动态 style 属性需要）；`img-src 'self' blob: data:`；`font-src 'self' data:`；`connect-src 'self' blob: data:`；`worker-src 'self' blob:`；`object-src 'none'`；`base-uri 'none'`；`form-action 'none'`。`frame-ancestors`、HSTS、`Permissions-Policy` 不能写在 meta 里，部署时由 Web 服务器响应头补上（M4）。
- **用户文件处理**：只接受栅格图（拒绝 SVG，防脚本注入）；统一经 `createImageBitmap(..., { imageOrientation: 'from-image' })` 解码（自动修正手机照片方向）；个人贴纸入库前重新编码（顺便去掉 EXIF/GPS）。
- **部署**：构建产物使用相对路径（`base: './'`），可挂独立子域名，也可挂子路径（如 `tools.37degsi.com/meme4u/`），入口在 M4 确定。缓存策略：`assets/*` 长缓存 `immutable`，`index.html` `no-cache`。
- **运维**：含服务器公网 IP / SSH 路径的运维手册写在 `docs/OPS.md`（已在 `.gitignore`）；同步命令写死绝对源路径（禁止 `./` 配 `--delete`）。已启用 CD：合并到 main 且 CI 通过后，由 `.github/workflows/deploy.yml` 在 GitHub Actions 构建并推送 GHCR 镜像；VPS 只同步 compose 文件、拉取固定 `sha` 镜像并重启（详见下方 2026-12-14 与 2026-12-19 决策）。

## 5. 架构与数据流

### 5.1 目录

```
src/
  main.ts            入口；字体样式表异步加载（src/lib/font-faces.ts）
  App.svelte         布局、全局快捷键/粘贴/拖放/关闭提醒
  app.css            Tailwind + 颜色/字号语义令牌 + 组件基础样式
  lib/
    model/           types.ts（文档模型）、history.ts（撤销栈）
    render/          render.ts（drawScene、文字排版、测量）、geometry.ts（命中测试、吸附、角度）、wrap.ts（中英混排折行）
    io/              import.ts（解码与上限）、export.ts（导出/下载/剪贴板）、pick.ts（文件选择、读剪贴板）
    editor.svelte.ts 编辑器状态与所有操作（唯一的状态入口）
    fonts.ts         字体注册表与按文本加载
    i18n.svelte.ts   中英词典（两份词典类型一致，缺词条类型检查报错）
    theme.svelte.ts  主题切换（切换时临时关闭过渡，避免颜色一起闪）
    shortcuts.ts     快捷键映射与“正在输入”判断
    toast.svelte.ts  提示消息
  components/        TopBar、EmptyState、Workspace（画布 + 选框）、AddPanel、Inspector、LayerList、ExportDialog、Toasts、ui/*
```

### 5.2 文档模型

- 文档 = 底图（图片或纯色空白画布）+ 上下留白 + 图层数组（自底向上）。全部坐标、字号、描边都以**原图像素**存储，预览只是整体缩放，所以预览与导出像素级一致。
- 图层只存参数（中心点、旋转、尺寸、文字样式）；位图放在编辑器的资源表里按 id 引用，不进撤销栈。
- 撤销：每次修改前存一份图层快照（很小）；同一字段的连续修改（打字、拖滑块）在 1 秒内合并为一步；拖动/缩放/旋转整个手势只记一步；最多 100 步。
- 修改顶部留白时，所有图层同步下移/上移，保持与底图的相对位置。

### 5.3 渲染

- `drawScene(ctx, doc, options)` 是唯一绘制函数：预览画布按“显示缩放 × 设备像素比”调用，导出按 1:1 调用。
- 文字描边：`lineJoin = 'round'`、`miterLimit = 2`，先以双倍线宽 `strokeText` 再 `fillText`，避免尖角毛刺且描边只露在外侧。
- 字体：绘制和导出前调用 `document.fonts.load(字体描述, 实际文字)`。**必须传入实际文字**，否则中文所在的 unicode-range 切片不会下载，导出会悄悄换成系统字体。中文 fallback 统一落到 Noto Sans SC。
- “刚放上画布”动效在 Canvas 内绘制（见 6.4），只影响预览，导出不受影响。

### 5.4 GIF 管线（M3，先定方案）

- 导入前先读文件头里的逻辑尺寸和帧数做内存预算（宽 × 高 × 4 × 帧数）；超出预算时提示“缩小到 N px 或抽帧后继续编辑”，而不是先解码再报错。
- 解码在 Worker 内进行；按 disposal（处置方式）合成完整帧；帧延迟 ≤ 10ms 按浏览器惯例视为 100ms。
- 导出：主线程分批渲染帧（每批之间让出主线程，进度条和取消按钮保持可用），以可转移的 ArrayBuffer 交给编码 Worker；可随时取消。
- 编码：透明 GIF 使用 `rgba4444` + `oneBitAlpha` + 透明索引；提供颜色数 64 / 128 / 256；调色板策略在 M3 实测后定（全局或采样调色板，避免逐帧调色板导致闪烁）。
- 抽帧时把被丢弃帧的延迟累加到保留帧上，保持总时长不变。

### 5.5 资源上限

| 项 | 上限 | 说明 |
| --- | --- | --- |
| 导入文件 | 50 MB | 超出直接提示 |
| 底图最长边 | 8192 px | 超出自动等比缩小并提示 |
| 图片图层最长边 | 2048 px | 加入时缩小 |
| 个人贴纸（M2） | 最长边 1024 px，重新编码为 PNG 后入库 | 最多 60 张，单张编码后 ≤ 5 MB，总容量 ≤ 60 MB |
| GIF（M3） | 最多 300 帧、最长边 1080 px、解码内存预算 160 MB | 超出时预检弹窗建议缩至 ≤ 600 px / 抽帧后打开，保持总时长不变 |

## 6. 界面设计

### 6.1 视觉方向

题材来自梗图本身：白字黑描边、模切贴纸。选框和手柄要叠在任意图片上都看得清，所以用**黑黄双色**；这个荧光黄顺便作为全站唯一的强调色。其余界面保持中性灰，避免干扰对图片本身颜色的判断。大胆只用在一处：空状态的“贴纸梗图”和“贴纸落下”的动作，其余界面安静克制。

### 6.2 颜色令牌（`src/app.css`，对比度已实测）

| 语义 | 浅色 | 深色 | 用途 |
| --- | --- | --- | --- |
| `bg-desk` | `#E8E9EC` | `#1B1C1F` | 工作区底色 |
| `bg-panel` | `#FFFFFF` | `#232428` | 面板、弹窗 |
| `bg-subtle` | `#F1F2F4` | `#2D2F33` | 悬停、选中行、分段器底 |
| `text` | `#000000` | `#F4F5F7` | 正文 |
| `text-secondary` | `#5A5F69` | `#A3A8B1` | 次要文字 |
| `border-control` | `#7A7F88` | `#868B94` | 输入框等控件边界 |
| `border-separator` | `#E1E3E7` | `#34363B` | 分隔线（装饰性） |
| `accent-solid` / `text-on-accent` | `#FFD400` / `#000000` | 同左 | 主按钮、选框、拖放高亮 |
| `status-danger` | `#D7263D` | `#FF6B7A` | 删除、错误 |
| `focus` | `#000000` | `#FFD400` | 键盘焦点环 |

实测对比度：次要文字在所有浅色底上 ≥ 5.28:1，深色底上 ≥ 5.62:1；控件边界浅色 ≥ 3.59:1，深色 ≥ 3.92:1；黄底黑字 14.67:1。**黄色在白底上只有 1.43:1**，所以硬性规定：黄色只能做“实心底 + 黑字”或“黑黄双色选框/手柄/辅助线”，不得作为白底上的边框、焦点环或文字色。

### 6.3 字体与布局

- 界面文字：系统字体栈（system-ui / PingFang SC / 微软雅黑 / Noto Sans CJK SC），界面字号 14px，标签 13px，说明 12px，均用 rem。
- 品牌字与空状态标题：Anton（即编辑器里的 meme 字体，不额外加载）；中文回落到思源黑体粗。
- 桌面布局（≥ 1024px）：顶栏 56px；左栏 240px（添加、快捷键）；中间工作区（画布居中、透明格底）；右栏 296px（属性面板 + 图层列表）。窄屏：画布在上，面板依次堆叠在下方滚动。
- 空状态：整个工作区可放置文件；中间是一张微倾斜的“模切贴纸”，内容是一张梗图模板，上下两行白字黑描边写着“把图片或 GIF / 拖进来”；拖入文件时贴纸变成黄底黑字“松手即可打开”。下方：选择文件（主按钮）、粘贴、空白画布，以及隐私说明。

### 6.4 动效（数值按 better-motion）

| 场景 | 动效 |
| --- | --- |
| 按钮按下 | 缩小到 0.96，150ms，ease-out；禁用状态不缩 |
| 图层刚放上画布 | 从 1.06 落到 1，投影由大收小，300ms，`cubic-bezier(0.2,0,0,1)` 近似；只在预览中 |
| 空状态首次出现 | 贴纸同样“落下”；按钮行与隐私说明依次淡入上移（12px、模糊 4px、间隔 100ms） |
| 导出弹窗 | 进入 350ms（缩放 0.98 + 淡入），退出 150ms（缩到 0.99） |
| 导出/复制完成 | 图标淡变为对勾：缩放 0.25→1、模糊 4px→0、透明度 0→1，300ms |
| 提示消息 | 250ms 淡入 + 上移 8px |
| 拖动、缩放、旋转 | 不加动画，跟手 |
| 悬停 | 只在 `(hover: hover)` 设备上变背景色，150ms |
| 系统开启“减弱动态效果” | 位移、缩放、模糊全部去掉，只保留淡入淡出；按下缩放保留 |
| 主题切换 | 切换瞬间关闭所有过渡，避免颜色一起闪 |

### 6.5 无障碍底线

- 每个拖拽操作都有键盘或输入框替代：属性面板可直接填 X/Y、尺寸、旋转；图层列表与属性面板提供上移/下移；方向键微调。
- 焦点用 `:focus-visible`，2px 实线；弹窗用原生 `<dialog>` + `showModal()`；图标按钮都有 `aria-label`。
- 快捷键在输入框、文本框、下拉框、滑块获得焦点时让位给原生编辑；粘贴只在剪贴板里有图片时才拦截。
- 提示消息放在常驻的 `role="status"` 区域；错误不会自动消失。

## 7. 文案

- 界面语言：中英双语，默认跟随浏览器语言（`zh*` 用中文，其余英文），手动切换后记在 `localStorage`，同步 `<html lang>` 与页面标题。
- 文案原则：动词开头、说清结果；错误说明发生了什么、下一步怎么做；不道歉、不卖弄。所有文案集中在 `src/lib/i18n.svelte.ts`。

## 8. 开发路径

每个阶段的完成标准都包括：`pnpm typecheck`、`pnpm test`、`pnpm build` 全部通过，再加各阶段自己的验收。

| 阶段 | 内容 | 验收 | 状态 |
| --- | --- | --- | --- |
| M0 仓库与骨架 | 依赖与配置；三件套文档、LICENSE、中英 README；颜色令牌与主题切换、i18n 骨架、空状态页、CSP；父级 `AGENTS.md` 登记；建 GitHub 公开仓库并推送 | 本地打开空状态页，主题与语言都能切换；构建产物无 CSP 报错 | 已完成 |
| M1 静态图编辑 | 导入、文档模型、渲染器、上下留白配文栏、文字层与上下字幕预设、选框（移动/缩放/旋转/磁吸）、属性面板、图层列表、撤销/重做、快捷键、导出 PNG/JPG 与复制、关闭提醒 | 做出一张经典上下字幕梗图和一张顶部配文图；导出分辨率与原图一致；中文字体没有被替换 | 已完成 |
| M2 贴纸与表情 | Fluent Emoji Flat 托盘（分类 + 搜索）、个人贴纸本地保存与删除、关于页（许可证与署名） | 刷新后个人贴纸仍在；emoji 不发起任何第三方请求 | 已完成 |
| M3 GIF | 预算预检、Worker 解码与帧合成、播放与时间轴、分批渲染 + Worker 编码（透明、调色板、可取消）、导出弹窗（尺寸/帧率/颜色数） | 带透明、带局部帧的 GIF 导出后不花屏，总时长不变；编码时界面不卡 | 已完成 |
| M4 打磨上线 | better-interface 整体评审、无障碍与对比度实测、浏览器多端截图验收、响应头与缓存策略、部署 | 线上可访问，无 CSP 报错，375px 无横向溢出 | 已完成 |

### 5.6 BYOK 域名与人机验证
- 预设服务商主机（DeepSeek / OpenRouter / SiliconFlow / OpenAI / DashScope）及 `BYOK_EXTRA_HOSTS` 里的主机可信，免验证。
- 其他域名视为"自定义"：必须是 HTTPS、443 端口、无账号密码，且每次请求带通过校验的 Cloudflare Turnstile token，才会经 `safeFetch`（连接时拦截私网/保留地址）外呼。未配置 `TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY` 时，自定义域名一律 400 `BYOK_HOST_NOT_ALLOWED`，设置页给出提示。
- 前端：`src/lib/human-check.ts` 的 `humanCheckRequirement` 判断是否需要验证（none / required / unavailable），`HumanCheck.svelte` 懒加载 Turnstile 脚本（`appearance: interaction-only`），token 一次性使用，请求前由 `ai.svelte.ts` 取走。站点密钥运行时由服务端注入，不用构建期变量。
- 预设主机列表在服务端、前端各一份，`human-check.test.ts` 校验两者及 UI 预设一致。

## 决策记录

| 日期 | 决策 | 理由（含为什么不用其他方案） |
| --- | --- | --- |
| 2026-12-10 | 纯前端静态站，不要后端 | 需求是“用完就走、不在服务器存图”；Canvas、GIF 编解码、下载、剪贴板都能在浏览器内完成；服务器零计算，安全面最小。需要密钥的功能（AI）才需要后端，V1 不做 |
| 2026-12-10 | Svelte 5 Runes + Vite，不用 SvelteKit | 只有一个页面，SvelteKit 的路由与适配器用不上；和 Xgrab 前端栈一致 |
| 2026-12-10 | 画布自研（Canvas 2D + DOM 手柄），不用 Fabric / Konva | GIF 导出要逐帧重画，自研渲染让预览与导出共用一个函数；Fabric 体积大且对象模型不适合逐帧导出；Konva 可作为退路 |
| 2026-12-10 | GIF 第一版只做“在现有 GIF 上加字” | 创始人选择；多图合成、视频转 GIF 放到以后。视频转 GIF 将来用 WebCodecs，不用 ffmpeg.wasm（约 30MB 且需要 COOP/COEP 响应头） |
| 2026-12-10 | 桌面优先；中英双语；浅色与深色两套主题 | 创始人选择 |
| 2026-12-10 | Emoji 用 Fluent Emoji Flat（MIT） | 创始人选择。比 Twemoji（CC-BY 4.0，需要显著署名，原仓库已归档）省心；MIT 仍需附许可证文本，放在关于页。全套同源按需加载，不只放几百个精选，以保留完整搜索 |
| 2026-12-10 | 不提供 Impact，英文 meme 字体用 Anton | Impact 是微软商业字体，不能在网站上分发；Anton 为 OFL 协议，风格接近 |
| 2026-12-10 | 中文字体用 unicode-range 切片，不做“常用字子集单文件” | 用户输入的字是任意的，子集外的字导出时会悄悄换成系统字体；切片只下载用到的部分。磁盘上多几 MB 对静态站无影响；控制手段是每款只放一个字重 |
| 2026-12-10 | 构建只保留 WOFF2；字体样式表异步加载 | 所有目标浏览器都支持 WOFF2，去掉 WOFF 后 `dist` 从 8.7MB 降到 4.2MB；约 200 条 `@font-face` 规则单独成文件，主样式表 gzip 后约 7KB，不阻塞首屏 |
| 2026-12-10 | 荧光黄只做实心底配黑字或黑黄双色选框 | 实测黄在白底上对比度 1.43:1，低于 WCAG 非文本 3:1 |
| 2026-12-10 | 采纳另一位 agent 审核的大部分意见 | 已并入本文档：GIF 内存预算与 Worker 解码、分批编码与取消、透明与调色板细节、`fonts.load` 必须传文字、emoji 同源、CSP 与 `base: './'` 前置到 M0、找回“上下留白配文栏”、快捷键让位输入框、描边 `lineJoin`、中线磁吸、拒绝 SVG 上传并重新编码、关闭页面提醒、缓存策略 |
| 2026-12-10 | 个人贴纸最长边 1024px，不降到 512px | 大图上放大贴纸时 512px 会模糊；IndexedDB 容量充裕 |
| 2026-12-10 | 依赖版本写死，TypeScript 用 6.x | 与 Xgrab 前端一致；svelte-check 搭配 TS 6 使用 |
| 2026-12-11 | GIF 编码采用多帧采样全局调色板 + 逐帧背压流式写入 | 采样至多 10 帧生成全局调色板避免逐帧闪烁且减小体积；透明 GIF 用 `rgba4444` + `oneBitAlpha` + `dispose: 2`；主线程逐帧让出与 Worker ack 背压避免卡顿与 OOM |
| 2026-12-11 | 与同域兄弟工具 Xgrab 共享主题/语言偏好、顶栏切换入口及同源 IndexedDB 媒体交接 | 保持 meme4u 荧光黄主按钮特色，与 Xgrab 统一浅/深背景色阶、2px 圆角规范与 56px 顶栏设计；读写共享 `tools37-theme` / `tools37-locale`（兼容旧键）；收到 `?from=xgrab` 时从同源 IndexedDB（`tools37-handoff`）取出图片或 GIF 并立即清空，零外联请求、不放宽 CSP |
| 2026-12-13 | V2 引入可选 AI 加持（看图写梗 + 一句话生图成梗）与零依赖 Node 24 轻量后端代理（混合免费额度 + BYOK） | 创始人决策：手动编辑仍 100% 本地完成不上传；仅当用户主动点击 AI 功能时，通过同源 `/api/ai/*` 调用 OpenAI 兼容接口（支持 OpenRouter / 硅基流动 / 通义千问 / OpenAI 等，生图兼容 `/images/generations` 与 `/chat/completions` 图像模态）。后端用 Node 24 原生 `node:http` + `fetch` 实现，零新增 npm 依赖；默认额度配单 IP 速率/每日限额、全站每日总熔断上限、并发信号量与可选 Turnstile 防刷；BYOK Key 仅存浏览器 `localStorage`，经后端 SSRF 防护（HTTPS + 禁私网/回环 IP + 禁日志）透传，解决浏览器 CORS 且不放宽前端 CSP |
| 2026-12-14 | 启用 CD：合并到 main → CI 通过后自动部署到 VPS | 创始人选择（Shane）。`.github/workflows/deploy.yml` 在 main 的 CI 成功后触发，手动 `workflow_dispatch` 也要求该提交在 main 上最新一次 CI 成功；部署密钥放 GitHub Secrets（`VPS_HOST`、`VPS_USER`、`VPS_DEPLOY_KEY`、`VPS_KNOWN_HOSTS`），不进仓库；以非 root 用户 `deploy` 登录，主机指纹固定校验，不用 ssh-keyscan |
| 2026-12-19 | 生产交付改为 GHCR 镜像化：GitHub Actions 构建并推送 `sha` 镜像，VPS 只拉取运行，不再现场构建 | 减少 2C4G VPS 现场安装与构建的资源争抢，让部署版本与 CI/CD 记录中的 commit 明确对应，并把回滚简化为切换 `MEME4U_IMAGE` 到上一版镜像；GHCR 登录使用 workflow 短期 token，VPS 上只放临时 `DOCKER_CONFIG`，不长期保存 registry token |
| 2026-12-19 | GHCR 与 VPS 镜像保留策略定为最近 5 个 sha 版本，并在 `docs/ROLLBACK.md` 固化一页回滚手册 | 保留足够版本覆盖近期秒级回滚，同时避免小磁盘与 registry 无限增长；清理只在健康检查通过后执行，失败部署不减少可回退资产 |
