'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getStoredToken, getStoredUser } from '@/lib/authUtils';
import { API_URL } from '@/lib/apiUrl';

interface User {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  role: string;
  createdAt?: string;
}

export default function AdminUsersPage() {
  const router = useRouter();
  const [users, setUsers] = useState<User[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmUser, setConfirmUser] = useState<User | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    const token = getStoredToken();
    const parsed = getStoredUser();
    if (!token || !parsed || parsed.role !== 'admin') {
      router.push('/login');
      return;
    }
    loadUsers(token, '');
  }, [router]);

  const loadUsers = async (token: string, q: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_URL}/admin/users/search?q=${encodeURIComponent(q)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to load users');
      setUsers(await res.json());
    } catch (err: any) {
      setError(err?.message || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const token = getStoredToken();
    if (token) loadUsers(token, query);
  };

  const startSupportSession = async () => {
    if (!confirmUser) return;
    const token = getStoredToken();
    if (!token) return;
    setStarting(true);
    setError('');
    try {
      const res = await fetch(`${API_URL}/admin/users/${confirmUser.id}/impersonate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.message || 'Could not start support session');
      }
      const data = await res.json();
      const userParam = encodeURIComponent(JSON.stringify(data.user));
      window.open(`/auth/impersonate#token=${data.accessToken}&user=${userParam}`, '_blank');
      setConfirmUser(null);
    } catch (err: any) {
      setError(err?.message || 'Could not start support session');
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <h1 className="text-2xl font-bold mb-1">User Support Access</h1>
      <p className="text-sm text-gray-400 mb-5">
        View a user's account exactly as they see it to help when they're stuck.
        Sessions last 30 minutes, cannot be renewed, and every one is audit-logged.
      </p>

      <form onSubmit={onSearch} className="flex gap-2 mb-5">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by email or name…"
          className="flex-1 px-3 py-2 rounded bg-gray-900 border border-gray-700 text-gray-100"
        />
        <button type="submit" className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded font-semibold">
          Search
        </button>
      </form>

      {error && <p className="text-red-400 mb-4">{error}</p>}
      {loading ? (
        <p className="text-gray-400">Loading…</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-400 border-b border-gray-800">
              <th className="py-2 pr-4">Email</th>
              <th className="py-2 pr-4">Name</th>
              <th className="py-2 pr-4">Role</th>
              <th className="py-2 pr-4">Joined</th>
              <th className="py-2" />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-gray-800/50">
                <td className="py-2 pr-4">{u.email}</td>
                <td className="py-2 pr-4">{[u.firstName, u.lastName].filter(Boolean).join(' ') || '—'}</td>
                <td className="py-2 pr-4">{u.role}</td>
                <td className="py-2 pr-4">{u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—'}</td>
                <td className="py-2 text-right">
                  {u.role === 'admin' ? (
                    <span className="text-gray-500 text-xs">admins cannot be viewed</span>
                  ) : (
                    <button
                      onClick={() => setConfirmUser(u)}
                      className="px-3 py-1 bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded hover:bg-amber-500/30"
                    >
                      View as user
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {users.length === 0 && (
              <tr><td colSpan={5} className="py-6 text-center text-gray-500">No users found.</td></tr>
            )}
          </tbody>
        </table>
      )}

      {confirmUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="bg-gray-900 border border-gray-700 rounded-lg p-6 max-w-md w-full mx-4">
            <h2 className="text-lg font-bold mb-2">Start support session?</h2>
            <p className="text-sm text-gray-300 mb-4">
              You will see <strong>{confirmUser.email}</strong>'s account exactly as they do, in a new tab.
              The session expires in 30 minutes, cannot access passkey-gated credit data,
              and is recorded in the audit log.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setConfirmUser(null)}
                className="px-4 py-2 rounded border border-gray-600 text-gray-300 hover:bg-gray-800"
                disabled={starting}
              >
                Cancel
              </button>
              <button
                onClick={startSupportSession}
                disabled={starting}
                className="px-4 py-2 rounded bg-amber-500 text-amber-950 font-semibold hover:bg-amber-400 disabled:opacity-50"
              >
                {starting ? 'Starting…' : 'View as this user'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
