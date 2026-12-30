// Legătura dintre calculator și programator, oprită deocamdată (decizia medicului, 30.12.2026): medicul programează
// singur, calculatorul nu propune nimic în calendar, iar dozele cumulative se adună din fișele generate.
// Codul legăturii rămâne; se repornește punând DEFAULT pe true. Testele vechi o pornesc cu `__OC_LINK`.
const DEFAULT = false;
export const linkOn = (): boolean => {
  const v = (globalThis as { __OC_LINK?: unknown }).__OC_LINK;
  return typeof v === "boolean" ? v : DEFAULT;
};

/** Calendarul pe paturi (30.12.2026). Testele scrise pentru așezarea veche o cer cu `__OC_BOARD = false`. */
export const boardOn = (): boolean => (globalThis as { __OC_BOARD?: unknown }).__OC_BOARD !== false;
