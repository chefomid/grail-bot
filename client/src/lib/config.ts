const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_KEY?.trim();
const forceDemo = import.meta.env.VITE_DEMO_MODE === 'true';

const looksLikePlaceholder =
  !url ||
  !key ||
  url.includes('your-project-id') ||
  key.includes('your-anon');

/** Runs locally in the browser with data saved on this PC (no cloud database). */
export const isDemoMode = forceDemo || looksLikePlaceholder;