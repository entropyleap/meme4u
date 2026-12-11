export interface EmojiItem {
  id: string;
  c: number;
}

export interface EmojiCatalog {
  categories: string[];
  items: EmojiItem[];
}

export const CATEGORY_KEYS = [
  'emoji.cat.smileys',
  'emoji.cat.people',
  'emoji.cat.animals',
  'emoji.cat.food',
  'emoji.cat.travel',
  'emoji.cat.activities',
  'emoji.cat.objects',
  'emoji.cat.symbols',
  'emoji.cat.flags',
] as const;

/** Common Chinese search aliases mapped to English emoji ID tokens. */
const ZH_ALIASES: Record<string, readonly string[]> = {
  笑: ['grin', 'smile', 'laugh', 'joy', 'rofl', 'tears-of-joy', 'smirk', 'squinting'],
  哈哈: ['joy', 'rofl', 'laugh', 'grinning'],
  笑哭: ['tears-of-joy', 'rolling-on-the-floor'],
  哭: ['cry', 'sob', 'tear', 'pleading'],
  难过: ['sad', 'cry', 'frown', 'pensive', 'disappointed'],
  生气: ['angry', 'rage', 'pouting', 'steam', 'cursing'],
  愤怒: ['angry', 'rage', 'enraged', 'symbols-on-mouth'],
  爱: ['heart', 'love', 'kiss', 'smiling-face-with-hearts'],
  心: ['heart'],
  喜欢: ['heart', 'heart-eyes', 'star-struck'],
  火: ['fire', 'flame'],
  燃: ['fire'],
  酷: ['sunglasses', 'cool'],
  墨镜: ['sunglasses'],
  思考: ['thinking'],
  疑问: ['thinking', 'question'],
  问号: ['question'],
  感叹号: ['exclamation'],
  震惊: ['astonished', 'scream', 'exploding-head', 'flushed', 'shocked'],
  无语: ['expressionless', 'neutral', 'unamused', 'rolling-eyes'],
  汗: ['sweat', 'anxious'],
  尴尬: ['sweat', 'grimacing', 'melting'],
  小丑: ['clown'],
  骷髅: ['skull'],
  死: ['skull', 'dizzy'],
  鬼: ['ghost', 'alien', 'goblin'],
  便便: ['pile-of-poo', 'poo'],
  屎: ['pile-of-poo', 'poo'],
  赞: ['thumbs-up', 'clapping', 'ok-hand'],
  顶: ['thumbs-up', 'up-arrow'],
  踩: ['thumbs-down'],
  鼓掌: ['clapping'],
  祈祷: ['folded-hands', 'pray'],
  谢谢: ['folded-hands'],
  握手: ['handshake'],
  肌肉: ['flexed-biceps'],
  猫: ['cat'],
  狗: ['dog', 'poodle', 'guide-dog'],
  猪: ['pig'],
  牛: ['cow', 'ox', 'water-buffalo'],
  马: ['horse', 'unicorn'],
  鸡: ['chicken', 'rooster', 'hatching-chick'],
  鱼: ['fish', 'whale', 'shark', 'dolphin'],
  猴: ['monkey', 'see-no-evil', 'hear-no-evil', 'speak-no-evil'],
  熊: ['bear', 'panda'],
  龙: ['dragon'],
  蛇: ['snake'],
  花: ['flower', 'rose', 'sunflower', 'blossom', 'tulip', 'cherry-blossom'],
  树: ['tree', 'palm'],
  太阳: ['sun'],
  月亮: ['moon'],
  星: ['star', 'sparkles', 'glowing-star'],
  雨: ['rain', 'umbrella'],
  雪: ['snow'],
  雷: ['lightning', 'high-voltage'],
  咖啡: ['coffee', 'hot-beverage'],
  茶: ['tea', 'teacup'],
  酒: ['beer', 'wine', 'clinking', 'cocktail'],
  啤酒: ['beer'],
  蛋糕: ['cake', 'birthday'],
  披萨: ['pizza'],
  汉堡: ['hamburger'],
  面: ['noodles', 'ramen', 'spaghetti'],
  吃: ['fork', 'yum', 'drooling', 'pizza', 'hamburger'],
  钱: ['money', 'dollar', 'coin', 'gem', 'credit-card'],
  发财: ['money', 'rich', 'gem'],
  钻石: ['gem'],
  王冠: ['crown'],
  皇冠: ['crown'],
  火箭: ['rocket'],
  飞机: ['airplane'],
  车: ['car', 'taxi', 'bus', 'racing-car'],
  电脑: ['laptop', 'desktop-computer', 'keyboard'],
  手机: ['mobile-phone', 'telephone'],
  炸弹: ['bomb', 'collision'],
  爆炸: ['exploding-head', 'collision', 'bomb'],
  百分百: ['hundred-points'],
  满分: ['hundred-points'],
  对勾: ['check-mark'],
  错误: ['cross-mark'],
  警告: ['warning'],
  禁止: ['prohibited', 'no-entry'],
  睡: ['sleeping', 'sleepy', 'zzz'],
  晕: ['dizzy', 'woozy', 'spiral-eyes'],
  吐: ['vomiting', 'nauseated'],
  派对: ['party', 'confetti', 'balloon'],
  庆祝: ['party', 'confetti', 'tada', 'clinking'],
  礼物: ['wrapped-gift', 'gift'],
  奖杯: ['trophy', 'medal'],
  音乐: ['musical', 'headphones', 'guitar', 'microphone'],
  游戏: ['video-game', 'joystick', 'dice'],
  眼睛: ['eyes', 'eye'],
  眼镜: ['glasses', 'sunglasses'],
};

