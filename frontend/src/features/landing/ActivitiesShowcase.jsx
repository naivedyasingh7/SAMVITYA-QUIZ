import React, { useState } from 'react';
import { Gamepad2, Play, Trophy, Users, Zap, CheckCircle2, ArrowRight } from 'lucide-react';

export function ActivitiesShowcase({ onLaunchActivity }) {
  const [activeFilter, setActiveFilter] = useState('all');

  const activities = [
    {
      id: 'act-01',
      title: 'Vault Zero',
      type: 'online_quiz',
      category: 'Online Game',
      maxPoints: 100,
      duration: '10 Mins',
      href: 'https://vaultzero11.vercel.app/',
      description: 'Crack Vault Zero through multi-stage cyber & logic challenges. Top scorers earn up to 100 points.',
      status: 'Online Arena #1'
    },
    {
      id: 'act-02',
      title: 'Prompt Engineer',
      type: 'online_quiz',
      category: 'Online Game',
      maxPoints: 100,
      duration: '10 Mins',
      href: 'https://prompt-engineerapi-production.up.railway.app/',
      description: 'Craft precision AI prompts to solve target tasks in minimum turns. Earn up to 100 points.',
      status: 'Online Arena #2'
    },
    {
      id: 'act-03',
      title: 'Turing Lens',
      type: 'online_quiz',
      category: 'Online Game',
      maxPoints: 100,
      duration: '10 Mins',
      href: 'https://turninglens.netlify.app/',
      description: 'Distinguish human vs. machine intelligence and analyze AI outputs under time pressure. Earn up to 100 points.',
      status: 'Online Arena #3'
    },
    {
      id: 'act-04',
      title: 'Dare wheel',
      type: 'offline_game',
      category: 'Physical Booth Challenge',
      maxPoints: 50,
      duration: '1st: 50 • 2nd: 35 • 3rd: 20',
      description: 'Spin the wheel and conquer live technical & fun dares under pressure. Top 3 performers earn 50 / 35 / 20 points.',
      status: 'Booth Station #1'
    },
    {
      id: 'act-05',
      title: 'Blind.exe',
      type: 'offline_game',
      category: 'Physical Booth Challenge',
      maxPoints: 50,
      duration: '1st: 50 • 2nd: 35 • 3rd: 20',
      description: 'Code and debug blindfolded with your teammate guiding every keystroke. Top 3 teams earn 50 / 35 / 20 points.',
      status: 'Booth Station #2'
    },
    {
      id: 'act-06',
      title: 'Unknown Object.exe',
      type: 'offline_game',
      category: 'Physical Booth Challenge',
      maxPoints: 50,
      duration: '1st: 50 • 2nd: 35 • 3rd: 20',
      description: 'Identify, inspect, and deduce mystery tech & hardware artifacts without visual hints. Top 3 earn 50 / 35 / 20 points.',
      status: 'Booth Station #3'
    },
    {
      id: 'act-07',
      title: 'Pairadox',
      type: 'offline_game',
      category: 'Physical Booth Challenge',
      maxPoints: 50,
      duration: '1st: 50 • 2nd: 35 • 3rd: 20',
      description: 'Dual-mind coordination & logic paradox challenge under the clock. Top 3 teams earn 50 / 35 / 20 points.',
      status: 'Booth Station #4'
    }
  ];

  const filtered = activeFilter === 'all' ? activities : activities.filter(a => a.type === activeFilter);

  return (
    <section id="activities" className="relative w-full py-20 sm:py-28 px-4 sm:px-6 md:px-12 bg-[#030305] overflow-hidden select-none">
      <div className="max-w-6xl mx-auto">
        
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 sm:mb-16">
          <div>
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-pink-500/30 bg-pink-500/10 text-pink-300 font-mono text-[11px] uppercase tracking-[0.25em] mb-4">
              <Gamepad2 className="w-3.5 h-3.5 text-pink-400" /> ARENA COMPETITION TRACKS
            </div>
            <h2 className="font-sans font-black uppercase text-3xl sm:text-4xl md:text-5xl text-white tracking-tight leading-tight">
              ACTIVITIES & <span className="text-gradient-purple">QUIZZES</span>
            </h2>
            <p className="mt-3 text-gray-400 text-sm max-w-xl">
              Compete in online speed quizzes or physical campus challenge booths. Points from all activities accumulate into your overall standing.
            </p>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-2 p-1 rounded-xl bg-white/[0.04] border border-white/10 self-start md:self-auto font-sans text-xs uppercase font-bold tracking-wider">
            <button
              onClick={() => setActiveFilter('all')}
              className={`px-3.5 py-2 rounded-lg transition-all ${
                activeFilter === 'all' ? 'bg-purple-600 text-white shadow-md' : 'text-gray-400 hover:text-white'
              }`}
            >
              All Activities
            </button>
            <button
              onClick={() => setActiveFilter('online_quiz')}
              className={`px-3.5 py-2 rounded-lg transition-all ${
                activeFilter === 'online_quiz' ? 'bg-purple-600 text-white shadow-md' : 'text-gray-400 hover:text-white'
              }`}
            >
              Online Games
            </button>
            <button
              onClick={() => setActiveFilter('offline_game')}
              className={`px-3.5 py-2 rounded-lg transition-all ${
                activeFilter === 'offline_game' ? 'bg-purple-600 text-white shadow-md' : 'text-gray-400 hover:text-white'
              }`}
            >
              Offline Booths
            </button>
          </div>
        </div>

        {/* Activities Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((activity) => (
            <div
              key={activity.id}
              className="glass-card glass-card-hover rounded-2xl p-6 relative flex flex-col justify-between overflow-hidden group"
            >
              {/* Tech Corner Accents */}
              <span className="tech-corner-tl border-purple-400/50"></span>
              <span className="tech-corner-br border-pink-400/50"></span>

              <div>
                {/* Status Bar */}
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-mono text-[10px] font-bold uppercase tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                    {activity.status}
                  </span>
                  <span className="font-mono text-xs font-bold text-amber-400 flex items-center gap-1">
                    <Trophy className="w-3.5 h-3.5" /> Max {activity.maxPoints} pts
                  </span>
                </div>

                {/* Title */}
                <h3 className="font-sans font-bold text-lg text-white uppercase tracking-tight mb-2 group-hover:text-pink-300 transition-colors">
                  {activity.title}
                </h3>

                {/* Description */}
                <p className="text-xs text-gray-400 leading-relaxed mb-4">
                  {activity.description}
                </p>

                {/* Metadata tags */}
                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-gray-400 pt-3 border-t border-white/[0.06] mb-4">
                  <div>
                    <span className="text-gray-500 block text-[9px] uppercase">Format:</span>
                    <span className="text-gray-200">{activity.category}</span>
                  </div>
                  <div>
                    <span className="text-gray-500 block text-[9px] uppercase">Est. Duration:</span>
                    <span className="text-gray-200">{activity.duration}</span>
                  </div>
                </div>
              </div>

              {/* Action Link (Online Games only — hyperlink left empty until URL is added) */}
              {activity.type === 'online_quiz' && (
                activity.href ? (
                  <a
                    href={activity.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full mt-2 py-2.5 rounded-xl bg-white/[0.05] hover:bg-gradient-to-r hover:from-purple-600 hover:to-pink-600 hover:text-white border border-white/10 hover:border-transparent text-gray-200 font-sans font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 group-hover:shadow-lg group-hover:shadow-purple-600/20 active:scale-95"
                  >
                    <Play className="w-3.5 h-3.5 text-pink-400 group-hover:text-white transition-colors" />
                    <span>Play {activity.title}</span>
                  </a>
                ) : (
                  <a
                    href=""
                    onClick={(e) => e.preventDefault()}
                    aria-disabled="true"
                    className="w-full mt-2 py-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-gray-400 font-sans font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-not-allowed opacity-75"
                  >
                    <Play className="w-3.5 h-3.5 text-gray-500" />
                    <span>Link Coming Soon</span>
                  </a>
                )
              )}
            </div>
          ))}
        </div>

      </div>
    </section>
  );
}
