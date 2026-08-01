"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';

export default function OnboardingPage() {
  const router = useRouter();
  const [isPressed, setIsPressed] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        setIsPressed(true);
        setTimeout(() => router.push('/dashboard'), 150);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [router]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center relative overflow-hidden font-body-lg bg-background text-on-surface">
      <div className="ambient-glow absolute w-[600px] h-[600px] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-0 pointer-events-none" />
      
      <main className="w-full max-w-max-width-content px-margin-mobile md:px-margin-desktop flex flex-col items-center justify-center text-center z-10">
        <motion.div 
          initial={{ opacity: 0, y: 20 }} 
          animate={{ opacity: 1, y: 0 }} 
          transition={{ duration: 0.8 }} 
          className="mb-xl"
        >
          <span className="material-symbols-outlined text-[48px] text-primary-container">spa</span>
        </motion.div>
        
        <motion.h1 
          initial={{ opacity: 0, y: 20 }} 
          animate={{ opacity: 1, y: 0 }} 
          transition={{ duration: 0.8, delay: 0.3 }} 
          className="font-display text-display text-on-surface mb-lg max-w-2xl"
        >
          Cognitive Calm. <br className="hidden md:block"/> Engineered.
        </motion.h1>

        <motion.p 
          initial={{ opacity: 0, y: 20 }} 
          animate={{ opacity: 1, y: 0 }} 
          transition={{ duration: 0.8, delay: 0.6 }} 
          className="text-on-surface-variant max-w-xl mb-[48px] leading-relaxed font-body-lg"
        >
          Welcome to OPlan. A meticulously designed environment for high-performance deep work. Reduce mental noise, structure your focus, and execute with absolute precision.
        </motion.p>

        <motion.div 
          initial={{ opacity: 0, y: 20 }} 
          animate={{ opacity: 1, y: 0 }} 
          transition={{ duration: 0.8, delay: 0.9 }} 
          className="w-full md:w-auto flex flex-col items-center"
        >
          <button 
            onClick={() => router.push('/dashboard')}
            className={`bg-primary-container text-background h-[44px] px-lg rounded flex items-center justify-center gap-sm font-mono text-label-caps uppercase transition-transform w-full md:w-auto hover:bg-primary-fixed cursor-pointer ${isPressed ? 'scale-95' : ''}`}
          >
            Start Planning
            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
          </button>
          <p className="font-caption text-outline mt-md">Press Enter to begin</p>
        </motion.div>
      </main>
    </div>
  );
}