let catalogPromise: Promise<EmojiCatalog> | null = null;
const bitmapCache = new Map<string, Promise<ImageBitmap>>();

export function emojiUrl(id: string): string {
  return `./emoji/svg/${id}.svg`;
}

export function emojiLabel(id: string): string {
  return id.replace(/-/g, ' ');
}

export function loadEmojiCatalog(): Promise<EmojiCatalog> {
  if (!catalogPromise) {
    catalogPromise = fetch('./emoji/index.json')
      .then((res) => {
        if (!res.ok) throw new Error(`emoji catalog ${res.status}`);
        return res.json() as Promise<EmojiCatalog>;
      })
      .catch((error) => {
        catalogPromise = null;
        throw error;
      });
  }
  return catalogPromise;
}

export function expandSearchTerms(rawQuery: string): string[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const terms = new Set<string>();
  for (const part of q.split(/\s+/)) {
    if (!part) continue;
    const mapped = ZH_ALIASES[part];
    if (mapped) {
      for (const token of mapped) terms.add(token);
      continue;
    }
    let matchedAlias = false;
    for (const [zh, tokens] of Object.entries(ZH_ALIASES)) {
      if (part.includes(zh) || zh.includes(part)) {
        matchedAlias = true;
        for (const token of tokens) terms.add(token);
      }
    }
    if (!matchedAlias) terms.add(part);
  }
  return [...terms];
}

export function filterEmoji(items: readonly EmojiItem[], query: string, category: number | null): EmojiItem[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return category === null ? [...items] : items.filter((item) => item.c === category);
  }
  const lower = trimmed.toLowerCase();
  // Pure ASCII multi-word queries use AND matching; Chinese alias expansion uses OR matching.
  const isAscii = /^[\x00-\x7f]+$/.test(lower);
  if (isAscii) {
    const parts = lower.split(/[\s-]+/).filter(Boolean);
    return items.filter((item) => {
      if (category !== null && item.c !== category) return false;
      const hay = item.id;
      return parts.every((part) => hay.includes(part));
    });
  }
  const tokens = expandSearchTerms(lower);
  return items.filter((item) => {
    if (category !== null && item.c !== category) return false;
    return tokens.some((token) => item.id.includes(token));
  });
}

/** Rasterize a same-origin Fluent Emoji SVG to a crisp 512px ImageBitmap for Canvas 2D. */
export async function loadEmojiBitmap(id: string, size = 512): Promise<ImageBitmap> {
  const key = `${id}:${size}`;
  let pending = bitmapCache.get(key);
  if (!pending) {
    pending = (async () => {
      const res = await fetch(emojiUrl(id));
      if (!res.ok) throw new Error(`emoji ${id} failed: ${res.status}`);
      const svgText = await res.text();
      const blob = new Blob([svgText], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(blob);
      try {
        const img = new Image();
        img.width = size;
        img.height = size;
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error(`emoji decode failed: ${id}`));
          img.src = url;
        });
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('canvas');
        ctx.drawImage(img, 0, 0, size, size);
        const bitmap = await createImageBitmap(canvas);
        canvas.width = canvas.height = 0;
        return bitmap;
      } finally {
        URL.revokeObjectURL(url);
      }
    })().catch((error) => {
      bitmapCache.delete(key);
      throw error;
    });
    bitmapCache.set(key, pending);
  }
  // Clone via createImageBitmap so closing one document's asset never invalidates the cache.
  const cached = await pending;
  return createImageBitmap(cached);
}
