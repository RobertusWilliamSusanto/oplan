import { NextResponse } from 'next/server';

export async function GET() {
  // Ultra-lightweight endpoint untuk pemicu cron eksternal (Vercel Cron / GitHub Actions)
  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    engine: 'Hybrid Web Push Engine (Zero Database Overhead)',
  });
}