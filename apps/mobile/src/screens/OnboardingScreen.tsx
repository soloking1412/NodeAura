import React, { useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Dimensions, FlatList,
  TouchableOpacity, Animated, StatusBar,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ethers } from 'ethers';
import { colors, spacing, radius } from '../theme';
import { Button } from '../components/Button';

const { width, height } = Dimensions.get('window');

const slides = [
  {
    key: '1',
    icon: '📡',
    title: 'Share Idle Bandwidth',
    subtitle: 'Your phone earns while you sleep. Route secure web traffic and get paid in $AURA tokens.',
    gradient: ['#1e1b4b', '#09090b'],
  },
  {
    key: '2',
    icon: '🔐',
    title: 'Verified & Secure',
    subtitle: 'Every node has a peaq blockchain identity. Your IP is verified residential — no VPNs, no fraud.',
    gradient: ['#0c1a0c', '#09090b'],
  },
  {
    key: '3',
    icon: '💰',
    title: 'Earn $AURA Weekly',
    subtitle: 'Rewards are distributed every Sunday. The more bandwidth, the more you earn. Withdraw anytime above 10 AURA.',
    gradient: ['#1a0c2e', '#09090b'],
  },
  {
    key: '4',
    icon: '⚡',
    title: 'WiFi Only by Default',
    subtitle: 'We never touch your mobile data. Only runs when you\'re on WiFi and charging.',
    gradient: ['#0c1a1a', '#09090b'],
  },
];

interface Props {
  onComplete: () => void;
}

export function OnboardingScreen({ onComplete }: Props) {
  const [current, setCurrent] = useState(0);
  const [creating, setCreating] = useState(false);
  const flatListRef = useRef<FlatList>(null);
  const scrollX = useRef(new Animated.Value(0)).current;

  const handleNext = () => {
    if (current < slides.length - 1) {
      flatListRef.current?.scrollToIndex({ index: current + 1 });
      setCurrent(current + 1);
    } else {
      handleGetStarted();
    }
  };

  const handleGetStarted = async () => {
    setCreating(true);
    try {
      let walletAddress = await AsyncStorage.getItem('walletAddress');
      if (!walletAddress) {
        const wallet = ethers.Wallet.createRandom();
        walletAddress = wallet.address;
        await AsyncStorage.setItem('walletAddress', wallet.address);
        await AsyncStorage.setItem('privateKey', wallet.privateKey);
        const nodeId = `nodeaura-${wallet.address.slice(2, 10).toLowerCase()}`;
        await AsyncStorage.setItem('nodeId', nodeId);
      }
      await AsyncStorage.setItem('onboardingDone', 'true');
      onComplete();
    } catch {
      setCreating(false);
    }
  };

  const renderSlide = ({ item }: { item: typeof slides[0] }) => (
    <LinearGradient
      colors={item.gradient as any}
      style={styles.slide}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
    >
      <View style={styles.iconContainer}>
        <Text style={styles.icon}>{item.icon}</Text>
      </View>
      <Text style={styles.title}>{item.title}</Text>
      <Text style={styles.subtitle}>{item.subtitle}</Text>
    </LinearGradient>
  );

  const isLast = current === slides.length - 1;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      <Animated.FlatList
        ref={flatListRef}
        data={slides}
        renderItem={renderSlide}
        keyExtractor={i => i.key}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEnabled={false}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { x: scrollX } } }],
          { useNativeDriver: false }
        )}
        style={styles.list}
      />

      <View style={styles.footer}>
        {/* Dots */}
        <View style={styles.dots}>
          {slides.map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                i === current && styles.dotActive,
              ]}
            />
          ))}
        </View>

        {/* CTA */}
        <Button
          label={isLast ? 'Create My Wallet & Start' : 'Continue'}
          onPress={handleNext}
          size="lg"
          loading={creating}
          style={styles.btn}
        />

        {current < slides.length - 1 && (
          <TouchableOpacity onPress={handleGetStarted} style={styles.skip}>
            <Text style={styles.skipText}>Skip</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  list: { flex: 1 },
  slide: {
    width,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    paddingTop: 80,
  },
  iconContainer: {
    width: 120,
    height: 120,
    backgroundColor: colors.surface,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 48,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  icon: { fontSize: 52 },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 20,
    letterSpacing: -0.5,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 26,
  },
  footer: {
    paddingHorizontal: 24,
    paddingBottom: 48,
    paddingTop: 24,
    backgroundColor: colors.bg,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 32,
    gap: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.border,
  },
  dotActive: {
    width: 24,
    backgroundColor: colors.primary,
  },
  btn: { width: '100%' },
  skip: { alignItems: 'center', marginTop: 16 },
  skipText: { color: colors.textDim, fontSize: 14 },
});
