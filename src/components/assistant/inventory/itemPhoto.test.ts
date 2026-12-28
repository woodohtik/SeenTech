import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearItemPhoto, hasItemPhoto, keepItemPhoto, photoIntoForm } from './itemPhoto';

afterEach(clearItemPhoto);

// seen-salem-employee-task.md, phase 2, item 4: a photo from the camera or «صورة» goes with the item being
// added. It is never sent to the AI, and never stored unless an item is saved: it waits in this page, and
// is uploaded only by the save.
const blob = new Blob(['x'], { type: 'image/webp' });

describe('the photo for the item being added', () => {
  it('nothing kept: the form as it is, nothing uploaded', async () => {
    const upload = vi.fn();
    expect(await photoIntoForm({ name: 'قماش' }, 't1', upload)).toEqual({ name: 'قماش' });
    expect(upload).not.toHaveBeenCalled();
  });

  it('kept: uploaded by the save, into the form\'s main image, then gone', async () => {
    keepItemPhoto(blob);
    expect(hasItemPhoto()).toBe(true);
    const upload = vi.fn(async () => 'https://x/products/t1/variants/a.webp');
    expect(await photoIntoForm({ name: 'قماش' }, 't1', upload)).toEqual({ name: 'قماش', mainImage: 'https://x/products/t1/variants/a.webp' });
    expect(upload).toHaveBeenCalledWith(blob, 't1');
    expect(hasItemPhoto()).toBe(false);
  });

  it('a newer photo takes the older one\'s place', async () => {
    const newer = new Blob(['y'], { type: 'image/webp' });
    keepItemPhoto(blob);
    keepItemPhoto(newer);
    const upload = vi.fn(async () => 'u');
    await photoIntoForm({}, 't1', upload);
    expect(upload).toHaveBeenCalledWith(newer, 't1');
  });

  it('the upload fails: the item is saved without it, and the photo waits for the next try', async () => {
    keepItemPhoto(blob);
    const upload = vi.fn(async () => { throw new Error('net'); });
    expect(await photoIntoForm({ name: 'قماش' }, 't1', upload)).toEqual({ name: 'قماش' });
    expect(hasItemPhoto()).toBe(true);
  });
});
