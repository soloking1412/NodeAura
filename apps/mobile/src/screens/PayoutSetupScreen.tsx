import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput,
  TouchableOpacity, StatusBar, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import LinearGradient from 'react-native-linear-gradient';
import { colors, radius, spacing } from '../theme';
import { Button } from '../components/Button';
import type { PayoutMethod } from '@nodeaura/shared';

interface Props {
  onComplete: () => void;
  isEditing?: boolean;
}

const METHODS: {
  id: PayoutMethod;
  icon: string;
  title: string;
  subtitle: string;
  placeholder: string;
  hint: string;
}[] = [
  {
    id:          'usdc',
    icon:        '🔵',
    title:       'USDC (Crypto)',
    subtitle:    'EVM wallet — best for Web3 users',
    placeholder: '0x...',
    hint:        'Paste your EVM wallet address. USDC paid weekly on peaq.',
  },
  {
    id:          'paypal',
    icon:        '🅿️',
    title:       'PayPal',
    subtitle:    'Global — instant to PayPal balance',
    placeholder: 'yourname@email.com',
    hint:        'Enter the email linked to your PayPal account. Min $1.',
  },
  {
    id:          'upi',
    icon:        '🇮🇳',
    title:       'UPI (India)',
    subtitle:    'Instant bank transfer via UPI',
    placeholder: 'yourname@upi',
    hint:        'Enter your UPI ID (e.g. 9876543210@paytm). Instant, ₹ received.',
  },
  {
    id:          'giftcard',
    icon:        '🎁',
    title:       'Gift Card',
    subtitle:    'Amazon / Flipkart voucher by email',
    placeholder: 'yourname@email.com',
    hint:        'Enter your email. We send Amazon or Flipkart vouchers. No KYC needed.',
  },
];

