import { expect, it } from 'vitest';
import { uploadStyleOptionImage } from './styleOptionImages';

// seen-measurement-templates-task.md, phase 5: a shop option's picture goes
// under the shop's own folder (uploads_scoped_insert allows tenants/<shop>/).
it('uploads under tenants/<shop>/style-options/ and returns its link', async () => {
  const paths: string[] = [];
  const url = await uploadStyleOptionImage(new Blob(['x'], { type: 'image/webp' }), 'shop-1', {
    upload: async (path) => { paths.push(path); return `https://cdn/${path}`; },
  });
  expect(paths[0]).toMatch(/^tenants\/shop-1\/style-options\/[0-9a-f-]{36}\.webp$/);
  expect(url).toBe(`https://cdn/${paths[0]}`);
});
