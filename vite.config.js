import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/* Service worker com versão nova a cada deploy.
   O public/sw.js traz o marcador __BUILD_VERSION__; aqui trocamos por um
   hash dos arquivos gerados (nomes com hash + conteúdo). Deploy novo =
   sw.js diferente = o navegador instala a versão nova, ela assume na
   hora e apaga os caches antigos. Sem isto, o sw.js ficava igual entre
   deploys e o cache velho podia prender o cliente no esqueleto. */
function serviceWorkerVersionado() {
  return {
    name: 'loja-sw-versionado',
    apply: 'build',
    generateBundle(_options, bundle) {
      const hash = createHash('sha256');
      for (const nome of Object.keys(bundle).sort()) {
        const item = bundle[nome];
        hash.update(nome);
        hash.update(item.type === 'chunk' ? item.code : String(item.source ?? ''));
      }
      const versao = `v${hash.digest('hex').slice(0, 12)}`;
      const caminho = fileURLToPath(new URL('./public/sw.js', import.meta.url));
      const fonte = readFileSync(caminho, 'utf8');
      if (!fonte.includes('__BUILD_VERSION__')) {
        throw new Error('public/sw.js sem o marcador __BUILD_VERSION__');
      }
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: fonte.replaceAll('__BUILD_VERSION__', versao),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), serviceWorkerVersionado()],
  build: {
    // React em chunk próprio (cache longo); Admin, Biblioteca e prévias
    // já são lazy e não pesam na primeira abertura da loja.
    rollupOptions: {
      output: {
        manualChunks: { react: ['react', 'react-dom'] },
      },
    },
  },
});