export function PayoutSetupScreen({ onComplete, isEditing = false }: Props) {
  const [step, setStep]           = useState<'method' | 'destination'>('method');
  const [selected, setSelected]   = useState<PayoutMethod>('usdc');
  const [destination, setDest]    = useState('');
  const [saving, setSaving]       = useState(false);

  const method = METHODS.find(m => m.id === selected)!;

  const handleMethodSelect = (id: PayoutMethod) => {
    setSelected(id);
    // Pre-fill wallet address for USDC
    if (id === 'usdc') {
      AsyncStorage.getItem('walletAddress').then(addr => {
        if (addr) setDest(addr);
      });
    } else {
      setDest('');
    }
  };

  const handleNext = () => {
    if (step === 'method') { setStep('destination'); return; }
    handleSave();
  };

  const handleSave = async () => {
    if (!destination.trim()) {
      Alert.alert('Required', 'Please enter your payout destination.');
      return;
    }

    // Basic validation
    if (selected === 'usdc' && !destination.startsWith('0x')) {
      Alert.alert('Invalid', 'Enter a valid EVM address starting with 0x');
      return;
    }
    if ((selected === 'paypal' || selected === 'giftcard') && !destination.includes('@')) {
      Alert.alert('Invalid', 'Enter a valid email address');
      return;
    }
    if (selected === 'upi' && !destination.includes('@')) {
      Alert.alert('Invalid', 'Enter a valid UPI ID (e.g. name@paytm)');
      return;
    }

    setSaving(true);
    try {
      await AsyncStorage.setItem('payoutMethod', selected);
      await AsyncStorage.setItem('payoutDestination', destination.trim());

      // Update on server
      const nodeId = await AsyncStorage.getItem('nodeId');
      if (nodeId) {
        const API = process.env.API_URL ?? 'https://api.nodeaura.io';
        await fetch(`${API}/v1/node/payout`, {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({ nodeId, method: selected, destination: destination.trim() }),
        }).catch(() => {}); // fire and forget — local setting already saved
      }

      onComplete();
    } catch {
      Alert.alert('Error', 'Failed to save. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.root}>
        <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

        <LinearGradient
          colors={['#1a0c2e', colors.bg]}
          style={styles.header}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
        >
          <Text style={styles.title}>
            {isEditing ? 'Change Payout' : 'Choose Payout'}
          </Text>
          <Text style={styles.subtitle}>
            {step === 'method'
              ? 'How do you want to receive your earnings?'
              : `Enter your ${method.title} details`}
          </Text>

          {/* Step indicator */}
          <View style={styles.steps}>
            <View style={[styles.step, styles.stepActive]} />
            <View style={[styles.step, step === 'destination' && styles.stepActive]} />
          </View>
        </LinearGradient>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          {step === 'method' ? (
            <>
              {METHODS.map(m => (
                <TouchableOpacity
                  key={m.id}
                  style={[styles.methodCard, selected === m.id && styles.methodCardActive]}
                  onPress={() => handleMethodSelect(m.id)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.methodIcon}>{m.icon}</Text>
                  <View style={styles.methodText}>
                    <Text style={[styles.methodTitle, selected === m.id && styles.methodTitleActive]}>
                      {m.title}
                    </Text>
                    <Text style={styles.methodSub}>{m.subtitle}</Text>
                  </View>
                  <View style={[styles.radio, selected === m.id && styles.radioActive]}>
                    {selected === m.id && <View style={styles.radioDot} />}
                  </View>
                </TouchableOpacity>
              ))}

              {/* Earnings comparison */}
              <View style={styles.infoCard}>
                <Text style={styles.infoTitle}>💡 Same earnings, your choice</Text>
                <Text style={styles.infoText}>
                  All methods receive the same USDC amount converted at spot rate.
                  USDC is the fastest. UPI is instant in India. Gift cards need no KYC.
                </Text>
              </View>
            </>
          ) : (
            <>
              <View style={styles.methodHeader}>
                <Text style={styles.methodIcon}>{method.icon}</Text>
                <Text style={styles.methodTitle}>{method.title}</Text>
              </View>

              <View style={styles.inputCard}>
                <Text style={styles.inputLabel}>
                  {selected === 'usdc'     ? 'Wallet Address'
                 : selected === 'upi'      ? 'UPI ID'
                 : 'Email Address'}
                </Text>
                <TextInput
                  style={styles.input}
                  value={destination}
                  onChangeText={setDest}
                  placeholder={method.placeholder}
                  placeholderTextColor={colors.textDim}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType={
                    selected === 'usdc' ? 'default' : 'email-address'
                  }
                />
                <Text style={styles.hint}>{method.hint}</Text>
              </View>

              <TouchableOpacity style={styles.backBtn} onPress={() => setStep('method')}>
                <Text style={styles.backBtnText}>← Change method</Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <Button
            label={step === 'method' ? 'Continue' : (isEditing ? 'Save Changes' : 'Start Earning')}
            onPress={handleNext}
            size="lg"
            loading={saving}
            style={{ width: '100%' }}
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root:   { flex: 1, backgroundColor: colors.bg },
  header: { paddingTop: 60, paddingBottom: 24, paddingHorizontal: 20 },
  title:  { color: colors.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { color: colors.textDim, fontSize: 14, marginTop: 6 },
  steps:  { flexDirection: 'row', gap: 6, marginTop: 16 },
  step:   { width: 24, height: 4, borderRadius: 2, backgroundColor: colors.border },
  stepActive: { backgroundColor: colors.primary, width: 40 },

  scroll:   { flex: 1 },
  content:  { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 32 },

  methodCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: colors.surface, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.border,
    padding: 16, marginBottom: 10,
  },
  methodCardActive: { borderColor: colors.primary, backgroundColor: '#1e1b4b30' },
  methodIcon:  { fontSize: 28 },
  methodText:  { flex: 1 },
  methodTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  methodTitleActive: { color: colors.primaryLight },
  methodSub:   { color: colors.textDim, fontSize: 12, marginTop: 2 },
  radio:       { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  radioActive: { borderColor: colors.primary },
  radioDot:    { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },

  infoCard: { backgroundColor: '#1a0c2e', borderRadius: radius.md, borderWidth: 1, borderColor: colors.primary + '30', padding: 16, marginTop: 8 },
  infoTitle: { color: colors.primaryLight, fontSize: 13, fontWeight: '700', marginBottom: 6 },
  infoText:  { color: colors.textMuted, fontSize: 13, lineHeight: 20 },

  methodHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 },
  inputCard:    { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 20, marginBottom: 12 },
  inputLabel:   { color: colors.textMuted, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 },
  input: {
    backgroundColor: colors.bg, borderRadius: radius.md, borderWidth: 1,
    borderColor: colors.borderLight, padding: 14,
    color: colors.text, fontSize: 15, fontFamily: 'monospace',
  },
  hint: { color: colors.textDim, fontSize: 12, marginTop: 10, lineHeight: 18 },
  backBtn:     { alignSelf: 'flex-start', paddingVertical: 8 },
  backBtnText: { color: colors.textMuted, fontSize: 14 },

  footer: { paddingHorizontal: 16, paddingBottom: 40, paddingTop: 12, backgroundColor: colors.bg },
});
