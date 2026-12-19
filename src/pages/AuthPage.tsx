import { useState } from 'react';
import { UserCheck, Store, BarChart3, ArrowRight } from 'lucide-react';
import type { DeliveryLocation, User } from '../types';
import { apiRequest, setAuthToken } from '../lib/api';
import { BrandLogo } from '../components/BrandLogo';
import { GoogleMapLocationPicker } from '../components/GoogleMapLocationPicker';

interface AuthPageProps {
  deliveryLocation: DeliveryLocation;
  onChangeDeliveryLocation: (loc: DeliveryLocation) => void;
  onAuthenticated: (user: User) => void;
  onNotify: (tone: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

export function AuthPage({ deliveryLocation, onChangeDeliveryLocation, onAuthenticated, onNotify }: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Login form
  const [email, setEmail] = useState('aarav@bti.edu.in');
  const [password, setPassword] = useState('Student@123');

  // Register form
  const [name, setName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [studentId, setStudentId] = useState('');
  const [referralCodeUsed, setReferralCodeUsed] = useState('');

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAuthToken(res.token);
      onNotify('success', `Welcome back, ${res.user.name.split(' ')[0]}`);
      onAuthenticated(res.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email: regEmail,
          password: regPassword,
          deliveryLocation,
          studentId: studentId || undefined,
          referralCodeUsed: referralCodeUsed || undefined,
        }),
      });
      setAuthToken(res.token);
      onNotify('success', 'Student account verified (demo)', 'You can now create or join hostel groups.');
      onAuthenticated(res.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (demoEmail: string, demoPassword: string) => {
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: demoEmail, password: demoPassword }),
      });
      setAuthToken(res.token);
      onNotify('success', `Signed in as ${res.user.name}`);
      onAuthenticated(res.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 lg:py-14">
      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Left: Auth Form */}
        <div className="lg:col-span-7 cb-card p-6 sm:p-8">
          <div className="flex items-center gap-1 p-1 bg-[#F3EFEA] rounded-lg w-fit mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`px-4 py-1.5 text-sm font-semibold rounded-md transition-colors ${
                mode === 'login' ? 'bg-white text-[#1C1917] shadow-sm' : 'text-[#665F57]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`px-4 py-1.5 text-sm font-semibold rounded-md transition-colors ${
                mode === 'register' ? 'bg-white text-[#1C1917] shadow-sm' : 'text-[#665F57]'
              }`}
            >
              Student Register
            </button>
          </div>

          <div className="mb-5">
            <BrandLogo size="sm" />
          </div>
          <h1 className="text-2xl font-bold text-[#1C1917]">
            {mode === 'login' ? 'Sign in to Swiggy CampusBite' : 'Verify your campus account'}
          </h1>
          <p className="text-sm text-[#665F57] mt-1">
            {mode === 'login'
              ? 'Access hostel group orders, restaurant partner controls, or admin economics.'
              : 'Demo verification is granted immediately so you can test group ordering.'}
          </p>

          {error && (
            <div className="mt-4 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#B91C1C]">
              {error}
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8E3DC] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                  placeholder="you@bti.edu.in"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8E3DC] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                  placeholder="••••••••"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-lg bg-[#FC8019] hover:bg-[#E56E0C] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="mt-6 space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">
                    Full Name
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Kabir Menon"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8E3DC] text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">
                    Campus Email
                  </label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="kabir@bti.edu.in"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8E3DC] text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                  />
                </div>
              </div>

              <GoogleMapLocationPicker
                value={deliveryLocation}
                onChange={onChangeDeliveryLocation}
                heightClass="h-52"
                label="Pin Your Delivery Location on Google Maps"
              />

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">
                    Student ID (Demo)
                  </label>
                  <input
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="BTI26901"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8E3DC] text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">
                    Referral Code (Optional)
                  </label>
                  <input
                    value={referralCodeUsed}
                    onChange={(e) => setReferralCodeUsed(e.target.value)}
                    placeholder="CBAAR10"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8E3DC] text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">
                  Create Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8E3DC] text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-lg bg-[#FC8019] hover:bg-[#E56E0C] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                {loading ? 'Creating account...' : 'Register & Verify Campus'}
              </button>
            </form>
          )}
        </div>

        {/* Right: Quick Demo Role Logins */}
        <div className="lg:col-span-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#1C1917] px-1">
            Quick Demo Access (Judges & Reviewers)
          </h2>

          {[
            {
              icon: UserCheck,
              title: 'Student Account',
              subtitle: 'Aarav Sharma · BTI Bengaluru · Block A',
              email: 'aarav@bti.edu.in',
              pass: 'Student@123',
            },
            {
              icon: Store,
              title: 'Restaurant Partner',
              subtitle: 'Paradise Biryani · Menu & Incoming Groups',
              email: 'partner@paradise.demo',
              pass: 'Partner@123',
            },
            {
              icon: BarChart3,
              title: 'Swiggy Admin',
              subtitle: 'Unit Economics, Profitability & Policies',
              email: 'admin@swiggy.demo',
              pass: 'Admin@123',
            },
          ].map((acc) => {
            const Icon = acc.icon;
            return (
              <button
                key={acc.email}
                type="button"
                disabled={loading}
                onClick={() => quickLogin(acc.email, acc.pass)}
                className="w-full cb-card cb-card-interactive p-4 text-left flex items-center gap-3.5 cursor-pointer"
              >
                <div className="w-10 h-10 rounded-lg bg-[#FFF4EB] text-[#FC8019] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-[#1C1917]">{acc.title}</p>
                  <p className="text-xs text-[#665F57] truncate">{acc.subtitle}</p>
                  <p className="text-[11px] font-mono text-[#665F57] mt-1">
                    {acc.email} / {acc.pass}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-[#665F57] shrink-0" />
              </button>
            );
          })}

          <p className="text-xs text-[#665F57] px-1 pt-2 leading-relaxed">
            All passwords are hashed with bcrypt on the backend. Session tokens are signed JWTs held
            in browser memory only.
          </p>
        </div>
      </div>
    </div>
  );
}
