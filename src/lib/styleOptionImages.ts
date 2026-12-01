import { supabase } from './supabase/client';

/**
 * A shop tailoring option's picture (seen-measurement-templates-task.md,
 * phase 5): the public `uploads` bucket, the shop's own folder
 * tenants/<shop>/style-options/ (allowed by uploads_scoped_insert). Like a
 * variant's photo, no Base64 fallback: a failed upload is an error to retry.
 */
export interface StyleOptionImageDeps {
  upload: (path: string, blob: Blob) => Promise<string>;
}

const defaultDeps: StyleOptionImageDeps = {
  upload: async (path, blob) => {
    const { error } = await supabase.storage.from('uploads').upload(path, blob, {
      cacheControl: '31536000', upsert: false, contentType: blob.type || 'image/webp',
    });
    if (error) throw error;
    const { data } = supabase.storage.from('uploads').getPublicUrl(path);
    if (!data?.publicUrl) throw new Error('no_public_url');
    return data.publicUrl;
  },
};

export async function uploadStyleOptionImage(blob: Blob, tenantId: string, deps: StyleOptionImageDeps = defaultDeps): Promise<string> {
  const ext = blob.type === 'image/jpeg' ? 'jpg' : 'webp';
  return deps.upload(`tenants/${tenantId}/style-options/${crypto.randomUUID()}.${ext}`, blob);
}
