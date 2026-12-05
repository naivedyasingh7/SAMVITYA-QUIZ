import React, { useState } from 'react';
import { HelpCircle, ChevronDown } from 'lucide-react';

export function FAQSection() {
  const [openIdx, setOpenIdx] = useState(0);

  const faqs = [
    {
      q: 'How do teams sign in to Protocol Zero 2026?',
      a: 'Click "Sign In" and enter your Team Leader\'s registered email (or Team ID) along with the unique team password sent to the leader\'s email. Only pre-registered teams can access the Team Dashboard and Online Quiz.'
    },
    {
      q: 'How do the quiz timer and speed-based points work?',
      a: 'Each question has a 10-second timer (and your remaining time is preserved even if you switch questions). Answering correctly within 5 seconds earns the full 10 points; after 5 seconds, 2 points are deducted per second elapsed.'
    },
    {
      q: 'Can multiple members of the same team attempt the quiz?',
      a: 'No. Each team gets strictly 1 attempt on 1 device for the online quiz. Once a team starts the quiz from a device, it is locked to that device and duplicate submissions are blocked.'
    },
    {
      q: 'How are offline game points added to our team score?',
      a: 'The 4 official offline arena games are Dare wheel, Blind.exe, Unknown Object.exe, and Pairadox. Top 3 winners in each game receive 50 pts (1st), 35 pts (2nd), and 20 pts (3rd), awarded directly by the event admins to your team leaderboard.'
    },
    {
      q: 'Who organizes Protocol Zero 2026?',
      a: 'Protocol Zero 2026 is organized by AIC (AI Club), VIT Bhopal, featuring a team-authenticated participant portal, speed-scored online quiz arena, offline game challenges, and a live auto-refreshing leaderboard.'
    }
  ];

  return (
    <section id="faq" className="relative w-full py-20 sm:py-28 px-4 sm:px-6 md:px-12 bg-[#030305] overflow-hidden select-none">
      <div className="max-w-4xl mx-auto">
        
        {/* Header */}
        <div className="text-center mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-purple-500/30 bg-purple-500/10 text-purple-300 font-mono text-[11px] uppercase tracking-[0.25em] mb-4">
            <HelpCircle className="w-3.5 h-3.5 text-purple-400" /> FREQUENTLY ASKED QUESTIONS
          </div>
          <h2 className="font-sans font-black uppercase text-3xl sm:text-4xl md:text-5xl text-white tracking-tight leading-tight">
            RULES & <span className="text-gradient">GUIDELINES</span>
          </h2>
        </div>

        {/* Accordion */}
        <div className="space-y-3.5">
          {faqs.map((faq, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={idx}
                className="glass-card rounded-2xl border border-white/10 overflow-hidden transition-colors"
              >
                <button
                  onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                  className="w-full text-left p-5 sm:p-6 flex items-center justify-between gap-4 font-sans font-bold text-sm sm:text-base text-white uppercase tracking-tight hover:text-purple-300 transition-colors"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`w-5 h-5 text-gray-400 transition-transform duration-200 flex-shrink-0 ${
                      isOpen ? 'rotate-180 text-purple-400' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 sm:px-6 sm:pb-6 text-xs sm:text-sm text-gray-400 leading-relaxed border-t border-white/[0.05] pt-4 animate-in fade-in duration-150">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

      </div>
    </section>
  );
}
