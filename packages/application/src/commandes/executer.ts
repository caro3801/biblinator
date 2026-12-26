import type { Commande, ResultatCommande } from '@bedenator/contracts';
import { ErreurMetier, type Id } from '@bedenator/domain';
import type { GenerateurIdentifiants, Horloge, TypeOperation, UniteDeTravail } from '../ports.ts';
import { creerAgregats } from './agregats.ts';
import { corrigerAlbum } from './albums.ts';
import { gererBibliotheque } from './bibliotheque.ts';
import type { Execution, Ids } from './execution.ts';
import {
  ajouterExemplaire,
  modifierExemplaires,
  recevoirSouhait,
  retablirExemplaire,
  retirerExemplaire,
} from './exemplaires.ts';
import { gererSerie } from './series.ts';
import { abandonnerSouhait, ajouterSouhait, commanderSouhait } from './souhaits.ts';

/** Exécute une commande en une seule opération : tout est enregistré, ou rien. */
export async function executerCommande(
  deps: { uow: UniteDeTravail; horloge: Horloge; ids: GenerateurIdentifiants },
  ctx: { auteurId: Id; bibliothequeId: Id },
  cmd: Commande,
): Promise<ResultatCommande> {
  const { uow, horloge, ids } = deps;
  const { auteurId, bibliothequeId } = ctx;
  const { operationId } = cmd;
  const contexte = { auteurId, bibliothequeId, operationId, typeOperation: typeOperation(cmd) };

  return uow.executer(contexte, async ({ evenements, vues }) => {
    const agregats = creerAgregats(evenements, ids);
    const bibliotheque = await agregats.bibliotheque.trouver(bibliothequeId);
    if (bibliotheque.etat.roles.get(auteurId) !== 'membre') throw new ErreurMetier('INTERDIT');

    const execution: Execution = {
      bibliothequeId,
      bibliotheque,
      agregats,
      vues,
      maintenant: horloge.maintenant().toISOString(),
      nouvelId: () => ids.nouveau(),
    };
    return { ids: await aiguiller(execution, cmd) };
  });
}

function typeOperation(cmd: Commande): TypeOperation {
  return cmd.type === 'ModifierExemplaires' && cmd.changements.length > 1 ? 'lot' : 'simple';
}

function aiguiller(e: Execution, cmd: Commande): Promise<Ids> {
  switch (cmd.type) {
    case 'AjouterExemplaire':
      return ajouterExemplaire(e, cmd);
    case 'ModifierExemplaires':
      return modifierExemplaires(e, cmd);
    case 'RetirerExemplaire':
      return retirerExemplaire(e, cmd);
    case 'RetablirExemplaire':
      return retablirExemplaire(e, cmd);
    case 'CorrigerAlbum':
      return corrigerAlbum(e, cmd);
    case 'AjouterSouhait':
      return ajouterSouhait(e, cmd);
    case 'CommanderSouhait':
      return commanderSouhait(e, cmd);
    case 'AbandonnerSouhait':
      return abandonnerSouhait(e, cmd);
    case 'RecevoirSouhait':
      return recevoirSouhait(e, cmd);
    case 'SuivreSerie':
    case 'RenommerSerie':
    case 'NoterManquant':
    case 'RetirerManquant':
    case 'IgnorerTrou':
    case 'RetablirTrou':
      return gererSerie(e, cmd);
    case 'InviterMembre':
    case 'RevoquerInvitation':
    case 'ChangerRole':
    case 'RetirerMembre':
    case 'AjouterEmplacement':
    case 'RenommerEmplacement':
    case 'RetirerEmplacement':
      return gererBibliotheque(e, cmd);
  }
}
