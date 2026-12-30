import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  ImageOff,
  Link2,
  Loader2,
  Merge,
  Pencil,
  Plus,
  RotateCcw,
} from 'lucide-react';
import type {
  AnalysisProgress,
  DetectedFace,
  EventPhoto,
  PersonGroup,
  WorkspaceTab,
} from '../types';
import { SearchFacePanel } from './SearchFacePanel';

interface WorkspaceViewProps {
  photos: EventPhoto[];
  faces: DetectedFace[];
  people: PersonGroup[];
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  selectedPersonId: string | null; // person.id | 'NO_FACE' | null
  onSelectPerson: (id: string | null) => void;
  threshold: number;
  onThresholdChange: (next: number) => void;
  progress: AnalysisProgress;
  onRenamePerson: (personId: string, newName: string) => void;
  onMergePeople: (personIds: string[]) => void;
  onOpenPhoto: (photoId: string, orderedIds: string[]) => void;
  onAddMorePhotos: () => void;
  onOpenDriveClick: () => void;
  onExportPerson: (personId: string | 'NO_FACE') => void;
  onResetAll: () => void;
  exportingGroupId: string | null;
  onNotify: (message: string, tone?: 'default' | 'error') => void;
}

type PersonPhotoFilter = 'all' | 'solo' | 'group';

