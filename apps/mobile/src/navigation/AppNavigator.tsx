import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { HomeScreen } from '../screens/HomeScreen';
import { EarningsScreen } from '../screens/EarningsScreen';
import { ReferralScreen } from '../screens/ReferralScreen';
import { TaskScreen } from '../screens/TaskScreen';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { PayoutSetupScreen } from '../screens/PayoutSetupScreen';
import { colors, radius } from '../theme';

type Tab = 'home' | 'earnings' | 'tasks' | 'referral';

const TAB_ICONS:  Record<Tab, string> = { home: '⚡', earnings: '💰', tasks: '🤖', referral: '🔗' };
const TAB_LABELS: Record<Tab, string> = { home: 'Node', earnings: 'Earnings', tasks: 'Tasks', referral: 'Refer' };

type Step = 'loading' | 'onboarding' | 'payout_setup' | 'app';

export function AppNavigator() {
  const [step,      setStep]      = useState<Step>('loading');
  const [activeTab, setActiveTab] = useState<Tab>('home');

  useEffect(() => {
    AsyncStorage.multiGet(['onboardingDone', 'payoutMethod']).then(([[, onboarded], [, payout]]) => {
      if (!onboarded) { setStep('onboarding'); return; }
      if (!payout)    { setStep('payout_setup'); return; }
      setStep('app');
    });
  }, []);

  if (step === 'loading') return null;

  if (step === 'onboarding') {
    return (
      <OnboardingScreen
        onComplete={() => setStep('payout_setup')}
      />
    );
  }

  if (step === 'payout_setup') {
    return (
      <PayoutSetupScreen
        onComplete={() => setStep('app')}
      />
    );
  }

  const renderScreen = () => {
    switch (activeTab) {
      case 'home':     return <HomeScreen />;
      case 'earnings': return <EarningsScreen />;
      case 'tasks':    return <TaskScreen />;
      case 'referral': return <ReferralScreen />;
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.screen}>{renderScreen()}</View>

      <View style={styles.tabBar}>
        {(Object.keys(TAB_ICONS) as Tab[]).map(tab => (
          <TouchableOpacity
            key={tab}
            style={styles.tabItem}
            onPress={() => setActiveTab(tab)}
            activeOpacity={0.7}
          >
            <Text style={[styles.tabIcon, activeTab === tab && styles.tabIconActive]}>
              {TAB_ICONS[tab]}
            </Text>
            <Text style={[styles.tabLabel, activeTab === tab && styles.tabLabelActive]}>
              {TAB_LABELS[tab]}
            </Text>
            {activeTab === tab && <View style={styles.tabDot} />}
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: colors.bg },
  screen:  { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1, borderTopColor: colors.border,
    paddingBottom: 24, paddingTop: 10, paddingHorizontal: 8,
  },
  tabItem:        { flex: 1, alignItems: 'center', paddingVertical: 4 },
  tabIcon:        { fontSize: 20, opacity: 0.4 },
  tabIconActive:  { opacity: 1 },
  tabLabel:       { color: colors.textDim, fontSize: 10, fontWeight: '600', marginTop: 4, letterSpacing: 0.3 },
  tabLabelActive: { color: colors.primary },
  tabDot:         { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.primary, marginTop: 3 },
});
