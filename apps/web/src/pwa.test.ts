import { describe, expect, it } from 'vitest';
import { optionsPwa } from '../pwa.ts';

describe('application installable', () => {
  const { manifest, workbox } = optionsPwa('#123456', '#abcdef');

  it('laisse passer les liens vers l’API, et eux seuls', () => {
    const refuses = workbox.navigateFallbackDenylist;
    const refuse = (chemin: string) => refuses.some((motif) => motif.test(chemin));
    expect(refuse('/api/bibliotheques/b1/export.csv')).toBe(true);
    expect(refuse('/b/b1/collection')).toBe(false);
    expect(refuse('/apiculture')).toBe(false);
  });

  it('ne garde aucune donnée', () => {
    expect(workbox).not.toHaveProperty('runtimeCaching');
  });

  it('a un nom, des couleurs et les icônes demandées pour l’installation', () => {
    expect(manifest).toMatchObject({
      name: 'Bédénator',
      lang: 'fr',
      display: 'standalone',
      theme_color: '#123456',
      background_color: '#abcdef',
    });
    expect(manifest.icons.map(({ sizes, purpose }) => [sizes, purpose])).toEqual([
      ['192x192', 'any'],
      ['512x512', 'any'],
      ['512x512', 'maskable'],
    ]);
  });
});
