import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createIncident } from '../api/incidents';
import { TESTIDS } from '../testids';
import { saveSession } from '../session';

export function HomePage() {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!name.trim()) {
      setError('Enter your name.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { incident, participant, sessionToken } = await createIncident(title, name, role);
      saveSession(incident.id, { participantId: participant.id, sessionToken });
      navigate(`/i/${incident.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={submit}>
        <h1>Start a live incident</h1>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          You get a link to share with anyone responding. No account needed, for you or them.
        </p>
        <label>
          Incident title
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Tank 3 fire"
            data-testid={TESTIDS.homeTitleInput}
          />
        </label>
        <label>
          Your name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Jay Patel"
            data-testid={TESTIDS.homeNameInput}
          />
        </label>
        <label>
          Your role (optional)
          <input
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="Site operator"
            data-testid={TESTIDS.homeRoleInput}
          />
        </label>
        {error && (
          <div className="auth-error" data-testid={TESTIDS.homeError}>
            {error}
          </div>
        )}
        <button type="submit" className="btn btn-primary" disabled={busy} data-testid={TESTIDS.homeCreateButton}>
          {busy ? 'Starting…' : 'Start incident'}
        </button>
        <a className="auth-link" href="/cockpit">
          Open the raw Cockpit demo instead →
        </a>
      </form>
    </div>
  );
}
