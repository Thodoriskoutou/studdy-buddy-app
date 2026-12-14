/**
 * Study Buddy design tokens, taken from the style guide on the design canvas
 * (Foundations · Colour, Type, Spacing, Dark mode).
 *
 * One token set with light and dark values. Screens read it through
 * `useTheme()`; never hard-code a hex in a screen.
 */

/** Named brand colours. Use the semantic `colors` below in screens. */
export const palette = {
  petroleumInk: '#212D2D', // text, strong surfaces
  burntEnamel: '#A94126', // primary brand, "Study together"
  firedCopper: '#F09B78', // accent: badges, progress, big moments
  mineral: '#E6E7DF', // app background (light)
  porcelain: '#F5F5EF', // cards, inputs (light)
  weatheredZinc: '#B7C0B8', // dividers, borders
  dryMoss: '#526361', // secondary text
  inkDeep: '#1A2323', // app background (dark)
  inkRaised: '#2C3A3A',
  inkBorder: '#3F4E4C',
  copperLight: '#F5BFA0', // highlight under one word per title
  report: '#A33344',
} as const;

const light = {
  background: palette.mineral,
  surface: palette.porcelain, // cards, inputs, header
  fill: palette.weatheredZinc, // tab bar fills, inactive progress
  border: palette.weatheredZinc,
  borderSubtle: '#CDD3CB',
  text: palette.petroleumInk,
  textSecondary: palette.dryMoss,
  link: palette.burntEnamel,
  highlight: palette.copperLight,
  accent: palette.firedCopper,

  /** "Continue": Petroleum Ink moves you forward. */
  primary: palette.petroleumInk,
  onPrimary: palette.porcelain,
  /** Only for "Study together". */
  brand: palette.burntEnamel,
  onBrand: palette.porcelain,

  /** Dark sheet at the bottom of Welcome and the floating tab bar. */
  sheet: palette.petroleumInk,
  onSheet: palette.porcelain,
  onSheetSecondary: '#CDD3CB',
  sheetBorder: '#364646',
  tabBar: palette.petroleumInk,
  tabActive: palette.firedCopper,
  tabInactive: '#CDD3CB',

  /** What you teach is moss green, what you learn is amber, on every screen. */
  teach: '#326347',
  teachBg: '#DCE6DC',
  teachBorder: '#A3BFA9',
  learn: '#81530D',
  learnBg: '#F1E6D2',
  learnBorder: '#D9BF94',

  danger: palette.report,
  dangerBg: '#F3DCDF',
  disabled: palette.weatheredZinc,
  onDisabled: palette.dryMoss,
};

export type ColorTokens = { [K in keyof typeof light]: string };

const dark: ColorTokens = {
  background: palette.inkDeep,
  surface: palette.petroleumInk,
  fill: palette.inkRaised,
  border: palette.inkBorder,
  borderSubtle: palette.inkBorder,
  text: palette.mineral,
  textSecondary: '#CDD3CB',
  link: palette.copperLight,
  highlight: 'rgba(240,155,120,0.55)',
  accent: palette.firedCopper,

  // Burnt Enamel lightens to Fired Copper with Ink text for the primary button.
  primary: palette.firedCopper,
  onPrimary: palette.petroleumInk,
  brand: palette.firedCopper,
  onBrand: palette.petroleumInk,

  sheet: palette.petroleumInk,
  onSheet: palette.porcelain,
  onSheetSecondary: '#CDD3CB',
  sheetBorder: palette.inkBorder,
  tabBar: palette.inkRaised,
  tabActive: palette.firedCopper,
  tabInactive: '#CDD3CB',

  teach: palette.copperLight,
  teachBg: '#243A2C',
  teachBorder: '#3F5A47',
  learn: '#E8B877',
  learnBg: '#3E3020',
  learnBorder: '#5C4A30',

  danger: '#F08A98',
  dangerBg: '#3E2328',
  disabled: palette.inkRaised,
  onDisabled: '#8C9893',
};

export const colors = { light, dark } as const;

/** Font family names as registered by `useFonts` in the root layout. */
export const fonts = {
  display: 'Manrope_800ExtraBold',
  title: 'Manrope_700Bold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  label: 'Inter_600SemiBold',
  overline: 'Inter_700Bold',
} as const;

/** Type scale from the style guide. */
export const type = {
  hero: { fontFamily: fonts.display, fontSize: 40, lineHeight: 42, letterSpacing: -0.8 },
  display: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36, letterSpacing: -0.3 },
  title: { fontFamily: fonts.title, fontSize: 26, lineHeight: 31 },
  heading: { fontFamily: fonts.display, fontSize: 17, lineHeight: 22 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  bodySmall: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
  label: { fontFamily: fonts.label, fontSize: 14, lineHeight: 18 },
  overline: { fontFamily: fonts.overline, fontSize: 12, lineHeight: 16 },
  button: { fontFamily: fonts.display, fontSize: 16, lineHeight: 20 },
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

/** Screen side margin. */
export const gutter = 20;

/** Chips 10, buttons 16, cards 24, header sheets 32. Never pills for chips. */
export const radius = { chip: 10, button: 16, input: 16, card: 24, sheet: 32 } as const;

/** Every tappable element is at least 44 × 44. */
export const minTouch = 44;

/**
 * Motion tokens (motion plan: "Shared motion tokens live in one theme file").
 * Springs for anything the finger touches; timed easing only for fades.
 */
export const motion = {
  duration: { tap: 150, transition: 280, celebration: 1200 },
  spring: {
    press: { damping: 18, stiffness: 420, mass: 0.6 },
    progress: { damping: 16, stiffness: 160, mass: 0.8 },
    chip: { damping: 14, stiffness: 260, mass: 0.7 },
  },
  pressScale: 0.97,
} as const;
