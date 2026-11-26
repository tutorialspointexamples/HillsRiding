export interface PaintDef {
  id: string;
  name: string;
  cost: number;
  /** null = use vehicle's stock color/accent */
  color: number | null;
  accent: number | null;
}

export const PAINTS: PaintDef[] = [
  { id: 'stock', name: 'Stock', cost: 0, color: null, accent: null },
  { id: 'crimson', name: 'Crimson', cost: 250, color: 0xd32f2f, accent: 0xffca28 },
  { id: 'cyber', name: 'Cyber Cyan', cost: 400, color: 0x00acc1, accent: 0x80deea },
  { id: 'stealth', name: 'Stealth', cost: 550, color: 0x263238, accent: 0xff5722 },
  { id: 'neon', name: 'Neon Lime', cost: 700, color: 0x64dd17, accent: 0x1b5e20 },
  { id: 'gold', name: 'Gold Rush', cost: 1200, color: 0xffb300, accent: 0xfff8e1 },
  { id: 'frost_neon', name: 'Frost Boss', cost: 1600, color: 0x29b6f6, accent: 0xe1f5fe },
  { id: 'magma_gold', name: 'Magma Boss', cost: 2000, color: 0xd84315, accent: 0xffd54f },
];

export function getPaint(id?: string): PaintDef {
  return PAINTS.find((p) => p.id === id) ?? PAINTS[0];
}
