import React, { useState, useEffect } from 'react';
import {
  History,
  Coins,
  ArrowUpRight,
  ArrowDownLeft,
  Sparkles,
  CreditCard,
  ShieldCheck,
  Calendar
} from 'lucide-react';
import { CreditTransaction, User } from '../types/index.js';
import { api } from '../lib/api.js';

interface UsageHistoryProps {
  currentUser: User | null;
  onNavigateToPricing: () => void;
}

export const UsageHistory: React.FC<UsageHistoryProps> = ({
  currentUser,
  onNavigateToPricing
}) => {
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [balance, setBalance] = useState<number>(0);
  const [isUnlimited, setIsUnlimited] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    try {
      setLoading(true);
      const res = await api.getUsageHistory();
      setTransactions(res.transactions);
      setBalance(res.creditBalance);
      setIsUnlimited(res.isUnlimited);
    } catch (e) {
      console.error('Failed to load usage history:', e);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (isoString: string) => {
    const d = new Date(isoString);
    return `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} at ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <History className="w-6 h-6 text-emerald-400" />
            <span>Credit Ledger & Usage History</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Authoritative server-side ledger recording all credit transactions, voiceover usage, and package purchases.
          </p>
        </div>

        <button
          onClick={onNavigateToPricing}
          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm flex items-center gap-2 shadow-md shadow-emerald-500/20 active:scale-95 transition-all self-start sm:self-auto"
        >
          <CreditCard className="w-4 h-4" />
          <span>Top Up Credits</span>
        </button>
      </div>

      {/* Balance Card */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950/40 p-6 rounded-2xl border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Current Available Allowance
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-3xl sm:text-4xl font-mono font-extrabold text-white">
              {isUnlimited ? '∞ Unlimited' : balance.toLocaleString()}
            </span>
            <span className="text-xs text-slate-400">Credits</span>
          </div>
          {isUnlimited && (
            <p className="text-xs text-emerald-400 font-semibold mt-1">
              Owner Unlimited Application Credits Mode Active
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Cryptographically Sealed Ledger</span>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden shadow-xl">
        <div className="p-4 bg-slate-950/60 border-b border-slate-800 text-xs font-bold text-slate-400 uppercase tracking-wider">
          Transaction Records ({transactions.length})
        </div>

        {transactions.length === 0 ? (
          <div className="py-12 text-center text-slate-500 text-xs">
            No transaction records found.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {transactions.map((tx) => {
              const isPositive = tx.amount > 0;
              return (
                <div
                  key={tx.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:bg-slate-800/30 transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isPositive
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                          : 'bg-slate-800 text-slate-400 border border-slate-700'
                      }`}
                    >
                      {isPositive ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>

                    <div>
                      <h4 className="font-bold text-slate-100">{tx.description}</h4>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                        <span className="capitalize">{tx.type.replace('_', ' ')}</span>
                        <span>•</span>
                        <span>{formatDate(tx.createdAt)}</span>
                        {tx.referenceId && (
                          <>
                            <span>•</span>
                            <span className="font-mono text-slate-400">{tx.referenceId}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right sm:self-center">
                    <div
                      className={`font-mono text-sm font-bold ${
                        isPositive ? 'text-emerald-400' : 'text-slate-300'
                      }`}
                    >
                      {isPositive ? `+${tx.amount.toLocaleString()}` : tx.amount.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      Balance: {tx.balanceAfter.toLocaleString()}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
