import React from 'react';
import { Database, Cpu, Shield, Globe, Terminal, Code2, Cloud, Sparkles } from 'lucide-react';

export function PartnersMarqueeSection() {
  const leadPartner = {
    name: 'OSEN',
    category: 'Community Partner',
    icon: (
      <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" fill="none" xmlns="http://www.w3.org/2000/svg">
        <polygon points="18,3 31,10.5 31,25.5 18,33 5,25.5 5,10.5" stroke="#E2E8F0" strokeWidth="2.5" />
        <circle cx="18" cy="18" r="5" stroke="#A855F7" strokeWidth="2.5" />
      </svg>
    )
  };

  const secondaryPartners = [
    {
      name: 'ELEVENLABS',
      category: 'AI Audio Partner',
      icon: (
        <svg viewBox="0 0 36 36" className="w-7 h-7 shrink-0" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect x="11" y="7" width="4.5" height="22" rx="1.5" fill="#FAF8F5" />
          <rect x="20.5" y="7" width="4.5" height="22" rx="1.5" fill="#FAF8F5" />
        </svg>
      )
    },
    {
      name: 'CRAFTORA',
      category: 'Platform Partner',
      icon: (
        <svg viewBox="0 0 36 36" className="w-7 h-7 shrink-0" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M24 9L14 9L8 18L14 27L24 27" stroke="#FAF8F5" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M19 14L15 18L19 22" stroke="#EC4899" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    }
  ];

  return (
    <section className="relative w-full py-14 sm:py-24 px-4 sm:px-8 md:px-16 flex flex-col items-center justify-center bg-transparent text-white overflow-hidden select-none">
      
      {/* 1. Pill Header */}
      <div className="mb-3 sm:mb-4">
        <h3 className="font-sans font-bold uppercase tracking-[0.25em] text-xs sm:text-sm md:text-base text-white/80">
          OUR PARTNERS
        </h3>
      </div>

      {/* 2. Headline */}
      <h2 className="font-sans font-black uppercase text-center text-white tracking-tight leading-[1.05] text-[28px] sm:text-[42px] md:text-[54px] lg:text-[64px] max-w-5xl mb-10 md:mb-14 z-10">
        <span className="block text-gray-400">POWERED BY</span>
        <span className="block text-white">WORLD CLASS</span>
        <span className="block text-gradient-purple">PARTNERS!</span>
      </h2>

      {/* 3. Structured 2-Tier Partner Layout: OSEN first, then ELEVENLABS & CRAFTORA side-by-side beneath */}
      <div className="w-full max-w-3xl relative z-10 flex flex-col items-center gap-5 sm:gap-6">
        {/* Tier 1: OSEN */}
        <div className="w-full sm:w-auto min-w-[240px] flex items-center justify-center gap-4 px-8 py-5 rounded-2xl bg-white/[0.04] border border-purple-400/30 hover:border-purple-400/60 transition-all shadow-lg shadow-purple-900/20">
          {leadPartner.icon}
          <div>
            <span className="font-sans font-black text-lg sm:text-xl text-white tracking-wider block">
              {leadPartner.name}
            </span>
            <span className="font-mono text-[11px] text-purple-300 uppercase tracking-widest block">
              {leadPartner.category}
            </span>
          </div>
        </div>

        {/* Tier 2: ELEVENLABS & CRAFTORA on the same level beneath */}
        <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
          {secondaryPartners.map((p) => (
            <div
              key={p.name}
              className="flex items-center justify-center gap-4 px-6 py-4 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-purple-400/50 transition-all hover:bg-white/[0.06]"
            >
              {p.icon}
              <div>
                <span className="font-sans font-black text-sm sm:text-base text-white tracking-wider block">
                  {p.name}
                </span>
                <span className="font-mono text-[10px] text-gray-400 uppercase tracking-widest block">
                  {p.category}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

    </section>
  );
}
