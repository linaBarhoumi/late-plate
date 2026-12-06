import { env, pipeline } from '@huggingface/transformers';

// Mettez D:/hf-cache si vous avez un disque D:
env.cacheDir = process.env.HF_CACHE_DIR ?? './.cache';

let last = '';
const extractor = await pipeline(
  'feature-extraction',
  'Xenova/paraphrase-multilingual-MiniLM-L12-v2',
  {
    dtype: 'q8', // version réduite du modèle
    progress_callback: (p) => {
      const line = `${p.status} ${p.file ?? ''} ${Math.floor((p.progress ?? 0) / 10) * 10}%`;
      if (line !== last) console.log((last = line));
    },
  },
);

const out = await extractor('Comment réserver un panier ?', {
  pooling: 'mean',
  normalize: true,
});
console.log('Dimension :', out.data.length);