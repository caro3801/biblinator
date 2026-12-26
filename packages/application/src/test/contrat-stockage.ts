import type { CodeErreur, Id } from '@bedenator/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Contexte, EvenementEnregistre, UniteDeTravail } from '../ports.ts';
import { MAINTENANT, uuid } from './aides.ts';

const ALICE = uuid(1);
const BRUNO = uuid(2);
const BIBLIOTHEQUE = uuid(10);
const AUTRE_BIBLIOTHEQUE = uuid(11);
const FLUX = `serie-${uuid(20)}`;
const AUTRE_FLUX = `serie-${uuid(21)}`;

const operation = (n: number, ecart: Partial<Contexte> = {}): Contexte => ({
  auteurId: ALICE,
  bibliothequeId: BIBLIOTHEQUE,
  operationId: uuid(100 + n),
  typeOperation: 'simple',
  ...ecart,
});

const nomme = (nom: string) => ({ type: 'SerieRenommee', donnees: { nom } });

const refus = (code: CodeErreur) => ({ name: 'ErreurMetier', code });

/**
 * Ce que toute unité de travail doit respecter. `creer` rend un stockage vide, réglé sur
 * `horlogeFixe`.
 */
export function contratStockage(creer: () => Promise<UniteDeTravail>): void {
  describe('contrat de stockage', () => {
    let uow: UniteDeTravail;
    beforeEach(async () => {
      uow = await creer();
    });

    const charger = (flux: string) => uow.lire((t) => t.evenements.charger(flux));
    const lire = (bibliothequeId: Id, limite = 100) =>
      uow.lire((t) => t.evenements.lire({ bibliothequeId, limite }));
    const noms = (evenements: EvenementEnregistre[]) =>
      evenements.map(({ donnees }) => (donnees as { nom: string }).nom);
    const ajouter = (ctx: Contexte, flux: string, version: number, ...ajouts: string[]) =>
      uow.executer(ctx, (t) => t.evenements.ajouter(flux, version, ajouts.map(nomme)));

    describe('journal', () => {
      it('rend les événements d’un flux dans l’ordre, versions 1, 2, 3', async () => {
        await ajouter(operation(1), FLUX, 0, 'un', 'deux');
        await ajouter(operation(2), AUTRE_FLUX, 0, 'ailleurs');
        await ajouter(operation(3), FLUX, 2, 'trois');

        const evenements = await charger(FLUX);

        expect(noms(evenements)).toEqual(['un', 'deux', 'trois']);
        expect(evenements.map(({ version }) => version)).toEqual([1, 2, 3]);
        const positions = evenements.map(({ position }) => position);
        expect(positions).toEqual(positions.toSorted((a, b) => a - b));
        expect(new Set(evenements.map(({ id }) => id)).size).toBe(3);
      });

      it('enregistre chaque événement avec son contexte', async () => {
        await ajouter(operation(1), FLUX, 0, 'un');

        expect(await charger(FLUX)).toEqual([
          {
            id: expect.any(String),
            position: expect.any(Number),
            flux: FLUX,
            version: 1,
            bibliothequeId: BIBLIOTHEQUE,
            type: 'SerieRenommee',
            versionSchema: 1,
            date: MAINTENANT,
            auteurId: ALICE,
            operationId: uuid(101),
            donnees: { nom: 'un' },
          },
        ]);
      });

      it('un flux inconnu est vide', async () => {
        expect(await charger(FLUX)).toEqual([]);
      });

      it('modifier un événement chargé ne change pas le journal', async () => {
        await ajouter(operation(1), FLUX, 0, 'un');

        const [evenement] = await charger(FLUX);
        (evenement!.donnees as { nom: string }).nom = 'falsifié';

        expect(noms(await charger(FLUX))).toEqual(['un']);
      });

      it('une écriture voit ses propres ajouts', async () => {
        const vus = await uow.executer(operation(1), async ({ evenements }) => {
          await evenements.ajouter(FLUX, 0, [nomme('un')]);
          return noms(await evenements.charger(FLUX));
        });

        expect(vus).toEqual(['un']);
      });

      it.each([
        ['périmée', 1],
        ['trop grande', 3],
      ])('refuse une version attendue %s', async (_cas, version) => {
        await ajouter(operation(1), FLUX, 0, 'un', 'deux');

        await expect(ajouter(operation(2), FLUX, version, 'trois')).rejects.toMatchObject(
          refus('CONFLIT_VERSION'),
        );

        expect(noms(await charger(FLUX))).toEqual(['un', 'deux']);
      });

      it('refuse un événement sans données', async () => {
        const ecriture = uow.executer(operation(1), (t) =>
          t.evenements.ajouter(FLUX, 0, [{ type: 'SerieRenommee', donnees: undefined }]),
        );

        await expect(ecriture).rejects.toThrow();
        expect(await charger(FLUX)).toEqual([]);
      });

      it('contrôle la version même sans rien à ajouter', async () => {
        await ajouter(operation(1), FLUX, 0, 'un');

        await expect(ajouter(operation(2), FLUX, 0)).rejects.toMatchObject(
          refus('CONFLIT_VERSION'),
        );
        await expect(ajouter(operation(3), FLUX, 1)).resolves.toBeUndefined();
      });

      it('lit une bibliothèque du plus récent au plus ancien, page par page', async () => {
        await ajouter(operation(1), FLUX, 0, 'un', 'deux');
        await ajouter(operation(2), AUTRE_FLUX, 0, 'trois');

        const page = await lire(BIBLIOTHEQUE, 2);
        const suite = await uow.lire((t) =>
          t.evenements.lire({
            bibliothequeId: BIBLIOTHEQUE,
            avantPosition: page.at(-1)!.position,
            limite: 2,
          }),
        );

        expect(noms(page)).toEqual(['trois', 'deux']);
        expect(noms(suite)).toEqual(['un']);
      });

      it('ne lit jamais les événements d’une autre bibliothèque', async () => {
        await ajouter(operation(1), FLUX, 0, 'ici');
        await ajouter(operation(2, { bibliothequeId: AUTRE_BIBLIOTHEQUE }), AUTRE_FLUX, 0, 'là');

        expect(noms(await lire(BIBLIOTHEQUE))).toEqual(['ici']);
        expect(noms(await lire(AUTRE_BIBLIOTHEQUE))).toEqual(['là']);
        expect(await lire(uuid(12))).toEqual([]);
      });

      it('une écriture n’atteint pas le flux d’une autre bibliothèque', async () => {
        await ajouter(operation(1), FLUX, 0, 'ici');
        const ailleurs = { bibliothequeId: AUTRE_BIBLIOTHEQUE };

        const vus = await uow.executer(operation(2, ailleurs), (t) => t.evenements.charger(FLUX));

        expect(vus).toEqual([]);
        await expect(ajouter(operation(3, ailleurs), FLUX, 0, 'intrus')).rejects.toMatchObject(
          refus('CONFLIT_VERSION'),
        );
        await expect(ajouter(operation(4, ailleurs), FLUX, 1, 'intrus')).rejects.toMatchObject(
          refus('CONFLIT_VERSION'),
        );
      });
    });

    describe('executer', () => {
      it('rend le résultat de l’action', async () => {
        expect(await uow.executer(operation(1), async () => ({ ids: [uuid(30)] }))).toEqual({
          ids: [uuid(30)],
        });
      });

      it('une erreur n’enregistre rien, même après plusieurs ajouts', async () => {
        const echec = uow.executer(operation(1), async ({ evenements }) => {
          await evenements.ajouter(FLUX, 0, [nomme('un')]);
          await evenements.ajouter(AUTRE_FLUX, 0, [nomme('deux')]);
          throw new Error('panne');
        });

        await expect(echec).rejects.toThrow('panne');
        expect(await lire(BIBLIOTHEQUE)).toEqual([]);
      });

      it('une opération échouée peut être relancée', async () => {
        await expect(
          uow.executer(operation(1), async () => {
            throw new Error('panne');
          }),
        ).rejects.toThrow('panne');

        await ajouter(operation(1), FLUX, 0, 'un');

        expect(noms(await charger(FLUX))).toEqual(['un']);
      });

      it('garde le résumé tel qu’il était quand il a été donné', async () => {
        const resume = { texte: 'a importé 2 BD', empreinte: 'abc' };
        await uow.executer({ ...operation(1), typeOperation: 'import' }, async (t) => {
          await t.evenements.ajouter(FLUX, 0, [nomme('un')]);
          t.definirResume(resume);
          resume.texte = 'modifié pendant';
        });
        resume.empreinte = 'modifiée après';

        const lus = await uow.lire(async ({ vues }) => ({
          historique: await vues.historique(BIBLIOTHEQUE, { nombre: 1 }),
          date: await vues.importParEmpreinte(BIBLIOTHEQUE, 'abc'),
        }));
        expect(lus).toMatchObject({
          historique: [{ resume: 'a importé 2 BD' }],
          date: MAINTENANT,
        });
      });

      const creerSerie = (resultat: string) => async (ctx: Contexte) =>
        uow.executer(ctx, async ({ evenements }) => {
          const { length } = await evenements.charger(FLUX);
          await evenements.ajouter(FLUX, length, [nomme(resultat)]);
          return { resultat };
        });

      it('la même opération rejouée rend le premier résultat et n’ajoute rien', async () => {
        expect(await creerSerie('premier')(operation(1))).toEqual({ resultat: 'premier' });
        expect(await creerSerie('second')(operation(1))).toEqual({ resultat: 'premier' });

        expect(noms(await lire(BIBLIOTHEQUE))).toEqual(['premier']);
      });

      it('la même opération lancée deux fois en même temps ne s’exécute qu’une fois', async () => {
        const [a, b] = await Promise.all([
          creerSerie('a')(operation(1)),
          creerSerie('b')(operation(1)),
        ]);

        expect(a).toEqual(b);
        expect(noms(await lire(BIBLIOTHEQUE))).toEqual([a.resultat]);
      });

      it.each([undefined, null])('rejouer un résultat %s le rend tel quel', async (resultat) => {
        await uow.executer(operation(1), async () => resultat);

        expect(await uow.executer(operation(1), async () => 'autre')).toBe(resultat);
      });

      it.each([
        ['un autre auteur', { auteurId: BRUNO }],
        ['une autre bibliothèque', { bibliothequeId: AUTRE_BIBLIOTHEQUE }],
      ])('refuse l’opération déjà faite par ou dans %s', async (_cas, ecart) => {
        await creerSerie('premier')(operation(1));

        await expect(creerSerie('second')(operation(1, ecart))).rejects.toMatchObject(
          refus('INTERDIT'),
        );

        expect(noms(await charger(FLUX))).toEqual(['premier']);
      });

      it('refuse la même opération lancée en même temps dans deux bibliothèques', async () => {
        const issues = await Promise.allSettled([
          creerSerie('a')(operation(1)),
          creerSerie('b')(operation(1, { bibliothequeId: AUTRE_BIBLIOTHEQUE })),
        ]);

        expect(issues.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
        expect(issues.find(({ status }) => status === 'rejected')).toMatchObject({
          reason: refus('INTERDIT'),
        });
      });

      it('deux écritures simultanées dans une bibliothèque se suivent', async () => {
        await Promise.all([creerSerie('a')(operation(1)), creerSerie('b')(operation(2))]);

        const evenements = await charger(FLUX);
        expect(noms(evenements).sort()).toEqual(['a', 'b']);
        expect(evenements.map(({ version }) => version)).toEqual([1, 2]);
      });
    });

    describe('executerCompte', () => {
      const deux = { auteurId: ALICE, bibliothequeIds: [AUTRE_BIBLIOTHEQUE, BIBLIOTHEQUE] };

      it('écrit dans deux bibliothèques, une opération pour chacune', async () => {
        const resultat = await uow.executerCompte(deux, async ({ evenements }) => {
          await evenements(BIBLIOTHEQUE).ajouter(FLUX, 0, [nomme('un')]);
          await evenements(AUTRE_BIBLIOTHEQUE).ajouter(AUTRE_FLUX, 0, [nomme('ailleurs')]);
          await evenements(BIBLIOTHEQUE).ajouter(FLUX, 1, [nomme('deux')]);
          return 'fait';
        });

        expect(resultat).toBe('fait');
        const ici = await lire(BIBLIOTHEQUE);
        const ailleurs = await lire(AUTRE_BIBLIOTHEQUE);
        expect(noms(ici)).toEqual(['deux', 'un']);
        expect(noms(ailleurs)).toEqual(['ailleurs']);
        expect(ici[0]).toMatchObject({ auteurId: ALICE, date: MAINTENANT });
        expect(new Set(ici.map(({ operationId }) => operationId)).size).toBe(1);
        expect(ailleurs[0]!.operationId).not.toBe(ici[0]!.operationId);
      });

      it('un échec sur la seconde bibliothèque n’enregistre rien dans la première', async () => {
        await ajouter(operation(1, { bibliothequeId: AUTRE_BIBLIOTHEQUE }), AUTRE_FLUX, 0, 'déjà');

        const echec = uow.executerCompte(deux, async ({ evenements }) => {
          await evenements(BIBLIOTHEQUE).ajouter(FLUX, 0, [nomme('un')]);
          await evenements(AUTRE_BIBLIOTHEQUE).ajouter(AUTRE_FLUX, 0, [nomme('conflit')]);
        });

        await expect(echec).rejects.toMatchObject(refus('CONFLIT_VERSION'));
        expect(await lire(BIBLIOTHEQUE)).toEqual([]);
        expect(noms(await lire(AUTRE_BIBLIOTHEQUE))).toEqual(['déjà']);
      });

      it('refuse une bibliothèque qui n’a pas été annoncée', async () => {
        const echec = uow.executerCompte(
          { auteurId: ALICE, bibliothequeIds: [BIBLIOTHEQUE] },
          async ({ evenements }) => evenements(AUTRE_BIBLIOTHEQUE).charger(FLUX),
        );

        await expect(echec).rejects.toThrow('bibliothèque non annoncée');
      });

      it('refuse d’écrire un événement sans auteur', async () => {
        const echec = uow.executerCompte(
          { auteurId: null, bibliothequeIds: [BIBLIOTHEQUE] },
          async ({ evenements }) => evenements(BIBLIOTHEQUE).ajouter(FLUX, 0, [nomme('un')]),
        );

        await expect(echec).rejects.toThrow('sans auteur');
      });

      it('sert aussi sans auteur ni bibliothèque', async () => {
        const trouves = await uow.executerCompte(
          { auteurId: null, bibliothequeIds: [] },
          ({ comptes }) => comptes.noms([ALICE]),
        );

        expect(trouves).toEqual(new Map());
      });
    });

    describe('lire', () => {
      it('ne voit pas une écriture en cours', async () => {
        const pendant = await uow.executer(operation(1), async ({ evenements }) => {
          await evenements.ajouter(FLUX, 0, [nomme('un')]);
          return charger(FLUX);
        });

        expect(pendant).toEqual([]);
        expect(await charger(FLUX)).toHaveLength(1);
      });

      it('refuse d’écrire', async () => {
        const ecriture = uow.lire((t) => t.evenements.ajouter(FLUX, 0, [nomme('un')]));

        await expect(ecriture).rejects.toThrow('lecture seule');
        expect(await charger(FLUX)).toEqual([]);
      });
    });
  });
}
