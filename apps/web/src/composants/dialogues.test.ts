// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, nextTick, ref } from 'vue';
import Dialogue from './Dialogue.vue';
import LienUnique from './LienUnique.vue';

enableAutoUnmount(afterEach);

const LIEN = 'https://exemple.fr/invitation/jeton';

describe('Dialogue', () => {
  const Ecran = defineComponent({
    components: { Dialogue },
    setup: () => ({ ouvert: ref(false), ouvreur: ref(true) }),
    template: `<main id="contenu"><h1>Titre</h1>
      <button v-if="ouvreur" id="ouvrir" @click="ouvert = true">Ouvrir</button>
      <Dialogue v-if="ouvert" titre="Un choix" @fermer="ouvert = false"><p>texte</p></Dialogue>
    </main>`,
  });

  async function ouvrir() {
    const ecran = mount(Ecran, { attachTo: document.body });
    ecran.get<HTMLButtonElement>('#ouvrir').element.focus();
    await ecran.get('#ouvrir').trigger('click');
    return ecran;
  }

  it('est modal et porte son titre', async () => {
    const montrer = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    const dialogue = (await ouvrir()).get<HTMLDialogElement>('dialog');

    expect(montrer).toHaveBeenCalledOnce();
    const titre = dialogue.get(`[id="${dialogue.attributes('aria-labelledby')}"]`);
    expect(titre.text()).toBe('Un choix');
  });

  it.each([
    ['« Fermer »', '.fermer', 'click'],
    ['Échap', 'dialog', 'cancel'],
    ['une fermeture par le navigateur', 'dialog', 'close'],
  ])('%s rend le focus à l’élément qui l’a ouvert', async (_cas, cible, evenement) => {
    const ecran = await ouvrir();
    ecran.get<HTMLButtonElement>('.fermer').element.focus();

    await ecran.get(cible).trigger(evenement);

    expect(ecran.find('dialog').exists()).toBe(false);
    expect(document.activeElement?.id).toBe('ouvrir');
  });

  it('si cet élément a disparu, le focus va au titre de l’écran', async () => {
    const ecran = await ouvrir();
    ecran.vm.ouvreur = false;
    await nextTick();
    await ecran.get('.fermer').trigger('click');
    expect(document.activeElement?.tagName).toBe('H1');
  });
});

describe('LienUnique', () => {
  const monter = () =>
    mount(LienUnique, {
      props: { titre: 'Lien d’invitation', lien: LIEN },
      attachTo: document.body,
    });
  const bouton = (ecran: ReturnType<typeof monter>, texte: string) =>
    ecran.findAll('button').find((b) => b.text() === texte)!;
  const pressePapiers = (writeText: () => Promise<void>) =>
    vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeText);

  it('prévient si on le ferme avant d’avoir copié, sans perdre le lien', async () => {
    const ecran = monter();
    await bouton(ecran, 'Fermer').trigger('click');

    expect(ecran.emitted('fermer')).toBeUndefined();
    expect(ecran.get('[role=alert]').text()).toContain('Vous n’avez pas copié ce lien.');
    expect(ecran.get('input').element.value).toBe(LIEN);

    await bouton(ecran, 'Fermer sans copier').trigger('click');
    expect(ecran.emitted('fermer')).toHaveLength(1);
  });

  it('Échap prévient aussi, et une seconde fois ne ferme pas davantage', async () => {
    const ecran = monter();
    await ecran.get('dialog').trigger('cancel');
    await ecran.get('dialog').trigger('cancel');
    expect(ecran.emitted('fermer')).toBeUndefined();
    expect(ecran.find('[role=alert]').exists()).toBe(true);
  });

  it('une fois copié, le dit et se ferme sans question', async () => {
    const copier = pressePapiers(async () => {});
    const ecran = monter();
    await bouton(ecran, 'Copier le lien').trigger('click');
    await nextTick();

    expect(copier).toHaveBeenCalledWith(LIEN);
    expect(ecran.get('[role=status]').text()).toBe('Lien copié.');
    await bouton(ecran, 'Fermer').trigger('click');
    expect(ecran.emitted('fermer')).toHaveLength(1);
  });

  it('copie refusée par le navigateur : dit comment faire ; une copie à la main compte', async () => {
    pressePapiers(() => Promise.reject(new Error('refusé')));
    const ecran = monter();
    await bouton(ecran, 'Copier le lien').trigger('click');
    await nextTick();
    await nextTick();

    expect(ecran.get('[role=alert]').text()).toContain('copiez-le à la main');
    await ecran.get('input').trigger('copy');
    await bouton(ecran, 'Fermer').trigger('click');
    expect(ecran.emitted('fermer')).toHaveLength(1);
  });
});
