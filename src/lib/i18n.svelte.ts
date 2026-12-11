export type Locale = 'en' | 'zh';

const SHARED_STORAGE_KEY = 'tools37-locale';
const STORAGE_KEY = 'meme4u-locale';

const en = {
  'meta.title': 'meme4u — Make a meme. Leave no trace.',
  'brand.tagline': 'Make a meme. Leave no trace.',
  'nav.toolsSwitcher': 'Switch tool',
  'locale.toZh': 'Switch to Chinese',
  'locale.toEn': 'Switch to English',
  'theme.toLight': 'Switch to light theme',
  'theme.toDark': 'Switch to dark theme',

  'action.undo': 'Undo',
  'action.redo': 'Redo',
  'action.new': 'New',
  'action.export': 'Export',
  'action.about': 'About & licenses',
  'action.dismiss': 'Dismiss',
  'confirm.new': 'Start over? Changes you haven’t exported will be lost.',

  'empty.title': 'Drop an image or GIF here',
  'empty.chooseFile': 'Choose file',
  'empty.paste': 'Paste',
  'empty.blank': 'Blank canvas',
  'empty.hint': 'You can also press {mod}+V to paste an image.',
  'empty.privacy': 'Images are processed in your browser and never uploaded.',
  'drop.open': 'Release to open',
  'drop.addLayer': 'Release to add as an image layer',

  'add.heading': 'Add',
  'add.text': 'Text',
  'add.memeCaptions': 'Top & bottom text',
  'add.topCaption': 'Caption bar',
  'add.image': 'Image',
  'add.shortcuts': 'Shortcuts',

  'tray.emoji': 'Emoji',
  'tray.stickers': 'My stickers',
  'emoji.search': 'Search emoji…',
  'emoji.loading': 'Loading emoji…',
  'emoji.failed': 'Could not load emoji.',
  'emoji.empty': 'No matching emoji.',
  'emoji.cat.all': 'All',
  'emoji.cat.smileys': 'Smileys',
  'emoji.cat.people': 'People',
  'emoji.cat.animals': 'Animals',
  'emoji.cat.food': 'Food',
  'emoji.cat.travel': 'Travel',
  'emoji.cat.activities': 'Activity',
  'emoji.cat.objects': 'Objects',
  'emoji.cat.symbols': 'Symbols',
  'emoji.cat.flags': 'Flags',
  'stickers.upload': 'Upload sticker',
  'stickers.empty': 'Stickers you save stay in this browser.',
  'stickers.count': '{count} / {max}',
  'stickers.delete': 'Delete sticker {name}',
  'stickers.saved': 'Sticker saved locally.',
  'stickers.countLimit': 'Sticker library is full ({max} max). Delete one first.',
  'stickers.sizeLimit': 'This sticker is too large after encoding. Pick a smaller image.',
  'stickers.totalLimit': 'Local sticker storage is full. Delete some stickers first.',
  'stickers.storageFailed': 'Could not save sticker in this browser.',

  'about.title': 'About meme4u',
  'about.close': 'Close',
  'about.summary': 'Browser-based meme and GIF editor. All processing happens locally; images never leave your device.',
  'about.repo': 'Source on GitHub',
  'about.licenses': 'Open-source licenses',
  'about.licenseMeme4u': 'meme4u — MIT License (Copyright © 2026 entropyleap)',
  'about.licenseEmoji': 'Microsoft Fluent Emoji (Flat) — MIT License',
  'about.licenseFonts': 'Fonts — Anton, Noto Sans SC & ZCOOL KuaiLe (SIL OFL 1.1)',
  'about.licenseLibs': 'Libraries — Svelte, Vite, Tailwind CSS, Lucide, gifuct-js, gifenc (MIT); idb-keyval (Apache-2.0)',
  'shortcut.undo': 'Undo',
  'shortcut.redo': 'Redo',
  'shortcut.duplicate': 'Duplicate layer',
  'shortcut.delete': 'Delete layer',
  'shortcut.nudge': 'Move 1 px, with Shift 10 px',
  'shortcut.paste': 'Paste image',

  'defaults.text': 'Your text',
  'defaults.top': 'Top text',
  'defaults.bottom': 'Bottom text',
  'defaults.caption': 'When the meme writes itself',

  'inspector.canvas': 'Canvas',
  'inspector.text': 'Text',
  'inspector.image': 'Image',
  'field.content': 'Text',
  'field.font': 'Font',
  'field.size': 'Size',
  'field.boxWidth': 'Box width',
  'field.lineHeight': 'Line height',
  'field.align': 'Alignment',
  'align.left': 'Align left',
  'align.center': 'Align center',
  'align.right': 'Align right',
  'field.uppercase': 'All caps',
  'field.fill': 'Text color',
  'field.stroke': 'Outline color',
  'field.strokeWidth': 'Outline width',
  'field.x': 'X',
  'field.y': 'Y',
  'field.rotation': 'Rotation',
  'field.width': 'Width',
  'field.height': 'Height',
  'field.bgColor': 'Background',
  'field.padTop': 'Top bar',
  'field.padBottom': 'Bottom bar',
  'field.padColor': 'Bar color',
  'canvas.replace': 'Replace image',
  'canvas.size': '{width} × {height} px',
  'canvas.label': 'Meme preview',

  'layer.heading': 'Layers',
  'layer.empty': 'Text and images you add show up here.',
  'layer.image': 'Image',
  'layer.untitled': 'Empty text',
  'layer.show': 'Show {name}',
  'layer.hide': 'Hide {name}',
  'layer.lock': 'Lock {name}',
  'layer.unlock': 'Unlock {name}',
  'layer.forward': 'Bring forward',
  'layer.backward': 'Send backward',
  'layer.duplicate': 'Duplicate',
  'layer.delete': 'Delete',

  'export.title': 'Export',
  'export.format': 'Format',
  'export.quality': 'Quality',
  'export.download': 'Download',
  'export.downloaded': 'Downloaded',
  'export.copy': 'Copy image',
  'export.copied': 'Copied',
  'export.rendering': 'Rendering…',
  'export.close': 'Close',
  'export.meta': '{width} × {height} px · {size}',
  'export.preview': 'Export preview',
  'export.failed': 'Could not create the image. Try again.',
  'export.copyFailed': 'The browser blocked clipboard access. Download the image instead.',
  'export.scale': 'Size',
  'export.fps': 'Frame rate',
  'export.fpsFull': 'Original',
  'export.fpsHalf': 'Half (1/2)',
  'export.fpsThird': 'Third (1/3)',
  'export.colors': 'Colors',
  'export.encoding': 'Encoding GIF… {percent}%',
  'export.cancel': 'Cancel',
  'export.cancelled': 'Encoding cancelled.',
  'export.retry': 'Encode again',
  'export.gifMeta': '{width} × {height} px · {frames} frames · {size}',

  'gif.play': 'Play GIF',
  'gif.pause': 'Pause GIF',
  'gif.frame': 'Frame {current} / {total}',
  'gif.scrubber': 'GIF frame',
  'gif.budgetTitle': 'Large GIF detected',
  'gif.budgetDesc': 'This GIF is {width} × {height} px with {frames} frames (~{mb} MB uncompressed), which may slow down or crash the browser.',
  'gif.budgetPlan': 'Resize to {width} × {height} px ({frames} frames, same playback duration) to edit smoothly?',
  'gif.budgetConfirm': 'Resize & open',
  'gif.budgetCancel': 'Cancel',
  'gif.decodeFailed': 'Could not decode this GIF. The file may be damaged.',

  'notice.gifStatic': 'GIF animation editing is coming next. For now only the first frame is used.',
  'notice.downscaled': 'Large image scaled down to {width} × {height} px.',
  'error.unsupported': 'This file type isn’t supported. Use PNG, JPG, WebP, GIF, AVIF or BMP.',
  'error.tooLarge': 'This file is over 50 MB. Pick a smaller one.',
  'error.decodeFailed': 'This image couldn’t be opened. The file may be damaged.',
  'error.clipboardEmpty': 'No image found on the clipboard.',
  'error.clipboardDenied': 'The browser blocked clipboard access. Press {mod}+V instead.',
} as const;

