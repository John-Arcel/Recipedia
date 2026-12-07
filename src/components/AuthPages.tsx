import { useState, type FormEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface AuthPagesProps {
  mode: 'login' | 'register';
  onSwitchMode: (mode: 'login' | 'register') => void;
  onBackHome: () => void;
  onSuccess: () => void;
}

export function AuthPages({
  mode,
  onSwitchMode,
  onBackHome,
  onSuccess,
}: AuthPagesProps) {
  const { login, register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register' && name.trim().length < 2) {
      setError('Please enter your name (at least 2 characters).');
      return;
    }
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        await register(name.trim(), email.trim(), password);
      } else {
        await login(email.trim(), password);
      }
      onSuccess();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#221F1B] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Form Column */}
      <div className="lg:col-span-6 flex flex-col justify-between p-6 sm:p-10 lg:p-16">
        <div>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-sm text-[#5C554B] hover:text-[#221F1B] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Recipedia</span>
          </button>
        </div>

        <div className="max-w-md w-full mx-auto py-10">
          <span className="font-serif text-2xl font-semibold text-[#221F1B]">
            Recipedia
          </span>
          <h1 className="mt-6 font-serif text-3xl font-semibold text-[#221F1B]">
            {mode === 'login' ? 'Welcome back to your kitchen' : 'Start your personal cookbook'}
          </h1>
          <p className="mt-2 text-sm text-[#5C554B]">
            {mode === 'login'
              ? 'Sign in with your email address and password.'
              : 'Create your account in seconds—no email verification required.'}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 px-4 py-3 rounded-lg bg-[#B56345]/10 border border-[#B56345]/30 text-sm text-[#8F4329]"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-sm font-medium text-[#221F1B] mb-1.5"
                >
                  Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Clara Bennett"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E5DEC9] rounded-lg focus:outline-none focus:border-[#4A5D3F]"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-sm font-medium text-[#221F1B] mb-1.5"
              >
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E5DEC9] rounded-lg focus:outline-none focus:border-[#4A5D3F]"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-sm font-medium text-[#221F1B] mb-1.5"
              >
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E5DEC9] rounded-lg focus:outline-none focus:border-[#4A5D3F]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full mt-2 py-2.5 px-4 text-sm font-medium text-white bg-[#4A5D3F] hover:bg-[#3D4E33] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting
                ? mode === 'login'
                  ? 'Signing in...'
                  : 'Creating account...'
                : mode === 'login'
                ? 'Sign In'
                : 'Create Account'}
            </button>
          </form>

          <p className="mt-6 text-sm text-[#5C554B] text-center">
            {mode === 'login' ? "Don't have a cookbook yet? " : 'Already have an account? '}
            <button
              type="button"
              onClick={() => {
                setError(null);
                onSwitchMode(mode === 'login' ? 'register' : 'login');
              }}
              className="font-medium text-[#4A5D3F] hover:underline cursor-pointer"
            >
              {mode === 'login' ? 'Get Started' : 'Sign In'}
            </button>
          </p>
        </div>

        <p className="text-xs text-[#5C554B]">
          Your recipes and kitchen inventory stay private to your account.
        </p>
      </div>

      {/* Right Editorial Food Image Column */}
      <div className="hidden lg:block lg:col-span-6 relative bg-[#F3EFE7] border-l border-[#E5DEC9]">
        <img
          src="/src/assets/images/recipe_shakshuka_skillet_1796636461913.jpg"
          alt="Cast-iron skillet shakshuka with poached eggs and toasted sourdough"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#221F1B]/75 via-[#221F1B]/20 to-transparent flex items-end p-12">
          <div className="max-w-md text-white">
            <p className="font-serif text-2xl leading-snug">
              &ldquo;Cooking becomes effortless when your recipes and your kitchen shelf speak the same language.&rdquo;
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
