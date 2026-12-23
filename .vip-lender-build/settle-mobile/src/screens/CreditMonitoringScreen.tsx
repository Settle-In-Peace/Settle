import { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, Pressable, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { colors } from '../theme/colors';
import { FEATURES } from '../config/features';
import {
  MonitorAlert,
  MonitorSnapshot,
  MonitorStatus,
  cancelMonitoring,
  enrollMonitoring,
  fetchAlerts,
  fetchMonitoringStatus,
  fetchSnapshots,
  markAlertRead,
  refreshMonitoring,
} from '../services/monitoring';

// Same consent language the web enroll form records — kept verbatim because
// the API stores it as FCRA consent evidence.
const CONSENT_LANGUAGE =
  'I authorize Settle In Peace to obtain my consumer credit report and score through ' +
  'its credit bureau partner for the purpose of ongoing credit monitoring. I understand ' +
  'these are soft inquiries that do not affect my credit score, and that I may cancel ' +
  'monitoring at any time.';

export default function CreditMonitoringScreen() {
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<MonitorStatus | null>(null);
  const [snapshots, setSnapshots] = useState<MonitorSnapshot[]>([]);
  const [alerts, setAlerts] = useState<MonitorAlert[]>([]);
  const [consent, setConsent] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [s, snaps, al] = await Promise.all([
        fetchMonitoringStatus().catch(() => null),
        fetchSnapshots().catch(() => []),
        fetchAlerts().catch(() => []),
      ]);
      setStatus(s);
      setSnapshots(snaps);
      setAlerts(al);
      setError('');
    } catch {
      setError('Could not load monitoring status.');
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

  async function handleEnroll() {
    setEnrolling(true);
    setNotice('');
    try {
      const result = await enrollMonitoring(CONSENT_LANGUAGE);
      setNotice(
        result.memberActive
          ? 'Monitoring is active.'
          : result.guidance || 'Consent recorded — membership activation is still required.',
      );
      await load();
    } catch (e: any) {
      setNotice(e?.response?.data?.message || 'Enrollment failed.');
    } finally {
      setEnrolling(false);
    }
  }

  async function handleRefresh() {
    setRefreshing(true);
    setNotice('');
    try {
      await refreshMonitoring();
      setNotice('Report refreshed.');
      await load();
    } catch (e: any) {
      const msg = e?.response?.data?.message || '';
      setNotice(
        e?.response?.status === 429
          ? 'Reports can be pulled once per day — try again tomorrow.'
          : msg || 'Refresh failed.',
      );
    } finally {
      setRefreshing(false);
    }
  }

  async function handleCancel() {
    setCancelling(true);
    setNotice('');
    try {
      const result = await cancelMonitoring();
      setNotice(
        result.message ||
          'Settle In Peace will no longer pull your credit report for monitoring.',
      );
      await load();
    } catch (e: any) {
      setNotice(e?.response?.data?.message || 'Could not stop monitoring.');
    } finally {
      setCancelling(false);
    }
  }

  function confirmCancel() {
    Alert.alert(
      'Stop report pulls?',
      'Settle In Peace will stop pulling your credit report for monitoring. This does not cancel the separate paid membership billed by the provider.',
      [
        { text: 'Keep monitoring', style: 'cancel' },
        { text: 'Stop pulls', style: 'destructive', onPress: () => void handleCancel() },
      ],
    );
  }

  async function handleRead(alert: MonitorAlert) {
    await markAlertRead(alert.id).catch(() => {});
    setAlerts((prev) =>
      prev.map((a) => (a.id === alert.id ? { ...a, readAt: new Date().toISOString() } : a)),
    );
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const enrolled = Boolean(
    status?.enrolled && ['active', 'pending'].includes(status.enrollment?.status ?? ''),
  );
  const latest = status?.latestSnapshot ?? snapshots[0];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Credit Monitoring</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      {!enrolled ? (
        FEATURES.creditMonitoringEnrollment ? (
          <Card>
            <Text style={styles.sectionTitle}>Start monitoring setup</Text>
            <Text style={styles.body}>
              Ongoing report pulls power the dispute analyzer and alert you when your report changes.
              Monitoring requires a separate paid membership billed by the credit bureau partner;
              recording consent here starts setup but does not complete payment or activate membership.
            </Text>
            <Pressable style={styles.consentRow} onPress={() => setConsent(!consent)}>
              <View style={[styles.checkbox, consent && styles.checkboxOn]}>
                {consent ? <Text style={styles.check}>✓</Text> : null}
              </View>
              <Text style={styles.consentText}>{CONSENT_LANGUAGE}</Text>
            </Pressable>
            <Button
              title={enrolling ? 'Recording consent…' : 'Start setup'}
              onPress={handleEnroll}
              disabled={!consent || enrolling}
            />
          </Card>
        ) : (
          <Card>
            <Text style={styles.sectionTitle}>Monitoring enrollment unavailable</Text>
            <Text style={styles.body}>
              New paid monitoring memberships cannot be started in this mobile app yet. If monitoring
              is already active on your account, your report status, alerts, and pull controls will
              appear here.
            </Text>
          </Card>
        )
      ) : (
        <>
          <Card>
            <View style={styles.statusRow}>
              <Text style={styles.sectionTitle}>Status</Text>
              <View
                style={[
                  styles.badge,
                  { backgroundColor: status?.enrollment?.status === 'active' ? colors.success : colors.warning },
                ]}
              >
                <Text style={styles.badgeText}>{status?.enrollment?.status ?? 'pending'}</Text>
              </View>
            </View>
            {latest?.score != null ? (
              <Text style={styles.score}>
                {latest.score}
                <Text style={styles.scoreMeta}>
                  {'  '}
                  {latest.scoreModel ?? 'score'}
                  {latest.bureau ? ` · ${latest.bureau}` : ''}
                </Text>
              </Text>
            ) : (
              <Text style={styles.body}>No report pull yet — first snapshot arrives shortly after activation.</Text>
            )}
            {status?.enrollment?.lastPulledAt ? (
              <Text style={styles.meta}>
                Last pulled {new Date(status.enrollment.lastPulledAt).toLocaleDateString()}
              </Text>
            ) : null}
            <View style={{ height: 10 }} />
            <Button
              title={refreshing ? 'Refreshing…' : 'Pull latest report'}
              onPress={handleRefresh}
              disabled={refreshing}
              variant="secondary"
            />
            <View style={{ height: 10 }} />
            <Button
              title={cancelling ? 'Stopping…' : 'Stop report pulls'}
              onPress={confirmCancel}
              disabled={cancelling}
              variant="outline"
            />
          </Card>

          <Text style={styles.sectionTitle}>Alerts</Text>
          {alerts.length === 0 ? (
            <Card>
              <Text style={styles.body}>No alerts — your report has been quiet.</Text>
            </Card>
          ) : (
            alerts.map((alert) => (
              <Pressable key={alert.id} onPress={() => !alert.readAt && handleRead(alert)}>
                <Card style={[styles.alertCard, !alert.readAt && styles.alertUnread]}>
                  <View style={styles.statusRow}>
                    <Text style={styles.alertType}>{alert.alertType.replace(/_/g, ' ')}</Text>
                    <Text style={styles.alertSev}>{alert.severity}</Text>
                  </View>
                  {alert.payload ? (
                    <Text style={styles.alertBody} numberOfLines={3}>
                      {Object.entries(alert.payload)
                        .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
                        .join(' · ')}
                    </Text>
                  ) : null}
                  {!alert.readAt ? <Text style={styles.unreadDot}>● new — tap to mark read</Text> : null}
                </Card>
              </Pressable>
            ))
          )}

          {snapshots.length > 1 ? (
            <>
              <Text style={styles.sectionTitle}>Score history</Text>
              <Card>
                {snapshots.slice(0, 8).map((snap) => (
                  <View key={snap.id} style={styles.snapRow}>
                    <Text style={styles.snapDate}>
                      {new Date(snap.pulledAt).toLocaleDateString()}
                    </Text>
                    <Text style={styles.snapScore}>{snap.score ?? '—'}</Text>
                    <Text style={styles.snapMeta}>{snap.tradelineCount} tradelines</Text>
                  </View>
                ))}
              </Card>
            </>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingBottom: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  title: { fontSize: 24, fontWeight: '800', color: colors.text, marginBottom: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 8 },
  body: { fontSize: 14, color: colors.slate, lineHeight: 20 },
  meta: { fontSize: 12, color: colors.textMuted, marginTop: 6 },
  error: { color: colors.danger, marginBottom: 10 },
  notice: { color: colors.secondary, marginBottom: 10, fontSize: 13 },
  consentRow: { flexDirection: 'row', gap: 10, marginVertical: 14, alignItems: 'flex-start' },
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
  consentText: { flex: 1, fontSize: 12, color: colors.slate, lineHeight: 17 },
  statusRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  badge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { color: colors.white, fontSize: 11, fontWeight: '700' },
  score: { fontSize: 40, fontWeight: '800', color: colors.text, marginTop: 4 },
  scoreMeta: { fontSize: 13, fontWeight: '500', color: colors.textMuted },
  alertCard: { padding: 14 },
  alertUnread: { borderColor: colors.primary, borderWidth: 1.5 },
  alertType: { fontSize: 14, fontWeight: '700', color: colors.text, textTransform: 'capitalize' },
  alertSev: { fontSize: 12, color: colors.textMuted },
  alertBody: { fontSize: 12, color: colors.slate, marginTop: 6 },
  unreadDot: { fontSize: 11, color: colors.primary, marginTop: 8, fontWeight: '600' },
  snapRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  snapDate: { fontSize: 13, color: colors.textMuted, flex: 1 },
  snapScore: { fontSize: 15, fontWeight: '700', color: colors.text, width: 50, textAlign: 'right' },
  snapMeta: { fontSize: 12, color: colors.textMuted, width: 90, textAlign: 'right' },
});
