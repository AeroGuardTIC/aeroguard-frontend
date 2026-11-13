export const MAX_BYTES = 25 * 1024 * 1024;
export const MAX_FILES = 100;
const OK_TYPES = ['image/jpeg', 'image/png'];

/** Client-side pre-check only; the API remains authoritative. Limits per Section 02 (25 MB, 100 files). */
export function validateImages(files: { name: string; size: number; type: string }[]): { valid: string[]; errors: string[] } {
  const errors: string[] = [];
  if (files.length > MAX_FILES) errors.push(`Select at most ${MAX_FILES} images per upload (got ${files.length}).`);
  const valid: string[] = [];
  for (const f of files.slice(0, MAX_FILES)) {
    if (!OK_TYPES.includes(f.type)) errors.push(`${f.name}: only JPEG or PNG images are accepted.`);
    else if (f.size > MAX_BYTES) errors.push(`${f.name}: exceeds the 25 MB limit.`);
    else if (f.size === 0) errors.push(`${f.name}: file is empty.`);
    else valid.push(f.name);
  }
  return { valid, errors };
}
