import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { DetectedFace, EventPhoto, PersonGroup } from '../types';
import { downloadSinglePhoto } from '../lib/exportZip';

interface PhotoLightboxProps {
  photo: EventPhoto;
  photoFaces: DetectedFace[];
  people: PersonGroup[];
  index: number;
  total: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onReassignFace: (faceId: string, targetPersonId: string | 'NEW') => void;
  onDismissFace: (faceId: string) => void;
  onOpenPerson: (personId: string) => void;
}

export function PhotoLightbox({
  photo,
  photoFaces,
  people,
  index,
  total,
  onClose,
  onPrev,
  onNext,
  onReassignFace,
  onDismissFace,
  onOpenPerson,
}: PhotoLightboxProps) {
  const [showBoxes, setShowBoxes] = useState(true);
  const [highlightedFaceId, setHighlightedFaceId] = useState<string | null>(null);

  const activeFaces = photoFaces.filter((f) => !f.dismissed);
  const peopleMap = new Map(people.map((p) => [p.id, p]));

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && total > 1) onPrev();
      if (e.key === 'ArrowRight' && total > 1) onNext();
    };
    window.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [onClose, onPrev, onNext, total]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Visualizar foto ${photo.name}`}
      className="fixed inset-0 z-50 flex flex-col lg:flex-row bg-[#0E0E0D]/96 text-white"
    >
      {/* Top / Main image viewport */}
      <div className="relative flex flex-1 flex-col min-h-0">
        {/* Header controls inside viewer */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/10">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-white">{photo.name}</p>
            <p className="text-xs text-white/60 tabular-nums">
              {index + 1} de {total} · {photo.width} × {photo.height} px · {activeFaces.length}{' '}
              {activeFaces.length === 1 ? 'rosto' : 'rostos'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeFaces.length > 0 && (
              <button
                type="button"
                onClick={() => setShowBoxes((v) => !v)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-medium text-white/90 whitespace-nowrap cursor-pointer transition-colors hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-[#3B82F6]"
              >
                {showBoxes ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Ocultar marcações</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mostrar rostos</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => downloadSinglePhoto(photo)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-medium text-white/90 whitespace-nowrap cursor-pointer transition-colors hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-[#3B82F6]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Baixar</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar visualização"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white/90 cursor-pointer transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#3B82F6]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Center image area with exact overlay bounding boxes */}
        <div className="relative flex flex-1 items-center justify-center p-4 sm:p-8 min-h-0">
          {total > 1 && (
            <button
              type="button"
              onClick={onPrev}
              aria-label="Foto anterior"
              className="absolute left-3 sm:left-5 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white border border-white/15 cursor-pointer transition-colors hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-[#3B82F6]"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          )}

          <div className="relative inline-block max-h-full max-w-full leading-none">
            <img
              src={photo.url}
              alt={photo.name}
              referrerPolicy="no-referrer"
              className="block max-h-[calc(100vh-140px)] lg:max-h-[calc(100vh-120px)] max-w-full w-auto h-auto rounded-md object-contain select-none"
            />

            {showBoxes &&
              activeFaces.map((face) => {
                const person = peopleMap.get(face.personId);
                const isHighlighted = highlightedFaceId === face.id;
                return (
                  <button
                    key={face.id}
                    type="button"
                    onMouseEnter={() => setHighlightedFaceId(face.id)}
                    onMouseLeave={() => setHighlightedFaceId(null)}
                    onClick={() => person && onOpenPerson(person.id)}
                    style={{
                      left: `${face.box.x * 100}%`,
                      top: `${face.box.y * 100}%`,
                      width: `${face.box.width * 100}%`,
                      height: `${face.box.height * 100}%`,
                    }}
                    className={`absolute rounded-sm border-2 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-white ${
                      isHighlighted
                        ? 'border-[#3B82F6] bg-[#3B82F6]/12'
                        : 'border-white/85 hover:border-[#3B82F6]'
                    }`}
                  >
                    {person && (
                      <span
                        className={`pointer-events-none absolute left-0 -bottom-6 rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap shadow-sm transition-colors ${
                          isHighlighted
                            ? 'bg-[#1D4ED8] text-white'
                            : 'bg-black/80 text-white'
                        }`}
                      >
                        {person.name}
                      </span>
                    )}
                  </button>
                );
              })}
          </div>

          {total > 1 && (
            <button
              type="button"
              onClick={onNext}
              aria-label="Próxima foto"
              className="absolute right-3 sm:right-5 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white border border-white/15 cursor-pointer transition-colors hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-[#3B82F6]"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Right sidebar: Detected faces editor */}
      <aside className="w-full lg:w-[320px] shrink-0 border-t lg:border-t-0 lg:border-l border-white/10 bg-[#151514] flex flex-col max-h-[38vh] lg:max-h-none">
        <div className="px-5 py-4 border-b border-white/10">
          <h2 className="font-display text-base font-semibold text-white">
            Rostos nesta foto
          </h2>
          <p className="text-xs text-white/55 mt-0.5">
            Corrija o agrupamento ou crie uma nova pessoa.
          </p>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {activeFaces.length === 0 ? (
            <p className="text-sm text-white/60 leading-relaxed">
              Nenhum rosto ativo foi identificado nesta foto. Ela ficará na pasta{' '}
              <strong className="text-white/90 font-medium">Sem rosto</strong> ao exportar.
            </p>
          ) : (
            activeFaces.map((face) => {
              const person = peopleMap.get(face.personId);
              const isHighlighted = highlightedFaceId === face.id;
              return (
                <div
                  key={face.id}
                  onMouseEnter={() => setHighlightedFaceId(face.id)}
                  onMouseLeave={() => setHighlightedFaceId(null)}
                  className={`rounded-lg border p-3 transition-colors ${
                    isHighlighted
                      ? 'border-[#3B82F6] bg-white/8'
                      : 'border-white/10 bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center gap-3 mb-2.5">
                    <img
                      src={face.avatarUrl}
                      alt={person?.name || 'Rosto detectado'}
                      className="h-11 w-11 rounded-lg object-cover shrink-0 bg-white/10"
                    />
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => person && onOpenPerson(person.id)}
                        className="block truncate text-sm font-medium text-white cursor-pointer hover:underline text-left"
                      >
                        {person?.name || 'Sem grupo'}
                      </button>
                      <p className="text-xs text-white/50 tabular-nums">
                        Confiança {Math.round(face.score * 100)}%
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDismissFace(face.id)}
                      title="Ignorar detecção incorreta"
                      aria-label="Ignorar este rosto"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-white/45 cursor-pointer transition-colors hover:bg-white/10 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Atribuir rosto a uma pessoa"
                      value={face.personId}
                      onChange={(e) => onReassignFace(face.id, e.target.value)}
                      className="h-8 flex-1 min-w-0 rounded-md border border-white/15 bg-[#1F1F1D] px-2 text-xs text-white focus-visible:outline-2 focus-visible:outline-[#3B82F6]"
                    >
                      {people.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => onReassignFace(face.id, 'NEW')}
                      title="Separar em uma nova pessoa"
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2.5 text-xs font-medium text-white/85 whitespace-nowrap cursor-pointer transition-colors hover:bg-white/12"
                    >
                      <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Nova</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
