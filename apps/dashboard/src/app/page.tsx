'use client';
import { useState, useEffect } from 'react';
import { NetworkStats } from '../components/NetworkStats';
import { HeroSection } from '../components/HeroSection';
import { HowItWorks } from '../components/HowItWorks';
import { RevenueModel } from '../components/RevenueModel';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#09090b]">
      <Navbar />
      <HeroSection />
      <NetworkStats />
      <HowItWorks />
      <RevenueModel />
      <Footer />
    </main>
  );
}
