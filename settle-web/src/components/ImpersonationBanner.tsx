'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getStoredToken } from '@/lib/authUtils';

const BACKUP_KEY = 'settle_auth_token_backup';
const USER_BACKUP_KEY = 'settle_user_data_backup';

function decodePayload(token: string): any {
  try {
    const part = token.split('.')[1];
    return JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
  } catch {
    return null;
  }
}

/**
 * Renders a fixed amber banner when the current session is an admin
 * support-impersonation session (JWT carries impersonatedBy). Exit restores
 * the admin's own backed-up session and returns to the user picker.
 */
export default function ImpersonationBanner() {
  const router = useRouter();
  const [impersonating, setImpersonating] = useState(false);
  const [email, setEmail] = useState('');

  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;
    const payload = decodePayload(token);
    if (payload?.impersonatedBy) {
      setImpersonating(true);
      setEmail(payload.email || '');
    }
  }, []);

  if (!impersonating) return null;

  const exit = () => {
    const backup = localStorage.getItem(BACKUP_KEY);
    const userBackup = localStorage.getItem(USER_BACKUP_KEY);
    if (backup) {
      localStorage.setItem('settle_auth_token', backup);
      localStorage.removeItem(BACKUP_KEY);
    } else {
      localStorage.removeItem('settle_auth_token');
    }
    if (userBackup) {
      localStorage.setItem('settle_user_data', userBackup);
      localStorage.removeItem(USER_BACKUP_KEY);
    } else {
      localStorage.removeItem('settle_user_data');
    }
    router.push('/admin/users');
  };

  return (
    <div className="fixed top-0 left-0 right-0 z-50 bg-amber-400 text-amber-950 px-4 py-2 flex items-center justify-center gap-4 text-sm font-medium shadow-md">
      <span>
        Admin support session — viewing account <strong>{email}</strong> exactly as the user sees it.
        Actions are audit-logged.
      </span>
      <button
        onClick={exit}
        className="px-3 py-1 bg-amber-950 text-amber-100 rounded font-semibold hover:bg-amber-900"
      >
        Exit support session
      </button>
    </div>
  );
}
