import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { User } from '../../types';

export function AccountSwitchForm({ user, onClose }: { user: User; onClose: () => void }) {
  const { switchUser } = useApp();
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);

  return (
    <form className="space-y-2 p-2 text-xs" onSubmit={async event => {
      event.preventDefault();
      setPending(true);
      try {
        if (await switchUser(user.id, password)) onClose();
      } finally {
        setPassword('');
        setPending(false);
      }
    }}>
      <label className="block">
        Password for {user.name}
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={event => setPassword(event.target.value)}
          required
          className="mt-1 block w-full rounded border border-zinc-300 bg-transparent p-1.5 dark:border-zinc-600"
        />
      </label>
      <button type="submit" className="mr-2 rounded bg-blue-600 px-2 py-1 text-white" disabled={pending || !password}>Switch account</button>
      <button type="button" onClick={onClose} disabled={pending}>Cancel</button>
    </form>
  );
}
