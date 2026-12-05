import React, { useState } from 'react';
import { HelpCircle, ChevronDown } from 'lucide-react';

export function FAQSection() {
  const [openIdx, setOpenIdx] = useState(0);

  const faqs = [
    {
      q: 'How do I register and receive my participant QR code?',
      a: 'Click "Enter as Participant" at the top of the site and enter your name and email. The system will instantly assign your unique P00x Participant ID so you can start the 10-question Online Quiz and track your points.'
    },
    {
      q: 'How are offline game points added to my profile?',
      a: 'When you complete an offline arena game (e.g. Treasure Hunt, Stargazing Challenge, Robotics Arena), share your Participant ID (P00x) with the event admin. The admin ticks off the completed game and awards your points, which immediately update your dashboard and leaderboard rank.'
    },
    {
      q: 'Can an online quiz result be submitted twice to inflate points?',
      a: 'No. The system enforces strict idempotency at both the application and database level. Every quiz completion payload includes an external_result_id with a database UNIQUE constraint, so duplicate submissions are automatically rejected without corrupting your point tally.'
    },
    {
      q: 'What happens when the leaderboard is locked by the admin?',
      a: 'At the end of the event, the organizers trigger the winner declaration. When the leaderboard is locked, all new point transactions are frozen, a permanent snapshot of the final Top 3 podium is recorded, and the winner celebration banner is broadcast across all live displays.'
    },
    {
      q: 'Who organizes samVITya 2026?',
      a: 'samVITya 2026 is organized by the Technical Team at VIT University, featuring a real-time participant portal, randomized technical quiz engine, offline challenge tracking, and live leaderboard.'
    }
  ];

  return (
    <section className="relative w-full py-20 sm:py-28 px-4 sm:px-6 md:px-12 bg-[#030305] overflow-hidden select-none">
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
