import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { colors, radius } from '../theme';

interface Props {
  label: string;
  value: string;
  sub?: string;
  accent?: boolean;
  style?: ViewStyle;
}

export function StatCard({ label, value, sub, accent = false, style }: Props) {
  return (
    <View style={[styles.card, accent && styles.accentCard, style]}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, accent && styles.accentValue]}>{value}</Text>
      {sub && <Text style={styles.sub}>{sub}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
  },
  accentCard: {
    borderColor: colors.primary + '40',
    backgroundColor: '#1e1b4b30',
  },
  label: {
    color: colors.textDim,
    fontSize: 11,
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  value: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  accentValue: {
    color: colors.primaryLight,
  },
  sub: {
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 4,
  },
});
