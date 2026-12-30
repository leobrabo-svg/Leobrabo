import { FolderOpen, Image as ImageIcon, Link2, Loader2, ShieldCheck, Upload } from 'lucide-react';
import { SAMPLE_PHOTOS } from '../lib/samplePhotos';

interface WelcomeScreenProps {
  onUploadClick: () => void;
  onFolderClick: () => void;
  onDriveClick: () => void;
  onLoadSampleClick: () => void;
  isLoadingSample: boolean;
}

export function WelcomeScreen({
  onUploadClick,
  onFolderClick,
  onDriveClick,
  onLoadSampleClick,
  isLoadingSample,
}: WelcomeScreenProps) {
  const heroMain = SAMPLE_PHOTOS[0];
  const secondaryTop = SAMPLE_PHOTOS[1];
  const secondaryBottom = SAMPLE_PHOTOS[2];

  return (
    <main className="mx-auto max-w-[1280px] px-6 lg:px-10">
      {/* Split Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch pt-12 pb-16 lg:pt-16 lg:pb-20">
        {/* Left copy & primary actions */}
        <div className="lg:col-span-5 flex flex-col justify-center">
          <p className="text-sm font-medium text-[#62625E] mb-4">
            Organizador de eventos · Processamento local
          </p>

          <h1
            className="font-display font-semibold tracking-tight text-[#141413] leading-[1.06] mb-5"
            style={{
              fontSize: 'clamp(2.35rem, 4.1vw, 3.6rem)',
              textWrap: 'balance',
            }}
          >
            Separe fotos de eventos por pessoa
          </h1>

          <p className="text-[16px] leading-[1.6] text-[#4E4E4A] max-w-[44ch] mb-8">
            Envie as fotos do casamento, formatura ou festa. O reconhecimento facial agrupa cada
            pessoa automaticamente para você nomear, revisar e baixar tudo em pastas prontas.
          </p>

          <div className="flex flex-wrap items-center gap-3 mb-5">
            <button
              type="button"
              onClick={onUploadClick}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#141413] px-5 text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Selecionar fotos</span>
            </button>

            <button
              type="button"
              onClick={onDriveClick}
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#D4D4CE] bg-white px-5 text-sm font-medium text-[#141413] whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:border-[#141413] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
            >
              <Link2 className="h-4 w-4" aria-hidden="true" />
              <span>Link do Google Drive</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#62625E]">
            <button
              type="button"
              onClick={onFolderClick}
              className="inline-flex items-center gap-1.5 text-[#4E4E4A] underline decoration-[#C8C8C2] underline-offset-4 cursor-pointer transition-colors hover:text-[#141413] hover:decoration-[#141413]"
            >
              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Selecionar pasta</span>
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onLoadSampleClick}
              disabled={isLoadingSample}
              className="inline-flex items-center gap-1.5 text-[#4E4E4A] underline decoration-[#C8C8C2] underline-offset-4 cursor-pointer transition-colors hover:text-[#141413] hover:decoration-[#141413] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isLoadingSample ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Carregando exemplo…</span>
                </>
              ) : (
                <>
                  <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Testar com exemplo</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right visual collage matching hero height */}
        <div className="lg:col-span-7 grid grid-cols-12 gap-3 min-h-[360px] lg:min-h-[470px]">
          <div className="col-span-8 relative overflow-hidden rounded-xl border border-[#E5E5E0] bg-[#EAEAE6]">
            <img
              src={heroMain.url}
              alt="Três amigos brindando em um jardim iluminado ao entardecer"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/65 via-black/25 to-transparent" />
            <p className="pointer-events-none absolute bottom-3.5 left-4 text-xs font-medium text-white/95">
              brinde-no-jardim.jpg · 3 pessoas detectadas
            </p>
          </div>

          <div className="col-span-4 flex flex-col gap-3">
            <div className="relative flex-1 overflow-hidden rounded-xl border border-[#E5E5E0] bg-[#EAEAE6]">
              <img
                src={secondaryTop.url}
                alt="Casal sorrindo em uma recepção ao ar livre"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-top"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/65 to-transparent" />
              <p className="pointer-events-none absolute bottom-2.5 left-3 text-xs font-medium text-white/95">
                2 pessoas
              </p>
            </div>

            <div className="relative flex-1 overflow-hidden rounded-xl border border-[#E5E5E0] bg-[#EAEAE6]">
              <img
                src={secondaryBottom.url}
                alt="Duas amigas se abraçando durante a celebração"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-top"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/65 to-transparent" />
              <p className="pointer-events-none absolute bottom-2.5 left-3 text-xs font-medium text-white/95">
                2 pessoas
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Step Workflow Row */}
      <section
        id="como-funciona"
        className="border-t border-[#E5E5E0] py-12 lg:py-16 grid grid-cols-1 md:grid-cols-3 gap-10"
      >
        <div>
          <p className="text-sm font-medium text-[#62625E] tabular-nums mb-2">01.</p>
          <h2 className="font-display text-xl font-semibold text-[#141413] mb-2">
            Envie as fotos do evento
          </h2>
          <p className="text-sm leading-relaxed text-[#555551]">
            Selecione dezenas de fotos em JPG, PNG ou WebP, ou carregue uma pasta completa direto
            do seu computador.
          </p>
        </div>

        <div>
          <p className="text-sm font-medium text-[#62625E] tabular-nums mb-2">02.</p>
          <h2 className="font-display text-xl font-semibold text-[#141413] mb-2">
            Agrupamento por rosto
          </h2>
          <p className="text-sm leading-relaxed text-[#555551]">
            Cada rosto recebe uma assinatura matemática e é separado em álbuns. Renomeie pessoas,
            ajuste a sensibilidade ou una grupos semelhantes.
          </p>
        </div>

        <div>
          <p className="text-sm font-medium text-[#62625E] tabular-nums mb-2">03.</p>
          <h2 className="font-display text-xl font-semibold text-[#141413] mb-2">
            Baixe tudo em pastas
          </h2>
          <p className="text-sm leading-relaxed text-[#555551]">
            Exporte um único arquivo ZIP com uma pasta para cada pessoa e outra para fotos sem
            rosto. Fotos em grupo entram nas pastas de todos que aparecem nela.
          </p>
        </div>
      </section>

      {/* Privacy strip */}
      <section
        id="privacidade"
        className="border-t border-[#E5E5E0] py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm text-[#555551]"
      >
        <div className="flex items-start sm:items-center gap-3">
          <ShieldCheck className="h-5 w-5 text-[#141413] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          <p>
            <strong className="font-semibold text-[#141413]">100% no seu navegador.</strong>{' '}
            Nenhuma foto é enviada para servidores externos — toda a detecção e o reconhecimento
            acontecem localmente no seu dispositivo.
          </p>
        </div>
        <span className="text-xs text-[#62625E] whitespace-nowrap shrink-0">
          Rostro · JPG, PNG e WebP
        </span>
      </section>
    </main>
  );
}
