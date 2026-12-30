import * as faceapi from '@vladmandic/face-api';
import type { DetectedFace, EventPhoto, NormalizedBox, PersonGroup } from '../types';

let modelsPromise: Promise<void> | null = null;
let modelsLoaded = false;

const MODEL_BASE_PATH = '/models';
const MAX_DETECTION_DIM = 1280;

export function areModelsLoaded(): boolean {
  return modelsLoaded;
}

export async function loadFaceModels(onStage?: (message: string) => void): Promise<void> {
  if (modelsLoaded) return;
  if (modelsPromise) return modelsPromise;

  modelsPromise = (async () => {
    try {
      onStage?.('Carregando detector de rostos…');
      await faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_BASE_PATH);

      onStage?.('Carregando pontos faciais…');
      await faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_BASE_PATH);

      onStage?.('Carregando modelo de reconhecimento…');
      await faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_BASE_PATH);

      modelsLoaded = true;
    } catch (err) {
      modelsPromise = null;
      throw err;
    }
  })();

  return modelsPromise;
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível abrir a imagem selecionada.'));
    img.src = src;
  });
}

function drawResizedToCanvas(img: HTMLImageElement, maxDim: number): {
  canvas: HTMLCanvasElement;
  scale: number;
} {
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  const largest = Math.max(naturalW, naturalH);
  const scale = largest > maxDim ? maxDim / largest : 1;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(naturalW * scale));
  canvas.height = Math.max(1, Math.round(naturalH * scale));

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto gráfico indisponível no navegador.');
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  return { canvas, scale };
}

function cropFaceAvatar(
  source: HTMLCanvasElement,
  x: number,
  y: number,
  width: number,
  height: number
): string {
  const size = Math.max(width, height);
  const pad = size * 0.42;
  const cropSize = size + pad * 2;
  const centerX = x + width / 2;
  const centerY = y + height / 2 - size * 0.06;

  let sx = centerX - cropSize / 2;
  let sy = centerY - cropSize / 2;
  let sw = cropSize;
  let sh = cropSize;

  // Clamp cleanly inside image bounds while preserving square aspect ratio when possible
  if (sw > source.width || sh > source.height) {
    const fit = Math.min(source.width, source.height);
    sw = fit;
    sh = fit;
  }
  sx = Math.max(0, Math.min(sx, source.width - sw));
  sy = Math.max(0, Math.min(sy, source.height - sh));

  const outSize = 180;
  const out = document.createElement('canvas');
  out.width = outSize;
  out.height = outSize;
  const ctx = out.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#EAEAE6';
  ctx.fillRect(0, 0, outSize, outSize);
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, outSize, outSize);

  return out.toDataURL('image/jpeg', 0.86);
}

export interface RawPhotoDetection {
  width: number;
  height: number;
  faces: DetectedFace[];
}

