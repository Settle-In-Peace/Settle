import { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, Linking, Alert } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { colors } from '../theme/colors';
import { api } from '../services/api';
import { deleteAccount, getRefreshToken, logout, User } from '../services/auth';

interface Session {
  id: string;
  userAgent?: string;
  ipAddress?: string;
  createdAt?: string;
  isCurrent?: boolean;
  device?: string;
  ip?: string;
  current?: boolean;
}

export default function SettingsScreen({ user, setUser }: { user: User | null; setUser: (u: User | null) => void }) {
  const nav = useNavigation<any>();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState(false);
  const [notice, setNotice] = useState('');
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get<Session[]>('/auth/sessions');
      setSessions(Array.isArray(res.data) ? res.data : []);
      setSessionsError(false);
    } catch {
      setSessions([]);
      setSessionsError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function revokeSession(id: string) {
    try {
      await api.delete(`/auth/sessions/${id}`);
      setNotice('Session revoked.');
    } catch {
      setNotice('Could not revoke that session — try again.');
    }
    load();
  }

  async function revokeOthers() {
    try {
      const refreshToken = await getRefreshToken();
      await api.delete('/auth/sessions/others', {
        data: refreshToken ? { refreshToken } : {},
      });
      setNotice('Signed out everywhere else.');
      load();
    } catch {
      setNotice('Could not sign out other sessions — try again.');
    }
  }

  function handleDeleteAccount() {
    Alert.alert(
      'Delete account?',
      'This permanently deletes your Settle In Peace account, debts, dispute history, and enrollment records. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete permanently',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteAccount();
              setUser(null);
            } catch {
              setNotice('Delete failed — try again or contact support.');
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
    );
  }

  async function handleLogout() {
    await logout();
    setUser(null);
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Settings</Text>
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <Card>
        <Text style={styles.sectionTitle}>Account</Text>
        <Text style={styles.value}>{user?.email || '—'}</Text>
        <View style={{ height: 8 }} />
        <Button title="Edit profile" onPress={() => nav.navigate('Tabs', { screen: 'Profile' })} variant="outline" />
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Credit tools</Text>
        <Button title="Credit monitoring" onPress={() => nav.navigate('CreditMonitoring')} variant="outline" />
        <View style={{ height: 8 }} />
        <Button title="Import a report" onPress={() => nav.navigate('ReportImport')} variant="outline" />
        <View style={{ height: 8 }} />
        <Button title="Dispute Center" onPress={() => nav.navigate('Disputes')} variant="outline" />
      </Card>

      <Card>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Signed-in sessions</Text>
          {sessions.length > 1 ? (
            <Text style={styles.link} onPress={revokeOthers}>
              Sign out others
            </Text>
          ) : null}
        </View>
        {loading ? (
          <ActivityIndicator color={colors.primary} />
        ) : sessionsError ? (
          <Text style={styles.body}>Sessions could not be loaded right now.</Text>
        ) : sessions.length === 0 ? (
          <Text style={styles.body}>Just this device.</Text>
        ) : (
          sessions.map((s) => (
            <View key={s.id} style={styles.sessionRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sessionName}>
                  {s.userAgent || s.device || 'Device'}{(s.isCurrent || s.current) ? ' (this device)' : ''}
                </Text>
                {s.createdAt ? (
                  <Text style={styles.sessionMeta}>
                    Since {new Date(s.createdAt).toLocaleDateString()}
                  </Text>
                ) : null}
              </View>
              {!(s.isCurrent || s.current) ? (
                <Text style={styles.link} onPress={() => revokeSession(s.id)}>
                  Revoke
                </Text>
              ) : null}
            </View>
          ))
        )}
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Legal</Text>
        <Text style={styles.linkBlock} onPress={() => Linking.openURL('https://settleinpeace.com/privacy')}>
          Privacy policy
        </Text>
        <Text style={styles.linkBlock} onPress={() => Linking.openURL('https://settleinpeace.com/terms')}>
          Terms of service
        </Text>
        <Text style={styles.linkBlock} onPress={() => Linking.openURL('https://settleinpeace.com/disclosures')}>
          Disclosures
        </Text>
      </Card>

      <Button title="Log Out" onPress={handleLogout} variant="outline" />
      <View style={{ height: 12 }} />
      <Button
        title={deleting ? 'Deleting…' : 'Delete Account'}
        onPress={handleDeleteAccount}
        variant="outline"
        disabled={deleting}
      />
      <Text style={styles.foot}>Settle In Peace v1.0.0</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingBottom: 40 },
  title: { fontSize: 24, fontWeight: '800', color: colors.text, marginBottom: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 8 },
  body: { fontSize: 14, color: colors.slate },
  value: { fontSize: 16, fontWeight: '600', color: colors.text },
  notice: { color: colors.secondary, marginBottom: 10, fontSize: 13 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  linkBlock: { color: colors.primary, fontSize: 15, paddingVertical: 6 },
  sessionRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  sessionName: { fontSize: 14, fontWeight: '600', color: colors.text },
  sessionMeta: { fontSize: 12, color: colors.textMuted },
  foot: { textAlign: 'center', color: colors.textMuted, fontSize: 12, marginTop: 20 },
});
