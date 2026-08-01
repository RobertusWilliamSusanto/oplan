"use client";

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();

  const navItems = [
    { name: 'Dashboard', icon: 'dashboard', href: '/dashboard' },
    { name: 'Today', icon: 'today', href: '/today' },
    { name: 'Calendar', icon: 'calendar_month', href: '/calendar' },
    { name: 'Analytics', icon: 'insert_chart', href: '/analytics' },
    { name: 'Settings', icon: 'settings', href: '/settings' },
  ];

  return (
    <div className="flex h-screen overflow-hidden font-body-md text-on-surface bg-background">
      {/* Sidebar Desktop */}
      <nav className="hidden md:flex flex-col gap-2 p-4 h-full w-64 fixed left-0 top-0 bg-surface-container-low border-r border-outline-variant z-40">
        <div className="flex items-center gap-4 mb-lg px-4 pt-4">
          <div className="flex flex-col">
            <span className="font-headline-md font-semibold text-primary">OPlan</span>
            <span className="font-caption text-on-surface-variant">Deep Worker</span>
          </div>
        </div>
        <div className="flex flex-col gap-2 flex-grow">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.name}
                href={item.href}
                className={`flex items-center gap-4 px-4 py-3 rounded-lg transition-all duration-150 ${
                  isActive
                    ? 'bg-secondary-container text-on-secondary-container border-l-4 border-primary font-medium'
                    : 'text-on-surface-variant hover:bg-surface-container-highest'
                }`}
              >
                <span
                  className="material-symbols-outlined"
                  style={{ fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0" }}
                >
                  {item.icon}
                </span>
                <span className="font-body-md">{item.name}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Main Container */}
      <div className="flex-1 flex flex-col w-full md:ml-64 relative overflow-y-auto">
        <header className="w-full top-0 sticky bg-surface border-b border-outline-variant z-30 flex justify-between items-center h-16 px-margin-mobile md:px-margin-desktop max-w-max-width-content mx-auto">
          <h1 className="font-headline-md font-semibold text-primary md:hidden">OPlan</h1>
          <div className="hidden md:flex flex-1" />
          <button className="text-on-surface-variant hover:bg-secondary-container/50 transition-colors p-2 rounded-full flex items-center justify-center">
            <span className="material-symbols-outlined">notifications</span>
          </button>
        </header>
        {children}
      </div>

      {/* Mobile Bottom Navbar */}
      <nav className="fixed bottom-0 left-0 w-full z-50 flex justify-around items-center h-14 pb-safe bg-surface-container md:hidden border-t border-outline-variant">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.name}
              href={item.href}
              className={`flex flex-col items-center justify-center transition-transform active:scale-90 w-full h-full ${
                isActive ? 'text-primary font-bold' : 'text-on-surface-variant'
              }`}
            >
              <span
                className="material-symbols-outlined"
                style={{ fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0" }}
              >
                {item.icon}
              </span>
              <span className="font-mono text-[10px] mt-1">{item.name}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}