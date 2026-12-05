import React from 'react';
import { Database, Cpu, Shield, Globe, Terminal, Code2, Cloud, Sparkles } from 'lucide-react';

export function PartnersMarqueeSection() {
  const partners = [
    {
      name: 'OSEN',
      category: 'Community Partner',
      icon: (
        <svg viewBox="0 0 36 36" className="w-7 h-7 shrink-0" fill="none" xmlns="http://www.w3.org/2000/svg">
          <polygon points="18,3 31,10.5 31,25.5 18,33 5,25.5 5,10.5" stroke="#E2E8F0" strokeWidth="2.5" />
          <circle cx="18" cy="18" r="5" stroke="#A855F7" strokeWidth="2.5" />
        </svg>
      )
    },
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
      category: 'Platform Partner • Powered by Me',
      icon: (
        <svg viewBox="0 0 36 36" className="w-7 h-7 shrink-0" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M24 9L14 9L8 18L14 27L24 27" stroke="#FAF8F5" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M19 14L15 18L19 22" stroke="#EC4899" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    }
  ];

  return (
    <section className="relative w-full py-16 sm:py-24 px-4 sm:px-8 md:px-16 flex flex-col items-center justify-center bg-transparent text-white overflow-hidden select-none">
      
      {/* 1. Pill Header */}
      <div className="mb-3 sm:mb-4">
        <h3 className="font-sans font-bold uppercase tracking-[0.25em] text-xs sm:text-sm md:text-base text-white/80">
          OUR PARTNERS
        </h3>
      </div>

      {/* 2. Headline */}
      <h2 className="font-sans font-black uppercase text-center text-white tracking-tight leading-[1.05] text-[32px] sm:text-[42px] md:text-[54px] lg:text-[64px] max-w-5xl mb-10 md:mb-14 z-10">
        <span className="block text-gray-400">POWERED BY</span>
        <span className="block text-white">WORLD CLASS</span>
        <span className="block text-gradient-purple">PARTNERS!</span>
      </h2>

      {/* 3. Multi-Row Infinite Marquee */}
      <div className="w-full relative z-10 overflow-hidden py-4 border-y border-white/[0.08] bg-black/30">
        <div className="flex w-max animate-marquee pause-hover">
          {[...partners, ...partners, ...partners, ...partners].map((p, idx) => (
            <div
              key={idx}
              className="flex items-center gap-4 mx-6 sm:mx-8 px-6 py-3.5 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-purple-400/50 transition-all cursor-pointer whitespace-nowrap group hover:bg-white/[0.07]"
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
