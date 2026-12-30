const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const SHORTCUT_MIME = 'application/vnd.google-apps.shortcut';
const MAX_FILES_PER_IMPORT = 300;
const MAX_FOLDERS_TO_SCAN = 25;

export interface ParsedDriveLink {
  id: string;
  resourceKey?: string;
  hint: 'folder' | 'file' | 'unknown';
}

export interface DriveImageFile {
  id: string;
  name: string;
  mimeType: string;
  size?: number;
  thumbnailLink?: string;
  resourceKey?: string;
  folderPath?: string;
}

export class DriveApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'DriveApiError';
    this.status = status;
  }
}

const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|avif|bmp)$/i;

function isSupportedImage(mimeType: string, name: string): boolean {
  if (mimeType === 'image/svg+xml' || mimeType === 'image/gif') return false;
  if (mimeType.startsWith('image/')) return true;
  return IMAGE_EXT_REGEX.test(name);
}

/**
 * Extracts Google Drive file or folder ID (and optional resourceKey) from common shared link formats.
 */
export function parseDriveLink(rawInput: string): ParsedDriveLink | null {
  const input = rawInput.trim();
  if (!input) return null;

  let resourceKey: string | undefined;
  try {
    const url = new URL(input);
    const host = url.hostname.toLowerCase();
    if (!host.includes('google.com')) {
      return null;
    }

    resourceKey = url.searchParams.get('resourcekey') || undefined;

    // https://drive.google.com/drive/(u/0/|mobile/)folders/<ID>
    const folderMatch = url.pathname.match(/\/folders\/([a-zA-Z0-9_-]{10,})/);
    if (folderMatch) {
      return { id: folderMatch[1], resourceKey, hint: 'folder' };
    }

    // https://drive.google.com/file/d/<ID>/view
    const fileMatch = url.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
    if (fileMatch) {
      return { id: fileMatch[1], resourceKey, hint: 'file' };
    }

    // https://drive.google.com/open?id=<ID> or /folderview?id=<ID> or /uc?id=<ID>
    const idParam = url.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]{10,}$/.test(idParam)) {
      const hint = url.pathname.includes('folder') ? 'folder' : 'unknown';
      return { id: idParam, resourceKey, hint };
    }

    return null;
  } catch {
    // Allow pasting a bare Drive ID
    if (/^[a-zA-Z0-9_-]{20,}$/.test(input)) {
      return { id: input, hint: 'unknown' };
    }
    return null;
  }
}

function buildHeaders(
  accessToken: string,
  resourceKeyPairs?: Array<{ id: string; key?: string }>
): HeadersInit {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
  };

  if (resourceKeyPairs && resourceKeyPairs.length > 0) {
    const valid = resourceKeyPairs.filter((p) => p.key);
    if (valid.length > 0) {
      headers['X-Goog-Drive-Resource-Keys'] = valid
        .map((p) => `${p.id}/${p.key}`)
        .join(',');
    }
  }

  return headers;
}

async function driveFetch(
  url: string,
  accessToken: string,
  resourceKeyPairs?: Array<{ id: string; key?: string }>,
  signal?: AbortSignal
): Promise<Response> {
  const res = await fetch(url, {
    headers: buildHeaders(accessToken, resourceKeyPairs),
    signal,
  });

  if (res.status === 401) {
    throw new DriveApiError(
      'Sua sessão do Google expirou. Conecte sua conta novamente para continuar.',
      401
    );
  }
  if (res.status === 403) {
    throw new DriveApiError(
      'Sem permissão para acessar este item. Verifique se o link está compartilhado com sua conta ou como "Qualquer pessoa com o link".',
      403
    );
  }
  if (res.status === 404) {
    throw new DriveApiError(
      'Pasta ou arquivo não encontrado. Confira se o link foi copiado corretamente e se você tem acesso a ele.',
      404
    );
  }
  if (!res.ok) {
    throw new DriveApiError(
      `Não foi possível consultar o Google Drive (erro ${res.status}).`,
      res.status
    );
  }

  return res;
}

interface RawDriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  thumbnailLink?: string;
  resourceKey?: string;
  shortcutDetails?: {
    targetId: string;
    targetMimeType: string;
    targetResourceKey?: string;
  };
}

