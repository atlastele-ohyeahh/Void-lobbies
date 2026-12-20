import { getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';
import { getFirebaseApp } from './firebase';

const MAX = 2 * 1024 * 1024;

/** Client-side checks for a friendly error. Storage rules enforce the same limits on the server side. */
export async function uploadImage(path: string, file: File, maxBytes = MAX): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file (PNG, JPG or WebP).');
  if (file.size > maxBytes) throw new Error(`Image is too large. Maximum ${Math.round(maxBytes / 1024 / 1024)} MB.`);
  const r = ref(getStorage(getFirebaseApp()), path);
  await uploadBytes(r, file, { contentType: file.type });
  return getDownloadURL(r);
}
export const extOf = (f: File) => (f.type.split('/')[1] ?? 'png').replace('jpeg', 'jpg').replace(/[^\w]/g, '');
