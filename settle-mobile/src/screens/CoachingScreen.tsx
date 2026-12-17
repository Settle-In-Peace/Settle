import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  Budget,
  createBudget,
  createGoal,
  deleteBudget,
  deleteGoal,
  Goal,
  listBudgets,
  listGoals,
} from '../services/questions';
import { colors } from '../theme/colors';

// All coaching amounts are DOLLARS — decimal columns arrive as numeric
// strings, so coerce before formatting. No cents/magnitude guessing.
const money = (v?: number | string | null) => {
  const n = v == null ? NaN : Number(v);
  if (!Number.isFinite(n)) return '';
  return `$${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
};

export default function CoachingScreen({ navigation }: any) {
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [gated, setGated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [bName, setBName] = useState('');
  const [bIncome, setBIncome] = useState('');
  const [bAmt, setBAmt] = useState('');
  const [gTitle, setGTitle] = useState('');
  const [gAmt, GAmt] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [b, g] = await Promise.all([listBudgets(), listGoals()]);
      setBudgets(b);
      setGoals(g);
    } catch (e: any) {
      const status = e?.response?.status;
      if (status === 402 || status === 403) setGated(true);
      /* keep stale */
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Deferred to a microtask so load()'s setState calls don't run
  // synchronously inside the effect body (react-hooks/set-state-in-effect).
  useEffect(() => {
    queueMicrotask(() => { void load(); });
  }, [load]);

  const addBudget = async () => {
    const amt = parseFloat(bAmt.replace(/[^0-9.]/g, ''));
    const income = parseFloat(bIncome.replace(/[^0-9.]/g, ''));
    if (busy || !bName.trim() || !amt || !Number.isFinite(income) || income < 0) return;
    setBusy(true);
    try {
      // API/web model: monthlyIncome plus itemized expenses. Mobile starts
      // with one expense line but must not corrupt that model by storing the
      // expense amount as income.
      await createBudget({
        monthlyIncome: income,
        expenses: [{ name: bName.trim(), amount: amt, category: 'other' }],
      });
      setBName('');
      setBIncome('');
      setBAmt('');
      load();
    } catch (e: any) {
      Alert.alert('Could not add budget', e?.response?.data?.message || 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  const addGoal = async () => {
    const amt = parseFloat(gAmt.replace(/[^0-9.]/g, ''));
    if (busy || !gTitle.trim() || !amt) return;
    setBusy(true);
    try {
      await createGoal({ title: gTitle.trim(), targetAmount: amt });
      setGTitle('');
      GAmt('');
      load();
    } catch (e: any) {
      Alert.alert('Could not add goal', e?.response?.data?.message || 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  const remove = (kind: 'budget' | 'goal', id: string) =>
    Alert.alert('Remove?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            if (kind === 'budget') await deleteBudget(id);
            else await deleteGoal(id);
            load();
          } catch {
            Alert.alert('Could not remove');
          }
        },
      },
    ]);

  if (loading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator style={{ marginTop: 60 }} color={colors.primary} />
      </View>
    );
  }

  if (gated) {
    return (
      <View style={[styles.container, styles.gatedWrap]}>
        <Text style={styles.gatedTitle}>Coaching is a subscriber feature</Text>
        <Text style={styles.gatedBody}>
          Budgets and payoff goals are included with an SI Coach plan.
        </Text>
        <Pressable
          style={styles.gatedBtn}
          onPress={() => navigation.navigate('Tabs', { screen: 'Coach' })}
        >
          <Text style={styles.gatedBtnText}>See SI Coach plans</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingBottom: 48 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load();
          }}
          tintColor={colors.primary}
        />
      }
    >
      <Text style={styles.section}>BUDGETS</Text>
      {budgets.length === 0 && <Text style={styles.empty}>No budgets yet — set one below.</Text>}
      {budgets.map((b) => {
        const line = b.expenses?.[0];
        const itemCount = b.expenses?.length ?? 0;
        const expenses = (b.expenses || []).reduce((total, item) => total + (Number(item.amount) || 0), 0);
        const income = Number(b.monthlyIncome) || 0;
        const remaining = income - expenses;
        return (
          <View key={b.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{line?.name ?? 'Monthly budget'}</Text>
              <Text style={styles.rowSub}>
                {money(income)} income · {money(expenses)} expenses{itemCount > 1 ? ` · ${itemCount} items` : ''}
              </Text>
            </View>
            <Text style={styles.rowAmt}>{money(remaining)} left</Text>
            <Pressable onPress={() => remove('budget', b.id)} hitSlop={10}>
              <Text style={styles.remove}>×</Text>
            </Pressable>
          </View>
        );
      })}
      <View style={styles.addCard}>
        <TextInput value={bName} onChangeText={setBName} placeholder="First expense — e.g. Groceries" placeholderTextColor={colors.textMuted} style={styles.input} />
        <TextInput
          value={bIncome}
          onChangeText={setBIncome}
          placeholder="Monthly income ($)"
          placeholderTextColor={colors.textMuted}
          keyboardType="numeric"
          style={styles.input}
        />
        <View style={styles.inline}>
          <TextInput
            value={bAmt}
            onChangeText={setBAmt}
            placeholder="Expense amount ($)"
            placeholderTextColor={colors.textMuted}
            keyboardType="numeric"
            style={[styles.input, { flex: 1 }]}
          />
          <Pressable onPress={addBudget} disabled={busy || !bName.trim() || !bIncome.trim() || !bAmt.trim()} style={[styles.smallBtn, (!bName.trim() || !bIncome.trim() || !bAmt.trim()) && { opacity: 0.5 }]}>
            <Text style={styles.smallBtnText}>Add</Text>
          </Pressable>
        </View>
      </View>

      <Text style={styles.section}>GOALS</Text>
      {goals.length === 0 && <Text style={styles.empty}>No goals yet — set a payoff or savings target.</Text>}
      {goals.map((g) => {
        const target = Number(g.targetAmount) || 0;
        const current = Number(g.currentAmount) || 0;
        const pct = target ? Math.min(100, Math.round((current / target) * 100)) : 0;
        return (
          <View key={g.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{g.title ?? g.name ?? 'Goal'}</Text>
              <Text style={styles.rowSub}>
                {money(current)} of {money(target)} · {pct}%
              </Text>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${pct}%` }]} />
              </View>
            </View>
            <Pressable onPress={() => remove('goal', g.id)} hitSlop={10}>
              <Text style={styles.remove}>×</Text>
            </Pressable>
          </View>
        );
      })}
      <View style={styles.addCard}>
        <TextInput value={gTitle} onChangeText={setGTitle} placeholder="Goal — e.g. Pay off Visa" placeholderTextColor={colors.textMuted} style={styles.input} />
        <View style={styles.inline}>
          <TextInput
            value={gAmt}
            onChangeText={GAmt}
            placeholder="Target amount ($)"
            placeholderTextColor={colors.textMuted}
            keyboardType="numeric"
            style={[styles.input, { flex: 1 }]}
          />
          <Pressable onPress={addGoal} disabled={busy || !gTitle.trim() || !gAmt.trim()} style={[styles.smallBtn, (!gTitle.trim() || !gAmt.trim()) && { opacity: 0.5 }]}>
            <Text style={styles.smallBtnText}>Add</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, padding: 16 },
  section: { fontSize: 11, fontWeight: '800', color: colors.textMuted, letterSpacing: 1, marginTop: 10, marginBottom: 10 },
  row: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    backgroundColor: colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  rowSub: { fontSize: 12, color: colors.textMuted, marginTop: 3 },
  rowAmt: { fontSize: 16, fontWeight: '800', color: colors.primary },
  remove: { fontSize: 22, color: colors.textMuted, paddingHorizontal: 4 },
  addCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    backgroundColor: colors.card,
    marginBottom: 14,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.slateLight,
    marginBottom: 8,
  },
  inline: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  smallBtn: { backgroundColor: colors.primary, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 11 },
  smallBtnText: { color: '#fff', fontWeight: '800' },
  track: { height: 5, borderRadius: 99, backgroundColor: colors.slateLight, marginTop: 8, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.primary, borderRadius: 99 },
  empty: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    borderRadius: 12,
    padding: 20,
    fontSize: 13,
    textAlign: 'center',
    color: colors.textMuted,
    marginBottom: 12,
  },
  gatedWrap: { padding: 24, paddingTop: 80, alignItems: 'center' },
  gatedTitle: { fontSize: 18, fontWeight: '800', color: colors.text, textAlign: 'center', marginBottom: 10 },
  gatedBody: { fontSize: 14, color: colors.textMuted, textAlign: 'center', lineHeight: 20, marginBottom: 22 },
  gatedBtn: { backgroundColor: colors.primary, borderRadius: 12, paddingHorizontal: 22, paddingVertical: 13 },
  gatedBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
