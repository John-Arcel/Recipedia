import { useState, type FormEvent } from 'react';
import { LogOut, Trash2 } from 'lucide-react';
import type { UserProfile } from '../types.ts';
import { ConfirmDialog } from './Toast.tsx';

interface SettingsPageProps {
  user: UserProfile;
  onUpdateName: (name: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
}

export function SettingsPage({
  user,
  onUpdateName,
  onLogout,
  onDeleteAccount,
}: SettingsPageProps) {
  const [name, setName] = useState(user.name);
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return;
    setSaving(true);
    try {
      await onUpdateName(name.trim());
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-8">
      <div className="border-b border-[#E5DEC9] pb-5">
        <p className="text-xs uppercase tracking-widest text-[#4A5D3F] font-medium">
          Account
        </p>
        <h1 className="mt-1.5 font-serif text-3xl font-semibold text-[#221F1B]">
          Settings
        </h1>
        <p className="mt-1 text-sm text-[#5C554B]">
          Manage your cookbook profile and session preferences.
        </p>
      </div>

      <section className="bg-white border border-[#E5DEC9] rounded-xl p-6">
        <h2 className="font-serif text-xl font-semibold text-[#221F1B]">
          Profile Details
        </h2>
        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="settings-name"
              className="block text-sm font-medium text-[#221F1B] mb-1.5"
            >
              Display Name
            </label>
            <input
              id="settings-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E5DEC9] rounded-lg focus:outline-none focus:border-[#4A5D3F]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#221F1B] mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              disabled
              value={user.email}
              className="w-full px-3.5 py-2 text-sm bg-[#F3EFE7] border border-[#E5DEC9] rounded-lg text-[#5C554B]"
            />
          </div>

          <p className="text-xs text-[#5C554B]">
            Member since {new Date(user.createdAt).toLocaleDateString()}
          </p>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving || name.trim() === user.name}
              className="px-5 py-2 text-sm font-medium text-white bg-[#4A5D3F] hover:bg-[#3D4E33] rounded-lg cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Update Profile'}
            </button>
          </div>
        </form>
      </section>

      <section className="bg-white border border-[#E5DEC9] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-lg font-semibold text-[#221F1B]">
            Session
          </h2>
          <p className="text-sm text-[#5C554B]">
            Sign out of Recipedia on this browser.
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#221F1B] bg-[#F3EFE7] hover:bg-[#E5DEC9] rounded-lg cursor-pointer shrink-0"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </section>

      <section className="bg-white border border-[#B56345]/35 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-lg font-semibold text-[#221F1B]">
            Delete Account
          </h2>
          <p className="text-sm text-[#5C554B]">
            Permanently remove your profile, custom recipes, inventory, and favorites.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDeleteOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#B56345] hover:bg-[#9C5236] rounded-lg cursor-pointer shrink-0"
        >
          <Trash2 className="w-4 h-4" />
          <span>Delete Account</span>
        </button>
      </section>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete your Recipedia account?"
        message="This will permanently delete your profile, personal recipes, kitchen inventory, and saved favorites. This cannot be undone."
        confirmLabel="Delete Permanently"
        busy={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={async () => {
          setDeleting(true);
          try {
            await onDeleteAccount();
          } finally {
            setDeleting(false);
          }
        }}
      />
    </div>
  );
}
