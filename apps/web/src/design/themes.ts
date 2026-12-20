import type { ThemeId } from '@void/shared';

export interface ThemeMeta {
  id: ThemeId;
  label: string;
  description: string;
  /** Preview swatches only (bg, surface, accent). Real colours live in index.css tokens. */
  swatch: [string, string, string];
}

export const THEMES: ThemeMeta[] = [
  { id: 'system', label: 'System', description: 'Follows your device appearance', swatch: ['#07090D', '#F5F7FB', '#2F7BFF'] },
  { id: 'void-dark', label: 'Void Dark', description: 'Deep black with electric blue', swatch: ['#07090D', '#0F131A', '#2F7BFF'] },
  { id: 'neon-pink', label: 'Neon Pink', description: 'Black with hot pink', swatch: ['#0A0509', '#150B12', '#FF2E93'] },
  { id: 'pure-white', label: 'Pure White', description: 'Clean light with blue', swatch: ['#FFFFFF', '#F5F7FB', '#1D5FE0'] },
  { id: 'graphite', label: 'Graphite', description: 'Charcoal with silver', swatch: ['#16181C', '#1F2227', '#B8BEC8'] },
  { id: 'purple-void', label: 'Purple Void', description: 'Deep purple with violet', swatch: ['#0B0614', '#150D24', '#8B5CF6'] },
  { id: 'emerald', label: 'Emerald', description: 'Deep green with emerald', swatch: ['#04100C', '#0B1D16', '#10B981'] },
  { id: 'classic', label: 'Classic', description: 'Plain white and light grey', swatch: ['#FFFFFF', '#F0F1F3', '#3C4452'] },
];
