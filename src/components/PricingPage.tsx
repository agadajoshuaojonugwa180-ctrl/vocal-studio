import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  Check,
  Sparkles,
  Zap,
  ShieldCheck,
  CheckCircle2,
  Lock,
  Building,
  ArrowRight,
  RefreshCw,
  Coins
} from 'lucide-react';
import { PricingPackage, User } from '../types/index.js';
import { api } from '../lib/api.js';

interface PricingPageProps {
  currentUser: User | null;
  onRefreshUser: () => void;
  onOpenAuth: () => void;
}

export const PricingPage: React.FC<PricingPageProps> = ({
  currentUser,
  onRefreshUser,
  onOpenAuth
}) => {
  const [packages, setPackages] = useState<PricingPackage[]>([]);
  const [currency, setCurrency] = useState<'USD' | 'NGN'>('USD');
  const [gateway, setGateway] = useState<'paystack' | 'flutterwave' | 'manual'>('paystack');
  const [isProcessing, setIsProcessing] = useState(false);
  const [purchasedOrder, setPurchasedOrder] = useState<any | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    loadPackages();
  }, []);

  const loadPackages = async () => {
    try {
      const res = await api.getPackages();
      setPackages(res.packages);
    } catch (e) {
      console.error('Failed to load packages:', e);
    }
  };

  const handleCheckout = async (pkg: PricingPackage) => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const initRes = await api.initializeCheckout({
        packageId: pkg.id,
        gateway,
        currency
      });

      if (initRes.authorizationUrl) {
        // Live Paystack / Flutterwave redirect
        window.location.href = initRes.authorizationUrl;
        return;
      }

      // If sandbox or direct checkout mode: verify immediately
      const verifyRes = await api.verifyPayment(initRes.reference);
      if (verifyRes.success) {
        setPurchasedOrder(verifyRes);
        onRefreshUser();
      } else {
        setErrorMessage(verifyRes.error || 'Payment verification could not be completed.');
      }
    } catch (e: any) {
      setErrorMessage(e.message || 'Payment initiation failed.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      {/* Receipt Modal on Purchase Success */}
      {purchasedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-emerald-500/60 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            <h3 className="text-xl font-extrabold text-white">Payment Verified!</h3>
            <p className="text-xs text-slate-300">
              Your transaction was verified and your credit allowance has been credited to your account.
            </p>

            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-left space-y-2 text-xs">
              <div className="flex justify-between text-slate-400">
                <span>Order Reference:</span>
                <span className="font-mono text-white">{purchasedOrder.order?.reference}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Package:</span>
                <span className="font-bold text-white">{purchasedOrder.order?.packageName}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Credits Added:</span>
                <span className="font-mono font-bold text-emerald-400">
                  +{purchasedOrder.creditsGranted?.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between text-slate-400 border-t border-slate-800 pt-2">
                <span>New Total Balance:</span>
                <span className="font-mono font-bold text-white">
                  {purchasedOrder.newBalance?.toLocaleString()} Credits
                </span>
              </div>
            </div>

            <button
              onClick={() => setPurchasedOrder(null)}
              className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/20"
            >
              Continue to Studio
            </button>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="text-center space-y-3 max-w-2xl mx-auto">
        <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
          Transparent Scalable Pricing
        </span>
        <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
          Every Language. Every Story. Full Studio Power.
        </h2>
        <p className="text-xs sm:text-sm text-slate-400">
          Choose a credit bundle tailored to your narrative scale. No monthly lock-ins; your credits never expire.
        </p>

        {/* Currency & Gateway Selector */}
        <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-4">
          {/* Currency Toggle */}
          <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
            <button
              onClick={() => setCurrency('USD')}
              className={`px-4 py-1.5 rounded-lg font-bold transition-colors ${
                currency === 'USD' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              USD ($)
            </button>
            <button
              onClick={() => setCurrency('NGN')}
              className={`px-4 py-1.5 rounded-lg font-bold transition-colors ${
                currency === 'NGN' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              Nigerian Naira (₦)
            </button>
          </div>

          {/* Payment Gateway Selector */}
          <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
            <span className="px-2 text-slate-500 text-[11px] font-semibold">Gateway:</span>
            <button
              onClick={() => setGateway('paystack')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                gateway === 'paystack'
                  ? 'bg-slate-800 text-emerald-400 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Paystack
            </button>
            <button
              onClick={() => setGateway('flutterwave')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                gateway === 'flutterwave'
                  ? 'bg-slate-800 text-emerald-400 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Flutterwave
            </button>
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className="max-w-md mx-auto p-4 rounded-xl bg-red-950/40 border border-red-800 text-red-300 text-xs text-center">
          {errorMessage}
        </div>
      )}

      {/* Pricing Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
        {packages.map((pkg) => {
          const price = currency === 'NGN' ? `₦${pkg.priceNGN.toLocaleString()}` : `$${pkg.priceUSD}`;
          const totalCredits = pkg.credits + (pkg.bonusCredits || 0);

          return (
            <div
              key={pkg.id}
              className={`rounded-3xl p-6 sm:p-8 border flex flex-col justify-between transition-all relative ${
                pkg.isPopular
                  ? 'bg-slate-900 border-emerald-500/80 shadow-2xl shadow-emerald-500/10'
                  : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-900'
              }`}
            >
              {pkg.isPopular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-[10px] font-extrabold uppercase bg-emerald-500 text-slate-950 shadow-md">
                  Most Popular Studio Pick
                </div>
              )}

              <div>
                <h3 className="text-lg font-extrabold text-white">{pkg.name}</h3>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="text-3xl sm:text-4xl font-extrabold text-white">{price}</span>
                  <span className="text-xs text-slate-400 font-medium">/ one-time bundle</span>
                </div>

                <div className="mt-3 p-3 rounded-xl bg-slate-950 border border-slate-800/80 flex items-center justify-between text-xs">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Coins className="w-4 h-4 text-emerald-400" />
                    <span>Total Credits:</span>
                  </span>
                  <span className="font-mono font-bold text-emerald-400 text-sm">
                    {totalCredits.toLocaleString()}
                  </span>
                </div>

                <div className="mt-6 space-y-2.5">
                  <p className="text-[11px] uppercase font-bold text-slate-400 tracking-wider">
                    Included Capabilities
                  </p>
                  {pkg.features.map((feat, idx) => (
                    <div key={idx} className="flex items-start gap-2.5 text-xs text-slate-300">
                      <div className="w-4 h-4 rounded-full bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </div>
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-8 pt-4 border-t border-slate-800">
                <button
                  onClick={() => handleCheckout(pkg)}
                  disabled={isProcessing}
                  className={`w-full py-3.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg transition-all ${
                    pkg.isPopular
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/25 active:scale-95'
                      : 'bg-slate-800 hover:bg-slate-700 text-white active:scale-95'
                  }`}
                >
                  {isProcessing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Initializing Payment...</span>
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-4 h-4" />
                      <span>Buy with {gateway === 'paystack' ? 'Paystack' : 'Flutterwave'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Security & Merchant Notice */}
      <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-400">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center text-slate-300 shrink-0">
            <Lock className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h4 className="font-bold text-slate-200">Bank-Grade PCI-DSS Compliance</h4>
            <p className="text-[11px] text-slate-400">
              Card numbers, PINs, and banking credentials are never handled by our servers. All transactions
              are verified via direct cryptographic webhook callbacks.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-slate-400 shrink-0">
          <Building className="w-4 h-4 text-emerald-400" />
          <span>Direct Merchant Settlement</span>
        </div>
      </div>
    </div>
  );
};
