export interface SamplePhotoMeta {
  id: string;
  url: string;
  filename: string;
  label: string;
}

export const SAMPLE_PHOTOS: SamplePhotoMeta[] = [
  {
    id: 'sample-brinde',
    url: '/src/assets/images/evento_brinde_jardim_1798593773147.jpg',
    filename: 'brinde-no-jardim.jpg',
    label: 'Brinde com amigos',
  },
  {
    id: 'sample-casal',
    url: '/src/assets/images/evento_casal_sorrindo_1798593773251.jpg',
    filename: 'casal-na-recepcao.jpg',
    label: 'Casal sorrindo',
  },
  {
    id: 'sample-amigas',
    url: '/src/assets/images/evento_duas_amigas_1798593774137.jpg',
    filename: 'amigas-abracadas.jpg',
    label: 'Amigas na festa',
  },
  {
    id: 'sample-retrato',
    url: '/src/assets/images/evento_retrato_loira_1798593771626.jpg',
    filename: 'retrato-ao-entardecer.jpg',
    label: 'Retrato ao entardecer',
  },
  {
    id: 'sample-decoracao',
    url: '/src/assets/images/evento_mesa_decoracao_1798593773978.jpg',
    filename: 'mesa-decoracao.jpg',
    label: 'Decoração da mesa',
  },
];

export async function loadSamplePhotosAsFiles(): Promise<File[]> {
  const results = await Promise.all(
    SAMPLE_PHOTOS.map(async (sample) => {
      const response = await fetch(sample.url);
      if (!response.ok) {
        throw new Error(`Falha ao carregar foto de exemplo: ${sample.filename}`);
      }
      const blob = await response.blob();
      return new File([blob], sample.filename, { type: blob.type || 'image/jpeg' });
    })
  );
  return results;
}
