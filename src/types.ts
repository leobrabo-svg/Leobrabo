export interface NormalizedBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DetectedFace {
  id: string;
  photoId: string;
  /** Normalized bounding box (0..1) relative to full image dimensions */
  box: NormalizedBox;
  /** Detection confidence score from SSD MobileNet (0..1) */
  score: number;
  /** 128-dimensional facial embedding descriptor */
  descriptor: Float32Array;
  /** Cropped square face avatar as JPEG data URL */
  avatarUrl: string;
  /** Current cluster / person ID */
  personId: string;
  /** True when the user manually reassigned this face */
  manualOverride?: boolean;
  /** True if the user dismissed a false-positive detection */
  dismissed?: boolean;
}

export interface EventPhoto {
  id: string;
  name: string;
  file: File;
  url: string;
  width: number;
  height: number;
  size: number;
  analyzed: boolean;
  isSample?: boolean;
}

export interface PersonGroup {
  id: string;
  name: string;
  /** Best representative face crop URL */
  avatarUrl: string;
  /** ID of the face currently used for avatar */
  representativeFaceId: string;
  /** Centroid embedding for fast matching and merging */
  centroid: Float32Array;
  /** Whether the user explicitly renamed this person */
  customName?: boolean;
}

export interface AnalysisProgress {
  active: boolean;
  stage: 'models' | 'scanning' | 'clustering';
  message: string;
  current: number;
  total: number;
  facesFound: number;
}

export interface ReferenceMatch {
  photoId: string;
  faceId: string;
  distance: number;
  similarity: number;
  box: NormalizedBox;
}

export type WorkspaceTab = 'people' | 'photos' | 'search';
