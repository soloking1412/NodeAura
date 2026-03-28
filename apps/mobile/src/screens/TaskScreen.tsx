import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, StatusBar, TouchableOpacity,
  Image, Alert, Animated,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors, radius } from '../theme';
import { Button } from '../components/Button';
import { StatCard } from '../components/StatCard';

interface Task {
  taskId: string;
  type: string;
  payload: {
    imageUrl?: string;
    text?: string;
    question: string;
    options: string[];
  };
  payoutUsdc: number; // 6-decimal
}

const API_URL = process.env.API_URL ?? 'https://api.nodeaura.io';

export function TaskScreen() {
  const [task,         setTask]     = useState<Task | null>(null);
  const [loading,      setLoading]  = useState(false);
  const [submitting,   setSubmit]   = useState(false);
  const [tasksToday,   setCount]    = useState(0);
  const [earnedToday,  setEarned]   = useState(0); // 6-decimal USDC
  const [selected,     setSelected] = useState<string | null>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    loadStats();
    fetchNextTask();
  }, []);

  const loadStats = async () => {
    const c = await AsyncStorage.getItem('tasksToday');
    const e = await AsyncStorage.getItem('taskEarnedToday');
    setCount(parseInt(c ?? '0'));
    setEarned(parseInt(e ?? '0'));
  };

  const fetchNextTask = async () => {
    setLoading(true);
    setSelected(null);
    try {
      const nodeId = await AsyncStorage.getItem('nodeId');
      const res    = await fetch(`${API_URL}/v1/node/tasks/next?nodeId=${nodeId}`);
      if (!res.ok) { setTask(null); return; }
      const data = await res.json();
      setTask(data.task ?? null);

      if (data.task) {
        fadeAnim.setValue(0);
        Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }).start();
      }
    } catch {
      setTask(null);
    } finally {
      setLoading(false);
    }
  };

  const submitAnswer = async (answer: string) => {
    if (!task || submitting) return;
    setSelected(answer);
    setSubmit(true);
    try {
      const nodeId = await AsyncStorage.getItem('nodeId');
      await fetch(`${API_URL}/v1/node/tasks/respond`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ nodeId, taskId: task.taskId, answer }),
      });

      const newCount   = tasksToday + 1;
      const newEarned  = earnedToday + task.payoutUsdc;
      setCount(newCount);
      setEarned(newEarned);
      await AsyncStorage.setItem('tasksToday', newCount.toString());
      await AsyncStorage.setItem('taskEarnedToday', newEarned.toString());

      // Brief pause then next task
      setTimeout(fetchNextTask, 800);
    } catch {
      Alert.alert('Error', 'Failed to submit. Try again.');
      setSelected(null);
    } finally {
      setSubmit(false);
    }
  };

  const formatUsdc = (u: number) => `$${(u / 1_000_000).toFixed(3)}`;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      <LinearGradient
        colors={['#0c1a0c', colors.bg]}
        style={styles.header}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
      >
        <Text style={styles.title}>AI Tasks</Text>
        <Text style={styles.subtitle}>Label data for AI companies. Earn per task.</Text>
      </LinearGradient>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Today stats */}
        <View style={styles.row}>
          <StatCard label="Tasks Today" value={tasksToday.toString()} sub="completed" style={styles.flex1} />
          <View style={{ width: 12 }} />
          <StatCard label="Earned Today" value={formatUsdc(earnedToday)} sub="from labeling" accent style={styles.flex1} />
        </View>

        {/* Task card */}
        {loading ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyIcon}>⏳</Text>
            <Text style={styles.emptyText}>Loading next task...</Text>
          </View>
        ) : task ? (
          <Animated.View style={[styles.taskCard, { opacity: fadeAnim }]}>
            {/* Task type badge */}
            <View style={styles.taskBadge}>
              <Text style={styles.taskBadgeText}>
                {task.type === 'image_label'   ? '🖼 Image Label'
               : task.type === 'text_classify' ? '📝 Text Classify'
               : task.type === 'sentiment'     ? '💬 Sentiment'
               : '🔍 OCR Verify'}
              </Text>
              <Text style={styles.taskPayout}>{formatUsdc(task.payoutUsdc)}</Text>
            </View>

            {/* Image (if present) */}
            {task.payload.imageUrl && (
              <Image
                source={{ uri: task.payload.imageUrl }}
                style={styles.taskImage}
                resizeMode="contain"
              />
            )}

            {/* Text snippet (if present) */}
            {task.payload.text && (
              <View style={styles.textBox}>
                <Text style={styles.textContent}>{task.payload.text}</Text>
              </View>
            )}

            {/* Question */}
            <Text style={styles.question}>{task.payload.question}</Text>

            {/* Options */}
            <View style={styles.options}>
              {task.payload.options.map(option => (
                <TouchableOpacity
                  key={option}
                  style={[
                    styles.optionBtn,
                    selected === option && styles.optionBtnSelected,
                  ]}
                  onPress={() => submitAnswer(option)}
                  disabled={!!selected}
                  activeOpacity={0.7}
                >
                  {selected === option && (
                    <LinearGradient
                      colors={[colors.primary, colors.secondary]}
                      style={StyleSheet.absoluteFill}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                    />
                  )}
                  <Text style={[styles.optionText, selected === option && styles.optionTextSelected]}>
                    {option}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </Animated.View>
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyIcon}>✅</Text>
            <Text style={styles.emptyTitle}>All caught up!</Text>
            <Text style={styles.emptyText}>
              No tasks available right now. New tasks arrive as B2B customers upload batches.
              Check back in a few minutes.
            </Text>
            <Button label="Refresh" onPress={fetchNextTask} variant="secondary" size="sm" style={{ marginTop: 16 }} />
          </View>
        )}

        {/* How it works */}
        <View style={styles.howCard}>
          <Text style={styles.howTitle}>How AI Tasks Work</Text>
          {[
            { icon: '🖼', text: 'B2B AI companies upload images or text to classify' },
            { icon: '👆', text: 'You pick the correct label from multiple choices' },
            { icon: '🤝', text: '3 nodes label each item — majority answer wins' },
            { icon: '💵', text: 'You earn per task regardless of consensus outcome' },
          ].map((s, i) => (
            <View key={i} style={styles.howStep}>
              <Text style={styles.howIcon}>{s.icon}</Text>
              <Text style={styles.howText}>{s.text}</Text>
            </View>
          ))}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: colors.bg },
  header:  { paddingTop: 60, paddingBottom: 20, paddingHorizontal: 20 },
  title:   { color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  subtitle:{ color: colors.textDim, fontSize: 13, marginTop: 4 },
  scroll:  { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 12 },
  row:     { flexDirection: 'row', marginBottom: 12 },
  flex1:   { flex: 1 },

  taskCard: {
    backgroundColor: colors.surface, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.border, padding: 20, marginBottom: 12,
  },
  taskBadge:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  taskBadgeText:  { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  taskPayout:     { color: colors.success, fontSize: 13, fontWeight: '700' },

  taskImage: { width: '100%', height: 200, borderRadius: radius.md, marginBottom: 16, backgroundColor: colors.bg },
  textBox:   { backgroundColor: colors.bg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: 14, marginBottom: 16 },
  textContent:{ color: colors.textMuted, fontSize: 14, lineHeight: 22 },

  question: { color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 16, lineHeight: 26 },

  options:   { gap: 10 },
  optionBtn: {
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderLight,
    padding: 14, overflow: 'hidden', backgroundColor: colors.bg,
  },
  optionBtnSelected: { borderColor: 'transparent' },
  optionText:        { color: colors.textMuted, fontSize: 15, fontWeight: '500', textAlign: 'center' },
  optionTextSelected:{ color: '#fff', fontWeight: '700' },

  emptyCard:  { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 32, alignItems: 'center', marginBottom: 12 },
  emptyIcon:  { fontSize: 48, marginBottom: 12 },
  emptyTitle: { color: colors.text, fontSize: 18, fontWeight: '700', marginBottom: 8 },
  emptyText:  { color: colors.textMuted, fontSize: 14, textAlign: 'center', lineHeight: 22 },

  howCard:    { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 20 },
  howTitle:   { color: colors.text, fontSize: 14, fontWeight: '700', marginBottom: 16 },
  howStep:    { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 12 },
  howIcon:    { fontSize: 20, width: 28 },
  howText:    { color: colors.textMuted, fontSize: 13, flex: 1, lineHeight: 20 },
});
