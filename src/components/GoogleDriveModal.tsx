import { useEffect, useRef, useState } from 'react';
import {
  Check,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  LogOut,
  Search,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  DriveApiError,
  downloadDriveImageAsFile,
  listDriveImagesFromLink,
  parseDriveLink,
  type DriveImageFile,
} from '../lib/googleDrive';

interface GoogleDriveModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  accessToken: string | null;
  isSigningIn: boolean;
  authError: string | null;
  onSignIn: () => Promise<string | null>;
  onSignOut: () => Promise<void>;
  onAuthExpired: () => void;
  onFilesImported: (files: File[]) => void;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function GoogleDriveModal({
  open,
  onClose,
  user,
  accessToken,
  isSigningIn,
  authError,
  onSignIn,
  onSignOut,
  onAuthExpired,
  onFilesImported,
}: GoogleDriveModalProps) {
  const abortRef = useRef<AbortController | null>(null);
  const [linkInput, setLinkInput] = useState('');
  const [includeSubfolders, setIncludeSubfolders] = useState(true);
  const [isListing, setIsListing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState<string | null>(null);
  const [foundFiles, setFoundFiles] = useState<DriveImageFile[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [truncated, setTruncated] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState({ current: 0, total: 0 });

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDownloading) onClose();
    };
    window.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [open, isDownloading, onClose]);

  if (!open) return null;

  const isValidLink = Boolean(parseDriveLink(linkInput));

  const resetResults = () => {
    setSourceName(null);
    setFoundFiles([]);
    setSelectedIds(new Set());
    setTruncated(false);
    setErrorMsg(null);
  };

  const handleSearchFolder = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!accessToken) return;
    if (!parseDriveLink(linkInput)) {
      setErrorMsg('Cole um link válido de pasta ou imagem do Google Drive.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    resetResults();
    setIsListing(true);
    setStatusMessage('Verificando link no Google Drive…');

    try {
      const result = await listDriveImagesFromLink(linkInput, accessToken, {
        includeSubfolders,
        signal: controller.signal,
        onStatus: (msg) => setStatusMessage(msg),
      });

      setSourceName(result.sourceName);
      setFoundFiles(result.files);
      setSelectedIds(new Set(result.files.map((f) => f.id)));
      setTruncated(result.truncated);

      if (result.files.length === 0) {
        setErrorMsg(
          'Nenhuma imagem (JPG, PNG ou WebP) foi encontrada nesse link. Se as fotos estiverem em subpastas, marque a opção "Incluir subpastas".'
        );
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      if (err instanceof DriveApiError) {
        if (err.status === 401) {
          onAuthExpired();
        }
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Não foi possível acessar o Google Drive agora. Tente novamente.');
      }
    } finally {
      setIsListing(false);
      setStatusMessage('');
    }
  };

  const toggleFile = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selectedIds.size === foundFiles.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(foundFiles.map((f) => f.id)));
    }
  };

  const handleImportSelected = async () => {
    if (!accessToken) return;
    const toDownload = foundFiles.filter((f) => selectedIds.has(f.id));
    if (toDownload.length === 0) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setErrorMsg(null);
    setIsDownloading(true);
    setDownloadProgress({ current: 0, total: toDownload.length });

    const downloaded: File[] = [];
    let failedCount = 0;

    try {
      for (let i = 0; i < toDownload.length; i++) {
        if (controller.signal.aborted) break;
        const item = toDownload[i];
        setDownloadProgress({ current: i + 1, total: toDownload.length });
        setStatusMessage(`Baixando ${item.name}…`);

        try {
          const file = await downloadDriveImageAsFile(item, accessToken, controller.signal);
          downloaded.push(file);
        } catch (err) {
          if ((err as Error).name === 'AbortError') break;
          if (err instanceof DriveApiError && err.status === 401) {
            onAuthExpired();
            setErrorMsg(err.message);
            setIsDownloading(false);
            return;
          }
          failedCount++;
        }
      }

      if (downloaded.length > 0) {
        onFilesImported(downloaded);
        onClose();
        resetResults();
        setLinkInput('');
      } else if (!controller.signal.aborted) {
        setErrorMsg(
          failedCount > 0
            ? 'Não foi possível baixar as fotos selecionadas. Verifique as permissões do link.'
            : 'Nenhuma foto foi importada.'
        );
      }
    } finally {
      setIsDownloading(false);
      setStatusMessage('');
      setDownloadProgress({ current: 0, total: 0 });
    }
  };

  const handleCancelDownload = () => {
    abortRef.current?.abort();
    setIsDownloading(false);
    setStatusMessage('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Importar fotos do Google Drive"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/55 backdrop-blur-sm p-4"
      onClick={() => {
        if (!isDownloading) onClose();
      }}
    >
      <div
        className="w-full max-w-[600px] rounded-2xl border border-[#E5E5E0] bg-white shadow-xl flex flex-col max-h-[88vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-[#ECECE7]">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-tight text-[#141413]">
              Importar do Google Drive
            </h2>
            <p className="text-xs text-[#62625E] mt-1">
              Cole o link de uma pasta ou foto compartilhada para carregar no reconhecimento facial.
            </p>
          </div>
          <button
            type="button"
            disabled={isDownloading}
            onClick={onClose}
            aria-label="Fechar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#62625E] cursor-pointer transition-colors hover:bg-[#F2F2EE] hover:text-[#141413] disabled:opacity-40"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {!accessToken ? (
            <div className="py-6 flex flex-col items-center text-center">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#F4F4F0] border border-[#E5E5E0] text-[#141413] mb-4">
                <FolderOpen className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="font-display text-lg font-semibold text-[#141413] mb-1.5">
                Conecte sua conta Google
              </h3>
              <p className="text-sm text-[#555551] max-w-[40ch] leading-relaxed mb-6">
                Para ler fotos de pastas compartilhadas no Google Drive, entre com sua conta
                Google. O aplicativo usa acesso somente leitura e não altera nenhum arquivo seu.
              </p>

              {/* Official-style Google Sign-In button */}
              <button
                type="button"
                onClick={() => void onSignIn()}
                disabled={isSigningIn}
                className="inline-flex h-11 items-center gap-3 rounded-full border border-[#747775] bg-white px-5 text-sm font-medium text-[#1F1F1F] cursor-pointer transition-colors hover:bg-[#F8F9FA] disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
              >
                {isSigningIn ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#4285F4]" aria-hidden="true" />
                ) : (
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    className="h-[18px] w-[18px] shrink-0"
                    aria-hidden="true"
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                )}
                <span>{isSigningIn ? 'Conectando…' : 'Entrar com o Google'}</span>
              </button>

              {(authError || errorMsg) && (
                <p role="alert" className="mt-4 text-xs text-red-700 max-w-[44ch]">
                  {authError || errorMsg}
                </p>
              )}
            </div>
          ) : (
            <>
              {/* Connected account line */}
              <div className="flex items-center justify-between gap-3 text-xs text-[#62625E]">
                <span className="truncate">
                  Conectado como{' '}
                  <strong className="font-medium text-[#141413]">
                    {user?.email || user?.displayName || 'Conta Google'}
                  </strong>
                </span>
                <button
                  type="button"
                  disabled={isDownloading}
                  onClick={() => {
                    resetResults();
                    void onSignOut();
                  }}
                  className="inline-flex items-center gap-1 text-[#62625E] shrink-0 cursor-pointer transition-colors hover:text-[#141413] disabled:opacity-40"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Trocar conta</span>
                </button>
              </div>

              {/* Link form */}
              <form onSubmit={(e) => void handleSearchFolder(e)} className="space-y-3">
                <div>
                  <label
                    htmlFor="drive-link-input"
                    className="block text-xs font-medium text-[#141413] mb-1.5"
                  >
                    Link compartilhado do Google Drive
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="drive-link-input"
                      type="url"
                      disabled={isListing || isDownloading}
                      value={linkInput}
                      onChange={(e) => {
                        setLinkInput(e.target.value);
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder="https://drive.google.com/drive/folders/..."
                      className="h-10 flex-1 min-w-0 rounded-lg border border-[#D4D4CE] bg-[#FAF9F6] px-3 text-sm text-[#141413] placeholder:text-[#969690] focus:border-[#1D4ED8] focus:bg-white focus:outline-none disabled:opacity-60"
                    />
                    <button
                      type="submit"
                      disabled={!isValidLink || isListing || isDownloading}
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#141413] px-4 text-sm font-medium text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-[#1D4ED8] disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {isListing ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Search className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>Buscar</span>
                    </button>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-[#4E4E4A] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeSubfolders}
                    disabled={isListing || isDownloading}
                    onChange={(e) => setIncludeSubfolders(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#141413] rounded"
                  />
                  <span>Incluir fotos dentro de subpastas</span>
                </label>
              </form>

              {/* Status while listing */}
              {isListing && (
                <div className="flex items-center gap-2.5 rounded-lg border border-[#E5E5E0] bg-[#FAF9F6] px-4 py-3 text-xs text-[#4E4E4A]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#1D4ED8] shrink-0" aria-hidden="true" />
                  <span className="truncate">{statusMessage || 'Buscando imagens…'}</span>
                </div>
              )}

              {/* Error alert */}
              {errorMsg && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50/70 px-4 py-3 text-xs leading-relaxed text-red-800"
                >
                  {errorMsg}
                </p>
              )}

              {/* Results preview list */}
              {foundFiles.length > 0 && !isListing && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#141413] truncate">
                        {sourceName}
                      </p>
                      <p className="text-xs text-[#62625E] tabular-nums">
                        {selectedIds.size} de {foundFiles.length}{' '}
                        {foundFiles.length === 1 ? 'foto selecionada' : 'fotos selecionadas'}
                        {truncated && ' · Limite de 300 fotos atingido'}
                      </p>
                    </div>
                    {foundFiles.length > 1 && !isDownloading && (
                      <button
                        type="button"
                        onClick={toggleAll}
                        className="text-xs font-medium text-[#1D4ED8] whitespace-nowrap shrink-0 cursor-pointer hover:underline"
                      >
                        {selectedIds.size === foundFiles.length
                          ? 'Desmarcar todas'
                          : 'Selecionar todas'}
                      </button>
                    )}
                  </div>

                  <div className="max-h-[240px] overflow-y-auto rounded-xl border border-[#E5E5E0] divide-y divide-[#F0F0EC]">
                    {foundFiles.map((file) => {
                      const checked = selectedIds.has(file.id);
                      return (
                        <button
                          key={file.id}
                          type="button"
                          disabled={isDownloading}
                          onClick={() => toggleFile(file.id)}
                          className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left cursor-pointer transition-colors hover:bg-[#FAF9F6] disabled:cursor-default"
                        >
                          <span
                            className={`inline-flex h-4 w-4 items-center justify-center rounded border shrink-0 transition-colors ${
                              checked
                                ? 'border-[#141413] bg-[#141413] text-white'
                                : 'border-[#C8C8C1] bg-white text-transparent'
                            }`}
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                          </span>

                          <ImageIcon className="h-4 w-4 text-[#8C8C87] shrink-0" aria-hidden="true" />

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-[#141413]">
                              {file.name}
                            </p>
                            {file.folderPath && (
                              <p className="truncate text-[11px] text-[#7C7C76]">
                                {file.folderPath}
                              </p>
                            )}
                          </div>

                          {file.size && (
                            <span className="text-[11px] text-[#7C7C76] tabular-nums shrink-0">
                              {formatBytes(file.size)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Download progress bar */}
              {isDownloading && (
                <div className="space-y-2 rounded-lg border border-[#E5E5E0] bg-[#FAF9F6] px-4 py-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-[#141413]">{statusMessage}</span>
                    <span className="tabular-nums text-[#62625E] shrink-0">
                      {downloadProgress.current} de {downloadProgress.total}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E5E0]">
                    <div
                      className="h-full rounded-full bg-[#1D4ED8] transition-transform duration-200 origin-left"
                      style={{
                        transform: `scaleX(${
                          downloadProgress.total > 0
                            ? Math.max(0.05, downloadProgress.current / downloadProgress.total)
                            : 0.05
                        })`,
                      }}
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {accessToken && foundFiles.length > 0 && (
          <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[#ECECE7] bg-[#FAF9F6]">
            {isDownloading ? (
              <button
                type="button"
                onClick={handleCancelDownload}
                className="h-10 rounded-lg border border-[#D4D4CE] bg-white px-4 text-sm font-medium text-[#141413] cursor-pointer hover:border-[#141413]"
              >
                Cancelar
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 rounded-lg px-4 text-sm font-medium text-[#62625E] cursor-pointer hover:text-[#141413]"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  disabled={selectedIds.size === 0 || isListing}
                  onClick={() => void handleImportSelected()}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#141413] px-5 text-sm font-semibold text-white whitespace-nowrap cursor-pointer transition-colors hover:bg-[#1D4ED8] disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <span>
                    Importar {selectedIds.size}{' '}
                    {selectedIds.size === 1 ? 'foto' : 'fotos'}
                  </span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
