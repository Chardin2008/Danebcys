/** Libellé neutre si aucune donnée exploitable (titre boutique uniquement). */
export const SELLER_DISPLAY_FALLBACK = 'ce vendeur';

/**
 * Formate un username / nom brut pour affichage public (cohérent partout).
 * Ex. vendeur-danebcys → Vendeur Danebcys
 */
export function formatSellerPublicLabel(raw: string | null | undefined): string {
  const t = raw?.trim();
  if (!t) return '';
  const spaced = t.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!spaced) return '';
  return spaced
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}
