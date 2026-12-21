import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const workflow = readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');

describe('deploy workflow', () => {
  it('retries the GHCR image push once, like Xgrab and hybridBrain', () => {
    expect(workflow).toMatch(/if ! docker push "\$DEPLOY_IMAGE"; then[\s\S]*?sleep 5[\s\S]*?docker push "\$DEPLOY_IMAGE"/);
  });
});
