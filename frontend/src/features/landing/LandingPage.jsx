import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BackgroundMesh } from './BackgroundMesh.jsx';
import { HeaderNav } from './HeaderNav.jsx';
import { HeroHackX } from './HeroHackX.jsx';
import { StatsArchiveSection } from './StatsArchiveSection.jsx';
import { RegisterBannerSection } from './RegisterBannerSection.jsx';
import { ThemesTracksSection } from './ThemesTracksSection.jsx';
import { ActivitiesShowcase } from './ActivitiesShowcase.jsx';
import { LeaderboardSection } from './LeaderboardSection.jsx';
import { EventTimeline } from './EventTimeline.jsx';
import { FAQSection } from './FAQSection.jsx';
import { PartnersMarqueeSection } from './PartnersMarqueeSection.jsx';
import { HackXFooter } from './HackXFooter.jsx';
import { EventRegistrationQRModal } from '../../shared/components/EventRegistrationQRModal.jsx';
import { useAuth } from '../../shared/hooks/useAuth.js';
import { getSupabaseConnectionDiagnostics } from '../../shared/services/supabaseMode.js';

export default function LandingPage() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const supabaseDiag = getSupabaseConnectionDiagnostics();
  const [isEventQROpen, setIsEventQROpen] = useState(false);

  const handleOpenRegister = () => {
    if (currentUser) {
      navigate(currentUser.role === 'admin' ? '/admin/dashboard' : '/participant/dashboard');
    } else {
      navigate('/register');
    }
  };

  const handleOpenLiveQuiz = () => {
    if (currentUser) {
      const activeSessId = currentUser?.eventSessionId || '';
      navigate(
        `/quiz-simulation?act=11111111-1111-1111-1111-111111111111${activeSessId ? `&sid=${activeSessId}` : ''}`
      );
    } else {
      navigate('/register');
    }
  };

  const handleLaunchActivity = (activity) => {
    if (activity?.type === 'online_quiz') {
      handleOpenLiveQuiz();
    } else {
      navigate('/activities');
    }
  };

  return (
    <div className="relative min-h-screen text-[#FAF8F5] selection:bg-purple-600 selection:text-white overflow-x-hidden font-sans">
      {typeof window !== 'undefined' && !supabaseDiag.isLive && !supabaseDiag.isVitest && (
        <div className="relative z-[120] bg-rose-950/95 border-b border-rose-500/40 px-4 py-2 text-center text-[11px] font-mono text-rose-200">
          Cross-Device Sync Offline ({supabaseDiag.reason}). Configure VITE_SUPABASE_URL &amp; VITE_SUPABASE_ANON_KEY in Vercel and redeploy.
        </div>
      )}
      
      {/* 1. Exact HackX Background (Moving Gradient Geometric Mark + Radial Gradient + Noise) */}
      <BackgroundMesh />

      {/* 2. Exact HackX Header with MENU Trigger & Fullscreen Overlay */}
      <HeaderNav onOpenRegister={handleOpenRegister} />

      {/* 3. Main Page Flow */}
      <main className="relative z-10 flex-grow">
        {/* Exact HackX Hero Stack with Admin vs Participant choice */}
        <HeroHackX
          onOpenRegister={handleOpenRegister}
          onOpenSimulator={handleOpenLiveQuiz}
          onOpenEventQR={() => setIsEventQROpen(true)}
        />

        {/* Exact HackX Stats Archive Slider with Left Rail Nav & Giant Numerals */}
        <StatsArchiveSection />

        {/* Exact HackX Register Gradient Banner */}
        <RegisterBannerSection onOpenRegister={handleOpenRegister} />

        {/* Exact HackX Themes & Tracks with Horizontal Marquee & 3D Split-Screen Explorer */}
        <ThemesTracksSection />

        {/* Activities & Quizzes Arena */}
        <ActivitiesShowcase onLaunchActivity={handleLaunchActivity} />

        {/* Live Leaderboard & Top 3 Podium */}
        <LeaderboardSection onOpenSimulator={handleOpenLiveQuiz} />

        {/* Event Schedule Timeline */}
        <EventTimeline />

        {/* FAQs */}
        <FAQSection />

        {/* Exact HackX Partners / Powered By Section */}
        <PartnersMarqueeSection />
      </main>

      {/* Exact HackX Footer ("Let's create future together" + 2-Column Team Grid) */}
      <HackXFooter />

      {/* Interactive Modals */}
      <EventRegistrationQRModal
        isOpen={isEventQROpen}
        onClose={() => setIsEventQROpen(false)}
      />

    </div>
  );
}
