// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Annulation from './Annulation.vue';
import { useAnnulation } from './annulation.ts';

enableAutoUnmount(afterEach);
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

const attendre = (secondes: number) => vi.advanceTimersByTimeAsync(secondes * 1000);

async function proposer(annuler = async () => {}) {
  const bandeau = mount(Annulation, { attachTo: document.body });
  useAnnulation().proposer('Okko, tome 4 retiré.', annuler);
  await flushPromises();
  return bandeau;
}

describe('Annulation', () => {
  it('annonce l’action dans une zone déjà présente, puis disparaît après 10 secondes', async () => {
    const bandeau = mount(Annulation);
    const zone = bandeau.get('[role=status]').element;
    expect(zone.textContent).toBe('');

    useAnnulation().proposer('Okko, tome 4 retiré.', async () => {});
    await flushPromises();
    expect(bandeau.get('[role=status]').element).toBe(zone);
    expect(zone.textContent).toContain('Okko, tome 4 retiré.');

    await attendre(9.9);
    expect(bandeau.find('button').exists()).toBe(true);
    await attendre(0.2);
    expect(bandeau.find('button').exists()).toBe(false);
  });

  it.each([
    ['le focus', 'focusin', 'focusout'],
    ['le pointeur', 'pointerenter', 'pointerleave'],
  ])('reste tant qu’il a %s, puis encore 10 secondes', async (_cas, entree, sortie) => {
    const bandeau = await proposer();
    await attendre(9);
    await bandeau.get('.annulation').trigger(entree);
    await attendre(60);
    expect(bandeau.find('button').exists()).toBe(true);

    await bandeau.get('.annulation').trigger(sortie);
    await attendre(9.9);
    expect(bandeau.find('button').exists()).toBe(true);
    await attendre(0.2);
    expect(bandeau.find('button').exists()).toBe(false);
  });

  it('perdre le pointeur ne compte pas tant que le focus est là', async () => {
    const bandeau = await proposer();
    await bandeau.get('.annulation').trigger('focusin');
    await bandeau.get('.annulation').trigger('pointerenter');
    await bandeau.get('.annulation').trigger('pointerleave');
    await attendre(60);
    expect(bandeau.find('button').exists()).toBe(true);
  });

  it('« Annuler » agit une fois, puis le dit et disparaît', async () => {
    const annuler = vi.fn(async () => {});
    const bandeau = await proposer(annuler);
    const bouton = bandeau.get('button');
    await Promise.all([bouton.trigger('click'), bouton.trigger('click')]);
    await flushPromises();

    expect(annuler).toHaveBeenCalledOnce();
    expect(bandeau.find('button').exists()).toBe(false);
    expect(bandeau.get('[role=status]').text()).toBe('Action annulée.');
  });

  it('annulation ratée : le bandeau reste, dit pourquoi, et on peut réessayer', async () => {
    const annuler = vi.fn(async () => {});
    annuler.mockRejectedValueOnce(new Error('Le site ne répond pas.'));
    const bandeau = await proposer(annuler);
    await bandeau.get('button').trigger('click');
    await flushPromises();

    expect(bandeau.text()).toContain('Le site ne répond pas.');
    await bandeau.get('button').trigger('click');
    await flushPromises();
    expect(annuler).toHaveBeenCalledTimes(2);
    expect(bandeau.find('button').exists()).toBe(false);
  });

  it('une nouvelle action remplace la précédente et repart pour 10 secondes', async () => {
    const bandeau = await proposer();
    await attendre(9);
    useAnnulation().proposer('Aâma, tome 1 retiré.', async () => {});
    await attendre(9);
    expect(bandeau.text()).toContain('Aâma, tome 1 retiré.');
    await attendre(1.1);
    expect(bandeau.find('button').exists()).toBe(false);
  });
});
