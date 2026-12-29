export const color = {
  ink: '#17155C',
  yellow: '#FFD400',
  red: '#D91E18',
  darkRed: '#B3140F',
  indigo: '#2B2A86',
  indigoLight: '#3B3AA3',
  pink: '#FFB3CB',
  green: '#8FE0B0',
  chrome: '#C9CCDA',
  sky: '#8FD3F4',
  amber: '#FF9F1C',
  white: '#FFFFFF',
} as const;

export const font = {
  display: 'Bungee_400Regular',
  bold: 'Overpass_700Bold',
  black: 'Overpass_900Black',
} as const;

export const screen = {
  /** The width the lettering was drawn for. */
  designWidth: 390,
  /** Widest a page gets, on tablets and foldables. */
  column: 640,
  /** Below this height, as in split screen, less stays fixed on screen. */
  short: 540,
} as const;

export const space = { edge: 18, gap: 10 } as const;
