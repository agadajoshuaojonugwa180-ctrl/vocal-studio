import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Users,
  CreditCard,
  Settings,
  Activity,
  Coins,
  CheckCircle2,
  AlertCircle,
  ToggleLeft,
  ToggleRight,
  Key,
  Building,
  RefreshCw,
  TrendingUp,
  FileText
} from 'lucide-react';
import { User, PricingPackage, SystemConfig } from '../types/index.js';
import { api } from '../lib/api.js';

interface AdminDashboardProps {
  currentUser: User | null;
  onRefreshUser: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUser,
  onRefreshUser
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'packages' | 'providers' | 'payments' | 'audit'>('overview');
  const [overview, setOverview] = useState<any | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [packages, setPackages] = useState<PricingPackage[]>([]);
  const [settings, setSettings] = useState<any | null>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Credit adjustment modal
  const [adjustingUser, setAdjustingUser] = useState<User | null>(null);
  const [creditAmount, setCreditAmount] = useState<number>(50000);
  const [creditReason, setCreditReason] = useState('Executive grant');

  // Provider credentials form
  const [googleTtsKey, setGoogleTtsKey] = useState('');
  const [paystackSecret, setPaystackSecret] = useState('');
  const [flutterwaveSecret, setFlutterwaveSecret] = useState('');

  // Rules
  const [trialCredits, setTrialCredits] = useState(5000);
  const [maxWordsPerJob, setMaxWordsPerJob] = useState(5000);
  const [costPer100Chars, setCostPer100Chars] = useState(10);

  useEffect(() => {
    loadAllAdminData();
  }, []);