async function fetchFileMetadata(
  fileId: string,
  accessToken: string,
  resourceKey?: string,
  signal?: AbortSignal
): Promise<RawDriveFile> {
  const params = new URLSearchParams({
    fields: 'id,name,mimeType,size,thumbnailLink,resourceKey,shortcutDetails',
    supportsAllDrives: 'true',
  });
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?${params.toString()}`,
    accessToken,
    resourceKey ? [{ id: fileId, key: resourceKey }] : undefined,
    signal
  );
  return (await res.json()) as RawDriveFile;
}

export async function listDriveImagesFromLink(
  link: string,
  accessToken: string,
  options: {
    includeSubfolders: boolean;
    onStatus?: (message: string) => void;
    signal?: AbortSignal;
  }
): Promise<{
  sourceName: string;
  isFolder: boolean;
  files: DriveImageFile[];
  truncated: boolean;
}> {
  const parsed = parseDriveLink(link);
  if (!parsed) {
    throw new DriveApiError(
      'Link inválido. Cole o endereço de uma pasta ou foto compartilhada do Google Drive.',
      400
    );
  }

  options.onStatus?.('Verificando link no Google Drive…');
  let rootMeta = await fetchFileMetadata(
    parsed.id,
    accessToken,
    parsed.resourceKey,
    options.signal
  );

  // Resolve shortcut if the shared link points directly to a shortcut
  if (rootMeta.mimeType === SHORTCUT_MIME && rootMeta.shortcutDetails) {
    rootMeta = await fetchFileMetadata(
      rootMeta.shortcutDetails.targetId,
      accessToken,
      rootMeta.shortcutDetails.targetResourceKey,
      options.signal
    );
  }

  // Case 1: Single image file link
  if (rootMeta.mimeType !== FOLDER_MIME) {
    if (!isSupportedImage(rootMeta.mimeType, rootMeta.name)) {
      throw new DriveApiError(
        'O link informado não é uma pasta nem uma imagem suportada (JPG, PNG ou WebP).',
        400
      );
    }
    return {
      sourceName: rootMeta.name,
      isFolder: false,
      truncated: false,
      files: [
        {
          id: rootMeta.id,
          name: rootMeta.name,
          mimeType: rootMeta.mimeType,
          size: rootMeta.size ? Number(rootMeta.size) : undefined,
          thumbnailLink: rootMeta.thumbnailLink,
          resourceKey: rootMeta.resourceKey || parsed.resourceKey,
        },
      ],
    };
  }

  // Case 2: Shared folder (with optional subfolder scanning)
  const queue: Array<{ id: string; name: string; path: string; resourceKey?: string }> = [
    {
      id: rootMeta.id,
      name: rootMeta.name,
      path: '',
      resourceKey: rootMeta.resourceKey || parsed.resourceKey,
    },
  ];
  const visitedFolders = new Set<string>([rootMeta.id]);
  const seenFileIds = new Set<string>();
  const collected: DriveImageFile[] = [];
  let truncated = false;
  let scannedFolders = 0;

  while (queue.length > 0 && scannedFolders < MAX_FOLDERS_TO_SCAN) {
    const currentFolder = queue.shift()!;
    scannedFolders++;

    options.onStatus?.(
      currentFolder.path
        ? `Lendo subpasta "${currentFolder.name}"…`
        : `Listando fotos de "${rootMeta.name}"…`
    );

    let pageToken: string | undefined;
    do {
      const safeId = currentFolder.id.replace(/'/g, "\\'");
      const params = new URLSearchParams({
        q: `'${safeId}' in parents and trashed = false`,
        fields:
          'nextPageToken,files(id,name,mimeType,size,thumbnailLink,resourceKey,shortcutDetails)',
        pageSize: '100',
        supportsAllDrives: 'true',
        includeItemsFromAllDrives: 'true',
        orderBy: 'name',
      });
      if (pageToken) {
        params.set('pageToken', pageToken);
      }

      const res = await driveFetch(
        `${DRIVE_API_BASE}/files?${params.toString()}`,
        accessToken,
        currentFolder.resourceKey
          ? [{ id: currentFolder.id, key: currentFolder.resourceKey }]
          : undefined,
        options.signal
      );

      const data = (await res.json()) as {
        files?: RawDriveFile[];
        nextPageToken?: string;
      };

      for (const item of data.files ?? []) {
        let targetId = item.id;
        let targetMime = item.mimeType;
        let targetKey = item.resourceKey;

        if (item.mimeType === SHORTCUT_MIME && item.shortcutDetails) {
          targetId = item.shortcutDetails.targetId;
          targetMime = item.shortcutDetails.targetMimeType;
          targetKey = item.shortcutDetails.targetResourceKey;
        }

        if (targetMime === FOLDER_MIME) {
          if (
            options.includeSubfolders &&
            !visitedFolders.has(targetId) &&
            visitedFolders.size < MAX_FOLDERS_TO_SCAN
          ) {
            visitedFolders.add(targetId);
            queue.push({
              id: targetId,
              name: item.name,
              path: currentFolder.path ? `${currentFolder.path} / ${item.name}` : item.name,
              resourceKey: targetKey,
            });
          }
          continue;
        }

        if (isSupportedImage(targetMime, item.name) && !seenFileIds.has(targetId)) {
          if (collected.length >= MAX_FILES_PER_IMPORT) {
            truncated = true;
            break;
          }
          seenFileIds.add(targetId);
          collected.push({
            id: targetId,
            name: item.name,
            mimeType: targetMime,
            size: item.size ? Number(item.size) : undefined,
            thumbnailLink: item.thumbnailLink,
            resourceKey: targetKey,
            folderPath: currentFolder.path || undefined,
          });
        }
      }

      pageToken = truncated ? undefined : data.nextPageToken;
    } while (pageToken);

    if (truncated) break;
  }

  return {
    sourceName: rootMeta.name,
    isFolder: true,
    files: collected,
    truncated,
  };
}

export async function downloadDriveImageAsFile(
  file: DriveImageFile,
  accessToken: string,
  signal?: AbortSignal
): Promise<File> {
  const params = new URLSearchParams({
    alt: 'media',
    supportsAllDrives: 'true',
  });
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}?${params.toString()}`,
    accessToken,
    file.resourceKey ? [{ id: file.id, key: file.resourceKey }] : undefined,
    signal
  );
  const blob = await res.blob();
  const mimeType =
    blob.type && blob.type.startsWith('image/')
      ? blob.type
      : file.mimeType.startsWith('image/')
        ? file.mimeType
        : 'image/jpeg';

  return new File([blob], file.name, { type: mimeType });
}
