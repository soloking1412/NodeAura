import React, { useEffect, useRef } from 'react';
import { Animated, View, StyleSheet } from 'react-native';
import { colors } from '../theme';

interface Props {
  active: boolean;
  size?: number;
}

export function PulseOrb({ active, size = 120 }: Props) {
  const pulse1 = useRef(new Animated.Value(1)).current;
  const pulse2 = useRef(new Animated.Value(1)).current;
  const opacity1 = useRef(new Animated.Value(0.6)).current;
  const opacity2 = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    if (!active) {
      pulse1.setValue(1);
      pulse2.setValue(1);
      opacity1.setValue(0);
      opacity2.setValue(0);
      return;
    }

    const anim1 = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(pulse1, { toValue: 1.5, duration: 1500, useNativeDriver: true }),
          Animated.timing(opacity1, { toValue: 0, duration: 1500, useNativeDriver: true }),
        ]),
        Animated.parallel([
          Animated.timing(pulse1, { toValue: 1, duration: 0, useNativeDriver: true }),
          Animated.timing(opacity1, { toValue: 0.6, duration: 0, useNativeDriver: true }),
        ]),
      ])
    );

    const anim2 = Animated.loop(
      Animated.sequence([
        Animated.delay(750),
        Animated.parallel([
          Animated.timing(pulse2, { toValue: 1.5, duration: 1500, useNativeDriver: true }),
          Animated.timing(opacity2, { toValue: 0, duration: 1500, useNativeDriver: true }),
        ]),
        Animated.parallel([
          Animated.timing(pulse2, { toValue: 1, duration: 0, useNativeDriver: true }),
          Animated.timing(opacity2, { toValue: 0.4, duration: 0, useNativeDriver: true }),
        ]),
      ])
    );

    anim1.start();
    anim2.start();
    return () => { anim1.stop(); anim2.stop(); };
  }, [active]);

  const color = active ? colors.success : colors.textDim;

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Animated.View
        style={[
          styles.ring,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: color,
            opacity: opacity1,
            transform: [{ scale: pulse1 }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.ring,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: color,
            opacity: opacity2,
            transform: [{ scale: pulse2 }],
          },
        ]}
      />
      <View style={[styles.orb, { backgroundColor: active ? colors.success : '#374151', width: size * 0.5, height: size * 0.5, borderRadius: size * 0.25 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    borderWidth: 1.5,
  },
  orb: {
    shadowColor: colors.success,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 16,
    elevation: 10,
  },
});