  const loadAllAdminData = async () => {
    try {
      setLoading(true);
      const [ov, us, pk, st, al] = await Promise.all([
        api.getAdminOverview(),
        api.getAdminUsers(),
        api.getPackages(),
        api.getAdminSettings(),
        api.getAdminAuditLogs()
      ]);
      setOverview(ov);
      setUsers(us.users);
      setPackages(pk.packages);
      setSettings(st);
      setAuditLogs(al.logs);

      if (st.config) {
        setTrialCredits(st.config.trialCredits || 5000);
        setMaxWordsPerJob(st.config.maxWordsPerJob || 5000);
        setCostPer100Chars(st.config.creditCostPer100Chars || 10);
      }
    } catch (e: any) {
      setStatusMessage(`Failed to load admin data: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleAdjustCredits = async () => {
    if (!adjustingUser) return;
    try {
      await api.adjustUserCredits(adjustingUser.id, creditAmount, creditReason);
      setStatusMessage(`Adjusted credits for ${adjustingUser.name}: ${creditAmount > 0 ? '+' : ''}${creditAmount}`);
      setAdjustingUser(null);
      loadAllAdminData();
      onRefreshUser();
    } catch (e: any) {
      setStatusMessage(`Failed: ${e.message}`);
    }
  };

  const handleToggleUnlimited = async (user: User) => {
    try {
      await api.toggleUnlimitedUser(user.id, !user.isUnlimited);
      setStatusMessage(`Toggled unlimited credits mode for ${user.name}`);
      loadAllAdminData();
      onRefreshUser();
    } catch (e: any) {
      setStatusMessage(`Failed: ${e.message}`);
    }
  };

  const handleSaveSettings = async () => {
    try {
      const payload: any = {
        trialCredits,
        maxWordsPerJob,
        creditCostPer100Chars: costPer100Chars
      };
      if (googleTtsKey) payload.googleCloudTtsApiKey = googleTtsKey;
      if (paystackSecret) payload.paystackSecretKey = paystackSecret;
      if (flutterwaveSecret) payload.flutterwaveSecretKey = flutterwaveSecret;

      await api.updateAdminSettings(payload);
      setStatusMessage('Settings and API credentials updated securely on server.');
      setGoogleTtsKey('');
      setPaystackSecret('');
      setFlutterwaveSecret('');
      loadAllAdminData();
    } catch (e: any) {
      setStatusMessage(`Failed to save settings: ${e.message}`);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 p-6 rounded-2xl border border-slate-800">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>PROTECTED EXECUTIVE CONSOLE</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight mt-1">
            Global Voice Studio Administrator
          </h2>
          <p className="text-xs text-slate-400">
            Server-side system controls, owner credit allocation, speech provider credentials, and payment gateways.
          </p>
        </div>

        <button
          onClick={loadAllAdminData}
          className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 self-start sm:self-auto"
          title="Refresh metrics"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {statusMessage && (
        <div className="p-3 bg-slate-900 border border-emerald-500/40 rounded-xl text-xs text-emerald-300 flex items-center justify-between">
          <span>{statusMessage}</span>
          <button onClick={() => setStatusMessage(null)} className="text-slate-400 hover:text-white">✕</button>
        </div>
      )}

      {/* Admin Tabs */}
      <div className="flex items-center gap-1.5 border-b border-slate-800 overflow-x-auto pb-2">
        {[
          { id: 'overview', label: 'System Metrics', icon: Activity },
          { id: 'users', label: 'User & Credit Management', icon: Users },
          { id: 'providers', label: 'Speech Provider Keys', icon: Key },
          { id: 'payments', label: 'Payments & Merchant Setup', icon: Building },
          { id: 'audit', label: 'Audit Trail', icon: FileText }
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition-colors ${
                activeTab === tab.id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
              <span className="text-xs text-slate-400">Total Generation Jobs</span>
              <div className="text-2xl font-mono font-bold text-white">{overview.totalJobs}</div>
              <p className="text-[11px] text-emerald-400 font-semibold">{overview.completedJobs} Completed</p>
            </div>

            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
              <span className="text-xs text-slate-400">Words Synthesized</span>
              <div className="text-2xl font-mono font-bold text-white">
                {overview.totalWordsSynthesized?.toLocaleString()}
              </div>
              <p className="text-[11px] text-slate-400">Across all voice models</p>
            </div>

            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
              <span className="text-xs text-slate-400">Total Revenue (USD)</span>
              <div className="text-2xl font-mono font-bold text-emerald-400">
                ${overview.totalRevenueUSD?.toLocaleString()}
              </div>
              <p className="text-[11px] text-slate-400">{overview.totalOrders} total orders</p>
            </div>

            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
              <span className="text-xs text-slate-400">Total Revenue (NGN)</span>
              <div className="text-2xl font-mono font-bold text-emerald-400">
                ₦{overview.totalRevenueNGN?.toLocaleString()}
              </div>
              <p className="text-[11px] text-slate-400">Via Paystack / Flutterwave</p>
            </div>
          </div>

          {/* Provider status cards */}
          <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Integrated Speech Engines
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {overview.providers?.map((p: any) => (
                <div key={p.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-white text-xs">{p.name}</h4>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        p.isConfigured
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                          : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                      }`}
                    >
                      {p.isConfigured ? 'READY' : 'SETUP REQUIRED'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">{p.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: USER MANAGEMENT */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden shadow-xl">
            <div className="p-4 bg-slate-950/60 border-b border-slate-800 flex items-center justify-between text-xs text-slate-400 font-bold uppercase tracking-wider">
              <span>Registered Accounts ({users.length})</span>
              <span>Owner & Client Credit Controls</span>
            </div>

            <div className="divide-y divide-slate-800">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-white text-sm">{u.name}</h4>
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-300">
                        {u.role.toUpperCase()}
                      </span>
                      {u.isUnlimited && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-500/20 text-teal-300 border border-teal-500/40">
                          OWNER UNLIMITED MODE
                        </span>
                      )}
                    </div>
                    <p className="text-slate-400 text-xs mt-0.5">{u.email}</p>
                    <p className="font-mono text-emerald-400 font-bold text-xs mt-1">
                      Balance: {u.isUnlimited ? '∞ Unlimited' : u.creditBalance.toLocaleString()} Credits
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleToggleUnlimited(u)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                        u.isUnlimited
                          ? 'bg-teal-500/20 border-teal-500 text-teal-300'
                          : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                      }`}
                      title="Enable or disable unlimited generation bypass"
                    >
                      {u.isUnlimited ? 'Disable Unlimited' : 'Enable Unlimited'}
                    </button>

                    <button
                      onClick={() => setAdjustingUser(u)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs hover:bg-emerald-400 transition-colors"
                    >
                      Grant / Revoke Credits
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Credit Adjustment Modal */}
          {adjustingUser && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl">
                <h3 className="text-base font-bold text-white">
                  Adjust Credits for {adjustingUser.name}
                </h3>
                <p className="text-xs text-slate-400">
                  Current Balance: {adjustingUser.creditBalance.toLocaleString()} credits.
                </p>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Amount (Positive to grant, negative to revoke)
                  </label>
                  <input
                    type="number"
                    value={creditAmount}
                    onChange={(e) => setCreditAmount(parseInt(e.target.value, 10) || 0)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono text-sm outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Reason / Audit Reference
                  </label>
                  <input
                    type="text"
                    value={creditReason}
                    onChange={(e) => setCreditReason(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs outline-none"
                  />
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    onClick={handleAdjustCredits}
                    className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-xs"
                  >
                    Confirm Ledger Adjustment
                  </button>
                  <button
                    onClick={() => setAdjustingUser(null)}
                    className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold rounded-xl text-xs"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SPEECH PROVIDER KEYS */}
      {activeTab === 'providers' && (
        <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 space-y-6 shadow-xl">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Key className="w-4 h-4 text-emerald-400" />
              <span>Speech Provider Credentials</span>
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Configure external speech engine credentials securely on the server.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Google Gemini Native Voice Replication */}
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-white text-xs">Google Gemini 3.8 Native Voice Replication</h4>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                  settings?.secretStatus?.gemini ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'
                }`}>
                  {settings?.secretStatus?.gemini ? 'CONNECTED (SERVER ENV)' : 'NOT CONFIGURED'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Powers native voice cloning and replicated speech synthesis via{' '}
                <code className="font-mono text-emerald-400">gemini-3.8-flash-tts</code> using the server&apos;s{' '}
                <code className="font-mono">GEMINI_API_KEY</code> environment connection.
              </p>
            </div>

            {/* Google Cloud TTS */}
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-white text-xs">Google Cloud Text-to-Speech</h4>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                  settings?.secretStatus?.googleCloud ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-800 text-slate-400'
                }`}>
                  {settings?.secretStatus?.googleCloud ? 'KEY STORED' : 'NOT CONFIGURED'}
                </span>
              </div>
              <input
                type="password"
                placeholder={settings?.secretStatus?.googleCloud ? '•••••••••••••••••••• (Leave blank to keep)' : 'Enter Google TTS API key'}
                value={googleTtsKey}
                onChange={(e) => setGoogleTtsKey(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white outline-none"
              />
              <p className="text-[11px] text-slate-500">
                Enables 100+ global Neural2 and Journey voices across Africa, Europe, Asia, and the Americas.
              </p>
            </div>
          </div>

          {/* System Rules */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-800">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Free Trial Credits (New Users)
              </label>
              <input
                type="number"
                value={trialCredits}
                onChange={(e) => setTrialCredits(parseInt(e.target.value, 10) || 5000)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono text-xs outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Max Words Per Job
              </label>
              <input
                type="number"
                value={maxWordsPerJob}
                onChange={(e) => setMaxWordsPerJob(parseInt(e.target.value, 10) || 5000)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono text-xs outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Cost Per 100 Chars (Credits)
              </label>
              <input
                type="number"
                value={costPer100Chars}
                onChange={(e) => setCostPer100Chars(parseInt(e.target.value, 10) || 10)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono text-xs outline-none"
              />
            </div>
          </div>

          <button
            onClick={handleSaveSettings}
            className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-lg shadow-emerald-500/20"
          >
            Save Provider & System Rules
          </button>
        </div>
      )}

      {/* TAB 4: PAYMENTS & OWNER SETTLEMENT GUIDE */}
      {activeTab === 'payments' && (
        <div className="space-y-6">
          <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 space-y-6 shadow-xl">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Building className="w-4 h-4 text-emerald-400" />
                <span>Payment Gateways & Owner Bank Settlement</span>
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Connect your Paystack and Flutterwave merchant accounts to receive customer payouts directly into your bank.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Paystack Secret */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-white text-xs">Paystack Secret Key</h4>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                    settings?.secretStatus?.paystack ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-800 text-slate-400'
                  }`}>
                    {settings?.secretStatus?.paystack ? 'CONFIGURED' : 'TEST/SANDBOX'}
                  </span>
                </div>
                <input
                  type="password"
                  placeholder="sk_live_... or sk_test_..."
                  value={paystackSecret}
                  onChange={(e) => setPaystackSecret(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white outline-none"
                />
                <p className="text-[11px] text-slate-500">
                  Webhook URL to register in Paystack Dashboard: <code className="text-emerald-400">/api/payments/webhook?gateway=paystack</code>
                </p>
              </div>

              {/* Flutterwave Secret */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-white text-xs">Flutterwave Secret Key</h4>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                    settings?.secretStatus?.flutterwave ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-800 text-slate-400'
                  }`}>
                    {settings?.secretStatus?.flutterwave ? 'CONFIGURED' : 'TEST/SANDBOX'}
                  </span>
                </div>
                <input
                  type="password"
                  placeholder="FLWSECK_... or FLWSECK_TEST-..."
                  value={flutterwaveSecret}
                  onChange={(e) => setFlutterwaveSecret(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white outline-none"
                />
                <p className="text-[11px] text-slate-500">
                  Webhook URL to register in Flutterwave Dashboard: <code className="text-emerald-400">/api/payments/webhook?gateway=flutterwave</code>
                </p>
              </div>
            </div>

            <button
              onClick={handleSaveSettings}
              className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
            >
              Update Payment Keys
            </button>
          </div>

          {/* Owner Settlement Step-by-Step Instructions */}
          <div className="bg-slate-900/60 p-6 rounded-2xl border border-slate-800 space-y-3 text-xs text-slate-300">
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <Building className="w-4 h-4 text-emerald-400" />
              <span>How You Receive Money as App Owner</span>
            </h4>
            <ol className="list-decimal pl-5 space-y-2 text-slate-400 leading-relaxed">
              <li>
                <strong className="text-slate-200">Create a Merchant Account:</strong> Sign up on{' '}
                <a href="https://paystack.com" target="_blank" rel="noreferrer" className="text-emerald-400 underline">Paystack</a> or{' '}
                <a href="https://flutterwave.com" target="_blank" rel="noreferrer" className="text-emerald-400 underline">Flutterwave</a> with your registered business or personal identity.
              </li>
              <li>
                <strong className="text-slate-200">Link Your Settlement Bank Account:</strong> In your Paystack/Flutterwave dashboard under Settings → Settlements / Payouts, add your commercial bank account (Naira or USD domiciliary).
              </li>
              <li>
                <strong className="text-slate-200">Automated Daily Settlements:</strong> When users purchase credit packages (Package A $10, Package B $20, Package C $30), funds are collected into your gateway merchant balance and settled automatically to your linked bank account on a T+1 or T+2 schedule.
              </li>
              <li>
                <strong className="text-slate-200">Webhooks & Idempotent Verification:</strong> Copy your Secret Keys above and paste the webhook URL into your gateway's dashboard. Every transaction is verified server-to-server before credits are granted to customers.
              </li>
            </ol>
          </div>
        </div>
      )}

      {/* TAB 5: AUDIT LOGS */}
      {activeTab === 'audit' && (
        <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden shadow-xl">
          <div className="p-4 bg-slate-950/60 border-b border-slate-800 text-xs font-bold text-slate-400 uppercase tracking-wider">
            Security & Audit Trail ({auditLogs.length} Events)
          </div>

          <div className="divide-y divide-slate-800/80 max-h-96 overflow-y-auto">
            {auditLogs.map((log) => (
              <div key={log.id} className="p-3.5 text-xs hover:bg-slate-800/30 transition-colors">
                <div className="flex items-center justify-between">
                  <span className="font-bold font-mono text-emerald-400">{log.action}</span>
                  <span className="text-[10px] text-slate-500 font-mono">
                    {new Date(log.timestamp).toLocaleString()}
                  </span>
                </div>
                <pre className="mt-1 text-[11px] text-slate-400 font-mono overflow-x-auto bg-slate-950 p-2 rounded-lg border border-slate-800/60">
                  {JSON.stringify(log.details, null, 2)}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
