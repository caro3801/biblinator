import { readFileSync } from 'node:fs';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { optionsPwa } from './pwa.ts';

const jetons = readFileSync(new URL('./src/styles/jetons.css', import.meta.url), 'utf8');

function couleur(jeton: string) {
  const valeur = new RegExp(`--${jeton}: (#[0-9a-f]+);`).exec(jetons)?.[1];
  if (!valeur) throw new Error(`Couleur absente de jetons.css : ${jeton}`);
  return valeur;
}

export default defineConfig({
  plugins: [vue(), VitePWA(optionsPwa(couleur('nuit'), couleur('fond')))],
  // la politique de sécurité du site (`default-src 'self'`) refuse les fichiers écrits en `data:`
  build: { assetsInlineLimit: 0 },
});
