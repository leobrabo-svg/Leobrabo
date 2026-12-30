import { useCallback, useEffect, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AnalysisProgress,
  DetectedFace,
  EventPhoto,
  PersonGroup,
  WorkspaceTab,
} from './types';
import {
  buildPeopleFromFaces,
  clusterFaces,
  detectFacesInPhoto,
  loadFaceModels,
} from './lib/faceEngine';
import { loadSamplePhotosAsFiles } from './lib/samplePhotos';
import { exportAllPeopleToZip, exportSingleGroupToZip } from './lib/exportZip';
import { clearAccessToken, googleSignIn, initAuth, logout } from './lib/googleAuth';
import { TopBar } from './components/TopBar';
import { WelcomeScreen } from './components/WelcomeScreen';
import { WorkspaceView } from './components/WorkspaceView';
import { PhotoLightbox } from './components/PhotoLightbox';
import { GoogleDriveModal } from './components/GoogleDriveModal';

const DEFAULT_THRESHOLD = 0.52;

interface LightboxState {
  photoId: string;
  orderedIds: string[];
}

interface ToastState {
  message: string;
  tone: 'default' | 'error';
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const photosRef = useRef<EventPhoto[]>([]);
  const facesRef = useRef<DetectedFace[]>([]);
  const peopleRef = useRef<PersonGroup[]>([]);
  const thresholdRef = useRef<number>(DEFAULT_THRESHOLD);

