import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? '.github/workflows';
const FULL_SHA = /^[0-9a-f]{40}$/;
const failures = [];

for (const file of readdirSync(dir).filter((name) => /\.ya?ml$/.test(name))) {
  const lines = readFileSync(join(dir, file), 'utf8').split('\n');
  lines.forEach((line, index) => {
    const match = line.match(/^\s*(?:-\s+)?uses:\s*([^\s#]+)(.*)$/);
    const loc = file + ':' + (index + 1);
    if (line.includes('ssh-keyscan')) failures.push(loc + ': 不允许 ssh-keyscan，主机指纹必须来自 VPS_KNOWN_HOSTS');
    if (line.includes('root' + '@')) failures.push(loc + ': 不允许以 root 登录服务器，SSH 用户必须来自 VPS_USER');
    if (!match) return;
    const [, ref, rest] = match;
    if (ref.startsWith('./') || ref.startsWith('docker://')) return;
    const at = ref.lastIndexOf('@');
    const pin = at === -1 ? '' : ref.slice(at + 1);
    if (!FULL_SHA.test(pin)) {
      failures.push(`${file}:${index + 1}: ${ref} 必须固定到 40 位 commit SHA（把版本 tag 写在行尾注释里）`);
    } else if (!/#\s*v?\d/.test(rest)) {
      failures.push(`${file}:${index + 1}: ${ref} 缺少行尾版本 tag 注释，例如 # v1.2.3`);
    }
  });
}

if (failures.length > 0) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('workflow action pins ok');
