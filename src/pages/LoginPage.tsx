import { useState, type FormEvent } from 'react';
import { Lock, Shield } from 'lucide-react';
import { authService } from '../services/authService';

interface LoginPageProps {
  notice?: string;
  onLogin: () => void;
}

export default function LoginPage({ notice, onLogin }: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await authService.login(username, password);
      setPassword('');
      onLogin();
    } catch (err) {
      const rejected = err instanceof Error && /^API Error: 40[013] /.test(err.message);
      setError(rejected ? 'Invalid username or password.' : 'Sign-in is unavailable. Please try again later.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-screen flex items-center justify-center" style={{ background: '#d4d0c8', fontFamily: 'Tahoma, sans-serif' }}>
      <form onSubmit={handleSubmit} className="ehr-panel w-80" aria-labelledby="login-title">
        <div className="ehr-header flex items-center space-x-1">
          <Lock className="w-3.5 h-3.5" />
          <h1 id="login-title" className="text-[12px] font-bold">CogHealth EHR — Sign In</h1>
        </div>
        <div className="p-3 space-y-2">
          {notice && <p role="status" className="text-[11px] text-gray-700">{notice}</p>}
          <div>
            <label htmlFor="login-username" className="ehr-label block mb-1">Username</label>
            <input
              id="login-username"
              className="ehr-input w-full"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>
          <div>
            <label htmlFor="login-password" className="ehr-label block mb-1">Password</label>
            <input
              id="login-password"
              type="password"
              className="ehr-input w-full"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {error && <p role="alert" className="text-[11px] text-red-600">{error}</p>}
          <button type="submit" className="ehr-button ehr-button-primary w-full" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign In'}
          </button>
          <p className="flex items-center space-x-1 text-[10px] text-gray-500">
            <Shield className="w-3 h-3" />
            <span>Authorized use only. Access to PHI is logged.</span>
          </p>
        </div>
      </form>
    </div>
  );
}
