import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, StatusBar, TouchableOpacity,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { colors, radius } from '../theme';
import { StatCard } from '../components/StatCard';

const MOCK_EPOCHS = [
  { id: 7, date: 'Mar 16 – Mar 22', usdc: '$0.42', bytes: '2.1 GB', status: 'distributed' },
  { id: 6, date: 'Mar 9 – Mar 15', usdc: '$0.38', bytes: '1.9 GB', status: 'distributed' },
  { id: 5, date: 'Mar 2 – Mar 8', usdc: '$0.52', bytes: '2.6 GB', status: 'distributed' },
  { id: 4, date: 'Feb 23 – Mar 1', usdc: '$0.29', bytes: '1.5 GB', status: 'distributed' },
];

export function EarningsScreen() {
  const [activeTab, setActiveTab] = useState<'history' | 'stats'>('history');

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      <LinearGradient colors={['#1a0c2e', colors.bg]} style={styles.header} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }}>
        <Text style={styles.title}>Earnings</Text>
        <Text style={styles.subtitle}>Weekly USDC payouts</Text>
      </LinearGradient>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Summary */}
        <View style={styles.row}>
          <StatCard label="Lifetime Earned" value="$1.61" sub="USDC paid out" accent style={styles.flex1} />
          <View style={{ width: 12 }} />
          <StatCard label="Pending Claim" value="$0.42" sub="USDC this epoch" style={styles.flex1} />
        </View>

        {/* Tabs */}
        <View style={styles.tabs}>
          {(['history', 'stats'] as const).map(tab => (
            <TouchableOpacity
              key={tab}
              style={[styles.tab, activeTab === tab && styles.tabActive]}
              onPress={() => setActiveTab(tab)}
            >
              <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
                {tab === 'history' ? 'Epoch History' : 'Stats'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {activeTab === 'history' ? (
          <>
            {MOCK_EPOCHS.map(epoch => (
              <View key={epoch.id} style={styles.epochCard}>
                <View style={styles.epochHeader}>
                  <View>
                    <Text style={styles.epochId}>Epoch #{epoch.id}</Text>
                    <Text style={styles.epochDate}>{epoch.date}</Text>
                  </View>
                  <View style={styles.epochStatus}>
                    <View style={styles.statusDot} />
                    <Text style={styles.statusText}>Paid</Text>
                  </View>
                </View>

                <View style={styles.epochStats}>
                  <View style={styles.epochStat}>
                    <Text style={styles.epochStatValue}>{epoch.usdc}</Text>
                    <Text style={styles.epochStatLabel}>USDC earned</Text>
                  </View>
                  <View style={styles.epochStatDivider} />
                  <View style={styles.epochStat}>
                    <Text style={styles.epochStatValue}>{epoch.bytes}</Text>
                    <Text style={styles.epochStatLabel}>Bandwidth</Text>
                  </View>
                </View>
              </View>
            ))}
          </>
        ) : (
          <View>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Your Network Stats</Text>
              <View style={styles.statsGrid}>
                {[
                  { label: 'Trust Score', value: '87/100', accent: true },
                  { label: 'Multiplier', value: '1.2x', accent: true },
                  { label: 'Uptime', value: '94%', accent: false },
                  { label: 'Total Sessions', value: '2,841', accent: false },
                ].map(s => (
                  <View key={s.label} style={styles.gridItem}>
                    <Text style={[styles.gridValue, s.accent && { color: colors.primaryLight }]}>{s.value}</Text>
                    <Text style={styles.gridLabel}>{s.label}</Text>
                  </View>
                ))}
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Premium Node Benefits</Text>
              <Text style={styles.premiumDesc}>
                Your trust score is above 80 — you earn a{' '}
                <Text style={{ color: colors.success, fontWeight: '700' }}>1.2x reward multiplier</Text>
                {' '}every epoch. Keep your uptime high to maintain premium status.
              </Text>
            </View>
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { paddingTop: 60, paddingBottom: 20, paddingHorizontal: 20 },
  title: { color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { color: colors.textDim, fontSize: 13, marginTop: 4 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 12 },
  row: { flexDirection: 'row', marginBottom: 12 },
  flex1: { flex: 1 },

  tabs: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.md, padding: 4, marginBottom: 16, borderWidth: 1, borderColor: colors.border },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: radius.sm - 2 },
  tabActive: { backgroundColor: colors.primary },
  tabText: { color: colors.textDim, fontSize: 13, fontWeight: '600' },
  tabTextActive: { color: '#fff' },

  epochCard: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 16, marginBottom: 10 },
  epochHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  epochId: { color: colors.text, fontSize: 15, fontWeight: '700' },
  epochDate: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  epochStatus: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.success + '15', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.full },
  statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.success },
  statusText: { color: colors.success, fontSize: 11, fontWeight: '700' },
  epochStats: { flexDirection: 'row' },
  epochStat: { flex: 1, alignItems: 'center' },
  epochStatValue: { color: colors.text, fontSize: 16, fontWeight: '700' },
  epochStatLabel: { color: colors.textDim, fontSize: 11, marginTop: 3 },
  epochStatDivider: { width: 1, backgroundColor: colors.border },

  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 20, marginBottom: 12 },
  cardTitle: { color: colors.text, fontSize: 14, fontWeight: '700', marginBottom: 16 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  gridItem: { width: '45%', backgroundColor: colors.bg, borderRadius: radius.md, padding: 14, borderWidth: 1, borderColor: colors.border },
  gridValue: { color: colors.text, fontSize: 22, fontWeight: '800' },
  gridLabel: { color: colors.textDim, fontSize: 11, marginTop: 4 },
  premiumDesc: { color: colors.textMuted, fontSize: 14, lineHeight: 22 },
});
