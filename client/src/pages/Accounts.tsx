import { useState } from 'react';
import { useAppContext, RetailAccountRow } from '../context/AppContext';
import { Trash2, Plus } from 'lucide-react';

const SITE_OPTIONS = [
  { id: 'shopify', label: 'Shopify' },
  { id: 'mock', label: 'Mock (dev)' },
  { id: 'nike-snkrs', label: 'Nike SNKRS' },
];

export default function Accounts() {
  const { retailAccounts, addRetailAccount, deleteRetailAccount } = useAppContext();
  const [label, setLabel] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [siteModuleId, setSiteModuleId] = useState('shopify');
  const [saving, setSaving] = useState(false);

  const handleAdd = async () => {
    if (!label.trim() || !email.trim() || !password) return;
    setSaving(true);
    try {
      await addRetailAccount({ label: label.trim(), email: email.trim(), siteModuleId, password });
      setLabel('');
      setEmail('');
      setPassword('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-xl font-bold text-foreground">Accounts</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Retail logins per site. Passwords live in the desktop vault (browser demo uses an insecure local stub).
        </p>
      </div>

      <div className="card p-4 space-y-3 max-w-xl">
        <h2 className="text-sm font-semibold text-foreground">Add account</h2>
        <div className="grid gap-3">
          <input className="form-input" placeholder="Label" value={label} onChange={(e) => setLabel(e.target.value)} />
          <select className="form-input" value={siteModuleId} onChange={(e) => setSiteModuleId(e.target.value)}>
            {SITE_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>{o.label}</option>
            ))}
          </select>
          <input className="form-input" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="form-input" type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" className="btn-primary inline-flex items-center gap-2 w-fit text-xs" disabled={saving} onClick={handleAdd}>
            <Plus className="w-3.5 h-3.5" /> Save account
          </button>
        </div>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted-foreground border-b border-white/10">
              <th className="p-3">Label</th>
              <th className="p-3">Site</th>
              <th className="p-3">Email</th>
              <th className="p-3">Session</th>
              <th className="p-3 w-12" />
            </tr>
          </thead>
          <tbody>
            {retailAccounts.map((a: RetailAccountRow) => (
              <tr key={a.id} className="border-b border-white/5">
                <td className="p-3 font-medium">{a.label}</td>
                <td className="p-3">{a.siteModuleId}</td>
                <td className="p-3">{a.email}</td>
                <td className="p-3 capitalize">{a.sessionStatus}</td>
                <td className="p-3">
                  <button type="button" className="text-red-400 hover:text-red-300" onClick={() => deleteRetailAccount(a.id)} aria-label="Delete">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
            {!retailAccounts.length && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-muted-foreground">No retail accounts yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}