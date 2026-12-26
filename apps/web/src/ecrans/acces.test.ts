// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { ouvrir, stabiliser } from '../test/app.ts';
import { type Appel, B1, B2, ALICE, moi, SANS_SESSION, simulerServeur } from '../test/serveur.ts';

const MOT_DE_PASSE = 'douze lettres';

/** Un serveur avec une session, ouverte ou non au départ. */
function serveur(
  autres: (appel: Appel) => ReturnType<Parameters<typeof simulerServeur>[0]> | undefined = () =>
    undefined,
  { connecte = false, avis = [] as string[] } = {},
) {
  let session = connecte;
  return simulerServeur((appel) => {
    const reponse = autres(appel);
    if (reponse) return reponse;
    if (appel.chemin === '/api/session') {
      session = true;
      return [200, { compte: ALICE, avis }];
    }
    if (appel.chemin === '/api/moi') return session ? [200, moi()] : SANS_SESSION;
    return [404, { code: 'INTROUVABLE', message: 'Introuvable.' }];
  });
}

const chemins = (appels: Appel[]) => appels.map(({ methode, chemin }) => `${methode} ${chemin}`);

describe('Connexion', () => {
  it('sans session, tout écran mène à la connexion puis revient', async () => {
    const appels = serveur();
    const { app, champ, routeur } = await ouvrir(`/b/${B1}/souhaits`);

    expect(app.get('h1').text()).toBe('Se connecter');
    expect(app.find('dialog').exists()).toBe(false);
    expect(app.find('nav').exists()).toBe(false);
    await champ('E-mail').setValue(ALICE.email);
    await champ('Mot de passe').setValue(MOT_DE_PASSE);
    await app.get('form').trigger('submit');
    await stabiliser();

    expect(appels).toContainEqual({
      methode: 'POST',
      chemin: '/api/session',
      corps: { email: ALICE.email, motDePasse: MOT_DE_PASSE },
    });
    expect(routeur.currentRoute.value.fullPath).toBe(`/b/${B1}/souhaits`);
  });

  it('identifiants faux : le dit sur l’écran, sans dialogue, et garde l’e-mail', async () => {
    serveur(({ chemin }) =>
      chemin === '/api/session'
        ? [401, { code: 'IDENTIFIANTS_INVALIDES', message: 'E-mail ou mot de passe faux.' }]
        : undefined,
    );
    const { app, champ } = await ouvrir('/connexion');
    await champ('E-mail').setValue(ALICE.email);
    await champ('Mot de passe').setValue('faux');
    await app.get('form').trigger('submit');
    await stabiliser();

    expect(app.get('[role=alert]').text()).toContain('E-mail ou mot de passe faux.');
    expect(app.find('dialog').exists()).toBe(false);
    expect(champ('E-mail').element.value).toBe(ALICE.email);
  });

  it('formulaire incomplet : rien n’est envoyé, le focus va au premier champ à corriger', async () => {
    const appels = serveur();
    const { app, champ } = await ouvrir('/connexion');
    await app.get('form').trigger('submit');
    await stabiliser();

    expect(chemins(appels)).not.toContain('POST /api/session');
    expect(app.text()).toContain('Erreur : indiquez votre e-mail.');
    expect(app.text()).toContain('Erreur : indiquez votre mot de passe.');
    expect(document.activeElement).toBe(champ('E-mail').element);
  });

  it('un retour vers un autre site est ignoré', async () => {
    serveur();
    const { app, champ, routeur } = await ouvrir('/connexion?retour=https://ailleurs.exemple');
    await champ('E-mail').setValue(ALICE.email);
    await champ('Mot de passe').setValue(MOT_DE_PASSE);
    await app.get('form').trigger('submit');
    await stabiliser();
    expect(routeur.currentRoute.value.fullPath).toBe(`/b/${B1}/collection`);
  });

  it('un mot de passe réinitialisé est signalé, jusqu’à ce qu’on masque le message', async () => {
    serveur(undefined, { avis: ['mot_de_passe_reinitialise'] });
    const { app, bouton, champ } = await ouvrir('/connexion');
    await champ('E-mail').setValue(ALICE.email);
    await champ('Mot de passe').setValue(MOT_DE_PASSE);
    await app.get('form').trigger('submit');
    await stabiliser();

    expect(app.text()).toContain('Votre mot de passe a été changé avec un lien');
    await bouton('Masquer ce message').trigger('click');
    expect(app.text()).not.toContain('Votre mot de passe a été changé avec un lien');
  });
});

