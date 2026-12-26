// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { h } from 'vue';
import Bouton from './Bouton.vue';
import Champ from './Champ.vue';
import EtatEcran from './EtatEcran.vue';
import Message from './Message.vue';

describe('Champ', () => {
  it('a une étiquette visible, liée au champ, et transmet la saisie', async () => {
    const champ = mount(Champ, { props: { etiquette: 'E-mail', modelValue: 'a' } });
    const saisie = champ.get('input');

    expect(champ.get('label').text()).toBe('E-mail');
    expect(champ.get('label').attributes('for')).toBe(saisie.attributes('id'));
    expect(saisie.attributes()).not.toHaveProperty('aria-invalid');
    expect(saisie.attributes()).not.toHaveProperty('aria-describedby');
    await saisie.setValue('b');
    expect(champ.emitted('update:modelValue')).toEqual([['b']]);
  });

  it('relie son erreur et son aide au champ', () => {
    const champ = mount(Champ, {
      props: { etiquette: 'E-mail', modelValue: '', aide: 'Une aide.', erreur: 'indiquez-le.' },
    });
    const saisie = champ.get('input');

    expect(saisie.attributes('aria-invalid')).toBe('true');
    const reliees = saisie.attributes('aria-describedby')!.split(' ');
    expect(reliees.map((id) => champ.get(`[id="${id}"]`).text())).toEqual([
      'Une aide.',
      'Erreur : indiquez-le.',
    ]);
  });

  it('deux champs ont chacun leur étiquette et leur saisie', () => {
    const deux = mount(() => [
      h(Champ, { etiquette: 'Nom', modelValue: 'n' }),
      h(Champ, { etiquette: 'E-mail', modelValue: 'e' }),
    ]);
    const cibles = deux.findAll('label').map((label) => label.attributes('for'));
    expect(new Set(cibles).size).toBe(2);
  });

  it('un mot de passe peut être affiché pour être relu', async () => {
    const champ = mount(Champ, {
      props: { etiquette: 'Mot de passe', modelValue: 'x', type: 'password' },
    });
    const saisie = champ.get('.champ-saisie');

    expect(saisie.attributes('type')).toBe('password');
    await champ.get('input[type=checkbox]').setValue(true);
    expect(saisie.attributes('type')).toBe('text');
  });
});

describe('Bouton', () => {
  it('pendant l’envoi, change de texte, garde le focus possible et ignore les clics', async () => {
    const clic = vi.fn();
    const bouton = mount(Bouton, {
      props: { enCours: false, texteEnCours: 'Ajout en cours…' },
      slots: { default: 'Ajouter la BD' },
      attrs: { onClick: clic },
    });
    await bouton.trigger('click');
    expect(bouton.text()).toBe('Ajouter la BD');
    expect(clic).toHaveBeenCalledOnce();

    await bouton.setProps({ enCours: true });
    await bouton.trigger('click');

    expect(bouton.text()).toBe('Ajout en cours…');
    expect(bouton.attributes()).toMatchObject({ 'aria-busy': 'true', 'aria-disabled': 'true' });
    expect(bouton.attributes()).not.toHaveProperty('disabled');
    expect(clic).toHaveBeenCalledOnce();
  });
});

describe('Message', () => {
  it('une erreur est annoncée, avec un mot et une icône', () => {
    const message = mount(Message, {
      props: { ton: 'erreur' },
      slots: { default: 'La BnF ne répond pas.' },
    });
    expect(message.attributes('role')).toBe('alert');
    expect(message.text()).toBe('Erreur. La BnF ne répond pas.');
    expect(message.get('svg').attributes('aria-hidden')).toBe('true');
  });

  it('une information n’interrompt pas', () => {
    const message = mount(Message, { slots: { default: 'Import terminé.' } });
    expect(message.attributes('role')).toBe('status');
    expect(message.text()).toBe('Import terminé.');
  });
});

describe('EtatEcran', () => {
  const slots = { default: 'contenu', vide: 'rien encore', squelette: '<i class="forme" />' };

  it('chargement : squelette à l’écran, attente annoncée', () => {
    const ecran = mount(EtatEcran, { props: { etat: 'chargement' }, slots });
    expect(ecran.find('.forme').exists()).toBe(true);
    expect(ecran.get('[role=status]').text()).toBe('Chargement…');
    expect(ecran.text()).not.toContain('contenu');
  });

  it('erreur : la phrase et « Réessayer »', async () => {
    const ecran = mount(EtatEcran, {
      props: { etat: 'erreur', message: 'La collection n’a pas pu être chargée.' },
      slots,
    });
    expect(ecran.get('[role=alert]').text()).toContain('La collection n’a pas pu être chargée.');
    await ecran.get('button').trigger('click');
    expect(ecran.emitted('reessayer')).toHaveLength(1);
  });

  it('vide, partiel et prêt', async () => {
    const ecran = mount(EtatEcran, { props: { etat: 'vide' }, slots });
    expect(ecran.text()).toBe('rien encore');

    await ecran.setProps({ etat: 'partiel', message: 'Les souhaits manquent.' });
    expect(ecran.text()).toContain('contenu');
    expect(ecran.text()).toContain('Les souhaits manquent.');
    expect(ecran.get('button').text()).toBe('Réessayer');

    await ecran.setProps({ etat: 'pret' });
    expect(ecran.text()).toBe('contenu');
  });
});
