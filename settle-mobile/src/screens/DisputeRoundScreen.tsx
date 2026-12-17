import { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Modal,
  Share,
  Pressable,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { colors } from '../theme/colors';
import {
  ConsumerIdentity,
  DisputeLetter,
  DisputeRound,
  fetchPacket,
  generateRound,
  markRoundSent,
} from '../services/disputes';
import {
  AcknowledgmentStatus,
  fetchAcknowledgmentStatus,
  isAckRequiredError,
  signAcknowledgment,
} from '../services/acknowledgments';
import { getStoredUser } from '../services/auth';

export default function DisputeRoundScreen() {
  const route = useRoute<any>();
  const { roundId } = route.params;

  const [loading, setLoading] = useState(true);
  const [round, setRound] = useState<DisputeRound | null>(null);
  const [letters, setLetters] = useState<DisputeLetter[]>([]);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  // identity form (required to generate letters — goes into every letterhead)
  const [fullName, setFullName] = useState('');
  const [addr1, setAddr1] = useState('');
  const [addr2, setAddr2] = useState('');
  const [csz, setCsz] = useState('');
  const [dob, setDob] = useState('');
  const [ssn4, setSsn4] = useState('');
  const [generating, setGenerating] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState('');

  // acknowledgment gate (server enforces 'acknowledgment_required' on generate)
  const [ackStatus, setAckStatus] = useState<AcknowledgmentStatus | null>(null);
  const [showAckGate, setShowAckGate] = useState(false);
  const [ackChecks, setAckChecks] = useState<boolean[]>([false, false, false, false]);
  const [ackName, setAckName] = useState('');
  const [signing, setSigning] = useState(false);

  const load = useCallback(async () => {
    try {
      const packet = await fetchPacket(roundId);
      setRound(packet.round);
      setLetters(packet.letters || []);
      setError('');
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Could not load this round.');
    } finally {
      setLoading(false);
    }
  }, [roundId]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      getStoredUser().then((u) => {
        if (u?.name) setFullName((v) => v || u.name!);
      });
      load();
    }, [load]),
  );

  async function handleGenerate() {
    if (!fullName.trim() || !addr1.trim() || !csz.trim()) {
      setNotice('Full name, street address, and city/state/zip are required — the bureaus reject unidentified mail.');
      return;
    }
    setGenerating(true);
    setNotice('');
    try {
      const consumer: ConsumerIdentity = {
        fullName: fullName.trim(),
        addressLine1: addr1.trim(),
        addressLine2: addr2.trim() || undefined,
        cityStateZip: csz.trim(),
        dateOfBirth: dob.trim() || undefined,
        ssnLast4: ssn4.replace(/\D/g, '').slice(-4) || undefined,
      };
      const res = await generateRound(roundId, consumer);
      setNotice(`${res.letters?.length ?? 0} letter${(res.letters?.length ?? 0) === 1 ? '' : 's'} generated.`);
      await load();
    } catch (e: any) {
      if (isAckRequiredError(e)) {
        // Server-side no-lawsuit gate: the consumer acknowledgment must be
        // signed before the first packet generation. Open the signing sheet.
        const status = await fetchAcknowledgmentStatus().catch(() => null);
        setAckStatus(status);
        setShowAckGate(true);
      } else {
        setNotice(e?.response?.data?.message || 'Letter generation failed.');
      }
    } finally {
      setGenerating(false);
    }
  }

  async function handleAckSign() {
    const name = ackName.trim();
    if (!name.includes(' ')) {
      setNotice('Type your full legal name — first and last.');
      return;
    }
    setSigning(true);
    setNotice('');
    try {
      const status = await signAcknowledgment(name);
      setAckStatus(status);
      setShowAckGate(false);
      // Seamless continuation — the generation the user asked for proceeds
      // without a second tap (same UX as the web gate).
      await handleGenerate();
    } catch (e: any) {
      setNotice(e?.response?.data?.message || 'Signature failed — try again.');
    } finally {
      setSigning(false);
    }
  }

  async function handleMarkSent() {
    setSending(true);
    try {
      await markRoundSent(roundId);
      setNotice('Marked mailed — the bureau response window is now being tracked.');
      await load();
    } catch (e: any) {
      setNotice(e?.response?.data?.message || 'Could not mark sent.');
    } finally {
      setSending(false);
    }
  }

  async function shareLetter(letter: DisputeLetter) {
    await Share.share({ message: letter.body }).catch(() => {});
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const isDraft = round?.status === 'draft';
  const isSent = round?.status === 'sent';

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Round {round?.roundNumber ?? '—'}</Text>
        <Text style={styles.subtitle}>
          {isDraft
            ? 'Generate your letters, print or copy them, then mark the round mailed.'
            : isSent && round?.responseDeadline
              ? `Mailed — bureau response due ${new Date(round.responseDeadline).toLocaleDateString()}.`
              : 'This round is completed.'}
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

        {letters.length === 0 ? (
          <Card>
            <Text style={styles.sectionTitle}>Your identity for the letters</Text>
            <Text style={styles.helpText}>
              Every bureau letter needs the same identification block. This is stored with your
              letters only — it helps the bureaus identify your file.
            </Text>
            <Input placeholder="Full legal name" value={fullName} onChangeText={setFullName} autoCapitalize="words" />
            <Input placeholder="Street address" value={addr1} onChangeText={setAddr1} />
            <Input placeholder="Apt / unit (optional)" value={addr2} onChangeText={setAddr2} />
            <Input placeholder="City, State ZIP" value={csz} onChangeText={setCsz} />
            <Input placeholder="Date of birth MM/DD/YYYY (optional)" value={dob} onChangeText={setDob} />
            <Input placeholder="SSN last 4 (optional)" value={ssn4} onChangeText={setSsn4} keyboardType="numeric" />
            <Button
              title={generating ? 'Generating…' : 'Generate letters'}
              onPress={handleGenerate}
              disabled={generating}
            />
          </Card>
        ) : (
          <>
            <Text style={styles.sectionTitle}>
              {letters.length} letter{letters.length === 1 ? '' : 's'}
            </Text>
            <Text style={styles.helpText}>
              Review each letter — you decide it’s accurate before mailing. Send certified mail,
              keep receipts.
            </Text>
            {letters.map((letter) => (
              <Card key={letter.id} style={styles.letterCard}>
                <Pressable onPress={() => setExpanded(expanded === letter.id ? null : letter.id)}>
                  <View style={styles.letterHeader}>
                    <Text style={styles.letterTitle}>
                      {letter.item?.furnisherName || 'Dispute letter'}
                    </Text>
                    <Text style={styles.letterMeta}>
                      {letter.bureau ? letter.bureau.toUpperCase() : letter.letterType.replace(/_/g, ' ')}
                    </Text>
                  </View>
                </Pressable>
                {expanded === letter.id ? (
                  <Text style={styles.letterBody} selectable>
                    {letter.body}
                  </Text>
                ) : (
                  <Text style={styles.letterPreview} numberOfLines={3}>
                    {letter.body}
                  </Text>
                )}
                <View style={{ height: 8 }} />
                <Button title="Share / copy letter" onPress={() => shareLetter(letter)} variant="outline" />
              </Card>
            ))}

            {isDraft ? (
              <Button
                title={sending ? 'Marking…' : 'I mailed these letters'}
                onPress={handleMarkSent}
                disabled={sending}
                variant="secondary"
              />
            ) : null}
          </>
        )}

        <Modal visible={showAckGate} animationType="slide">
          <ScrollView style={styles.container} contentContainerStyle={styles.content}>
            <Text style={styles.title}>{ackStatus?.title || 'Consumer Acknowledgment'}</Text>
            <Text style={styles.helpText}>{ackStatus?.intro || ''}</Text>
            {(ackStatus?.statements || []).map((statement, i) => (
              <Pressable
                key={i}
                style={styles.ackRow}
                onPress={() =>
                  setAckChecks((prev) => prev.map((v, j) => (j === i ? !v : v)))
                }
              >
                <View style={[styles.checkbox, ackChecks[i] && styles.checkboxOn]}>
                  {ackChecks[i] ? <Text style={styles.check}>✓</Text> : null}
                </View>
                <Text style={styles.ackText}>{statement}</Text>
              </Pressable>
            ))}
            <Text style={styles.helpText}>{ackStatus?.closing || ''}</Text>
            <Input
              placeholder="Type your full legal name to sign"
              value={ackName}
              onChangeText={setAckName}
              autoCapitalize="words"
            />
            <Button
              title={signing ? 'Signing…' : 'Sign acknowledgment'}
              onPress={handleAckSign}
              disabled={signing || ackChecks.some((v) => !v) || !ackName.trim().includes(' ')}
            />
            <View style={{ height: 8 }} />
            <Button title="Cancel" onPress={() => setShowAckGate(false)} variant="outline" />
            <Text style={styles.ackFoot}>
              Recorded with your typed name, timestamp, and IP address as a compliance record.
            </Text>
          </ScrollView>
        </Modal>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingBottom: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  title: { fontSize: 24, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: 14, color: colors.textMuted, marginTop: 4, marginBottom: 16, lineHeight: 20 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.text, marginBottom: 10 },
  error: { color: colors.danger, marginBottom: 10 },
  notice: { color: colors.secondary, marginBottom: 10, fontSize: 13 },
  helpText: { fontSize: 13, color: colors.textMuted, lineHeight: 18, marginBottom: 12 },
  letterCard: { padding: 16 },
  letterHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  letterTitle: { fontSize: 15, fontWeight: '700', color: colors.text, flex: 1 },
  letterMeta: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  letterPreview: { fontSize: 12, color: colors.slate, marginTop: 8, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  letterBody: {
    fontSize: 12,
    color: colors.text,
    marginTop: 8,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    lineHeight: 17,
  },
  ackRow: { flexDirection: 'row', gap: 10, marginBottom: 12, alignItems: 'flex-start' },
  checkbox: {
    width: 22,
    height: 22,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  check: { color: colors.white, fontWeight: '800', fontSize: 13 },
  ackText: { flex: 1, fontSize: 14, color: colors.text, lineHeight: 20 },
  ackFoot: { fontSize: 11, color: colors.textMuted, textAlign: 'center', marginTop: 12, lineHeight: 16 },
});