  const [photos, setPhotos] = useState<EventPhoto[]>([]);
  const [faces, setFaces] = useState<DetectedFace[]>([]);
  const [people, setPeople] = useState<PersonGroup[]>([]);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('people');
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [threshold, setThreshold] = useState<number>(DEFAULT_THRESHOLD);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isLoadingSample, setIsLoadingSample] = useState(false);
  const [isExportingAll, setIsExportingAll] = useState(false);
  const [exportProgress, setExportProgress] = useState<number | null>(null);
  const [exportingGroupId, setExportingGroupId] = useState<string | null>(null);
  const [driveModalOpen, setDriveModalOpen] = useState(false);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [driveAccessToken, setDriveAccessToken] = useState<string | null>(null);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);
  const [googleAuthError, setGoogleAuthError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [progress, setProgress] = useState<AnalysisProgress>({
    active: false,
    stage: 'models',
    message: '',
    current: 0,
    total: 0,
    facesFound: 0,
  });

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, token) => {
        setGoogleUser(signedInUser);
        setDriveAccessToken(token);
      },
      () => {
        setGoogleUser(null);
        setDriveAccessToken(null);
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(() => {
    facesRef.current = faces;
  }, [faces]);

  useEffect(() => {
    peopleRef.current = people;
  }, [people]);

  useEffect(() => {
    thresholdRef.current = threshold;
  }, [threshold]);

  // Ensure folder selection attribute is applied cleanly for browsers supporting it
  useEffect(() => {
    if (folderInputRef.current) {
      folderInputRef.current.setAttribute('webkitdirectory', '');
      folderInputRef.current.setAttribute('directory', '');
    }
  }, []);

  // Revoke object URLs on unmount
  useEffect(() => {
    return () => {
      for (const p of photosRef.current) {
        URL.revokeObjectURL(p.url);
      }
    };
  }, []);

  const notify = useCallback((message: string, tone: 'default' | 'error' = 'default') => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleGoogleSignIn = useCallback(async (): Promise<string | null> => {
    setIsGoogleSigningIn(true);
    setGoogleAuthError(null);
    try {
      const result = await googleSignIn();
      setGoogleUser(result.user);
      setDriveAccessToken(result.accessToken);
      return result.accessToken;
    } catch {
      setGoogleAuthError(
        'O login foi cancelado ou bloqueado pelo navegador. Permita pop-ups e tente novamente.'
      );
      return null;
    } finally {
      setIsGoogleSigningIn(false);
    }
  }, []);

  const handleGoogleSignOut = useCallback(async () => {
    await logout();
    setGoogleUser(null);
    setDriveAccessToken(null);
    setGoogleAuthError(null);
  }, []);

  const handleGoogleAuthExpired = useCallback(() => {
    clearAccessToken();
    setDriveAccessToken(null);
  }, []);

  const processFiles = useCallback(
    async (rawFiles: File[]) => {
      const imageFiles = rawFiles.filter(
        (file) =>
          file.type.startsWith('image/') ||
          /\.(jpe?g|png|webp|avif|bmp)$/i.test(file.name)
      );

      if (imageFiles.length === 0) {
        notify('Nenhuma imagem válida encontrada (use JPG, PNG ou WebP).', 'error');
        return;
      }

      const newPhotos: EventPhoto[] = imageFiles.map((file, idx) => ({
        id: `photo-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        file,
        url: URL.createObjectURL(file),
        width: 0,
        height: 0,
        size: file.size,
        analyzed: false,
      }));

      setPhotos((prev) => [...prev, ...newPhotos]);
      setActiveTab('people');
      setSelectedPersonId(null);

      setProgress({
        active: true,
        stage: 'models',
        message: 'Preparando reconhecimento facial…',
        current: 0,
        total: newPhotos.length,
        facesFound: facesRef.current.filter((f) => !f.dismissed).length,
      });

      try {
        await loadFaceModels((msg) => {
          setProgress((prev) => ({ ...prev, stage: 'models', message: msg }));
        });

        const newlyDetected: DetectedFace[] = [];
        let cumulativeFaces = facesRef.current.filter((f) => !f.dismissed).length;

        for (let i = 0; i < newPhotos.length; i++) {
          const item = newPhotos[i];
          setProgress({
            active: true,
            stage: 'scanning',
            message: `Analisando ${item.name}…`,
            current: i + 1,
            total: newPhotos.length,
            facesFound: cumulativeFaces,
          });

          try {
            const result = await detectFacesInPhoto(item);
            cumulativeFaces += result.faces.length;
            newlyDetected.push(...result.faces);

            setPhotos((prev) =>
              prev.map((p) =>
                p.id === item.id
                  ? { ...p, width: result.width, height: result.height, analyzed: true }
                  : p
              )
            );
          } catch {
            setPhotos((prev) =>
              prev.map((p) => (p.id === item.id ? { ...p, analyzed: true } : p))
            );
          }
        }

        setProgress((prev) => ({
          ...prev,
          stage: 'clustering',
          message: 'Agrupando rostos semelhantes…',
          facesFound: cumulativeFaces,
        }));

        const combinedFaces = [...facesRef.current, ...newlyDetected];
        const clustered = clusterFaces(
          combinedFaces,
          thresholdRef.current,
          peopleRef.current
        );

        setFaces(clustered.faces);
        setPeople(clustered.people);
        notify(
          `${newPhotos.length} ${newPhotos.length === 1 ? 'foto analisada' : 'fotos analisadas'} · ${clustered.people.length} ${clustered.people.length === 1 ? 'pessoa identificada' : 'pessoas identificadas'}.`
        );
      } catch {
        notify(
          'Não foi possível carregar os modelos de reconhecimento facial. Recarregue a página.',
          'error'
        );
      } finally {
        setProgress({
          active: false,
          stage: 'models',
          message: '',
          current: 0,
          total: 0,
          facesFound: 0,
        });
      }
    },
    [notify]
  );

  const handleLoadSample = useCallback(async () => {
    setIsLoadingSample(true);
    try {
      const sampleFiles = await loadSamplePhotosAsFiles();
      await processFiles(sampleFiles);
    } catch {
      notify('Não foi possível carregar as fotos de exemplo.', 'error');
    } finally {
      setIsLoadingSample(false);
    }
  }, [processFiles, notify]);

  const handleThresholdChange = useCallback((next: number) => {
    setThreshold(next);
    const clustered = clusterFaces(facesRef.current, next, peopleRef.current);
    setFaces(clustered.faces);
    setPeople(clustered.people);
  }, []);

  const handleRenamePerson = useCallback((personId: string, newName: string) => {
    setPeople((prev) =>
      prev.map((p) => (p.id === personId ? { ...p, name: newName, customName: true } : p))
    );
  }, []);

  const handleMergePeople = useCallback(
    (personIds: string[]) => {
      if (personIds.length < 2) return;
      const targetId = personIds[0];
      const mergeSet = new Set(personIds);

      // Prefer custom name if one of the merged groups has one
      const named = peopleRef.current.find((p) => mergeSet.has(p.id) && p.customName);
      const updatedPeopleSeed = peopleRef.current.map((p) =>
        p.id === targetId && named ? { ...p, name: named.name, customName: true } : p
      );

      const updatedFaces = facesRef.current.map((f) =>
        mergeSet.has(f.personId)
          ? { ...f, personId: targetId, manualOverride: true }
          : f
      );

      const nextPeople = buildPeopleFromFaces(updatedFaces, updatedPeopleSeed);
      setFaces(updatedFaces);
      setPeople(nextPeople);
      notify(`${personIds.length} grupos unidos em um único álbum.`);
    },
    [notify]
  );

  const handleReassignFace = useCallback(
    (faceId: string, targetPersonId: string | 'NEW') => {
      let resolvedId = targetPersonId;
      if (targetPersonId === 'NEW') {
        resolvedId = `person-manual-${Date.now()}`;
      }

      const updatedFaces = facesRef.current.map((f) =>
        f.id === faceId ? { ...f, personId: resolvedId, manualOverride: true } : f
      );
      const nextPeople = buildPeopleFromFaces(updatedFaces, peopleRef.current);
      setFaces(updatedFaces);
      setPeople(nextPeople);

      if (targetPersonId === 'NEW') {
        notify('Rosto separado em uma nova pessoa.');
      }
    },
    [notify]
  );

  const handleDismissFace = useCallback(
    (faceId: string) => {
      const updatedFaces = facesRef.current.map((f) =>
        f.id === faceId ? { ...f, dismissed: true } : f
      );
      const nextPeople = buildPeopleFromFaces(updatedFaces, peopleRef.current);
      setFaces(updatedFaces);
      setPeople(nextPeople);

      if (selectedPersonId && selectedPersonId !== 'NO_FACE') {
        const stillExists = nextPeople.some((p) => p.id === selectedPersonId);
        if (!stillExists) setSelectedPersonId(null);
      }
      notify('Marcação removida desta foto.');
    },
    [selectedPersonId, notify]
  );

  const handleExportAll = useCallback(async () => {
    if (photos.length === 0) return;
    setIsExportingAll(true);
    setExportProgress(0);
    try {
      await exportAllPeopleToZip(photos, faces, people, (pct) => setExportProgress(pct));
      notify('Arquivo ZIP gerado com todas as pastas.');
    } catch {
      notify('Erro ao gerar o arquivo ZIP.', 'error');
    } finally {
      setIsExportingAll(false);
      setExportProgress(null);
    }
  }, [photos, faces, people, notify]);

  const handleExportPerson = useCallback(
    async (groupId: string | 'NO_FACE') => {
      setExportingGroupId(groupId);
      try {
        const activeFaces = faces.filter((f) => !f.dismissed);
        if (groupId === 'NO_FACE') {
          const withFace = new Set(activeFaces.map((f) => f.photoId));
          const list = photos.filter((p) => !withFace.has(p.id));
          await exportSingleGroupToZip('Sem rosto', list);
          notify(`Pasta "Sem rosto" exportada (${list.length} fotos).`);
        } else {
          const person = people.find((p) => p.id === groupId);
          if (!person) return;
          const ids = new Set(
            activeFaces.filter((f) => f.personId === groupId).map((f) => f.photoId)
          );
          const list = photos.filter((p) => ids.has(p.id));
          await exportSingleGroupToZip(person.name, list);
          notify(`Pasta "${person.name}" exportada (${list.length} fotos).`);
        }
      } catch {
        notify('Não foi possível exportar esta pasta.', 'error');
      } finally {
        setExportingGroupId(null);
      }
    },
    [photos, faces, people, notify]
  );

  const handleResetAll = useCallback(() => {
    for (const p of photosRef.current) {
      URL.revokeObjectURL(p.url);
    }
    setPhotos([]);
    setFaces([]);
    setPeople([]);
    setSelectedPersonId(null);
    setActiveTab('people');
    setLightbox(null);
    setThreshold(DEFAULT_THRESHOLD);
  }, []);

  // Full-window drag & drop handlers
  const dragDepthRef = useRef(0);
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    if (!e.dataTransfer.types.includes('Files')) return;
    dragDepthRef.current += 1;
    setIsDraggingOver(true);
  };
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDraggingOver(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingOver(false);
    const dropped = Array.from(e.dataTransfer.files);
    if (dropped.length > 0) {
      void processFiles(dropped);
    }
  };

  const openLightbox = (photoId: string, orderedIds: string[]) => {
    setLightbox({ photoId, orderedIds });
  };

  const lightboxIndex = lightbox
    ? Math.max(0, lightbox.orderedIds.indexOf(lightbox.photoId))
    : 0;
  const lightboxPhoto = lightbox
    ? photos.find((p) => p.id === lightbox.photoId) ?? null
    : null;

  return (
    <div
      className="min-h-screen bg-[#F6F6F3] text-[#141413] flex flex-col"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Hidden file & folder pickers */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length > 0) void processFiles(files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length > 0) void processFiles(files);
          e.target.value = '';
        }}
      />

      <TopBar
        hasPhotos={photos.length > 0}
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          if (tab !== 'people') setSelectedPersonId(null);
        }}
        onLogoClick={() => {
          if (photos.length > 0) {
            setActiveTab('people');
            setSelectedPersonId(null);
          }
        }}
        onUploadClick={() => fileInputRef.current?.click()}
        onExportAllClick={() => void handleExportAll()}
        isExporting={isExportingAll}
        exportProgress={exportProgress}
        isAnalyzing={progress.active}
      />

      <div className="flex-1">
        {photos.length === 0 ? (
          <WelcomeScreen
            onUploadClick={() => fileInputRef.current?.click()}
            onFolderClick={() => folderInputRef.current?.click()}
            onDriveClick={() => setDriveModalOpen(true)}
            onLoadSampleClick={() => void handleLoadSample()}
            isLoadingSample={isLoadingSample}
          />
        ) : (
          <WorkspaceView
            photos={photos}
            faces={faces}
            people={people}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            selectedPersonId={selectedPersonId}
            onSelectPerson={setSelectedPersonId}
            threshold={threshold}
            onThresholdChange={handleThresholdChange}
            progress={progress}
            onRenamePerson={handleRenamePerson}
            onMergePeople={handleMergePeople}
            onOpenPhoto={openLightbox}
            onAddMorePhotos={() => fileInputRef.current?.click()}
            onOpenDriveClick={() => setDriveModalOpen(true)}
            onExportPerson={(id) => void handleExportPerson(id)}
            onResetAll={handleResetAll}
            exportingGroupId={exportingGroupId}
            onNotify={notify}
          />
        )}
      </div>

      <GoogleDriveModal
        open={driveModalOpen}
        onClose={() => setDriveModalOpen(false)}
        user={googleUser}
        accessToken={driveAccessToken}
        isSigningIn={isGoogleSigningIn}
        authError={googleAuthError}
        onSignIn={handleGoogleSignIn}
        onSignOut={handleGoogleSignOut}
        onAuthExpired={handleGoogleAuthExpired}
        onFilesImported={(importedFiles) => {
          void processFiles(importedFiles);
        }}
      />

      {/* Full-window drag overlay */}
      {isDraggingOver && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/55 backdrop-blur-sm p-6">
          <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-white/80 bg-[#141413]/85 px-12 py-14 text-center text-white">
            <Upload className="h-9 w-9 mb-4" aria-hidden="true" />
            <p className="font-display text-2xl font-semibold">Solte suas fotos aqui</p>
            <p className="text-sm text-white/75 mt-1">
              JPG, PNG ou WebP · processadas localmente
            </p>
          </div>
        </div>
      )}

      {/* Photo lightbox viewer */}
      {lightbox && lightboxPhoto && (
        <PhotoLightbox
          photo={lightboxPhoto}
          photoFaces={faces.filter((f) => f.photoId === lightboxPhoto.id)}
          people={people}
          index={lightboxIndex}
          total={lightbox.orderedIds.length}
          onClose={() => setLightbox(null)}
          onPrev={() => {
            const len = lightbox.orderedIds.length;
            const prevIdx = (lightboxIndex - 1 + len) % len;
            setLightbox({ ...lightbox, photoId: lightbox.orderedIds[prevIdx] });
          }}
          onNext={() => {
            const len = lightbox.orderedIds.length;
            const nextIdx = (lightboxIndex + 1) % len;
            setLightbox({ ...lightbox, photoId: lightbox.orderedIds[nextIdx] });
          }}
          onReassignFace={handleReassignFace}
          onDismissFace={handleDismissFace}
          onOpenPerson={(personId) => {
            setLightbox(null);
            setActiveTab('people');
            setSelectedPersonId(personId);
          }}
        />
      )}

      {/* Quiet toast notification */}
      {toast && (
        <div
          role={toast.tone === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-lg px-4 py-2.5 text-sm font-medium shadow-lg whitespace-nowrap ${
            toast.tone === 'error'
              ? 'bg-red-700 text-white'
              : 'bg-[#141413] text-white'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
