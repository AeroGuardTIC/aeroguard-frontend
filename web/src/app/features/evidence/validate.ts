/** Mirrors backend MediaOptions/MediaInspector (BE-3): JPEG/PNG up to 25,000,000 B; MP4/MOV up to 2,000,000,000 B. The API stays authoritative. */
export const MAX_IMAGE_BYTES = 25_000_000;
export const MAX_VIDEO_BYTES = 2_000_000_000;
const IMAGE_TYPES = ['image/jpeg', 'image/png'];
const VIDEO_TYPES = ['video/mp4', 'video/quicktime'];

export interface Candidate { name: string; size: number; type: string }
export function validateFile(f: Candidate): string | null {
  const image = IMAGE_TYPES.includes(f.type), video = VIDEO_TYPES.includes(f.type);
  if (!image && !video) return `${f.name}: only JPEG, PNG, MP4 or MOV files are accepted.`;
  if (f.size === 0) return `${f.name}: file is empty.`;
  if (image && f.size > MAX_IMAGE_BYTES) return `${f.name}: images may not exceed 25 MB.`;
  if (video && f.size > MAX_VIDEO_BYTES) return `${f.name}: videos may not exceed 2 GB.`;
  return null;
}
export function validateFiles(files: Candidate[]) {
  const errors: string[] = [], valid: number[] = [];
  files.forEach((f, i) => { const e = validateFile(f); if (e) errors.push(e); else valid.push(i); });
  return { valid, errors };
}
