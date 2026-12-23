import { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { View, Text, StyleSheet, ScrollView, Alert } from 'react-native';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { Card } from '../components/Card';
import { deleteAccount, logout, updateProfile, User } from '../services/auth';
import { colors } from '../theme/colors';
import { FEATURES } from '../config/features';

interface ProfileScreenProps {
  user: User | null;
  setUser: (user: User | null) => void;
}

function getDisplayName(user: User | null): string {
  if (!user) return 'Guest';
  if (user.firstName || user.lastName) {
    return `${user.firstName || ''} ${user.lastName || ''}`.trim();
  }
  // A malformed cached profile (missing email) must not crash the render.
  return user.name || user.email?.split('@')[0] || 'there';
}

export default function ProfileScreen({ user, setUser, navigation }: ProfileScreenProps & { navigation?: any }) {
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [firstName, setFirstName] = useState(user?.firstName || '');
  const [lastName, setLastName] = useState(user?.lastName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [profileNotice, setProfileNotice] = useState('');
  const [profileError, setProfileError] = useState('');
  // Hooks must run unconditionally — call useNavigation every render and
  // prefer the prop only when a parent passes a navigator explicitly.
  const hookNav = useNavigation<any>();
  const nav = navigation ?? hookNav;

  useEffect(() => {
    setFirstName(user?.firstName || '');
    setLastName(user?.lastName || '');
    setPhone(user?.phone || '');
  }, [user?.firstName, user?.lastName, user?.phone]);

  function startEditing() {
    setFirstName(user?.firstName || '');
    setLastName(user?.lastName || '');
    setPhone(user?.phone || '');
    setProfileError('');
    setProfileNotice('');
    setEditing(true);
  }

  async function handleSaveProfile() {
    setSaving(true);
    setProfileError('');
    setProfileNotice('');
    try {
      const updated = await updateProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
      });
      setUser(updated);
      setEditing(false);
      setProfileNotice('Profile updated.');
    } catch (err: any) {
      setProfileError(err?.response?.data?.message || 'Could not update profile. Check the phone number and try again.');
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    try {
      await logout();
    } finally {
      // Even if storage cleanup throws, route to the login stack — a stuck
      // session is worse than a stale cached profile.
      setUser(null);
    }
  }

  async function confirmDelete() {
    setDeleting(true);
    try {
      await deleteAccount();
      setUser(null);
    } catch (err: any) {
      Alert.alert(
        'Could not delete account',
        err?.message || 'Something went wrong. Please try again or contact support@settleinpeace.com.'
      );
    } finally {
      setDeleting(false);
    }
  }

  function handleDeleteAccount() {
    Alert.alert(
      'Delete account?',
      'This permanently deletes your Settle In Peace account and associated debt data. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: confirmDelete },
      ]
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Profile</Text>

      <Card>
        <Text style={styles.label}>Name</Text>
        <Text style={styles.value}>{getDisplayName(user)}</Text>

        <Text style={[styles.label, styles.labelSpacing]}>Email</Text>
        <Text style={styles.value}>{user?.email || 'Not signed in'}</Text>

        <Text style={[styles.label, styles.labelSpacing]}>Phone</Text>
        <Text style={styles.value}>{user?.phone || 'Not added'}</Text>

        <Text style={[styles.label, styles.labelSpacing]}>Role</Text>
        <Text style={styles.value}>{user?.role || 'customer'}</Text>

        {profileNotice ? <Text style={styles.notice}>{profileNotice}</Text> : null}
        {profileError ? <Text style={styles.error}>{profileError}</Text> : null}

        {editing ? (
          <View style={styles.editForm}>
            <Input label="First name" value={firstName} onChangeText={setFirstName} placeholder="Jane" />
            <Input label="Last name" value={lastName} onChangeText={setLastName} placeholder="Doe" />
            <Input label="Phone" value={phone} onChangeText={setPhone} placeholder="+1 555 123 4567" keyboardType="phone-pad" />
            <Button title={saving ? 'Saving...' : 'Save profile'} onPress={handleSaveProfile} disabled={saving} />
            <View style={{ height: 8 }} />
            <Button title="Cancel" onPress={() => setEditing(false)} variant="outline" disabled={saving} />
          </View>
        ) : (
          <View style={styles.editButton}>
            <Button title="Edit profile" onPress={startEditing} variant="outline" />
          </View>
        )}
      </Card>

      <Card>
        <Text style={styles.label}>Community</Text>
        <Button title="Community Q&A" onPress={() => nav.navigate('Questions')} variant="outline" />
        <View style={{ height: 8 }} />
        {FEATURES.coaching && (
          <>
            <Button title="Coaching — budgets & goals" onPress={() => nav.navigate('Coaching')} variant="outline" />
            <View style={{ height: 8 }} />
          </>
        )}
        <Button title="Settings & sessions" onPress={() => nav.navigate('Settings')} variant="outline" />
      </Card>

      <Button title="Log Out" onPress={handleLogout} variant="outline" />

      <View style={styles.deleteWrap}>
        <Button
          title={deleting ? 'Deleting...' : 'Delete Account'}
          onPress={handleDeleteAccount}
          variant="outline"
          disabled={deleting}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 16,
  },
  label: {
    fontSize: 13,
    color: colors.textMuted,
    marginBottom: 4,
  },
  labelSpacing: {
    marginTop: 16,
  },
  value: {
    fontSize: 17,
    fontWeight: '600',
    color: colors.text,
  },
  editButton: {
    marginTop: 16,
  },
  editForm: {
    marginTop: 16,
  },
  notice: {
    color: colors.primary,
    marginTop: 12,
    fontSize: 13,
  },
  error: {
    color: colors.danger,
    marginTop: 12,
    fontSize: 13,
  },
  deleteWrap: {
    marginTop: 12,
  },
});
