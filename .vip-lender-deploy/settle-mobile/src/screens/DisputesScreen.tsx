import { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { colors } from '../theme/colors';
import {
  DisputeItem,
  DisputeRound,
  DisputeSummary,
  STATUS_LABELS,
  STRATEGY_LABELS,
  analyzeDisputes,
  createDisputeItem,
  deleteDisputeItem,
  fetchDisputeItems,
  fetchDisputeSummary,
  fetchRounds,
  createRound,
} from '../services/disputes';
import { listImports } from '../services/reportImport';
import { fetchMonitoringStatus } from '../services/monitoring';

const currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const STATUS_COLORS: Record<string, string> = {
  identified: colors.warning,
  letter_ready: colors.primary,
  mailed: colors.primary,
  investigating: colors.primary,
  resolved_deleted: colors.success,
  resolved_verified: colors.slate,
  resolved_updated: colors.secondary,
  no_response: colors.warning,
};

const ASSERTIONS = [
  { key: 'never_mine', label: 'Not mine' },
  { key: 'not_authorized', label: 'Not authorized' },
  { key: 'incorrect_balance', label: 'Wrong balance' },
  { key: 'incorrect_dates', label: 'Wrong dates' },
  { key: 'not_late', label: 'Never late' },
] as const;

export default function DisputesScreen() {
  const nav = useNavigation<any>();
  const [loading, setLoading] = useState(true);
  const [gated, setGated] = useState(false);
  const [items, setItems] = useState<DisputeItem[]>([]);
  const [rounds, setRounds] = useState<DisputeRound[]>([]);
  const [summary, setSummary] = useState<DisputeSummary | null>(null);
  const [importId, setImportId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeMsg, setAnalyzeMsg] = useState('');

  // add-item form
  const [showAdd, setShowAdd] = useState(false);
  const [furnisher, setFurnisher] = useState('');
  const [last4, setLast4] = useState('');
  const [balance, setBalance] = useState('');
  const [assertion, setAssertion] = useState<string>('');
  const [itemNotes, setItemNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const [itemRows, roundRows, summaryRow, importRows, monitor] = await Promise.all([
        fetchDisputeItems(),
        fetchRounds().catch(() => []),
        fetchDisputeSummary().catch(() => null),
        listImports().catch(() => []),
        fetchMonitoringStatus().catch(() => null),
      ]);

      const completedImport = importRows.some(
        (r) => r.status === 'confirmed' || Boolean(r.confirmedAt),
      );
      const monitoringActive = Boolean(
        monitor?.enrolled && ['active', 'pending'].includes(monitor.enrollment?.status ?? ''),
      );
      const hasItems = itemRows.length > 0;

      // Commitment wall (same rule as settle-web /dashboard/disputes): a user
      // who has neither imported a report nor enrolled in monitoring — and has
      // no board yet — sees the two setup paths instead of an empty board.
      setGated(!completedImport && !monitoringActive && !hasItems);
      setItems(itemRows);
      setRounds(roundRows);
      setSummary(summaryRow);
      setImportId(importRows.find((r) => r.status === 'confirmed' || r.confirmedAt)?.id ?? null);
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Could not load your dispute board.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load]),
  );

  async function handleAnalyze() {
    setAnalyzing(true);
    setAnalyzeMsg('');
    try {
      const res = await analyzeDisputes(importId ? { importId } : {});
      setAnalyzeMsg(
        res.count > 0
          ? `${res.count} item${res.count === 1 ? '' : 's'} analyzed and added to your board.`
          : 'No new disputable items found.',
      );
      await load();
    } catch (e: any) {
      setAnalyzeMsg(e?.response?.data?.message || 'Analysis failed — try again.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleAddItem() {
    if (!furnisher.trim()) return;
    setSaving(true);
    try {
      await createDisputeItem({
        furnisherName: furnisher.trim(),
        accountLast4: last4.replace(/\D/g, '').slice(-4) || undefined,
        balance: balance ? Number(balance.replace(/[^0-9.]/g, '')) : undefined,
        notes: itemNotes.trim() || undefined,
        userAssertion: (assertion || undefined) as any,
      });
      setShowAdd(false);
      setFurnisher('');
      setLast4('');
      setBalance('');
      setAssertion('');
      setItemNotes('');
      await load();
    } catch (e: any) {
      setAnalyzeMsg(e?.response?.data?.message || 'Could not add item.');
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(item: DisputeItem) {
    Alert.alert('Remove item', `Remove ${item.furnisherName} from your board?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteDisputeItem(item.id);
            load();
          } catch (e: any) {
            Alert.alert('Could not remove item', e?.response?.data?.message || 'Try again.');
          }
        },
      },
    ]);
  }

  async function handleNewRound() {
    try {
      const round = await createRound();
      nav.navigate('DisputeRound', { roundId: round.id });
    } catch (e: any) {
      setAnalyzeMsg(e?.response?.data?.message || 'Could not start a round.');
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (gated) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Dispute Center</Text>
        <Card>
          <Text style={styles.wallTitle}>One step before your attack board</Text>
          <Text style={styles.wallBody}>
            Disputes work from real report data. Import a credit report — or enroll in credit
            monitoring — and the analyzer builds your dispute board from what’s actually reporting.
          </Text>
          <Button
            title="Import a credit report"
            onPress={() => nav.navigate('ReportImport')}
          />
          <View style={{ height: 10 }} />
          <Button
            title="Enroll in credit monitoring"
            onPress={() => nav.navigate('CreditMonitoring')}
            variant="secondary"
          />
          <View style={{ height: 10 }} />
          <Button
            title="Enter an item manually"
            onPress={() => setGated(false)}
            variant="outline"
          />
        </Card>
        <Text style={styles.wallFoot}>
          Free reports: annualcreditreport.com. Your report file never leaves your phone — only
          extracted text is analyzed.
        </Text>
      </ScrollView>
    );
  }

  const nextDeadline = summary?.upcomingDeadlines?.[0];
  const draftRound = rounds.find((r) => r.status === 'draft');

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Dispute Center</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.statsRow}>
        <Card style={styles.statCard}>
          <Text style={styles.statLabel}>Items</Text>
          <Text style={styles.statValue}>{summary?.totalItems ?? items.length}</Text>
        </Card>
        <Card style={styles.statCard}>
          <Text style={styles.statLabel}>Deleted</Text>
          <Text style={[styles.statValue, { color: colors.success }]}>
            {summary?.itemsDeleted ?? 0}
          </Text>
        </Card>
        <Card style={styles.statCard}>
          <Text style={styles.statLabel}>Active rounds</Text>
          <Text style={styles.statValue}>{summary?.activeRounds?.length ?? 0}</Text>
        </Card>
      </View>

      {nextDeadline ? (
        <Card style={styles.deadlineCard}>
          <Text style={styles.deadlineText}>
            Round {nextDeadline.roundNumber} bureau response due{' '}
            {new Date(nextDeadline.responseDeadline).toLocaleDateString()}
          </Text>
        </Card>
      ) : null}

      <Card>
        <Text style={styles.sectionTitle}>Actions</Text>
        <Button
          title={analyzing ? 'Analyzing…' : 'Analyze my report'}
          onPress={handleAnalyze}
          disabled={analyzing}
        />
        <View style={{ height: 8 }} />
        <Button
          title={draftRound ? `Continue round ${draftRound.roundNumber}` : 'Start a dispute round'}
          onPress={() =>
            draftRound ? nav.navigate('DisputeRound', { roundId: draftRound.id }) : handleNewRound()
          }
          variant="secondary"
        />
        <View style={{ height: 8 }} />
        <Button title="Add item manually" onPress={() => setShowAdd(true)} variant="outline" />
        <View style={{ height: 8 }} />
        <Button
          title="Import / re-import a report"
          onPress={() => nav.navigate('ReportImport')}
          variant="outline"
        />
        {analyzeMsg ? <Text style={styles.notice}>{analyzeMsg}</Text> : null}
      </Card>

      <Text style={styles.sectionTitle}>Your items</Text>
      {items.length === 0 ? (
        <Card>
          <Text style={styles.empty}>
            No items yet — analyze an imported report or add an item manually.
          </Text>
        </Card>
      ) : (
        items.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => nav.navigate('DisputeItem', { itemId: item.id })}
            onLongPress={() => confirmDelete(item)}
          >
            <Card style={styles.itemCard}>
              <View style={styles.itemHeader}>
                <Text style={styles.itemName} numberOfLines={1}>
                  {item.furnisherName}
                  {item.accountLast4 ? ` ··${item.accountLast4}` : ''}
                </Text>
                <View
                  style={[
                    styles.badge,
                    { backgroundColor: STATUS_COLORS[item.status] || colors.slate },
                  ]}
                >
                  <Text style={styles.badgeText}>{STATUS_LABELS[item.status]}</Text>
                </View>
              </View>
              <Text style={styles.itemMeta}>
                {STRATEGY_LABELS[item.strategy]}
                {item.balance != null ? ` · ${currency.format(item.balance)}` : ''}
                {item.bureaus?.length ? ` · ${item.bureaus.join(', ')}` : ''}
              </Text>
              {item.siExplanation ? (
                <Text style={styles.itemExplain} numberOfLines={2}>
                  {item.siExplanation}
                </Text>
              ) : null}
            </Card>
          </Pressable>
        ))
      )}

      {rounds.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>Rounds</Text>
          {rounds.map((round) => (
            <Pressable
              key={round.id}
              onPress={() => nav.navigate('DisputeRound', { roundId: round.id })}
            >
              <Card style={styles.itemCard}>
                <View style={styles.itemHeader}>
                  <Text style={styles.itemName}>Round {round.roundNumber}</Text>
                  <View
                    style={[
                      styles.badge,
                      {
                        backgroundColor:
                          round.status === 'sent'
                            ? colors.primary
                            : round.status === 'completed'
                              ? colors.success
                              : colors.slate,
                      },
                    ]}
                  >
                    <Text style={styles.badgeText}>{round.status}</Text>
                  </View>
                </View>
                <Text style={styles.itemMeta}>
                  {round.status === 'sent' && round.responseDeadline
                    ? `Response due ${new Date(round.responseDeadline).toLocaleDateString()}`
                    : round.status === 'draft'
                      ? 'Letters not generated yet'
                      : 'Completed'}
                </Text>
              </Card>
            </Pressable>
          ))}
        </>
      ) : null}

      <Modal visible={showAdd} animationType="slide" transparent>
        <KeyboardAvoidingView
          style={styles.modalWrap}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add dispute item</Text>
            <Input placeholder="Furnisher / collector name" value={furnisher} onChangeText={setFurnisher} />
            <Input placeholder="Account last 4 (optional)" value={last4} onChangeText={setLast4} keyboardType="numeric" />
            <Input placeholder="Balance (optional)" value={balance} onChangeText={setBalance} keyboardType="decimal-pad" />
            <Input placeholder="Notes (optional)" value={itemNotes} onChangeText={setItemNotes} />
            <Text style={styles.modalLabel}>What’s wrong with this item?</Text>
            <View style={styles.chipRow}>
              {ASSERTIONS.map((a) => (
                <Pressable
                  key={a.key}
                  onPress={() => setAssertion(assertion === a.key ? '' : a.key)}
                  style={[styles.chip, assertion === a.key && styles.chipActive]}
                >
                  <Text style={[styles.chipText, assertion === a.key && styles.chipTextActive]}>
                    {a.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Button
              title={saving ? 'Saving…' : 'Add item'}
              onPress={handleAddItem}
              disabled={saving || !furnisher.trim()}
            />
            <View style={{ height: 8 }} />
            <Button title="Cancel" onPress={() => setShowAdd(false)} variant="outline" />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingBottom: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  title: { fontSize: 24, fontWeight: '800', color: colors.text, marginBottom: 16 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.text, marginBottom: 10, marginTop: 8 },
  error: { color: colors.danger, marginBottom: 12 },
  notice: { color: colors.secondary, marginTop: 10, fontSize: 13 },
  statsRow: { flexDirection: 'row', gap: 8 },
  statCard: { flex: 1, padding: 14, alignItems: 'center' },
  statLabel: { fontSize: 12, color: colors.textMuted },
  statValue: { fontSize: 22, fontWeight: '800', color: colors.text, marginTop: 2 },
  deadlineCard: { backgroundColor: '#EFF6FF', borderColor: colors.primary },
  deadlineText: { color: colors.primaryDark, fontWeight: '600' },
  itemCard: { padding: 16 },
  itemHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  itemName: { fontSize: 16, fontWeight: '700', color: colors.text, flex: 1 },
  itemMeta: { fontSize: 13, color: colors.textMuted, marginTop: 4 },
  itemExplain: { fontSize: 13, color: colors.slate, marginTop: 6, fontStyle: 'italic' },
  badge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { color: colors.white, fontSize: 11, fontWeight: '700' },
  empty: { color: colors.textMuted, textAlign: 'center' },
  wallTitle: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 8 },
  wallBody: { fontSize: 14, color: colors.slate, lineHeight: 20, marginBottom: 16 },
  wallFoot: { fontSize: 12, color: colors.textMuted, textAlign: 'center', marginTop: 8, lineHeight: 17 },
  modalWrap: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 34,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 12 },
  modalLabel: { fontSize: 13, color: colors.textMuted, marginTop: 10, marginBottom: 6 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: colors.slateLight,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, color: colors.slate },
  chipTextActive: { color: colors.white, fontWeight: '700' },
});
