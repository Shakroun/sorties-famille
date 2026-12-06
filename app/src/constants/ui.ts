/** Identité « affichette de quartier » : encre bleue, papier bleuté, une couleur vive par type de sortie. */
export const colors = {
  ink: '#1E2A5A',
  inkSoft: '#56618A',
  paper: '#F3F6FF',
  card: '#FFFFFF',
  line: '#DCE3F5',
  sun: '#FFC73A',
  poppy: '#FF6B4A',
  sky: '#3BA7F0',
  meadow: '#2FA67A',
  // compatibilité avec les anciens noms
  bg: '#F3F6FF',
  text: '#1E2A5A',
  muted: '#56618A',
  primary: '#1E2A5A',
  primarySoft: '#E6ECFB',
  accent: '#FF6B4A',
  border: '#DCE3F5',
};

export const fonts = {
  display: 'Baloo2_700Bold',
  displaySemi: 'Baloo2_600SemiBold',
  body: 'NunitoSans_400Regular',
  bodySemi: 'NunitoSans_600SemiBold',
  bodyBold: 'NunitoSans_700Bold',
};

/** Couleur de souche, teinte claire et texte par type de sortie. */
export const categoryStyle: Record<string, { color: string; tint: string; label: string; emoji: string }> = {
  atelier: { color: '#FFC73A', tint: '#FFF4D6', label: 'Atelier', emoji: '🎨' },
  spectacle: { color: '#FF7AA8', tint: '#FFE6EF', label: 'Spectacle', emoji: '🎭' },
  fete: { color: '#FF6B4A', tint: '#FFE5DE', label: 'Fête', emoji: '🎉' },
  sport: { color: '#3BA7F0', tint: '#E1F1FD', label: 'Sport', emoji: '⚽' },
  nature: { color: '#2FA67A', tint: '#DDF3EA', label: 'Nature', emoji: '🌳' },
  culture: { color: '#8C6CF2', tint: '#EDE7FE', label: 'Culture', emoji: '📚' },
  autre: { color: '#9AA7C7', tint: '#EEF1F8', label: 'Sortie', emoji: '✨' },
};

export const categoryEmoji: Record<string, string> = Object.fromEntries(
  Object.entries(categoryStyle).map(([k, v]) => [k, v.emoji]),
);

export function catStyle(category: string) {
  return categoryStyle[category] ?? categoryStyle.autre;
}
