'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { storeAuth } from '@/lib/authUtils';

const BACKUP_KEY = 'settle_auth_token_backup';
const USER_BACKUP_KEY = 'settle_user_data_backup';

/**
 * Support-impersonation interstitial. Receives the short-lived token in the
 * URL hash (never sent to the server or logged), backs up the admin's own
 * session once, installs the impersonated session, and enters the dashboard.
 */
export default function ImpersonatePage() {
  const router = useRouter();
  const [error, setError] = useState('');

  useEffect(() => {
    const hash = window.location.hash || '';
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const token = params.get('token');
    const userJson = params.get('user');

    if (!token) {
      setError('Missing impersonation token. Start again from the admin user picker.');
      return;
    }

    try {
      const user = userJson ? JSON.parse(decodeURIComponent(userJson)) : null;

      // Back up the admin session only if no backup exists yet — chained
      // impersonations must not overwrite the original admin credentials.
      const existingToken = localStorage.getItem('settle_auth_token');
      const existingUser = localStorage.getItem('settle_user_data');
      if (!localStorage.getItem(BACKUP_KEY) && existingToken) {
        localStorage.setItem(BACKUP_KEY, existingToken);
        if (existingUser) localStorage.setItem(USER_BACKUP_KEY, existingUser);
      }

      // No refresh token on purpose: impersonation sessions expire with the
      // 30-minute access token and cannot be renewed.
      localStorage.removeItem('settle_refresh_token');
      storeAuth(token, user);
      router.replace('/dashboard');
    } catch {
      setError('Could not start the support session. Start again from the admin user picker.');
    }
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950 text-gray-100">
      <div className="text-center max-w-md px-6">
        {error ? (
          <>
            <p className="text-red-400 mb-4">{error}</p>
            <a href="/admin/users" className="text-blue-400 underline">Back to user picker</a>
          </>
        ) : (
          <p className="text-gray-300">Starting support session…</p>
        )}
      </div>
    </div>
  );
}
