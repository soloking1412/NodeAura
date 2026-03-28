import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  ViewStyle,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { colors, radius } from '../theme';

interface Props {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  size?: 'sm' | 'md' | 'lg';
}

export function Button({ label, onPress, variant = 'primary', loading, disabled, style, size = 'md' }: Props) {
  const sizeStyle = size === 'lg' ? styles.sizeLg : size === 'sm' ? styles.sizeSm : styles.sizeMd;
  const textSize = size === 'lg' ? styles.textLg : size === 'sm' ? styles.textSm : styles.textMd;

  if (variant === 'primary') {
    return (
      <TouchableOpacity onPress={onPress} disabled={disabled || loading} style={[styles.base, style]} activeOpacity={0.8}>
        <LinearGradient
          colors={disabled ? ['#374151', '#374151'] : ['#6366f1', '#8b5cf6']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.gradient, sizeStyle]}
        >
          {loading ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text style={[styles.textBase, textSize]}>{label}</Text>
          )}
        </LinearGradient>
      </TouchableOpacity>
    );
  }

  const variantStyle = variant === 'ghost'
    ? styles.ghost
    : variant === 'danger'
    ? styles.danger
    : styles.secondary;

  const textColor = variant === 'ghost'
    ? colors.textMuted
    : variant === 'danger'
    ? colors.error
    : colors.text;

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      style={[styles.base, variantStyle, sizeStyle, style]}
      activeOpacity={0.7}
    >
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <Text style={[styles.textBase, textSize, { color: textColor }]}>{label}</Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.md, overflow: 'hidden' },
  gradient: { alignItems: 'center', justifyContent: 'center' },
  secondary: { backgroundColor: colors.surfaceHigh, borderWidth: 1, borderColor: colors.borderLight, alignItems: 'center', justifyContent: 'center' },
  ghost: { alignItems: 'center', justifyContent: 'center' },
  danger: { backgroundColor: '#450a0a', borderWidth: 1, borderColor: colors.error + '40', alignItems: 'center', justifyContent: 'center' },
  sizeSm: { height: 36, paddingHorizontal: 16 },
  sizeMd: { height: 48, paddingHorizontal: 24 },
  sizeLg: { height: 56, paddingHorizontal: 32 },
  textBase: { fontWeight: '600', color: '#fff' },
  textSm: { fontSize: 13 },
  textMd: { fontSize: 15 },
  textLg: { fontSize: 17 },
});
