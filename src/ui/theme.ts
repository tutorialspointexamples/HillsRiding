/** Shared casual-game palette. Hex numbers for Phaser, CSS strings for text. */
export const Theme = {
  ink: 0x122018,
  panel: 0x1c3326,
  cream: 0xf4ead0,
  creamCss: '#f4ead0',
  gold: 0xffd45a,
  goldCss: '#ffd45a',
  grass: 0x7dce6a,
  grassCss: '#7dce6a',
  danger: 0xe85d4c,
  dangerCss: '#ffd8d2',
  inkCss: '#122018',
  mutedCss: '#c8d8c0',
  fontDisplay: 'Georgia, Times New Roman, serif',
  fontUi: 'Arial Black, Arial',
  fontBody: 'Arial, sans-serif',
} as const;

export type PillTone = 'primary' | 'secondary' | 'danger' | 'ghost';

export function toneFill(tone: PillTone): number {
  if (tone === 'primary') return Theme.grass;
  if (tone === 'danger') return Theme.danger;
  if (tone === 'ghost') return 0x000000;
  return Theme.cream;
}

export function toneText(tone: PillTone): string {
  if (tone === 'danger') return '#fff6f4';
  if (tone === 'ghost') return Theme.creamCss;
  return Theme.inkCss;
}
