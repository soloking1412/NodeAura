import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, StatusBar,
  Share, Clipboard, TouchableOpacity, Alert,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors, radius } from '../theme';
import { Button } from '../components/Button';
import { StatCard } from '../components/StatCard';

export function ReferralScreen() {
  const [referralCode, setReferralCode] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem('walletAddress').then(addr => {
      if (addr) setReferralCode(addr.slice(2, 10).toUpperCase());
    });
  }, []);

  const referralLink = `https://nodeaura.io/join/${referralCode}`;

  const handleCopy = () => {
    Clipboard.setString(referralLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    await Share.share({
      message: `Earn USDC by sharing your idle phone bandwidth! Join NodeAura:\n${referralLink}\n\nYou get 10% of my earnings forever.`,
      url: referralLink,
      title: 'Join NodeAura & Earn USDC',
    });
  };

  const REFERRALS = [
    { addr: '0x3a4f...b921', earned: '12.4', active: true },
    { addr: '0x7c1e...4430', earned: '8.7', active: true },
    { addr: '0xf80a...cc12', earned: '3.2', active: false },
  ];

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      <LinearGradient colors={['#0c1a0c', colors.bg]} style={styles.header} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }}>
        <Text style={styles.title}>Refer & Earn</Text>
        <Text style={styles.subtitle}>Earn 10% of your referrals' rewards forever</Text>
      </LinearGradient>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Banner */}
        <LinearGradient
          colors={['#064e3b', '#022c22']}
          style={styles.banner}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
        >
          <Text style={styles.bannerEmoji}>🎁</Text>
          <View style={styles.bannerText}>
            <Text style={styles.bannerTitle}>10% Forever</Text>
            <Text style={styles.bannerSub}>
              Earn 10% of every reward your referral receives — for life.
            </Text>
          </View>
        </LinearGradient>

        {/* Stats */}
        <View style={styles.row}>
          <StatCard label="Total Referrals" value="3" sub="active nodes" style={styles.flex1} />
          <View style={{ width: 12 }} />
          <StatCard label="Bonus Earned" value="$0.24" sub="USDC from refs" accent style={styles.flex1} />
        </View>

        {/* Referral Link */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Your Referral Link</Text>
          <TouchableOpacity style={styles.linkBox} onPress={handleCopy} activeOpacity={0.7}>
            <Text style={styles.linkText} numberOfLines={1}>{referralLink}</Text>
            <Text style={styles.copyLabel}>{copied ? '✓ Copied' : 'Copy'}</Text>
          </TouchableOpacity>

          <View style={styles.shareBtns}>
            <Button label="Share Link" onPress={handleShare} size="md" style={styles.flex1} />
            <View style={{ width: 10 }} />
            <Button label={copied ? 'Copied!' : 'Copy'} onPress={handleCopy} variant="secondary" size="md" style={styles.flex1} />
          </View>
        </View>

        {/* How it works */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>How It Works</Text>
          {[
            { n: '1', text: 'Share your unique link' },
            { n: '2', text: 'Friend installs NodeAura & connects their wallet' },
            { n: '3', text: 'They earn USDC — you get 10% automatically' },
            { n: '4', text: 'Bonus is paid on-chain every epoch, no cap' },
          ].map(step => (
            <View key={step.n} style={styles.step}>
              <View style={styles.stepNum}>
                <Text style={styles.stepNumText}>{step.n}</Text>
              </View>
              <Text style={styles.stepText}>{step.text}</Text>
            </View>
          ))}
        </View>

        {/* Referral list */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>My Referrals</Text>
          {REFERRALS.map((r, i) => (
            <View key={i} style={[styles.referralRow, i < REFERRALS.length - 1 && styles.referralBorder]}>
              <View style={styles.referralLeft}>
                <View style={[styles.referralDot, { backgroundColor: r.active ? colors.success : colors.textDim }]} />
                <Text style={styles.referralAddr}>{r.addr}</Text>
              </View>
              <Text style={styles.referralEarned}>+${r.earned} USDC</Text>
            </View>
          ))}
        </View>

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

  banner: { borderRadius: radius.lg, padding: 20, marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 16 },
  bannerEmoji: { fontSize: 36 },
  bannerText: { flex: 1 },
  bannerTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  bannerSub: { color: colors.textMuted, fontSize: 13, marginTop: 4, lineHeight: 18 },

  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 20, marginBottom: 12 },
  cardTitle: { color: colors.text, fontSize: 14, fontWeight: '700', marginBottom: 14 },

  linkBox: { backgroundColor: colors.bg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', padding: 14, marginBottom: 14 },
  linkText: { flex: 1, color: colors.textMuted, fontSize: 12, fontFamily: 'monospace' },
  copyLabel: { color: colors.primary, fontSize: 13, fontWeight: '700', marginLeft: 8 },
  shareBtns: { flexDirection: 'row' },

  step: { flexDirection: 'row', alignItems: 'center', marginBottom: 14, gap: 14 },
  stepNum: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary + '20', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.primary + '40' },
  stepNumText: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  stepText: { color: colors.textMuted, fontSize: 14, flex: 1 },

  referralRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12 },
  referralBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  referralLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  referralDot: { width: 8, height: 8, borderRadius: 4 },
  referralAddr: { color: colors.textMuted, fontSize: 13, fontFamily: 'monospace' },
  referralEarned: { color: colors.success, fontSize: 13, fontWeight: '700' },
});
