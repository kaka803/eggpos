export const DEFAULT_EGGS_PER_PETI = 360;
export const DEFAULT_EGGS_PER_TRAY = 30;

/**
 * Breaks total eggs into exact Petis, Trays, and Loose Eggs (Khulay Anday).
 */
export function breakdownEggs(
  totalEggs,
  eggsPerPeti = DEFAULT_EGGS_PER_PETI,
  eggsPerTray = DEFAULT_EGGS_PER_TRAY
) {
  const total = Math.max(0, Math.round(Number(totalEggs) || 0));
  const perPeti = Number(eggsPerPeti) > 0 ? Number(eggsPerPeti) : DEFAULT_EGGS_PER_PETI;
  const perTray = Number(eggsPerTray) > 0 ? Number(eggsPerTray) : DEFAULT_EGGS_PER_TRAY;

  const petis = Math.floor(total / perPeti);
  const remAfterPeti = total % perPeti;
  const trays = Math.floor(remAfterPeti / perTray);
  const loose = remAfterPeti % perTray;

  const parts = [];
  if (petis > 0) parts.push(`${petis}P`);
  if (trays > 0) parts.push(`${trays}T`);
  if (loose > 0) parts.push(`${loose}E`);

  const shortLabel = parts.length > 0 ? parts.join(" ") : "0P";

  const detailParts = [];
  if (petis > 0) detailParts.push(`${petis} Peti`);
  if (trays > 0) detailParts.push(`${trays} Tray`);
  if (loose > 0) detailParts.push(`${loose} Anday`);

  const detailLabel = detailParts.length > 0 ? detailParts.join(", ") : "0 Peti";

  return {
    totalEggs: total,
    petis,
    trays,
    loose,
    shortLabel,
    detailLabel,
  };
}
