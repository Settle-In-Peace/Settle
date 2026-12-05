import { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Pressable,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { colors } from '../theme/colors';
import {
  ParsedTradeline,
  ReportImportRecord,
  confirmImport,
  listImports,
  parseReport,
} from '../services/reportImport';

const currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const BUREAUS = ['equifax', 'experian', 'transunion'];

export default function ReportImportScreen() {
  const [imports, setImports] = useState<ReportImportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [bureau, setBureau] = useState('');
  const [parsing, setParsing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [staged, setStaged] = useState<ReportImportRecord | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setImports(await listImports());
      setError('');
    } catch {
      setError('Could not load imports.');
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

  async function handleParse() {
    setParsing(true);
    setNotice('');
    setError('');
    try {
      const record = await parseReport(text, bureau || undefined);
      setStaged(record);
      // Default-select every parsed tradeline — the user unchecks what isn't theirs.
      setSelected(new Set((record.tradelines || []).map((_, i) => i)));
    } catch (e: any) {
      setError(
        e?.response?.data?.message ||
          'Could not parse that text — make sure it is a credit report, not a scan.',
      );
    } finally {
      setParsing(false);
    }
  }

  function toggle(idx: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  }

  async function handleConfirm() {
    if (!staged?.id) return;
    setConfirming(true);
    try {
      const chosen = (staged.tradelines || [])
        .filter((_, i) => selected.has(i))
        .map((t: ParsedTradeline) => ({
          creditor: t.creditor,
          accountType: t.accountType,
          balance: t.balance,
          originalAmount: t.originalAmount,
          status: t.status,
          notes: t.notes,
        }));
      await confirmImport(staged.id, chosen);
      setNotice(`${chosen.length} tradeline${chosen.length === 1 ? '' : 's'} confirmed — run "Analyze my report" on the Dispute Center.`);
      setStaged(null);
      setText('');
      setBureau('');
      await load();
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Confirm failed.');
    } finally {
      setConfirming(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (staged) {
    const lines = staged.tradelines || [];
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Review tradelines</Text>
        <Text style={styles.body}>
          {lines.length} account{lines.length === 1 ? '' : 's'} detected
          {staged.bureau ? ` (${staged.bureau})` : ''}. Uncheck anything that isn't yours —
          checked items import to your debt list.
        </Text>
        {lines.map((t, i) => (
          <Pressable key={i} onPress={() => toggle(i)}>
            <Card style={[styles.lineCard, !selected.has(i) && styles.lineOff]}>
              <View style={styles.lineHeader}>
                <View style={[styles.checkbox, selected.has(i) && styles.checkboxOn]}>
                  {selected.has(i) ? <Text style={styles.check}>✓</Text> : null}
                </View>
                <Text style={styles.lineName} numberOfLines={1}>
                  {t.creditor}
                </Text>
                <Text style={styles.lineBalance}>
                  {t.balance != null ? currency.format(t.balance) : '—'}
                </Text>
              </View>
              <Text style={styles.lineMeta}>
                {t.accountType}
                {t.status ? ` · ${t.status}` : ''}
                {t.paymentStatus ? ` · ${t.paymentStatus}` : ''}
              </Text>
            </Card>
          </Pressable>
        ))}
        <Button
          title={confirming ? 'Importing…' : `Import ${selected.size} tradeline${selected.size === 1 ? '' : 's'}`}
          onPress={handleConfirm}
          disabled={confirming || selected.size === 0}
        />
        <View style={{ height: 8 }} />
        <Button title="Back" onPress={() => setStaged(null)} variant="outline" />
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Import a credit report</Text>

      <Card>
        <Text style={styles.sectionTitle}>How it works</Text>
        <Text style={styles.body}>
          1. Get a free report at annualcreditreport.com{'\n'}
          2. Open the PDF, select all text, copy it{'\n'}
          3. Paste it below — the analyzer extracts your accounts{'\n\n'}
          Your PDF never leaves your phone. Only the text you paste is analyzed.
        </Text>
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Paste report text</Text>
        <Input
          placeholder="Paste the full text of your credit report here…"
          value={text}
          onChangeText={setText}
          multiline
          numberOfLines={6}
          style={styles.textArea}
        />
        <Text style={styles.label}>Bureau (optional — helps the parser)</Text>
        <View style={styles.chipRow}>
          {BUREAUS.map((b) => (
            <Pressable
              key={b}
              onPress={() => setBureau(bureau === b ? '' : b)}
              style={[styles.chip, bureau === b && styles.chipActive]}
            >
              <Text style={[styles.chipText, bureau === b && styles.chipTextActive]}>
                {b.charAt(0).toUpperCase() + b.slice(1)}
              </Text>
            </Pressable>
          ))}
        </View>
        <Button
          title={parsing ? 'Parsing…' : 'Parse report'}
          onPress={handleParse}
          disabled={parsing || text.trim().length < 200}
        />
        {text.trim().length > 0 && text.trim().length < 200 ? (
          <Text style={styles.meta}>Paste more text — a full report is much longer.</Text>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      </Card>

      {imports.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>Past imports</Text>
          {imports.map((rec) => (
            <Card key={rec.id} style={styles.lineCard}>
              <View style={styles.lineHeader}>
                <Text style={styles.lineName}>
                  {rec.bureau ? rec.bureau.charAt(0).toUpperCase() + rec.bureau.slice(1) : 'Report'}
                </Text>
                <View
                  style={[
                    styles.badge,
                    { backgroundColor: rec.status === 'confirmed' ? colors.success : colors.warning },
                  ]}
                >
                  <Text style={styles.badgeText}>{rec.status}</Text>
                </View>
              </View>
              <Text style={styles.lineMeta}>
                {rec.tradelines?.length ?? 0} tradelines
                {rec.createdAt ? ` · ${new Date(rec.createdAt).toLocaleDateString()}` : ''}
              </Text>
            </Card>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingBottom: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  title: { fontSize: 24, fontWeight: '800', color: colors.text, marginBottom: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 8 },
  body: { fontSize: 14, color: colors.slate, lineHeight: 21 },
  label: { fontSize: 13, color: colors.textMuted, marginTop: 10, marginBottom: 6 },
  meta: { fontSize: 12, color: colors.textMuted, marginTop: 8 },
  error: { color: colors.danger, marginTop: 10 },
  notice: { color: colors.secondary, marginTop: 10, fontSize: 13 },
  textArea: { minHeight: 110, textAlignVertical: 'top' },
  chipRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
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
  lineCard: { padding: 14 },
  lineOff: { opacity: 0.45 },
  lineHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  lineName: { fontSize: 15, fontWeight: '700', color: colors.text, flex: 1 },
  lineBalance: { fontSize: 14, fontWeight: '700', color: colors.text },
  lineMeta: { fontSize: 12, color: colors.textMuted, marginTop: 4, marginLeft: 32 },
  checkbox: {
    width: 20,
    height: 20,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  check: { color: colors.white, fontWeight: '800', fontSize: 12 },
  badge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { color: colors.white, fontSize: 11, fontWeight: '700' },
});
