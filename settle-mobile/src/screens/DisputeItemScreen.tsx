import { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, Pressable } from 'react-native';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { colors } from '../theme/colors';
import {
  DisputeItem,
  DisputeItemStatus,
  STATUS_LABELS,
  STRATEGY_LABELS,
  TERMINAL_STATUSES,
  fetchDisputeItems,
  recordOutcome,
  updateDisputeItem,
  type DisputeStrategy,
} from '../services/disputes';

const currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const OUTCOMES: { key: DisputeItemStatus; label: string }[] = [
  { key: 'mailed', label: 'Letter mailed' },
  { key: 'investigating', label: 'Bureau investigating' },
  { key: 'resolved_deleted', label: 'Deleted ✓' },
  { key: 'resolved_updated', label: 'Updated' },
  { key: 'resolved_verified', label: 'Verified as accurate' },
  { key: 'no_response', label: 'No response (35d)' },
];

const STRATEGIES: { key: DisputeStrategy; label: string }[] = [
  { key: 'factual_dispute', label: 'Factual dispute' },
  { key: 'goodwill', label: 'Goodwill' },
  { key: 'pay_for_delete', label: 'Pay-for-delete' },
];

export default function DisputeItemScreen() {
  const route = useRoute<any>();
  const { itemId } = route.params;
  const [item, setItem] = useState<DisputeItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const items = await fetchDisputeItems();
      setItem(items.find((i) => i.id === itemId) || null);
    } catch {
      setItem(null);
    } finally {
      setLoading(false);
    }
  }, [itemId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load]),
  );

  async function setOutcome(outcome: DisputeItemStatus) {
    setSaving(true);
    try {
      await recordOutcome(itemId, outcome, notes.trim() || undefined);
      setNotice(`Marked ${STATUS_LABELS[outcome]}.`);
      setNotes('');
      await load();
    } catch (e: any) {
      setNotice(e?.response?.data?.message || 'Could not record outcome.');
    } finally {
      setSaving(false);
    }
  }

  async function setStrategy(strategy: DisputeStrategy) {
    setSaving(true);
    try {
      await updateDisputeItem(itemId, { strategy });
      setNotice(`Strategy → ${STRATEGY_LABELS[strategy]}.`);
      await load();
    } catch (e: any) {
      setNotice(e?.response?.data?.message || 'Could not update strategy.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!item) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>Item not found.</Text>
      </View>
    );
  }

  const terminal = TERMINAL_STATUSES.includes(item.status);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{item.furnisherName}</Text>
      <Text style={styles.subtitle}>
        {item.accountLast4 ? `Account ··${item.accountLast4} · ` : ''}
        {STATUS_LABELS[item.status]}
      </Text>

      <Card>
        <Text style={styles.row}>
          Type: <Text style={styles.rowVal}>{item.itemType.replace(/_/g, ' ')}</Text>
        </Text>
        {item.balance != null ? (
          <Text style={styles.row}>
            Balance: <Text style={styles.rowVal}>{currency.format(item.balance)}</Text>
          </Text>
        ) : null}
        {item.bureaus?.length ? (
          <Text style={styles.row}>
            Reporting on: <Text style={styles.rowVal}>{item.bureaus.join(', ')}</Text>
          </Text>
        ) : null}
        {item.dateOpened ? (
          <Text style={styles.row}>
            Opened: <Text style={styles.rowVal}>{item.dateOpened}</Text>
          </Text>
        ) : null}
        {item.lastPaymentDate ? (
          <Text style={styles.row}>
            Last payment: <Text style={styles.rowVal}>{item.lastPaymentDate}</Text>
          </Text>
        ) : null}
        {item.reasonCodes?.length ? (
          <Text style={styles.row}>
            Reasons: <Text style={styles.rowVal}>{item.reasonCodes.join(', ')}</Text>
          </Text>
        ) : null}
      </Card>

      {item.siExplanation ? (
        <Card>
          <Text style={styles.sectionTitle}>Why this approach</Text>
          <Text style={styles.explain}>{item.siExplanation}</Text>
        </Card>
      ) : null}

      {!terminal ? (
        <Card>
          <Text style={styles.sectionTitle}>Strategy</Text>
          <View style={styles.chipRow}>
            {STRATEGIES.map((s) => (
              <Pressable
                key={s.key}
                onPress={() => setStrategy(s.key)}
                disabled={saving}
                style={[styles.chip, item.strategy === s.key && styles.chipActive]}
              >
                <Text style={[styles.chipText, item.strategy === s.key && styles.chipTextActive]}>
                  {s.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </Card>
      ) : null}

      <Card>
        <Text style={styles.sectionTitle}>Record an outcome</Text>
        <Input
          placeholder="Outcome note (optional)"
          value={notes}
          onChangeText={setNotes}
        />
        <View style={styles.chipRow}>
          {OUTCOMES.filter((o) => o.key !== item.status).map((o) => (
            <Pressable
              key={o.key}
              onPress={() => setOutcome(o.key)}
              disabled={saving}
              style={styles.chip}
            >
              <Text style={styles.chipText}>{o.label}</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      {item.notes ? (
        <Card>
          <Text style={styles.sectionTitle}>Notes</Text>
          <Text style={styles.explain}>{item.notes}</Text>
        </Card>
      ) : null}

      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingBottom: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  title: { fontSize: 24, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: 14, color: colors.textMuted, marginTop: 4, marginBottom: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 10 },
  row: { fontSize: 14, color: colors.textMuted, marginBottom: 6 },
  rowVal: { color: colors.text, fontWeight: '600' },
  explain: { fontSize: 14, color: colors.slate, lineHeight: 20 },
  error: { color: colors.danger, fontSize: 16 },
  notice: { color: colors.secondary, fontSize: 13, marginTop: 8, textAlign: 'center' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: colors.slateLight,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, color: colors.slate },
  chipTextActive: { color: colors.white, fontWeight: '700' },
});
