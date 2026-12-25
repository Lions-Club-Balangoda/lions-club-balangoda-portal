import React from 'react';
import { CLUB_MISSION_VISION } from '../../data/club-pillars';

export function MissionVisionSection() {
  return (
    <section
      aria-labelledby="mission-vision-heading"
      className="py-20 sm:py-28 bg-[#f8f4ee] border-b border-[#e2d8cb]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-14">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#b08a4e]">
            Purpose &amp; Compass
          </p>
          <h2
            id="mission-vision-heading"
            className="mt-2 font-serif text-3xl sm:text-4xl font-medium text-[#3e0f16] tracking-[-0.015em]"
          >
            Mission &amp; Vision
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-12 lg:gap-16">
          <div className="flex flex-col justify-between border-t-2 border-[#5a1822] pt-8">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#5a1822]">
                Our Mission
              </p>
              <h3 className="mt-2 font-serif text-2xl font-medium text-[#1f1a1b]">
                Empowerment Through Service
              </h3>
              <blockquote className="mt-6 font-serif text-lg sm:text-xl italic text-[#3e0f16] leading-relaxed border-l-2 border-[#b08a4e] pl-5">
                &ldquo;{CLUB_MISSION_VISION.mission}&rdquo;
              </blockquote>
              <p className="mt-6 text-sm text-[#5c5052] leading-relaxed">
                We mobilize local volunteers, medical professionals, and educators to respond to
                practical grassroots needs with transparency and care.
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between border-t-2 border-[#b08a4e] pt-8">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#5a1822]">
                Our Vision
              </p>
              <h3 className="mt-2 font-serif text-2xl font-medium text-[#1f1a1b]">
                Enduring Community Impact
              </h3>
              <blockquote className="mt-6 font-serif text-lg sm:text-xl italic text-[#3e0f16] leading-relaxed border-l-2 border-[#5a1822] pl-5">
                &ldquo;{CLUB_MISSION_VISION.vision}&rdquo;
              </blockquote>
              <p className="mt-6 text-sm text-[#5c5052] leading-relaxed">
                We envision a resilient, healthy, and educated Balangoda where elders receive
                dignified care, students are equipped to learn, and our hills remain green.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
