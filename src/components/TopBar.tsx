import { Download, Loader2, Upload } from 'lucide-react';
import type { WorkspaceTab } from '../types';

interface TopBarProps {
  hasPhotos: boolean;
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  onLogoClick: () => void;
  onUploadClick: () => void;
  onExportAllClick: () => void;
  isExporting: boolean;
  exportProgress: number | null;
  isAnalyzing: boolean;
}

export function TopBar({
  hasPhotos,
  activeTab,
  onTabChange,
  onLogoClick,
  onUploadClick,
  onExportAllClick,
  isExporting,
  exportProgress,
  isAnalyzing,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E5E0] bg-[#F6F6F3]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-6 lg:px-10">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={onLogoClick}
          className="font-display text-xl font-bold tracking-tight text-[#141413] whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8]"
        >
          Rostro
        </button>

        {/* Zone 2: Clean single-line text links */}
        {hasPhotos ? (
          <nav
            aria-label="Navegação do evento"
            className="hidden sm:flex items-center gap-7 text-sm font-medium"
          >
            {(
              [
                { id: 'people', label: 'Pessoas' },
                { id: 'photos', label: 'Todas as fotos' },
                { id: 'search', label: 'Buscar rosto' },
              ] as const
            ).map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8] ${
                    active ? 'text-[#141413] font-semibold' : 'text-[#62625E] hover:text-[#141413]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#141413]"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        ) : (
          <nav
            aria-label="Seções"
            className="hidden sm:flex items-center gap-7 text-sm font-medium text-[#62625E]"
          >
            <a
              href="#como-funciona"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#141413] hover:underline underline-offset-4"
            >
              Como funciona
            </a>
            <a
              href="#privacidade"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#141413] hover:underline underline-offset-4"
            >
              Privacidade
            </a>
          </nav>
        )}

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          {hasPhotos ? (
            <button
              type="button"
              onClick={onExportAllClick}
              disabled={isExporting || isAnalyzing}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#141413] px-4 text-sm font-medium text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
            >
              {isExporting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span className="tabular-nums">
                    Gerando ZIP{exportProgress !== null ? ` ${exportProgress}%` : '…'}
                  </span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Exportar ZIP</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={onUploadClick}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#141413] px-4 text-sm font-medium text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Enviar fotos</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
