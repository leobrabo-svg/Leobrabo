import JSZip from 'jszip';
import type { DetectedFace, EventPhoto, PersonGroup } from '../types';

function sanitizeFolderName(name: string): string {
  const cleaned = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .trim()
    .replace(/\s+/g, ' ');
  return cleaned || 'Sem nome';
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function uniqueFilename(used: Set<string>, original: string): string {
  if (!used.has(original)) {
    used.add(original);
    return original;
  }
  const dot = original.lastIndexOf('.');
  const base = dot > 0 ? original.slice(0, dot) : original;
  const ext = dot > 0 ? original.slice(dot) : '';
  let i = 2;
  let candidate = `${base}-${i}${ext}`;
  while (used.has(candidate)) {
    i++;
    candidate = `${base}-${i}${ext}`;
  }
  used.add(candidate);
  return candidate;
}

export async function exportAllPeopleToZip(
  photos: EventPhoto[],
  faces: DetectedFace[],
  people: PersonGroup[],
  onProgress?: (percent: number) => void
): Promise<void> {
  const zip = new JSZip();
  const activeFaces = faces.filter((f) => !f.dismissed);
  const photoMap = new Map(photos.map((p) => [p.id, p]));
  const usedFolderNames = new Set<string>();

  const makeFolder = (label: string) => {
    let base = sanitizeFolderName(label);
    let finalName = base;
    let i = 2;
    while (usedFolderNames.has(finalName.toLowerCase())) {
      finalName = `${base} (${i})`;
      i++;
    }
    usedFolderNames.add(finalName.toLowerCase());
    return zip.folder(finalName)!;
  };

  for (const person of people) {
    const folder = makeFolder(person.name);
    const photoIds = new Set(
      activeFaces.filter((f) => f.personId === person.id).map((f) => f.photoId)
    );
    const usedFiles = new Set<string>();
    for (const pid of photoIds) {
      const photo = photoMap.get(pid);
      if (!photo) continue;
      folder.file(uniqueFilename(usedFiles, photo.name), photo.file);
    }
  }

  // Photos without any active detected faces
  const photosWithFaces = new Set(activeFaces.map((f) => f.photoId));
  const noFacePhotos = photos.filter((p) => !photosWithFaces.has(p.id));
  if (noFacePhotos.length > 0) {
    const folder = makeFolder('Sem rosto');
    const usedFiles = new Set<string>();
    for (const photo of noFacePhotos) {
      folder.file(uniqueFilename(usedFiles, photo.name), photo.file);
    }
  }

  const blob = await zip.generateAsync(
    { type: 'blob', compression: 'STORE' },
    (meta) => onProgress?.(Math.round(meta.percent))
  );
  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerDownload(blob, `fotos-organizadas-${dateStamp}.zip`);
}

export async function exportSingleGroupToZip(
  groupName: string,
  photos: EventPhoto[],
  onProgress?: (percent: number) => void
): Promise<void> {
  const zip = new JSZip();
  const folderName = sanitizeFolderName(groupName);
  const folder = zip.folder(folderName)!;
  const usedFiles = new Set<string>();

  for (const photo of photos) {
    folder.file(uniqueFilename(usedFiles, photo.name), photo.file);
  }

  const blob = await zip.generateAsync(
    { type: 'blob', compression: 'STORE' },
    (meta) => onProgress?.(Math.round(meta.percent))
  );
  triggerDownload(blob, `${folderName.toLowerCase().replace(/\s+/g, '-')}.zip`);
}

export function downloadSinglePhoto(photo: EventPhoto): void {
  const a = document.createElement('a');
  a.href = photo.url;
  a.download = photo.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
