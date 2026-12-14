import { Text, type TextProps } from 'react-native';

import { type as typeScale, useTheme } from '@/theme';

type Variant = keyof typeof typeScale;

type Props = TextProps & {
  variant?: Variant;
  tone?: 'default' | 'secondary' | 'link' | 'teach' | 'learn' | 'danger';
};

export function AppText({ variant = 'body', tone = 'default', style, ...rest }: Props) {
  const { colors } = useTheme();
  const color = {
    default: colors.text,
    secondary: colors.textSecondary,
    link: colors.link,
    teach: colors.teach,
    learn: colors.learn,
    danger: colors.danger,
  }[tone];
  const isHeading = variant === 'hero' || variant === 'display' || variant === 'title';
  return (
    <Text
      accessibilityRole={isHeading ? 'header' : undefined}
      maxFontSizeMultiplier={isHeading ? 1.4 : 1.8}
      style={[typeScale[variant], { color }, style]}
      {...rest}
    />
  );
}

/** "One highlighted word in each title." Use inside a heading AppText. */
export function Highlight({ children }: { children: string }) {
  const { colors } = useTheme();
  return <Text style={{ backgroundColor: colors.highlight }}>{children}</Text>;
}
