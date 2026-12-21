import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (name: string) => readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8');

describe('README claims', () => {
  it('does not say meme4u has no backend, because optional AI goes through the Node server', () => {
    expect(read('README.md')).not.toMatch(/no backend/i);
    expect(read('README.md')).not.toMatch(/no server-side processing/i);
    expect(read('README.zh-CN.md')).not.toContain('无后端');
    expect(read('README.zh-CN.md')).not.toContain('没有服务端处理');
  });
});
