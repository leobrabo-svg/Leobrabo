import { useRef, useState } from 'react';
import { Download, Loader2, Search, Upload, X } from 'lucide-react';
import type { DetectedFace, EventPhoto, ReferenceMatch } from '../types';
import {
  distanceToSimilarityPercent,
  euclideanDistance,
  extractPrimaryFaceDescriptor,
} from '../lib/faceEngine';
import { exportSingleGroupToZip } from '../lib/exportZip';

interface SearchFacePanelProps {
  photos: EventPhoto[];
  faces: DetectedFace[];
  onOpenPhoto: (photoId: string, orderedIds: string[]) => void;
  onNotify: (message: string, tone?: 'default' | 'error') => void;
}

export function SearchFacePanel({
  photos,
  faces,
  onOpenPhoto,
  onNotify,
}: SearchFacePanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [refUrl, setRefUrl] = useState<string | null>(null);
  const [refAvatar, setRefAvatar] = useState<string | null>(null);
  const [refDescriptor, setRefDescriptor] = useState<Float32Array | null>(null);
  const [refCount, setRefCount] = useState<number>(0);
  const [threshold, setThreshold] = useState<number>(0.55);
  const [isScanning, setIsScanning] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) {
      setErrorMsg('Envie um arquivo de imagem válido (JPG, PNG ou WebP).');
      return;
    }

    setErrorMsg(null);
    setIsScanning(true);

    if (refUrl) URL.revokeObjectURL(refUrl);
    const nextUrl = URL.createObjectURL(file);
    setRefUrl(nextUrl);

    try {
      const result = await extractPrimaryFaceDescriptor(nextUrl);
      if (!result) {
        setRefDescriptor(null);
        setRefAvatar(null);
        setErrorMsg(
          'Não foi possível detectar um rosto nítido nessa foto. Tente uma selfie frontal com boa luz.'
        );
        return;
      }
      setRefDescriptor(result.descriptor);
      setRefAvatar(result.avatarUrl);
      setRefCount(result.faceCount);
    } catch {
      setRefDescriptor(null);
      setRefAvatar(null);
      setErrorMsg('Ocorreu um erro ao analisar a foto de referência.');
    } finally {
      setIsScanning(false);
    }
  };

  const clearReference = () => {
    if (refUrl) URL.revokeObjectURL(refUrl);
    setRefUrl(null);
    setRefAvatar(null);
    setRefDescriptor(null);
    setRefCount(0);
    setErrorMsg(null);
  };

  const photoMap = new Map(photos.map((p) => [p.id, p]));
  const activeFaces = faces.filter((f) => !f.dismissed);

  const matches: ReferenceMatch[] = [];
  if (refDescriptor) {
    const bestByPhoto = new Map<string, ReferenceMatch>();
    for (const face of activeFaces) {
      const distance = euclideanDistance(refDescriptor, face.descriptor);
      if (distance <= threshold) {
        const existing = bestByPhoto.get(face.photoId);
        if (!existing || distance < existing.distance) {
          bestByPhoto.set(face.photoId, {
            photoId: face.photoId,
            faceId: face.id,
            distance,
            similarity: distanceToSimilarityPercent(distance),
            box: face.box,
          });
        }
      }
    }
    matches.push(...bestByPhoto.values());
    matches.sort((a, b) => a.distance - b.distance);
  }

  const matchedPhotos = matches
    .map((m) => photoMap.get(m.photoId))
    .filter((p): p is EventPhoto => Boolean(p));

  const handleExportMatches = async () => {
    if (matchedPhotos.length === 0) return;
    setIsExporting(true);
    try {
      await exportSingleGroupToZip('Fotos encontradas', matchedPhotos);
      onNotify(`${matchedPhotos.length} fotos exportadas em ZIP.`);
    } catch {
      onNotify('Não foi possível gerar o arquivo ZIP.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <section className="space-y-8">
      <div className="max-w-xl">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-[#141413]">
          Buscar uma pessoa por foto
        </h2>
        <p className="text-sm text-[#555551] mt-1.5 leading-relaxed">
          Envie uma selfie ou foto de referência para encontrar rapidamente todas as fotos do evento
          em que essa pessoa aparece.
        </p>
      </div>

      {/* Reference uploader / active preview */}
      <div className="rounded-xl border border-[#E5E5E0] bg-white p-6">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        {!refUrl ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="w-full flex flex-col sm:flex-row items-center justify-center gap-4 rounded-lg border border-dashed border-[#CECEC7] bg-[#FAF9F6] px-6 py-10 text-center sm:text-left cursor-pointer transition-colors hover:border-[#141413] hover:bg-[#F3F2EE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
          >
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white border border-[#E5E5E0] text-[#141413] shrink-0">
              <Upload className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-[#141413]">
                Selecionar foto de referência
              </p>
              <p className="text-xs text-[#62625E] mt-1">
                Prefira uma foto frontal, nítida e com boa iluminação.
              </p>
            </div>
          </button>
        ) : (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-4 min-w-0">
              <div className="h-20 w-20 rounded-xl overflow-hidden border border-[#E5E5E0] bg-[#EAEAE6] shrink-0">
                <img
                  src={refAvatar || refUrl}
                  alt="Rosto de referência"
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="min-w-0">
                {isScanning ? (
                  <div className="flex items-center gap-2 text-sm font-medium text-[#141413]">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Extraindo características faciais…</span>
                  </div>
                ) : refDescriptor ? (
                  <>
                    <p className="text-sm font-semibold text-[#141413] tabular-nums">
                      {matches.length}{' '}
                      {matches.length === 1 ? 'foto encontrada' : 'fotos encontradas'}
                    </p>
                    <p className="text-xs text-[#62625E] mt-0.5">
                      {refCount > 1
                        ? `Usando o rosto principal entre ${refCount} detectados na referência.`
                        : 'Rosto de referência analisado localmente.'}
                    </p>
                  </>
                ) : (
                  <p className="text-sm font-medium text-red-700">Rosto não identificado</p>
                )}

                <div className="flex items-center gap-4 mt-2.5 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className="text-[#1D4ED8] cursor-pointer hover:underline"
                  >
                    Trocar foto
                  </button>
                  <button
                    type="button"
                    onClick={clearReference}
                    className="inline-flex items-center gap-1 text-[#62625E] cursor-pointer hover:text-[#141413]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Limpar</span>
                  </button>
                </div>
              </div>
            </div>

            {refDescriptor && (
              <div className="flex flex-wrap items-center gap-5">
                <label className="flex flex-col gap-1.5 min-w-[200px]">
                  <span className="flex items-center justify-between text-xs text-[#62625E]">
                    <span>Sensibilidade da busca</span>
                    <span className="tabular-nums font-medium text-[#141413]">
                      {Math.round(threshold * 100)}
                    </span>
                  </span>
                  <input
                    type="range"
                    min={0.4}
                    max={0.68}
                    step={0.01}
                    value={threshold}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                    className="rostro-slider w-full"
                  />
                </label>

                {matchedPhotos.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportMatches}
                    disabled={isExporting}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#141413] px-4 text-sm font-medium text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-[#1D4ED8] disabled:opacity-50"
                  >
                    {isExporting ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Download className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>Baixar ZIP</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {errorMsg}
          </p>
        )}
      </div>

      {/* Matches grid */}
      {refDescriptor && !isScanning && (
        <div>
          {matches.length === 0 ? (
            <div className="rounded-xl border border-[#E5E5E0] bg-white px-6 py-12 text-center">
              <Search className="h-6 w-6 text-[#8C8C87] mx-auto mb-3" aria-hidden="true" />
              <p className="text-sm font-medium text-[#141413]">
                Nenhuma foto correspondeu com essa sensibilidade
              </p>
              <p className="text-xs text-[#62625E] mt-1">
                Experimente deslizar a sensibilidade um pouco para a direita para incluir ângulos
                mais variados.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {matches.map((match) => {
                const photo = photoMap.get(match.photoId);
                if (!photo) return null;
                return (
                  <button
                    key={match.photoId}
                    type="button"
                    onClick={() =>
                      onOpenPhoto(
                        photo.id,
                        matches.map((m) => m.photoId)
                      )
                    }
                    className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-[#E5E5E0] bg-[#EAEAE6] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                  >
                    <img
                      src={photo.url}
                      alt={photo.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
                    <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2 text-xs text-white">
                      <span className="truncate font-medium">{photo.name}</span>
                      <span className="tabular-nums text-white/90 shrink-0">
                        {match.similarity}% similar
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
