import { useState, type Ref } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputInstance, type TextInputProps, type TextStyle } from 'react-native';

import { fonts, radius, type as typeScale, useTheme } from '@/theme';

type Props = TextInputProps & {
  label?: string;
  big?: boolean;
  inputStyle?: TextStyle;
  ref?: Ref<TextInputInstance>;
};

export function TextField({ label, big, inputStyle, style, onFocus, onBlur, ref, ...rest }: Props) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.wrap, style]}>
      {label ? <Text style={[typeScale.caption, styles.label, { color: colors.textSecondary }]}>{label}</Text> : null}
      <TextInput
        ref={ref}
        accessibilityLabel={label ?? rest.placeholder}
        placeholderTextColor={colors.textSecondary}
        selectionColor={colors.link}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          big && styles.big,
          {
            backgroundColor: colors.surface,
            borderColor: focused ? colors.accent : colors.border,
            color: colors.text,
          },
          inputStyle,
        ]}
        {...rest}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontFamily: fonts.overline },
  input: {
    height: 56,
    borderRadius: radius.input,
    borderWidth: 2,
    paddingHorizontal: 16,
    fontFamily: fonts.label,
    fontSize: 17,
  },
  big: { height: 60, fontSize: 20 },
});
