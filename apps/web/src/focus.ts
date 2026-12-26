/** Place le focus en haut de l'écran : après un changement d'écran, ou quand son porteur a disparu. */
export function focaliserEcran(): void {
  const cible =
    document.querySelector<HTMLElement>('#contenu h1') ?? document.getElementById('contenu');
  if (!cible) return;
  cible.tabIndex = -1;
  cible.focus();
}
