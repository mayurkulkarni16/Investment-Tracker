import { useEffect, useState } from 'react';
import { authApi } from '../api/auth';

let cached: Promise<boolean> | null = null;

// Servers that predate /auth/config are treated as allowing sign-up; the
// server still enforces its own setting when the form is submitted.
function loadSignupEnabled(): Promise<boolean> {
  cached ??= authApi.getConfig().then(
    res => res.data.signupEnabled !== false,
    () => { cached = null; return true; },
  );
  return cached;
}

/** Whether this server accepts new sign-ups; null while loading. */
export function useSignupEnabled(): boolean | null {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    loadSignupEnabled().then(value => { if (active) setEnabled(value); });
    return () => { active = false; };
  }, []);
  return enabled;
}
