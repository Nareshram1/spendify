/**
 * Spendify Design System
 * True OLED black canvas, borderless tonal surfaces, crisp white primary CTAs,
 * semantic-only color (green/red/amber), and editorial Inter typography.
 */

export const Theme = {
  colors: {
    // Surfaces
    bg: '#000000',
    surface: '#141416',
    surfaceElevated: '#1C1C1E',
    surfacePressed: '#2C2C2E',
    surfaceOverlay: 'rgba(0, 0, 0, 0.76)',

    // Hairline separators (used sparingly between rows, not boxes around everything)
    separator: 'rgba(255, 255, 255, 0.08)',
    border: 'rgba(255, 255, 255, 0.08)',
    borderStrong: 'rgba(255, 255, 255, 0.16)',

    // Text
    textPrimary: '#FFFFFF',
    textSecondary: '#8E8E93',
    textMuted: '#636366',

    // Primary action (high-contrast monochrome white)
    primary: '#FFFFFF',
    onPrimary: '#000000',

    // Semantic-only accents
    positive: '#30D158',
    positiveSoft: 'rgba(48, 209, 88, 0.14)',

    danger: '#FF453A',
    dangerSoft: 'rgba(255, 69, 58, 0.14)',

    warning: '#FFD60A',
    warningSoft: 'rgba(255, 214, 10, 0.14)',

    info: '#64D2FF',
    infoSoft: 'rgba(100, 210, 255, 0.14)',
  },

  fonts: {
    regular: 'InterRegular',
    semiBold: 'InterSemiBold',
    bold: 'InterBold',
    mono: 'SpaceMono',
  },

  radius: {
    sm: 10,
    md: 14,
    lg: 18,
    xl: 22,
    pill: 999,
  },

  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
  },

  chartPalette: [
    '#FFFFFF',
    '#30D158',
    '#64D2FF',
    '#FFD60A',
    '#FF9F0A',
    '#BF5AF2',
    '#FF453A',
    '#8E8E93',
  ],
} as const;

export default Theme;
