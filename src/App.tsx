import React, { useState, useEffect } from 'react';
import { Navigation, ActiveTab } from './components/Navigation.js';
import { Dashboard } from './components/Dashboard.js';
import { Studio } from './components/Studio.js';
import { VoiceLibrary } from './components/VoiceLibrary.js';
import { VoiceCloningStudio } from './components/VoiceCloningStudio.js';
import { LongFormStudio } from './components/LongFormStudio.js';
import { StoryStudio } from './components/StoryStudio.js';
import { MyProjects } from './components/MyProjects.js';
import { AudioFiles } from './components/AudioFiles.js';
import { PricingPage } from './components/PricingPage.js';
import { UsageHistory } from './components/UsageHistory.js';
import { AdminDashboard } from './components/AdminDashboard.js';
import { AudioPlayer } from './components/AudioPlayer.js';
import { AuthModal } from './components/AuthModal.js';
import { User, VoiceDefinition, GenerationJob, Project, ClonedVoice } from './types/index.js';
import { api } from './lib/api.js';

export function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [voices, setVoices] = useState<VoiceDefinition[]>([]);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>('ng_amina');
  const [clones, setClones] = useState<ClonedVoice[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [jobs, setJobs] = useState<GenerationJob[]>([]);
  const [activeJobForPlayer, setActiveJobForPlayer] = useState<GenerationJob | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // Initial props passed into Studio when navigating from Projects
  const [studioInitialScript, setStudioInitialScript] = useState<string>('');
  const [studioInitialTitle, setStudioInitialTitle] = useState<string>('');
  const [openVoiceSelectorSignal, setOpenVoiceSelectorSignal] = useState<number>(0);

  // Initial load
  useEffect(() => {
    initApp();
  }, []);

  const initApp = async () => {
    try {
      // 1. Try fetching current authenticated user
      try {
        const userRes = await api.getMe();
        setCurrentUser(userRes.user);
      } catch (e) {
        // Automatically sign in with default creator demo account for immediate interactive capability
        try {
          const loginRes = await api.login({
            email: 'creator@globalvoice.studio',
            password: 'creator12345'
          });
          setCurrentUser(loginRes.user);
        } catch (demoErr) {
          console.warn('Demo login failed:', demoErr);
        }
      }

      // 2. Load user-scoped voices, jobs, projects, and clones
      await refreshUserData();
    } catch (err) {
      console.error('Failed to initialize app data:', err);
    }
  };

  const refreshUserData = async () => {
    try {
      const [voiceRes, jobsRes, projRes, cloneRes] = await Promise.all([
        api.getVoices().catch(() => ({ voices: [] })),
        api.getJobs().catch(() => ({ jobs: [] })),
        api.getProjects().catch(() => ({ projects: [] })),
        api.getClones().catch(() => ({ clones: [] }))
      ]);
      setVoices(voiceRes.voices);
      setJobs(jobsRes.jobs);
      setProjects(projRes.projects);
      setClones(cloneRes.clones);

      // Keep selectedVoiceId valid if a previously selected cloned voice was deleted or belongs to another account
      setSelectedVoiceId((prevId) => {
        if (voiceRes.voices.length > 0 && !voiceRes.voices.some((v) => v.id === prevId)) {
          return voiceRes.voices[0].id;
        }
        return prevId;
      });

      // Refresh user balance
      try {
        const meRes = await api.getMe();
        setCurrentUser(meRes.user);
      } catch (e) {
        // ignore
      }
    } catch (e) {
      console.warn('Error refreshing user data:', e);
    }
  };

  const handleQuickSwitchUser = async (role: 'user' | 'admin') => {
    try {
      const email = role === 'admin' ? 'admin@globalvoice.studio' : 'creator@globalvoice.studio';
      const pass = role === 'admin' ? 'admin12345' : 'creator12345';
      const res = await api.login({ email, password: pass });
      setCurrentUser(res.user);
      await refreshUserData();
      if (role === 'admin') {
        setActiveTab('admin');
      } else {
        setActiveTab('dashboard');
      }
    } catch (e) {
      console.error('Switch error:', e);
    }
  };

  const handleLogout = async () => {
    api.logout();
    setCurrentUser(null);
    setClones([]);
    setJobs([]);
    setProjects([]);
    setActiveTab('dashboard');
    try {
      const publicVoices = await api.getVoices();
      setVoices(publicVoices.voices);
      setSelectedVoiceId((prevId) =>
        publicVoices.voices.some((v) => v.id === prevId) ? prevId : publicVoices.voices[0]?.id || 'ng_amina'
      );
    } catch {
      // ignore
    }
  };

  const handleJobComplete = (job: GenerationJob) => {
    setActiveJobForPlayer(job);
    refreshUserData();
  };

  const handleOpenProjectInStudio = (project: Project) => {
    setStudioInitialScript(project.script);
    setStudioInitialTitle(project.title);
    if (project.voiceId) setSelectedVoiceId(project.voiceId);
  };

  const handleUseVoiceInStudio = (voiceId: string, openSelector: boolean = true) => {
    setSelectedVoiceId(voiceId);
    if (openSelector) {
      setOpenVoiceSelectorSignal((n) => n + 1);
    }
    setActiveTab('studio');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-emerald-500 selection:text-slate-950 pb-28">
      {/* Navigation Topbar & Drawer */}
      <Navigation
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        currentUser={currentUser}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onLogout={handleLogout}
        onQuickSwitchUser={handleQuickSwitchUser}
      />

      {/* Main View Container */}
      <main className="flex-1 w-full">
        {activeTab === 'dashboard' && (
          <Dashboard
            currentUser={currentUser}
            voices={voices}
            recentJobs={jobs}
            setActiveTab={setActiveTab}
            onSelectVoiceForStudio={setSelectedVoiceId}
            onPlayJob={(job) => setActiveJobForPlayer(job)}
          />
        )}

        {activeTab === 'studio' && (
          <Studio
            voices={voices}
            selectedVoiceId={selectedVoiceId}
            setSelectedVoiceId={setSelectedVoiceId}
            currentUser={currentUser}
            onJobComplete={handleJobComplete}
            onRefreshUser={refreshUserData}
            initialScript={studioInitialScript}
            initialTitle={studioInitialTitle}
            openVoiceSelectorSignal={openVoiceSelectorSignal}
          />
        )}

        {activeTab === 'voices' && (
          <VoiceLibrary
            voices={voices}
            selectedVoiceId={selectedVoiceId}
            onSelectVoice={(voiceId) => handleUseVoiceInStudio(voiceId, true)}
            onNavigateToStudio={() => setActiveTab('studio')}
          />
        )}

        {activeTab === 'cloning' && (
          <VoiceCloningStudio
            currentUser={currentUser}
            clones={clones}
            onRefreshClones={refreshUserData}
            onSelectVoiceForStudio={(voiceId) => handleUseVoiceInStudio(voiceId, true)}
            onNavigateToStudio={() => setActiveTab('studio')}
          />
        )}

        {activeTab === 'longform' && (
          <LongFormStudio
            voices={voices}
            selectedVoiceId={selectedVoiceId}
            setSelectedVoiceId={setSelectedVoiceId}
            currentUser={currentUser}
            onJobComplete={handleJobComplete}
            onRefreshUser={refreshUserData}
          />
        )}

        {activeTab === 'story' && (
          <StoryStudio
            voices={voices}
            currentUser={currentUser}
            onJobComplete={handleJobComplete}
            onRefreshUser={refreshUserData}
          />
        )}

        {activeTab === 'projects' && (
          <MyProjects
            projects={projects}
            voices={voices}
            onRefreshProjects={refreshUserData}
            onOpenProjectInStudio={handleOpenProjectInStudio}
            onNavigateToStudio={() => setActiveTab('studio')}
          />
        )}

        {activeTab === 'audio' && (
          <AudioFiles
            jobs={jobs}
            onPlayJob={(job) => setActiveJobForPlayer(job)}
            onNavigateToStudio={() => setActiveTab('studio')}
          />
        )}

        {activeTab === 'pricing' && (
          <PricingPage
            currentUser={currentUser}
            onRefreshUser={refreshUserData}
            onOpenAuth={() => setIsAuthModalOpen(true)}
          />
        )}

        {activeTab === 'usage' && (
          <UsageHistory
            currentUser={currentUser}
            onNavigateToPricing={() => setActiveTab('pricing')}
          />
        )}

        {activeTab === 'admin' && currentUser?.role === 'admin' && (
          <AdminDashboard
            currentUser={currentUser}
            onRefreshUser={refreshUserData}
          />
        )}
      </main>

      {/* Persistent Audio Player */}
      <AudioPlayer
        job={activeJobForPlayer}
        onClose={() => setActiveJobForPlayer(null)}
      />

      {/* Auth Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onSuccess={(user) => {
          setCurrentUser(user);
          refreshUserData();
        }}
      />
    </div>
  );
}

export default App;
