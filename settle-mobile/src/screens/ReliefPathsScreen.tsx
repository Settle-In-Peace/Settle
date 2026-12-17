import { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Share,
  Pressable,
} from 'react-native';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { colors } from '../theme/colors';
import {
  GeneratedLetter,
  LetterType,
  ReliefPath,
  fetchReliefPaths,
  generateLetter,
} from '../services/relief';

const LETTER_TYPES: { key: LetterType; label: string; hint: string }[] = [
  { key: 'debt-validation', label: 'Debt validation', hint: 'Request verification and pause collection while it is provided' },
  { key: 'cease-communication', label: 'Cease communication', hint: 'Demand that most collector contact stop' },
  { key: 'hardship-request', label: 'Hardship request', hint: 'Ask a creditor for relief terms' },
  { key: 'cfpb-complaint', label: 'CFPB complaint', hint: 'Draft a regulator complaint' },
];

export default function ReliefPathsScreen() {
  const [paths, setPaths] = useState<ReliefPath[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // letter form
  const [letterType, setLetterType] = useState<LetterType>('debt-validation');
  const [senderName, setSenderName] = useState('');
  const [senderAddress, setSenderAddress] = useState('');
  const [senderCsz, setSenderCsz] = useState('');
  const [creditorName, setCreditorName] = useState('');
  const [collectorName, setCollectorName] = useState('');
  const [accountRef, setAccountRef] = useState('');
  const [amount, setAmount] = useState('');
  const [issueSummary, setIssueSummary] = useState('');
  const [desiredResolution, setDesiredResolution] = useState('');
  const [generating, setGenerating] = useState(false);
  const [letter, setLetter] = useState<GeneratedLetter | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    fetchReliefPaths()
      .then(setPaths)
      .catch(() => setError('Could not load relief options.'))
      .finally(() => setLoading(false));
  }, []);

  async function handleGenerate() {
    if (!senderName.trim() || !creditorName.trim()) {
      setNotice('Your name and the company name are required.');
      return;
    }
    setGenerating(true);
    setNotice('');
    try {
      const result = await generateLetter(letterType, {
        senderName: senderName.trim(),
        senderAddress: senderAddress.trim(),
        senderCityStateZip: senderCsz.trim(),
        creditorName: creditorName.trim(),
        collectorName: collectorName.trim() || undefined,
        accountRef: accountRef.trim() || undefined,
        amountReferenced: amount.trim() || undefined,
        issueSummary: issueSummary.trim() || undefined,
        desiredResolution: desiredResolution.trim() || undefined,
      });
      setLetter(result);
    } catch (e: any) {
      setNotice(e?.response?.data?.message || 'Letter generation failed.');
    } finally {
      setGenerating(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (letter) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Your letter</Text>
        <Text style={styles.helpText}>
          Read it — you confirm it’s accurate before sending. Certified mail with return receipt
          is the standard for dispute-class letters.
        </Text>
        {letter.subject ? <Text style={styles.subject}>{letter.subject}</Text> : null}
        <Card>
          <Text style={styles.letterBody} selectable>
            {letter.body}
          </Text>
        </Card>
        {letter.instructions?.length ? (
          <Card>
            <Text style={styles.sectionTitle}>Sending instructions</Text>
            {letter.instructions.map((inst, i) => (
              <Text key={i} style={styles.inst}>
                • {inst}
              </Text>
            ))}
          </Card>
        ) : null}
        <Button title="Share / copy letter" onPress={() => Share.share({ message: letter.body }).catch(() => {})} />
        <View style={{ height: 8 }} />
        <Button title="Write another" onPress={() => setLetter(null)} variant="outline" />
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Relief Options</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {paths.map((p) => (
        <Card key={p.key} style={styles.pathCard}>
          <Text style={styles.pathTitle}>{p.title}</Text>
          {p.summary ? <Text style={styles.body}>{p.summary}</Text> : null}
        </Card>
      ))}

      <Text style={styles.sectionTitle}>Letter generator</Text>
      <Card>
        <View style={styles.chipRow}>
          {LETTER_TYPES.map((t) => (
            <Pressable
              key={t.key}
              onPress={() => setLetterType(t.key)}
              style={[styles.chip, letterType === t.key && styles.chipActive]}
            >
              <Text style={[styles.chipText, letterType === t.key && styles.chipTextActive]}>
                {t.label}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.hint}>{LETTER_TYPES.find((t) => t.key === letterType)?.hint}</Text>

        <Input placeholder="Your full name" value={senderName} onChangeText={setSenderName} autoCapitalize="words" />
        <Input placeholder="Street address" value={senderAddress} onChangeText={setSenderAddress} />
        <Input placeholder="City, State ZIP" value={senderCsz} onChangeText={setSenderCsz} />
        <Input
          placeholder={letterType === 'cfpb-complaint' ? 'Company you\'re complaining about' : 'Creditor name'}
          value={creditorName}
          onChangeText={setCreditorName}
        />
        {letterType === 'debt-validation' || letterType === 'cease-communication' ? (
          <Input placeholder="Collector name (who's contacting you)" value={collectorName} onChangeText={setCollectorName} />
        ) : null}
        <Input placeholder="Account last 4 / ref (optional — never full number)" value={accountRef} onChangeText={setAccountRef} />
        <Input placeholder="Amount they claim (optional)" value={amount} onChangeText={setAmount} />
        {letterType === 'cfpb-complaint' ? (
          <>
            <Input placeholder="What happened (your words)" value={issueSummary} onChangeText={setIssueSummary} multiline />
            <Input placeholder="What you want fixed" value={desiredResolution} onChangeText={setDesiredResolution} />
          </>
        ) : null}

        <Button
          title={generating ? 'Writing…' : 'Generate letter'}
          onPress={handleGenerate}
          disabled={generating}
        />
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingBottom: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  title: { fontSize: 24, fontWeight: '800', color: colors.text, marginBottom: 16 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.text, marginBottom: 10, marginTop: 8 },
  pathCard: { padding: 16 },
  pathTitle: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: 4 },
  body: { fontSize: 13, color: colors.slate, lineHeight: 19 },
  error: { color: colors.danger, marginBottom: 10 },
  notice: { color: colors.secondary, marginTop: 10, fontSize: 13 },
  hint: { fontSize: 12, color: colors.textMuted, marginBottom: 10, fontStyle: 'italic' },
  helpText: { fontSize: 13, color: colors.textMuted, lineHeight: 18, marginBottom: 12 },
  subject: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: 10 },
  letterBody: { fontSize: 13, color: colors.text, lineHeight: 19 },
  inst: { fontSize: 13, color: colors.slate, lineHeight: 19, marginBottom: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
