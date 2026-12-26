import { isDemoMode } from '../../lib/config';
import { APP_NAME } from '../../lib/theme';

export default function DemoModeBanner() {
  if (!isDemoMode) return null;

  return (
    <div
      className="fixed top-0 left-0 right-0 z-50 px-4 py-2 text-center text-xs font-medium"
      style={{
        background: 'linear-gradient(90deg, rgba(37,99,235,0.25) 0%, rgba(14,165,233,0.2) 100%)',
        borderBottom: '1px solid rgba(37, 99, 235, 0.35)',
        color: '#e0f2fe',
      }}
    >
      Demo mode — {APP_NAME} is running on this computer only (no Supabase). Sign in with any email and password.
      Add <code className="mx-1 opacity-90">client/.env</code> to connect a real database.
    </div>
  );
}