export type MessageKey = keyof typeof en;

const zh: Record<MessageKey, string> = {
  'meta.title': 'meme4u — 做个梗图，用完就走',
  'brand.tagline': '做个梗图，用完就走',
  'nav.toolsSwitcher': '切换工具',
  'locale.toZh': '切换到中文',
  'locale.toEn': '切换到英文',
  'theme.toLight': '切换到浅色主题',
  'theme.toDark': '切换到深色主题',

  'action.undo': '撤销',
  'action.redo': '重做',
  'action.new': '新建',
  'action.export': '导出',
  'action.about': '关于与许可证',
  'action.dismiss': '关闭',
  'confirm.new': '重新开始？还没导出的修改会丢失。',

  'empty.title': '把图片或 GIF 拖进来',
  'empty.chooseFile': '选择文件',
  'empty.paste': '粘贴',
  'empty.blank': '空白画布',
  'empty.hint': '也可以直接按 {mod}+V 粘贴图片。',
  'empty.privacy': '图片只在你的浏览器里处理，不会上传。',
  'drop.open': '松手即可打开',
  'drop.addLayer': '松手添加为图片图层',

  'add.heading': '添加',
  'add.text': '文字',
  'add.memeCaptions': '上下字幕',
  'add.topCaption': '顶部配文',
  'add.image': '图片',
  'add.shortcuts': '快捷键',

  'tray.emoji': '表情',
  'tray.stickers': '我的贴纸',
  'emoji.search': '搜索表情（支持中/英文）…',
  'emoji.loading': '正在加载表情…',
  'emoji.failed': '表情加载失败。',
  'emoji.empty': '没有找到匹配的表情。',
  'emoji.cat.all': '全部',
  'emoji.cat.smileys': '笑脸',
  'emoji.cat.people': '人物',
  'emoji.cat.animals': '动物',
  'emoji.cat.food': '食物',
  'emoji.cat.travel': '旅行',
  'emoji.cat.activities': '活动',
  'emoji.cat.objects': '物品',
  'emoji.cat.symbols': '符号',
  'emoji.cat.flags': '旗帜',
  'stickers.upload': '上传贴纸',
  'stickers.empty': '上传的贴纸保存在当前浏览器本地，下次打开还在。',
  'stickers.count': '{count} / {max}',
  'stickers.delete': '删除贴纸「{name}」',
  'stickers.saved': '贴纸已保存到本地。',
  'stickers.countLimit': '贴纸数量已满（最多 {max} 张），请先删除不需要的贴纸。',
  'stickers.sizeLimit': '这张贴纸压缩后依然过大，请换一张小一点的图片。',
  'stickers.totalLimit': '本地贴纸空间已满，请先删除一些贴纸。',
  'stickers.storageFailed': '当前浏览器无法保存本地贴纸。',

  'about.title': '关于 meme4u',
  'about.close': '关闭',
  'about.summary': '运行在浏览器里的梗图与动图编辑器。所有处理均在本地完成，图片不会上传到任何服务器。',
  'about.repo': 'GitHub 开源仓库',
  'about.licenses': '开源许可证与署名',
  'about.licenseMeme4u': 'meme4u — MIT 协议（Copyright © 2026 entropyleap）',
  'about.licenseEmoji': 'Microsoft Fluent Emoji（Flat 扁平版）— MIT 协议',
  'about.licenseFonts': '字体 — Anton、思源黑体（Noto Sans SC）、站酷快乐体（SIL OFL 1.1）',
  'about.licenseLibs': '依赖库 — Svelte、Vite、Tailwind CSS、Lucide、gifuct-js、gifenc（MIT）；idb-keyval（Apache-2.0）',
  'shortcut.undo': '撤销',
  'shortcut.redo': '重做',
  'shortcut.duplicate': '复制图层',
  'shortcut.delete': '删除图层',
  'shortcut.nudge': '移动 1 px，按住 Shift 移动 10 px',
  'shortcut.paste': '粘贴图片',

  'defaults.text': '在这里写字',
  'defaults.top': '上面的字',
  'defaults.bottom': '下面的字',
  'defaults.caption': '当你终于做出了这张梗图',

  'inspector.canvas': '画布',
  'inspector.text': '文字',
  'inspector.image': '图片',
  'field.content': '内容',
  'field.font': '字体',
  'field.size': '字号',
  'field.boxWidth': '文本框宽度',
  'field.lineHeight': '行距',
  'field.align': '对齐',
  'align.left': '左对齐',
  'align.center': '居中',
  'align.right': '右对齐',
  'field.uppercase': '全部大写',
  'field.fill': '文字颜色',
  'field.stroke': '描边颜色',
  'field.strokeWidth': '描边粗细',
  'field.x': 'X',
  'field.y': 'Y',
  'field.rotation': '旋转',
  'field.width': '宽',
  'field.height': '高',
  'field.bgColor': '背景色',
  'field.padTop': '顶部留白',
  'field.padBottom': '底部留白',
  'field.padColor': '留白颜色',
  'canvas.replace': '替换底图',
  'canvas.size': '{width} × {height} px',
  'canvas.label': '梗图预览',

  'layer.heading': '图层',
  'layer.empty': '添加的文字和图片会出现在这里。',
  'layer.image': '图片',
  'layer.untitled': '空白文字',
  'layer.show': '显示「{name}」',
  'layer.hide': '隐藏「{name}」',
  'layer.lock': '锁定「{name}」',
  'layer.unlock': '解锁「{name}」',
  'layer.forward': '上移一层',
  'layer.backward': '下移一层',
  'layer.duplicate': '复制',
  'layer.delete': '删除',

  'export.title': '导出',
  'export.format': '格式',
  'export.quality': '质量',
  'export.download': '下载',
  'export.downloaded': '已下载',
  'export.copy': '复制图片',
  'export.copied': '已复制',
  'export.rendering': '正在生成…',
  'export.close': '关闭',
  'export.meta': '{width} × {height} px · {size}',
  'export.preview': '导出预览',
  'export.failed': '图片生成失败，请重试。',
  'export.copyFailed': '浏览器不允许写入剪贴板，请改用下载。',
  'export.scale': '尺寸',
  'export.fps': '帧率',
  'export.fpsFull': '原帧率',
  'export.fpsHalf': '减半 (1/2)',
  'export.fpsThird': '三分之一 (1/3)',
  'export.colors': '颜色数',
  'export.encoding': '正在编码 GIF… {percent}%',
  'export.cancel': '取消',
  'export.cancelled': '已取消编码。',
  'export.retry': '重新编码',
  'export.gifMeta': '{width} × {height} px · {frames} 帧 · {size}',

  'gif.play': '播放动图',
  'gif.pause': '暂停动图',
  'gif.frame': '帧 {current} / {total}',
  'gif.scrubber': 'GIF 帧进度',
  'gif.budgetTitle': '这张 GIF 体积较大',
  'gif.budgetDesc': '原图尺寸为 {width} × {height} px，共 {frames} 帧（解码约占 {mb} MB 内存），直接编辑可能导致页面卡顿或崩溃。',
  'gif.budgetPlan': '是否自动缩放到 {width} × {height} px（保留 {frames} 帧，总播放时长不变）后继续编辑？',
  'gif.budgetConfirm': '缩放后打开',
  'gif.budgetCancel': '取消',
  'gif.decodeFailed': '这张 GIF 无法解码，文件可能已损坏。',

  'notice.gifStatic': 'GIF 动图编辑即将上线，目前只使用第一帧。',
  'notice.downscaled': '图片过大，已缩小到 {width} × {height} px。',
  'error.unsupported': '不支持这种文件。请使用 PNG、JPG、WebP、GIF、AVIF 或 BMP。',
  'error.tooLarge': '文件超过 50 MB，请换一个小一点的。',
  'error.decodeFailed': '这张图片打不开，文件可能已损坏。',
  'error.clipboardEmpty': '剪贴板里没有图片。',
  'error.clipboardDenied': '浏览器不允许读取剪贴板，请直接按 {mod}+V。',
};

