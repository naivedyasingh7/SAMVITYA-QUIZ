import React from 'react';
import { Calendar, Clock, CheckCircle2, ArrowRight } from 'lucide-react';

export function EventTimeline() {
  const schedule = [
    {
      time: '3:10 – 4:00 PM',
      title: 'Registration',
      desc: 'Registration desk opens at 3:10 PM and closes at 4:00 PM.',
      status: 'Stage 01 • Check-In'
    },
    {
      time: '3:46 PM',
      title: 'Event Begins',
      desc: 'Event introduction: the hosts welcome participants and set the context.',
      status: 'Stage 02 • Opening'
    },
    {
      time: 'Indicative',
      title: 'Intro Video',
      desc: 'A short visual briefing to set the tone for Protocol: Zero.',
      status: 'Stage 03 • Briefing'
    },
    {
      time: 'Indicative',
      title: 'Speaker Session',
      desc: 'Hear from the invited speaker. Stay attentive for key takeaways.',
      status: 'Stage 04 • Keynote'
    },
    {
      time: 'Indicative',
      title: 'Documentary',
      desc: 'A short anchor-led transition, followed by the documentary screening.',
      status: 'Stage 05 • Screening'
    },
    {
      time: '5 MIN',
      title: 'Quiz',
      desc: 'A 5-minute quiz. Take part using the instructions shared by the hosts.',
      status: 'Stage 06 • Online Arena'
    },
    {
      time: 'Indicative',
      title: 'Game Zone',
      desc: 'Join the offline and online games. Rules and participation details will be announced.',
      status: 'Stage 07 • Booths & Games'
    },
    {
      time: 'By 5:45 PM',
      title: 'Event Ending',
      desc: 'Return to the main area for closing remarks and Winners announcements.',
      status: 'Stage 08 • Finale'
    }
  ];

  return (
    <section id="timeline" className="relative w-full py-20 sm:py-28 px-4 sm:px-6 md:px-12 bg-[#050508] overflow-hidden select-none">
      <div className="max-w-5xl mx-auto">
        
        {/* Header */}
        <div className="text-center mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-pink-500/30 bg-pink-500/10 text-pink-300 font-mono text-[11px] uppercase tracking-[0.25em] mb-4">
            <Clock className="w-3.5 h-3.5 text-pink-400" /> 06 DECEMBER 2026 • 3:30 – 5:45 PM • AB01 AUDI01
          </div>
          <h2 className="font-sans font-black uppercase text-3xl sm:text-4xl md:text-5xl text-white tracking-tight leading-tight">
            TIMELINE &amp; <span className="text-gradient-purple">MILESTONES</span>
          </h2>
          <p className="max-w-2xl mx-auto mt-3 text-gray-400 text-sm sm:text-base leading-relaxed">
            Follow the signal — durations are indicative unless a fixed time is shown. Announcements override the printed schedule.
          </p>
        </div>

        {/* Timeline List */}
        <div className="space-y-6 relative before:absolute before:inset-0 before:left-4 sm:before:left-1/2 before:-translate-x-px before:h-full before:w-0.5 before:bg-gradient-to-b before:from-purple-500 before:via-pink-500 before:to-transparent">
          {schedule.map((item, idx) => (
            <div
              key={idx}
              className={`relative flex flex-col sm:flex-row items-start sm:items-center gap-6 ${
                idx % 2 === 0 ? 'sm:flex-row-reverse' : ''
              }`}
            >
              {/* Center Dot */}
              <div className="absolute left-4 sm:left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-[#030305] border-2 border-pink-400 shadow-[0_0_12px_rgba(236,72,153,0.8)] z-10"></div>

              {/* Card Container */}
              <div className="w-full sm:w-[calc(50%-2rem)] pl-10 sm:pl-0">
                <div className="glass-card glass-card-hover p-6 rounded-2xl relative">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-mono text-xs font-bold text-pink-400 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" /> {item.time}
                    </span>
                  </div>
                  <h3 className="font-sans font-bold text-lg text-white uppercase tracking-tight mb-2">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-gray-400 leading-relaxed mb-3">
                    {item.desc}
                  </p>
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold text-purple-300 uppercase tracking-widest">
                    <CheckCircle2 className="w-3.5 h-3.5 text-purple-400" /> {item.status}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
}
