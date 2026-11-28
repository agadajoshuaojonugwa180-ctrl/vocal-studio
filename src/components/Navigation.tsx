import React, { useState } from 'react';
import {
  Mic2,
  Sparkles,
  Layers,
  BookOpen,
  Users2,
  FolderKanban,
  Music4,
  CreditCard,
  History,
  ShieldCheck,
  Menu,
  X,
  Coins,
  ChevronDown,
  LogOut,
  Infinity as InfinityIcon,
  Globe
} from 'lucide-react';
import { User } from '../types/index.js';

export type ActiveTab =
  | 'dashboard'
  | 'studio'
  | 'voices'
  | 'cloning'
  | 'longform'
  | 'story'
  | 'projects'
  | 'audio'
  | 'pricing'
  | 'usage'
  | 'admin';

interface NavigationProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  currentUser: User | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onQuickSwitchUser: (role: 'admin' | 'user') => void;
}

export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  setActiveTab,
  currentUser,
  onOpenAuth,
  onLogout,
  onQuickSwitchUser
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);

  const navItems = [
    { id: 'dashboard' as ActiveTab, label: 'Dashboard', icon: Sparkles },
    { id: 'studio' as ActiveTab, label: 'TTS Studio', icon: Mic2 },
    { id: 'voices' as ActiveTab, label: 'Voice Library', icon: Globe },
    { id: 'cloning' as ActiveTab, label: 'Voice Cloning', icon: Layers },
    { id: 'longform' as ActiveTab, label: 'Long-Form Narration', icon: BookOpen },
    { id: 'story' as ActiveTab, label: 'Story Studio', icon: Users2 },
    { id: 'projects' as ActiveTab, label: 'My Projects', icon: FolderKanban },
    { id: 'audio' as ActiveTab, label: 'My Audio Files', icon: Music4 },
    { id: 'pricing' as ActiveTab, label: 'Pricing & Credits', icon: CreditCard },
    { id: 'usage' as ActiveTab, label: 'Usage History', icon: History }
  ];

  if (currentUser?.role === 'admin') {
    navItems.push({ id: 'admin' as ActiveTab, label: 'Admin Dashboard', icon: ShieldCheck });
  }

  const handleNavClick = (tab: ActiveTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-slate-950/90 backdrop-blur-md border-b border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand Logo & Tagline */}
          <div
            onClick={() => handleNavClick('dashboard')}
            className="flex items-center gap-3 cursor-pointer group"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center text-slate-950 shadow-lg shadow-emerald-500/25 group-hover:scale-105 transition-transform">
              <Mic2 className="w-5 h-5 font-bold" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                  Global Voice Studio
                </span>
                <span className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 rounded-md">
                  PRO
                </span>
              </div>
              <p className="hidden md:block text-[11px] text-slate-400 font-medium">
                Every Language. Every Story. One Voice Studio.
              </p>
            </div>
          </div>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-1 xl:gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Header Area: Balance, Buy, Profile, Mobile Toggle */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Credit Balance Badge */}
            {currentUser && (
              <div
                onClick={() => handleNavClick('pricing')}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-emerald-500/50 cursor-pointer transition-colors"
                title="Your Available Generation Credits"
              >
                <div className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                  <Coins className="w-3 h-3" />
                </div>
                <div className="text-left">
                  {currentUser.isUnlimited ? (
                    <div className="flex items-center gap-1 text-xs font-bold text-emerald-400">
                      <InfinityIcon className="w-3.5 h-3.5" />
                      <span>Owner Unlimited</span>
                    </div>
                  ) : (
                    <div className="text-xs font-mono font-bold text-slate-100">
                      {currentUser.creditBalance.toLocaleString()}{' '}
                      <span className="text-[10px] text-slate-400 font-sans font-normal">CR</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Buy Credits Button */}
            <button
              onClick={() => handleNavClick('pricing')}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 transition-all active:scale-95"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Buy Credits</span>
            </button>

            {/* User Account Dropdown */}
            {currentUser ? (
              <div className="relative">
                <button
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-slate-800/80 transition-colors"
                >
                  <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold text-emerald-400">
                    {currentUser.name?.[0] || 'U'}
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
                </button>

                {userDropdownOpen && (
                  <div
                    onMouseLeave={() => setUserDropdownOpen(false)}
                    className="absolute right-0 mt-2 w-64 rounded-xl bg-slate-900 border border-slate-800 shadow-2xl py-2 z-50 text-xs animate-in fade-in zoom-in-95 duration-100"
                  >
                    <div className="px-4 py-2 border-b border-slate-800">
                      <p className="font-semibold text-slate-100">{currentUser.name}</p>
                      <p className="text-[11px] text-slate-400 truncate">{currentUser.email}</p>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                          {currentUser.role.toUpperCase()}
                        </span>
                        {currentUser.isUnlimited && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-teal-500/10 text-teal-300 border border-teal-500/30">
                            UNLIMITED
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Quick Demo Switcher for Evaluation */}
                    <div className="px-3 py-2 border-b border-slate-800">
                      <p className="text-[10px] font-medium uppercase text-slate-400 mb-1">Quick Switch Account</p>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          onClick={() => {
                            onQuickSwitchUser('user');
                            setUserDropdownOpen(false);
                          }}
                          className={`p-1.5 rounded border text-left text-[11px] ${
                            currentUser.role === 'user' ? 'bg-slate-800 border-emerald-500 text-emerald-400' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          <div className="font-semibold">Creator</div>
                          <div className="text-[9px] text-slate-400">5,000 Trial</div>
                        </button>
                        <button
                          onClick={() => {
                            onQuickSwitchUser('admin');
                            setUserDropdownOpen(false);
                          }}
                          className={`p-1.5 rounded border text-left text-[11px] ${
                            currentUser.role === 'admin' ? 'bg-slate-800 border-emerald-500 text-emerald-400' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          <div className="font-semibold">Admin Owner</div>
                          <div className="text-[9px] text-slate-400">Unlimited</div>
                        </button>
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        handleNavClick('usage');
                        setUserDropdownOpen(false);
                      }}
                      className="w-full text-left px-4 py-2 hover:bg-slate-800 text-slate-300 flex items-center gap-2"
                    >
                      <History className="w-3.5 h-3.5 text-slate-400" />
                      <span>Credit Ledger</span>
                    </button>

                    <button
                      onClick={() => {
                        onLogout();
                        setUserDropdownOpen(false);
                      }}
                      className="w-full text-left px-4 py-2 hover:bg-slate-800 text-red-400 flex items-center gap-2 border-t border-slate-800"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                onClick={onOpenAuth}
                className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-xs border border-slate-700 transition-colors"
              >
                Sign In
              </button>
            )}

            {/* Mobile Menu Hamburger */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-slate-900 border-b border-slate-800 px-4 pt-2 pb-6 space-y-1 animate-in slide-in-from-top-4 duration-150">
          <div className="grid grid-cols-2 gap-2 mb-3 pt-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`flex items-center gap-2 p-2.5 rounded-xl text-xs font-semibold transition-colors ${
                    isActive
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'bg-slate-800/80 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
            <button
              onClick={() => handleNavClick('pricing')}
              className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20"
            >
              <CreditCard className="w-4 h-4" />
              <span>Buy Credit Packages</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