describe('Invitation', () => {
  const INVITATION = '/api/invitations/jeton-1';
  const invitation =
    (accepter: Awaited<ReturnType<Parameters<typeof simulerServeur>[0]>> = [204]) =>
    ({ methode, chemin }: Appel) => {
      if (chemin !== INVITATION) return undefined;
      return methode === 'GET'
        ? ([200, { bibliotheque: 'Chez Bob', role: 'invite' }] as [number, unknown])
        : accepter;
    };

  it('sans compte : dit où on entre et avec quel rôle, crée le compte et connecte', async () => {
    const appels = serveur(invitation());
    const { app, champ, routeur } = await ouvrir('/invitation/jeton-1');

    expect(app.get('h1').text()).toBe('Rejoindre « Chez Bob »');
    expect(app.text()).toContain('Vous pourrez voir les BD, sans les modifier.');
    await champ('Nom').setValue('Alice');
    await champ('E-mail').setValue(ALICE.email);
    await champ('Mot de passe').setValue(MOT_DE_PASSE);
    await app.get('form').trigger('submit');
    await stabiliser();

    expect(appels).toContainEqual({
      methode: 'POST',
      chemin: INVITATION,
      corps: { email: ALICE.email, nom: 'Alice', motDePasse: MOT_DE_PASSE },
    });
    expect(routeur.currentRoute.value.fullPath).toBe(`/b/${B1}/collection`);
  });

  it('vérifie chaque champ à sa sortie, et dit quoi corriger', async () => {
    const appels = serveur(invitation());
    const { app, champ } = await ouvrir('/invitation/jeton-1');

    await champ('E-mail').setValue('alice@');
    expect(app.text()).not.toContain('Erreur');
    await champ('E-mail').trigger('blur');
    expect(app.text()).toContain('Erreur : cet e-mail est incomplet');
    await champ('Mot de passe').setValue('trop court');
    await app.get('form').trigger('submit');

    expect(app.text()).toContain('Erreur : indiquez votre nom.');
    expect(app.text()).toContain('Erreur : il manque 2 caractères');
    expect(document.activeElement).toBe(champ('Nom').element);
    expect(chemins(appels)).not.toContain(`POST ${INVITATION}`);
  });

  it('compte créé mais connexion coupée : « réessayer » ne recrée pas le compte', async () => {
    let coupe = true;
    const appels = serveur((appel) =>
      appel.chemin === '/api/session' && coupe ? 'coupure' : invitation()(appel),
    );
    const { app, champ, routeur } = await ouvrir('/invitation/jeton-1');
    await champ('Nom').setValue('Alice');
    await champ('E-mail').setValue(ALICE.email);
    await champ('Mot de passe').setValue(MOT_DE_PASSE);
    await app.get('form').trigger('submit');
    await stabiliser();
    expect(app.get('[role=alert]').text()).toContain('Le site ne répond pas.');

    coupe = false;
    await app.get('form').trigger('submit');
    await stabiliser();
    expect(chemins(appels).filter((c) => c === `POST ${INVITATION}`)).toHaveLength(1);
    expect(routeur.currentRoute.value.fullPath).toBe(`/b/${B1}/collection`);
  });

  it('déjà connecté : un seul bouton, corps vide, puis la bibliothèque rejointe', async () => {
    let rejointe = false;
    const appels = serveur(
      (appel) => {
        if (appel.chemin === INVITATION && appel.methode === 'POST') rejointe = true;
        if (appel.chemin === '/api/moi' && rejointe) {
          const { compte, bibliotheques } = moi();
          const nouvelle = { id: B2, nom: 'Chez Bob', role: 'invite' };
          return [200, { compte, bibliotheques: [...bibliotheques, nouvelle] }];
        }
        return invitation()(appel);
      },
      { connecte: true },
    );
    const { app, bouton, routeur } = await ouvrir('/invitation/jeton-1');

    expect(app.text()).toContain(`Vous êtes connecté avec ${ALICE.email}.`);
    expect(app.find('form').exists()).toBe(false);
    await bouton('Rejoindre la bibliothèque').trigger('click');
    await stabiliser();

    expect(appels).toContainEqual({ methode: 'POST', chemin: INVITATION, corps: undefined });
    expect(routeur.currentRoute.value.fullPath).toBe(`/b/${B2}/collection`);
  });

  it('avec un compte mais sans session : la connexion ramène à l’invitation', async () => {
    serveur(invitation());
    const { app } = await ouvrir('/invitation/jeton-1');
    const lien = app.findAll('a').find((a) => a.text() === 'J’ai déjà un compte')!;
    await lien.trigger('click');
    await stabiliser();
    expect(app.get('h1').text()).toBe('Se connecter');

    const champs = app.findAll<HTMLInputElement>('input.champ-saisie');
    await champs[0]!.setValue(ALICE.email);
    await champs[1]!.setValue(MOT_DE_PASSE);
    await app.get('form').trigger('submit');
    await stabiliser();
    expect(app.get('h1').text()).toBe('Rejoindre « Chez Bob »');
    expect(app.text()).toContain('Rejoindre la bibliothèque');
  });

  it('lien déjà utilisé ou périmé : dit quoi demander, sans « Réessayer »', async () => {
    serveur();
    const { app } = await ouvrir('/invitation/jeton-1');
    expect(app.get('h1').text()).toBe('Cette invitation n’est plus valable');
    expect(app.text()).toContain('Demandez un nouveau lien');
    expect(app.text()).not.toContain('Réessayer');
  });

  it('coupure au chargement : « Réessayer » relit l’invitation', async () => {
    let coupe = true;
    serveur((appel) => (coupe ? 'coupure' : invitation()(appel)));
    const { app, bouton } = await ouvrir('/invitation/jeton-1');
    expect(app.get('[role=alert]').text()).toContain('Le site ne répond pas.');
    coupe = false;
    await bouton('Réessayer').trigger('click');
    await stabiliser();
    expect(app.get('h1').text()).toBe('Rejoindre « Chez Bob »');
  });
});

