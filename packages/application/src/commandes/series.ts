import { ErreurMetier, normaliser, type Id } from '@bedenator/domain';
import type { CommandeDe, Execution, Ids } from './execution.ts';

type CommandeDeSerie = CommandeDe<
  | 'SuivreSerie'
  | 'RenommerSerie'
  | 'NoterManquant'
  | 'RetirerManquant'
  | 'IgnorerTrou'
  | 'RetablirTrou'
>;

export async function gererSerie(e: Execution, cmd: CommandeDeSerie): Promise<Ids> {
  const { serie: series } = e.agregats;

  switch (cmd.type) {
    case 'SuivreSerie': {
      const serie = await series.trouverCible(cmd.cible);
      await serie.executer({ type: 'Suivre', suivie: cmd.suivie });
      return {};
    }
    case 'RenommerSerie': {
      const serie = await series.trouverCible(cmd.cible);
      const nouveauNom = normaliser(cmd.nom) !== normaliser(serie.etat.nom);
      if (nouveauNom && (await e.vues.serieParNom(e.bibliothequeId, cmd.nom))) {
        throw new ErreurMetier('SERIE_EXISTE');
      }
      await serie.executer({ type: 'Renommer', nom: cmd.nom });
      return {};
    }
    case 'NoterManquant': {
      const { serieId, tome, titre, fiabilite, verifie, remarque } = cmd;
      const manquantId = e.nouvelId();
      const serie = await series.trouver(serieId);
      await serie.executer({
        type: 'NoterManquant',
        manquant: { manquantId, tome, titre, fiabilite, verifie, remarque },
      });
      return { manquantId };
    }
    case 'RetirerManquant':
    case 'IgnorerTrou':
    case 'RetablirTrou': {
      const serie = await series.trouverCible({ id: cmd.serieId, version: cmd.version });
      await serie.executer(cmd);
      return {};
    }
  }
}

/** La série de ce nom, à la casse et aux accents près, créée au besoin ; `null` sans nom. */
export async function serieNommee(e: Execution, nom: string | null): Promise<Id | null> {
  if (!nom?.trim()) return null;
  const connue = await e.vues.serieParNom(e.bibliothequeId, nom);
  if (connue) return connue.id;

  const serie = e.agregats.serie.nouveau();
  await serie.executer({ type: 'Ajouter', nom });
  return serie.id;
}