export async function detectFacesInPhoto(
  photo: Pick<EventPhoto, 'id' | 'url'>,
  minConfidence = 0.52
): Promise<RawPhotoDetection> {
  await loadFaceModels();
  const img = await loadImageElement(photo.url);
  const { canvas } = drawResizedToCanvas(img, MAX_DETECTION_DIM);

  const detections = await faceapi
    .detectAllFaces(canvas, new faceapi.SsdMobilenetv1Options({ minConfidence }))
    .withFaceLandmarks()
    .withFaceDescriptors();

  const faces: DetectedFace[] = detections.map((det, idx) => {
    const { x, y, width, height } = det.detection.box;
    const normalizedBox: NormalizedBox = {
      x: Math.max(0, Math.min(1, x / canvas.width)),
      y: Math.max(0, Math.min(1, y / canvas.height)),
      width: Math.max(0.01, Math.min(1, width / canvas.width)),
      height: Math.max(0.01, Math.min(1, height / canvas.height)),
    };

    return {
      id: `${photo.id}-face-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      photoId: photo.id,
      box: normalizedBox,
      score: det.detection.score,
      descriptor: new Float32Array(det.descriptor),
      avatarUrl: cropFaceAvatar(canvas, x, y, width, height),
      personId: '',
    };
  });

  return {
    width: img.naturalWidth || canvas.width,
    height: img.naturalHeight || canvas.height,
    faces,
  };
}

export async function extractPrimaryFaceDescriptor(
  imageUrl: string
): Promise<{ descriptor: Float32Array; avatarUrl: string; faceCount: number } | null> {
  await loadFaceModels();
  const img = await loadImageElement(imageUrl);
  const { canvas } = drawResizedToCanvas(img, 960);

  const detections = await faceapi
    .detectAllFaces(canvas, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.45 }))
    .withFaceLandmarks()
    .withFaceDescriptors();

  if (detections.length === 0) return null;

  // Pick the largest (most prominent) face in the reference image
  const primary = [...detections].sort(
    (a, b) =>
      b.detection.box.width * b.detection.box.height -
      a.detection.box.width * a.detection.box.height
  )[0];

  const { x, y, width, height } = primary.detection.box;
  return {
    descriptor: new Float32Array(primary.descriptor),
    avatarUrl: cropFaceAvatar(canvas, x, y, width, height),
    faceCount: detections.length,
  };
}

export function euclideanDistance(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

export function computeCentroid(descriptors: Float32Array[]): Float32Array {
  const len = descriptors[0].length;
  const centroid = new Float32Array(len);
  for (const d of descriptors) {
    for (let i = 0; i < len; i++) {
      centroid[i] += d[i];
    }
  }
  for (let i = 0; i < len; i++) {
    centroid[i] /= descriptors.length;
  }
  return centroid;
}

function pickRepresentativeFace(faces: DetectedFace[]): DetectedFace {
  return [...faces].sort((a, b) => {
    const areaA = a.box.width * a.box.height;
    const areaB = b.box.width * b.box.height;
    // Prefer sharp, high-confidence, well-sized frontal faces
    return b.score * 0.65 + Math.sqrt(areaB) * 0.35 - (a.score * 0.65 + Math.sqrt(areaA) * 0.35);
  })[0];
}

export function buildPeopleFromFaces(
  faces: DetectedFace[],
  existingPeople: PersonGroup[] = []
): PersonGroup[] {
  const existingMap = new Map(existingPeople.map((p) => [p.id, p]));
  const grouped = new Map<string, DetectedFace[]>();

  for (const face of faces) {
    if (face.dismissed || !face.personId) continue;
    const list = grouped.get(face.personId) ?? [];
    list.push(face);
    grouped.set(face.personId, list);
  }

  let nextNumber = 1;
  const people: PersonGroup[] = [];

  for (const [personId, groupFaces] of grouped.entries()) {
    const prev = existingMap.get(personId);
    const rep = pickRepresentativeFace(groupFaces);
    const centroid = computeCentroid(groupFaces.map((f) => f.descriptor));

    people.push({
      id: personId,
      name: prev?.customName ? prev.name : prev?.name || `Pessoa ${nextNumber}`,
      customName: prev?.customName,
      avatarUrl: rep.avatarUrl,
      representativeFaceId: rep.id,
      centroid,
    });
    nextNumber++;
  }

  // Sort by number of photos descending, then alphabetically
  const photoCountByPerson = new Map<string, Set<string>>();
  for (const face of faces) {
    if (face.dismissed || !face.personId) continue;
    const set = photoCountByPerson.get(face.personId) ?? new Set<string>();
    set.add(face.photoId);
    photoCountByPerson.set(face.personId, set);
  }

  people.sort((a, b) => {
    const countA = photoCountByPerson.get(a.id)?.size ?? 0;
    const countB = photoCountByPerson.get(b.id)?.size ?? 0;
    if (countB !== countA) return countB - countA;
    return a.name.localeCompare(b.name, 'pt-BR');
  });

  // Ensure default unnamed people have tidy sequential numbering
  let seq = 1;
  return people.map((p) => {
    if (p.customName) return p;
    const renamed = `Pessoa ${seq}`;
    seq++;
    return { ...p, name: renamed };
  });
}

/**
 * Groups facial embeddings using complete/average-linkage guarded clustering.
 * This prevents two different people from chaining together through an intermediate shot.
 */
export function clusterFaces(
  allFaces: DetectedFace[],
  threshold: number,
  existingPeople: PersonGroup[] = []
): { faces: DetectedFace[]; people: PersonGroup[] } {
  const activeFaces = allFaces.filter((f) => !f.dismissed);

  // Preserve custom-named groups & manual overrides
  const manualGroups = new Map<string, DetectedFace[]>();
  const unpinned: DetectedFace[] = [];

  for (const face of activeFaces) {
    if (face.manualOverride && face.personId) {
      const arr = manualGroups.get(face.personId) ?? [];
      arr.push(face);
      manualGroups.set(face.personId, arr);
    } else {
      unpinned.push(face);
    }
  }

  interface Cluster {
    id: string;
    members: DetectedFace[];
    centroid: Float32Array;
  }

  const clusters: Cluster[] = [];
  for (const [id, members] of manualGroups.entries()) {
    clusters.push({
      id,
      members: [...members],
      centroid: computeCentroid(members.map((m) => m.descriptor)),
    });
  }

  // Sort unpinned faces by confidence/size so clearest shots anchor each cluster
  const sorted = [...unpinned].sort((a, b) => {
    const weightA = a.score * 0.7 + Math.sqrt(a.box.width * a.box.height) * 0.3;
    const weightB = b.score * 0.7 + Math.sqrt(b.box.width * b.box.height) * 0.3;
    return weightB - weightA;
  });

  const assignments = new Map<string, string>();

  // Keep existing names mapped to the closest new cluster centroid
  const prevById = new Map(existingPeople.map((p) => [p.id, p]));
  let idCounter = 1;
  const nextClusterId = () => {
    let candidate = `person-${idCounter++}`;
    while (manualGroups.has(candidate) || clusters.some((c) => c.id === candidate)) {
      candidate = `person-${idCounter++}`;
    }
    return candidate;
  };

  for (const face of sorted) {
    let bestCluster: Cluster | null = null;
    let bestDist = Infinity;

    for (const cluster of clusters) {
      // Avoid merging two faces from the exact same photo into one person
      if (cluster.members.some((m) => m.photoId === face.photoId)) {
        continue;
      }

      const distToCentroid = euclideanDistance(face.descriptor, cluster.centroid);
      if (distToCentroid > threshold) continue;

      // Average linkage guard: verify similarity against existing cluster members
      let sumDist = 0;
      let maxDist = 0;
      for (const m of cluster.members) {
        const d = euclideanDistance(face.descriptor, m.descriptor);
        sumDist += d;
        if (d > maxDist) maxDist = d;
      }
      const avgDist = sumDist / cluster.members.length;
      if (avgDist <= threshold * 1.04 && maxDist <= threshold * 1.24 && distToCentroid < bestDist) {
        bestDist = distToCentroid;
        bestCluster = cluster;
      }
    }

    if (bestCluster) {
      bestCluster.members.push(face);
      bestCluster.centroid = computeCentroid(bestCluster.members.map((m) => m.descriptor));
      assignments.set(face.id, bestCluster.id);
    } else {
      const id = nextClusterId();
      clusters.push({
        id,
        members: [face],
        centroid: new Float32Array(face.descriptor),
      });
      assignments.set(face.id, id);
    }
  }

  // Carry over custom-named person identities if their centroid matches closely
  const claimedOldIds = new Set<string>();
  const clusterRemap = new Map<string, string>();
  const customOldPeople = existingPeople.filter((p) => p.customName);

  for (const oldPerson of customOldPeople) {
    if (manualGroups.has(oldPerson.id)) {
      claimedOldIds.add(oldPerson.id);
      continue;
    }
    let bestCluster: Cluster | null = null;
    let bestDist = Infinity;
    for (const cluster of clusters) {
      if (claimedOldIds.has(cluster.id) || manualGroups.has(cluster.id)) continue;
      const d = euclideanDistance(oldPerson.centroid, cluster.centroid);
      if (d < threshold * 0.9 && d < bestDist) {
        bestDist = d;
        bestCluster = cluster;
      }
    }
    if (bestCluster) {
      claimedOldIds.add(oldPerson.id);
      clusterRemap.set(bestCluster.id, oldPerson.id);
    }
  }

  const updatedFaces = allFaces.map((face) => {
    if (face.dismissed) return face;
    if (face.manualOverride && face.personId) return face;
    const assigned = assignments.get(face.id) ?? face.personId;
    const remapped = clusterRemap.get(assigned) ?? assigned;
    return { ...face, personId: remapped };
  });

  // Ensure prevById retains custom names after remap
  const preservedPeople = [...existingPeople].filter(
    (p) => p.customName || prevById.has(p.id)
  );
  const people = buildPeopleFromFaces(updatedFaces, preservedPeople);

  return { faces: updatedFaces, people };
}

export function distanceToSimilarityPercent(distance: number): number {
  // Typical matching Euclidean distances for dlib/face-api are 0.0 (identical) to ~0.62 (boundary)
  const clamped = Math.max(0, Math.min(1, distance));
  const pct = Math.round((1 - clamped / 0.85) * 100);
  return Math.max(0, Math.min(99, pct));
}