describe('Réinitialisation', () => {
  const REINITIALISATION = '/api/reinitialisation';

  it('change le mot de passe, le dit et propose de se connecter', async () => {
    const appels = serveur(({ chemin }) => (chemin === REINITIALISATION ? [204] : undefined));
    const { app, champ } = await ouvrir('/reinitialisation/jeton-2');
    await champ('Nouveau mot de passe').setValue(MOT_DE_PASSE);
    await app.get('form').trigger('submit');
    await stabiliser();

    expect(appels).toContainEqual({
      methode: 'POST',
      chemin: REINITIALISATION,
      corps: { jeton: 'jeton-2', motDePasse: MOT_DE_PASSE },
    });
    expect(app.get('h1').text()).toBe('Mot de passe changé');
    expect(document.activeElement?.tagName).toBe('H1');
    expect(app.get('main a').text()).toBe('Se connecter');
  });

  it('mot de passe trop court : rien n’est envoyé', async () => {
    const appels = serveur();
    const { app, champ } = await ouvrir('/reinitialisation/jeton-2');
    await champ('Nouveau mot de passe').setValue('onze lettre');
    await app.get('form').trigger('submit');
    expect(app.text()).toContain('Erreur : il manque 1 caractère');
    expect(appels).toEqual([]);
  });

  it('lien déjà utilisé ou périmé : dit à qui en demander un autre', async () => {
    serveur(({ chemin }) =>
      chemin === REINITIALISATION
        ? [422, { code: 'LIEN_INVALIDE', message: 'Lien invalide.' }]
        : undefined,
    );
    const { app, champ } = await ouvrir('/reinitialisation/jeton-2');
    await champ('Nouveau mot de passe').setValue(MOT_DE_PASSE);
    await app.get('form').trigger('submit');
    await stabiliser();
    expect(app.get('[role=alert]').text()).toContain('Ce lien n’est plus valable. Demandez-en un');
  });
});