const messages: Record<Locale, Record<MessageKey, string>> = { en, zh };

export function resolveLocale(storedValue: string | null | undefined, languages: readonly string[]): Locale {
  if (storedValue === 'en' || storedValue === 'zh') return storedValue;
  for (const language of languages) {
    const normalized = language.trim().toLowerCase();
    if (normalized.startsWith('zh')) return 'zh';
    if (normalized.startsWith('en')) return 'en';
  }
  return 'en';
}

function readStoredLocale(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(SHARED_STORAGE_KEY) ?? localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function browserLanguages(): readonly string[] {
  if (typeof navigator === 'undefined') return [];
  return navigator.languages?.length ? navigator.languages : [navigator.language];
}

export const i18n = $state({
  locale: resolveLocale(readStoredLocale(), browserLanguages()),
});

export function t(key: MessageKey, params: Record<string, string | number> = {}, locale: Locale = i18n.locale): string {
  const template = messages[locale][key] ?? messages.en[key];
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`));
}

export function localeTag(locale: Locale = i18n.locale): string {
  return locale === 'zh' ? 'zh-CN' : 'en';
}

export const modKey = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';

export function applyLocaleDocument(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = localeTag();
  document.title = t('meta.title');
}

export function setLocale(locale: Locale): void {
  i18n.locale = locale;
  try {
    localStorage.setItem(SHARED_STORAGE_KEY, locale);
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Private mode: the choice still applies for this visit.
  }
  applyLocaleDocument();
}
