import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, RefreshControl,
  Switch, TouchableOpacity, Animated, StatusBar, Alert,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { proxyService } from '../services/ProxyService';
import { useWallet } from '../hooks/useWallet';
import { useEarnings } from '../hooks/useEarnings';
import { PulseOrb } from '../components/PulseOrb';
import { StatCard } from '../components/StatCard';
import { Button } from '../components/Button';
import { colors, spacing, radius } from '../theme';

export function HomeScreen() {
  const [isRunning, setIsRunning] = useState(false);
  const [wifiOnly, setWifiOnly] = useState(true);
  const [dailyCapMb, setDailyCapMb] = useState(500);
  const [bytesToday, setBytesToday] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [toggling, setToggling] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const { walletAddress, usdcBalance, payoutMethod, payoutDest } = useWallet();
  const { pendingUsdc, todayEarnings, totalEarnings, payoutMethod: earnMethod } = useEarnings(walletAddress);

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
    loadSettings();
    const interval = setInterval(updateStats, 5000);
    return () => clearInterval(interval);
  }, []);

  const loadSettings = async () => {
    const wifi = await AsyncStorage.getItem('wifiOnly');
    setWifiOnly(wifi !== 'false');
    const cap = await AsyncStorage.getItem('dailyCapMb');
    if (cap) setDailyCapMb(parseInt(cap));
    setBytesToday(proxyService.getBytesUsedToday());
  };

  const updateStats = () => {
    setBytesToday(proxyService.getBytesUsedToday());
    setIsRunning(proxyService.isActive() ?? false);
  };

  const toggleService = async () => {
    setToggling(true);
    try {
      if (isRunning) {
        await proxyService.stop();
        setIsRunning(false);
      } else {
        await proxyService.start();
        setIsRunning(true);
      }
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setToggling(false);
    }
  };

  const toggleWifiOnly = async (val: boolean) => {
    setWifiOnly(val);
    await AsyncStorage.setItem('wifiOnly', val.toString());
  };

  const onRefresh = async () => {
    setRefreshing(true);
    updateStats();
    setRefreshing(false);
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 KB';
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${(bytes / (1024 ** 3)).toFixed(2)} GB`;
  };

  const usagePercent = Math.min(100, (bytesToday / (dailyCapMb * 1024 * 1024)) * 100);

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* Header */}
      <LinearGradient
        colors={['#1e1b4b', colors.bg]}
        style={styles.header}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.headerTitle}>NodeAura</Text>
            <Text style={styles.headerSub}>peaq DePIN Network</Text>
          </View>
          <View style={styles.auraChip}>
            <View style={[styles.chipDot, { backgroundColor: isRunning ? colors.success : colors.textDim }]} />
            <Text style={styles.chipText}>{isRunning ? 'LIVE' : 'IDLE'}</Text>
          </View>
        </View>
      </LinearGradient>

      <Animated.ScrollView
        style={[styles.scroll, { opacity: fadeAnim }]}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Orb + Status */}
        <View style={styles.orbSection}>
          <PulseOrb active={isRunning} size={140} />
          <Text style={styles.statusLabel}>{isRunning ? 'Earning $AURA' : 'Tap to start'}</Text>
          <Button
            label={isRunning ? 'Stop Node' : 'Start Earning'}
            onPress={toggleService}
            variant={isRunning ? 'secondary' : 'primary'}
            loading={toggling}
            size="lg"
            style={styles.mainBtn}
          />
        </View>

        {/* Earnings Row */}
        <View style={styles.row}>
          <StatCard label="Today" value={`$${todayEarnings}`} sub="USD earned" accent style={styles.flex1} />
          <View style={styles.gap} />
          <StatCard label="Total Earned" value={`$${totalEarnings}`} sub="USD lifetime" style={styles.flex1} />
        </View>

        <View style={styles.row}>
          <StatCard label="Pending Payout" value={`$${pendingUsdc}`} sub="Paid every Sunday" accent style={styles.flex1} />
          <View style={styles.gap} />
          <StatCard label="Data Used" value={formatBytes(bytesToday)} sub={`of ${dailyCapMb} MB cap`} style={styles.flex1} />
        </View>

        {/* Daily usage bar */}
        <View style={styles.card}>
          <View style={styles.usageHeader}>
            <Text style={styles.cardTitle}>Daily Usage</Text>
            <Text style={styles.usagePct}>{usagePercent.toFixed(1)}%</Text>
          </View>
          <View style={styles.progressBg}>
            <LinearGradient
              colors={usagePercent > 80 ? [colors.warning, colors.error] : [colors.primary, colors.secondary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.progressFill, { width: `${usagePercent}%` as any }]}
            />
          </View>
          <Text style={styles.usageSub}>Resets at midnight UTC</Text>
        </View>

        {/* Payout Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Payout Account</Text>
          <Text style={styles.walletAddr}>
            {payoutMethod === 'usdc'     ? `Wallet: ${walletAddress?.slice(0, 8)}...${walletAddress?.slice(-6)}`
           : payoutMethod === 'upi'      ? `UPI: ${payoutDest}`
           : payoutMethod === 'paypal'   ? `PayPal: ${payoutDest}`
           : `Gift Card: ${payoutDest}`}
          </Text>
          <View style={styles.balanceRow}>
            <Text style={styles.balanceBig}>{payoutMethod === 'usdc' ? usdcBalance : pendingUsdc}</Text>
            <Text style={styles.balanceToken}>USD</Text>
          </View>
          <Button
            label={`Claim $${pendingUsdc}`}
            onPress={() => Alert.alert('Automatic Payout', 'Your earnings are paid out automatically every Sunday at 00:00 UTC via your chosen method.')}
            size="md"
            style={{ marginTop: 16 }}
          />
        </View>

        {/* Settings */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Settings</Text>

          <View style={styles.settingRow}>
            <View style={styles.settingLeft}>
              <Text style={styles.settingLabel}>WiFi Only</Text>
              <Text style={styles.settingDesc}>Never use mobile data</Text>
            </View>
            <Switch
              value={wifiOnly}
              onValueChange={toggleWifiOnly}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={wifiOnly ? '#fff' : colors.textDim}
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.settingRow}>
            <View style={styles.settingLeft}>
              <Text style={styles.settingLabel}>Daily Cap</Text>
              <Text style={styles.settingDesc}>{dailyCapMb} MB per day</Text>
            </View>
            <View style={styles.capBtns}>
              {[250, 500, 1000].map(mb => (
                <TouchableOpacity
                  key={mb}
                  style={[styles.capBtn, dailyCapMb === mb && styles.capBtnActive]}
                  onPress={async () => {
                    setDailyCapMb(mb);
                    await AsyncStorage.setItem('dailyCapMb', mb.toString());
                  }}
                >
                  <Text style={[styles.capBtnText, dailyCapMb === mb && styles.capBtnTextActive]}>
                    {mb >= 1000 ? `${mb / 1000}G` : `${mb}M`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>

        {/* Network Info */}
        <View style={[styles.card, styles.networkCard]}>
          <Text style={styles.networkTitle}>🌐 NodeAura Network</Text>
          <Text style={styles.networkDesc}>
            Your bandwidth is routed to verified B2B customers. Every request is encrypted.
            Your IP is residential-verified on peaq blockchain.
          </Text>
        </View>

        <View style={styles.bottomPad} />
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { paddingTop: 56, paddingBottom: 20, paddingHorizontal: 20 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerTitle: { color: colors.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  headerSub: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  auraChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.full, gap: 6 },
  chipDot: { width: 7, height: 7, borderRadius: 4 },
  chipText: { color: colors.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 1 },

  scroll: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 8 },

  orbSection: { alignItems: 'center', paddingVertical: 36 },
  statusLabel: { color: colors.textMuted, fontSize: 15, marginTop: 20, marginBottom: 24, letterSpacing: 0.2 },
  mainBtn: { width: 220 },

  row: { flexDirection: 'row', marginBottom: 12 },
  flex1: { flex: 1 },
  gap: { width: 12 },

  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 20, marginBottom: 12 },
  cardTitle: { color: colors.text, fontSize: 14, fontWeight: '700', marginBottom: 12, letterSpacing: 0.1 },

  usageHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  usagePct: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  progressBg: { height: 6, backgroundColor: colors.border, borderRadius: 3, overflow: 'hidden', marginBottom: 8 },
  progressFill: { height: '100%', borderRadius: 3 },
  usageSub: { color: colors.textDim, fontSize: 11 },

  walletAddr: { color: colors.textDim, fontSize: 13, fontFamily: 'monospace', marginBottom: 8 },
  balanceRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  balanceBig: { color: colors.text, fontSize: 36, fontWeight: '800', letterSpacing: -1 },
  balanceToken: { color: colors.textMuted, fontSize: 16, fontWeight: '600', marginBottom: 6 },

  settingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  settingLeft: { flex: 1, marginRight: 16 },
  settingLabel: { color: colors.text, fontSize: 15, fontWeight: '500' },
  settingDesc: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 14 },
  capBtns: { flexDirection: 'row', gap: 6 },
  capBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg },
  capBtnActive: { backgroundColor: colors.primary + '20', borderColor: colors.primary },
  capBtnText: { color: colors.textDim, fontSize: 12, fontWeight: '600' },
  capBtnTextActive: { color: colors.primary },

  networkCard: { backgroundColor: '#0c1a0c', borderColor: colors.success + '30' },
  networkTitle: { color: colors.success, fontSize: 14, fontWeight: '700', marginBottom: 8 },
  networkDesc: { color: colors.textMuted, fontSize: 13, lineHeight: 20 },

  bottomPad: { height: 40 },
});