export function WorkspaceView({
  photos,
  faces,
  people,
  activeTab,
  onTabChange,
  selectedPersonId,
  onSelectPerson,
  threshold,
  onThresholdChange,
  progress,
  onRenamePerson,
  onMergePeople,
  onOpenPhoto,
  onAddMorePhotos,
  onOpenDriveClick,
  onExportPerson,
  onResetAll,
  exportingGroupId,
  onNotify,
}: WorkspaceViewProps) {
  const [mergeMode, setMergeMode] = useState(false);
  const [mergeSelectedIds, setMergeSelectedIds] = useState<string[]>([]);
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [personFilter, setPersonFilter] = useState<PersonPhotoFilter>('all');

  const activeFaces = useMemo(() => faces.filter((f) => !f.dismissed), [faces]);

  const photoMap = useMemo(() => new Map(photos.map((p) => [p.id, p])), [photos]);

  const facesByPhoto = useMemo(() => {
    const map = new Map<string, DetectedFace[]>();
    for (const face of activeFaces) {
      const list = map.get(face.photoId) ?? [];
      list.push(face);
      map.set(face.photoId, list);
    }
    return map;
  }, [activeFaces]);

  const photosByPerson = useMemo(() => {
    const map = new Map<string, EventPhoto[]>();
    for (const person of people) {
      const seen = new Set<string>();
      const list: EventPhoto[] = [];
      for (const face of activeFaces) {
        if (face.personId === person.id && !seen.has(face.photoId)) {
          const photo = photoMap.get(face.photoId);
          if (photo) {
            seen.add(face.photoId);
            list.push(photo);
          }
        }
      }
      map.set(person.id, list);
    }
    return map;
  }, [people, activeFaces, photoMap]);

  const noFacePhotos = useMemo(
    () => photos.filter((p) => p.analyzed && (facesByPhoto.get(p.id)?.length ?? 0) === 0),
    [photos, facesByPhoto]
  );

  const selectedPerson = useMemo(
    () =>
      selectedPersonId && selectedPersonId !== 'NO_FACE'
        ? people.find((p) => p.id === selectedPersonId) ?? null
        : null,
    [people, selectedPersonId]
  );

  const startRename = (person: PersonGroup) => {
    setEditingPersonId(person.id);
    setDraftName(person.name);
  };

  const commitRename = (personId: string) => {
    const trimmed = draftName.trim();
    if (trimmed) {
      onRenamePerson(personId, trimmed);
    }
    setEditingPersonId(null);
  };

  const toggleMergeSelection = (personId: string) => {
    setMergeSelectedIds((prev) =>
      prev.includes(personId) ? prev.filter((id) => id !== personId) : [...prev, personId]
    );
  };

  const handleConfirmMerge = () => {
    if (mergeSelectedIds.length < 2) return;
    onMergePeople(mergeSelectedIds);
    setMergeSelectedIds([]);
    setMergeMode(false);
  };

  const cancelMerge = () => {
    setMergeMode(false);
    setMergeSelectedIds([]);
  };

  const peopleMap = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);

  const sensitivityLabel =
    threshold <= 0.47 ? 'Rigoroso' : threshold >= 0.57 ? 'Abrangente' : 'Equilibrado';

  const progressPct =
    progress.total > 0 ? Math.min(100, Math.round((progress.current / progress.total) * 100)) : 0;

  return (
    <main className="mx-auto max-w-[1280px] px-6 lg:px-10 py-8 lg:py-10 space-y-8">
      {/* Mobile-only navigation tabs */}
      <div className="flex sm:hidden items-center gap-1 p-1 rounded-lg bg-[#EAEAE5]">
        {(
          [
            { id: 'people', label: 'Pessoas' },
            { id: 'photos', label: 'Todas' },
            { id: 'search', label: 'Buscar' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              onTabChange(tab.id);
              onSelectPerson(null);
            }}
            className={`flex-1 py-2 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === tab.id
                ? 'bg-white text-[#141413] shadow-sm'
                : 'text-[#62625E] hover:text-[#141413]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Analysis progress strip */}
      {progress.active && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-[#E5E5E0] bg-white px-5 py-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm font-medium text-[#141413]">
              <Loader2 className="h-4 w-4 animate-spin text-[#1D4ED8] shrink-0" aria-hidden="true" />
              <span>{progress.message}</span>
            </div>
            {progress.total > 0 && (
              <span className="text-xs text-[#62625E] tabular-nums">
                {progress.current} de {progress.total} · {progress.facesFound}{' '}
                {progress.facesFound === 1 ? 'rosto' : 'rostos'}
              </span>
            )}
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECECE7]">
            <div
              className="h-full rounded-full bg-[#1D4ED8] transition-transform duration-200 origin-left"
              style={{
                transform: `scaleX(${progress.stage === 'models' ? 0.12 : Math.max(0.08, progressPct / 100)})`,
              }}
            />
          </div>
        </div>
      )}

      {/* Workspace summary & toolbar */}
      {activeTab !== 'search' && !selectedPersonId && (
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-[#E5E5E0]">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#141413]">
              {activeTab === 'people' ? 'Pessoas identificadas' : 'Todas as fotos'}
            </h1>
            <p className="text-sm text-[#62625E] mt-1 tabular-nums">
              {photos.length} {photos.length === 1 ? 'foto' : 'fotos'}
              <span aria-hidden="true" className="mx-2">
                ·
              </span>
              {people.length} {people.length === 1 ? 'pessoa' : 'pessoas'}
              {noFacePhotos.length > 0 && (
                <>
                  <span aria-hidden="true" className="mx-2">
                    ·
                  </span>
                  {noFacePhotos.length} sem rosto
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            {/* Live clustering sensitivity slider */}
            {activeTab === 'people' && activeFaces.length > 1 && (
              <label className="flex items-center gap-3">
                <span className="text-xs text-[#62625E] whitespace-nowrap">
                  Agrupamento: <strong className="font-medium text-[#141413]">{sensitivityLabel}</strong>
                </span>
                <input
                  type="range"
                  min={0.42}
                  max={0.62}
                  step={0.01}
                  value={threshold}
                  onChange={(e) => onThresholdChange(Number(e.target.value))}
                  aria-label="Sensibilidade do agrupamento facial"
                  className="rostro-slider w-28"
                />
              </label>
            )}

            {/* Merge toggle */}
            {activeTab === 'people' && people.length >= 2 && (
              <button
                type="button"
                onClick={() => (mergeMode ? cancelMerge() : setMergeMode(true))}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  mergeMode
                    ? 'border-[#1D4ED8] bg-[#1D4ED8]/8 text-[#1D4ED8]'
                    : 'border-[#D8D8D2] bg-white text-[#141413] hover:border-[#141413]'
                }`}
              >
                <Merge className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{mergeMode ? 'Cancelar união' : 'Unir pessoas'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenDriveClick}
              disabled={progress.active}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D8D8D2] bg-white px-3 text-xs font-medium text-[#141413] whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:border-[#141413] disabled:opacity-50"
            >
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Google Drive</span>
            </button>

            <button
              type="button"
              onClick={onAddMorePhotos}
              disabled={progress.active}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D8D8D2] bg-white px-3 text-xs font-medium text-[#141413] whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:border-[#141413] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Adicionar fotos</span>
            </button>

            <button
              type="button"
              onClick={onResetAll}
              disabled={progress.active}
              className="inline-flex h-9 items-center gap-1.5 text-xs font-medium text-[#62625E] whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#141413] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Recomeçar</span>
            </button>
          </div>
        </div>
      )}

      {/* Merge confirmation bar */}
      {mergeMode && activeTab === 'people' && !selectedPersonId && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#1D4ED8]/25 bg-[#1D4ED8]/[0.05] px-5 py-3.5">
          <p className="text-sm text-[#141413]">
            Selecione <strong>duas ou mais pessoas</strong> que são a mesma pessoa para juntá-las
            em um único álbum.
            {mergeSelectedIds.length > 0 && (
              <span className="ml-2 text-[#1D4ED8] font-medium tabular-nums">
                ({mergeSelectedIds.length}{' '}
                {mergeSelectedIds.length === 1 ? 'selecionada' : 'selecionadas'})
              </span>
            )}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={cancelMerge}
              className="h-9 rounded-lg px-3 text-xs font-medium text-[#4E4E4A] cursor-pointer hover:text-[#141413]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={mergeSelectedIds.length < 2}
              onClick={handleConfirmMerge}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 text-xs font-semibold text-white whitespace-nowrap cursor-pointer transition-opacity disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#1E40AF]"
            >
              <Merge className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Unir selecionadas</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB: PEOPLE OVERVIEW */}
      {activeTab === 'people' && !selectedPersonId && (
        <>
          {people.length === 0 && noFacePhotos.length === 0 && !progress.active ? (
            <div className="rounded-xl border border-[#E5E5E0] bg-white px-6 py-16 text-center">
              <p className="text-sm font-medium text-[#141413]">Nenhuma foto analisada ainda</p>
              <p className="text-xs text-[#62625E] mt-1 mb-5">
                Adicione fotos do evento para iniciar o agrupamento por rosto.
              </p>
              <button
                type="button"
                onClick={onAddMorePhotos}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#141413] px-4 text-sm font-medium text-white cursor-pointer hover:bg-[#1D4ED8]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Adicionar fotos</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
              {people.map((person) => {
                const personPhotos = photosByPerson.get(person.id) ?? [];
                const isSelectedForMerge = mergeSelectedIds.includes(person.id);
                const isEditing = editingPersonId === person.id;

                return (
                  <article
                    key={person.id}
                    className={`group rounded-xl border bg-white p-3 transition-colors ${
                      isSelectedForMerge
                        ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/20'
                        : 'border-[#E5E5E0] hover:border-[#C8C8C1]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (mergeMode) {
                          toggleMergeSelection(person.id);
                        } else {
                          setPersonFilter('all');
                          onSelectPerson(person.id);
                        }
                      }}
                      className="relative block aspect-square w-full overflow-hidden rounded-lg bg-[#EAEAE6] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                    >
                      <img
                        src={person.avatarUrl}
                        alt={person.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      {mergeMode && (
                        <span
                          className={`absolute top-2.5 right-2.5 inline-flex h-6 w-6 items-center justify-center rounded-full border transition-colors ${
                            isSelectedForMerge
                              ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                              : 'border-white/90 bg-black/35 text-transparent'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      )}
                    </button>

                    <div className="mt-3 flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <input
                            type="text"
                            autoFocus
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value)}
                            onBlur={() => commitRename(person.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename(person.id);
                              if (e.key === 'Escape') setEditingPersonId(null);
                            }}
                            className="w-full rounded border border-[#1D4ED8] bg-white px-1.5 py-0.5 text-sm font-semibold text-[#141413] focus:outline-none"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (mergeMode) {
                                toggleMergeSelection(person.id);
                              } else {
                                setPersonFilter('all');
                                onSelectPerson(person.id);
                              }
                            }}
                            className="block max-w-full truncate text-left text-sm font-semibold text-[#141413] cursor-pointer hover:underline"
                          >
                            {person.name}
                          </button>
                        )}
                        <p className="text-xs text-[#62625E] tabular-nums mt-0.5">
                          {personPhotos.length}{' '}
                          {personPhotos.length === 1 ? 'foto' : 'fotos'}
                        </p>
                      </div>

                      {!mergeMode && !isEditing && (
                        <div className="flex items-center shrink-0">
                          <button
                            type="button"
                            onClick={() => startRename(person)}
                            aria-label={`Renomear ${person.name}`}
                            title="Renomear"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#7C7C76] cursor-pointer transition-colors hover:bg-[#F2F2EE] hover:text-[#141413]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={exportingGroupId === person.id}
                            onClick={() => onExportPerson(person.id)}
                            aria-label={`Baixar fotos de ${person.name}`}
                            title="Baixar pasta ZIP"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#7C7C76] cursor-pointer transition-colors hover:bg-[#F2F2EE] hover:text-[#141413] disabled:opacity-40"
                          >
                            {exportingGroupId === person.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}

              {/* Special folder: No face detected */}
              {noFacePhotos.length > 0 && !mergeMode && (
                <article className="group rounded-xl border border-[#E5E5E0] bg-white p-3 transition-colors hover:border-[#C8C8C1]">
                  <button
                    type="button"
                    onClick={() => onSelectPerson('NO_FACE')}
                    className="relative block aspect-square w-full overflow-hidden rounded-lg bg-[#EAEAE6] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                  >
                    <img
                      src={noFacePhotos[0].url}
                      alt="Fotos sem rosto detectado"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover opacity-90 transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-black/25 flex items-center justify-center">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/92 text-[#141413]">
                        <ImageOff className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                  </button>
                  <div className="mt-3 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectPerson('NO_FACE')}
                        className="block truncate text-left text-sm font-semibold text-[#141413] cursor-pointer hover:underline"
                      >
                        Sem rosto
                      </button>
                      <p className="text-xs text-[#62625E] tabular-nums mt-0.5">
                        {noFacePhotos.length}{' '}
                        {noFacePhotos.length === 1 ? 'foto' : 'fotos'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={exportingGroupId === 'NO_FACE'}
                      onClick={() => onExportPerson('NO_FACE')}
                      aria-label="Baixar fotos sem rosto"
                      title="Baixar pasta ZIP"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#7C7C76] cursor-pointer transition-colors hover:bg-[#F2F2EE] hover:text-[#141413]"
                    >
                      {exportingGroupId === 'NO_FACE' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </article>
              )}
            </div>
          )}
        </>
      )}

      {/* TAB: PERSON ALBUM DETAIL */}
      {activeTab === 'people' && selectedPerson && (() => {
        const allPersonPhotos = photosByPerson.get(selectedPerson.id) ?? [];
        const soloPhotos = allPersonPhotos.filter(
          (p) => (facesByPhoto.get(p.id)?.length ?? 0) === 1
        );
        const groupPhotos = allPersonPhotos.filter(
          (p) => (facesByPhoto.get(p.id)?.length ?? 0) > 1
        );
        const visiblePhotos =
          personFilter === 'solo'
            ? soloPhotos
            : personFilter === 'group'
              ? groupPhotos
              : allPersonPhotos;
        const isEditing = editingPersonId === selectedPerson.id;

        return (
          <section className="space-y-6">
            <button
              type="button"
              onClick={() => onSelectPerson(null)}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#62625E] cursor-pointer transition-colors hover:text-[#141413]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Voltar para pessoas</span>
            </button>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-[#E5E5E0]">
              <div className="flex items-center gap-5 min-w-0">
                <img
                  src={selectedPerson.avatarUrl}
                  alt={selectedPerson.name}
                  className="h-20 w-20 rounded-xl border border-[#E5E5E0] object-cover shrink-0 bg-[#EAEAE6]"
                />
                <div className="min-w-0">
                  {isEditing ? (
                    <input
                      type="text"
                      autoFocus
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onBlur={() => commitRename(selectedPerson.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename(selectedPerson.id);
                        if (e.key === 'Escape') setEditingPersonId(null);
                      }}
                      className="font-display text-2xl font-semibold text-[#141413] bg-white border border-[#1D4ED8] rounded-md px-2 py-0.5 focus:outline-none max-w-full"
                    />
                  ) : (
                    <div className="flex items-center gap-2.5 min-w-0">
                      <h1 className="font-display text-3xl font-semibold tracking-tight text-[#141413] truncate">
                        {selectedPerson.name}
                      </h1>
                      <button
                        type="button"
                        onClick={() => startRename(selectedPerson)}
                        aria-label="Renomear pessoa"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#62625E] shrink-0 cursor-pointer transition-colors hover:bg-[#EAEAE5] hover:text-[#141413]"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                  <p className="text-sm text-[#62625E] tabular-nums mt-1">
                    {allPersonPhotos.length}{' '}
                    {allPersonPhotos.length === 1 ? 'foto' : 'fotos'}
                    {soloPhotos.length > 0 && ` · ${soloPhotos.length} sozinha`}
                    {groupPhotos.length > 0 && ` · ${groupPhotos.length} em grupo`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                {soloPhotos.length > 0 && groupPhotos.length > 0 && (
                  <div className="flex items-center gap-1 rounded-lg bg-[#EAEAE5] p-1">
                    {(
                      [
                        { id: 'all', label: 'Todas' },
                        { id: 'solo', label: 'Sozinha' },
                        { id: 'group', label: 'Em grupo' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setPersonFilter(f.id)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                          personFilter === f.id
                            ? 'bg-white text-[#141413] shadow-sm'
                            : 'text-[#62625E] hover:text-[#141413]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  disabled={exportingGroupId === selectedPerson.id || allPersonPhotos.length === 0}
                  onClick={() => onExportPerson(selectedPerson.id)}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#141413] px-4 text-sm font-medium text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-[#1D4ED8] disabled:opacity-50"
                >
                  {exportingGroupId === selectedPerson.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Baixar pasta</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {visiblePhotos.map((photo) => {
                const pFaces = facesByPhoto.get(photo.id) ?? [];
                const others = pFaces
                  .filter((f) => f.personId !== selectedPerson.id)
                  .map((f) => peopleMap.get(f.personId)?.name)
                  .filter(Boolean);

                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() =>
                      onOpenPhoto(
                        photo.id,
                        visiblePhotos.map((p) => p.id)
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
                    <p className="pointer-events-none absolute inset-x-3 bottom-2.5 truncate text-xs font-medium text-white">
                      {others.length > 0 ? `Com ${others.join(', ')}` : photo.name}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })()}

      {/* TAB: NO FACE FOLDER DETAIL */}
      {activeTab === 'people' && selectedPersonId === 'NO_FACE' && (
        <section className="space-y-6">
          <button
            type="button"
            onClick={() => onSelectPerson(null)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#62625E] cursor-pointer transition-colors hover:text-[#141413]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Voltar para pessoas</span>
          </button>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E5E5E0]">
            <div>
              <h1 className="font-display text-3xl font-semibold tracking-tight text-[#141413]">
                Fotos sem rosto
              </h1>
              <p className="text-sm text-[#62625E] tabular-nums mt-1">
                {noFacePhotos.length} {noFacePhotos.length === 1 ? 'foto' : 'fotos'} de ambiente,
                detalhes ou sem rostos frontais detectados.
              </p>
            </div>
            <button
              type="button"
              disabled={exportingGroupId === 'NO_FACE' || noFacePhotos.length === 0}
              onClick={() => onExportPerson('NO_FACE')}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#141413] px-4 text-sm font-medium text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              {exportingGroupId === 'NO_FACE' ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Baixar pasta</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {noFacePhotos.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={() =>
                  onOpenPhoto(
                    photo.id,
                    noFacePhotos.map((p) => p.id)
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
                <p className="pointer-events-none absolute inset-x-3 bottom-2.5 truncate text-xs font-medium text-white">
                  {photo.name}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* TAB: ALL PHOTOS */}
      {activeTab === 'photos' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {photos.map((photo) => {
            const pFaces = facesByPhoto.get(photo.id) ?? [];
            const names = pFaces
              .map((f) => peopleMap.get(f.personId)?.name)
              .filter(Boolean);
            return (
              <button
                key={photo.id}
                type="button"
                onClick={() =>
                  onOpenPhoto(
                    photo.id,
                    photos.map((p) => p.id)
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
                  <span className="truncate font-medium">
                    {names.length > 0 ? names.join(', ') : photo.name}
                  </span>
                  {pFaces.length > 0 ? (
                    <span className="tabular-nums text-white/85 shrink-0">
                      {pFaces.length} {pFaces.length === 1 ? 'rosto' : 'rostos'}
                    </span>
                  ) : (
                    <span className="text-white/75 shrink-0">
                      {photo.analyzed ? 'Sem rosto' : 'Pendente'}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* TAB: REFERENCE FACE SEARCH */}
      {activeTab === 'search' && (
        <SearchFacePanel
          photos={photos}
          faces={faces}
          onOpenPhoto={onOpenPhoto}
          onNotify={onNotify}
        />
      )}
    </main>
  );
}
