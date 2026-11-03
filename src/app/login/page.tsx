import Link from 'next/link';
import { LoginForm } from './LoginForm';

export const metadata = {
  title: 'Login Pemilik — OPlan',
  robots: {
    index: false,
    follow: false,
  },
};

export default function LoginPage() {
  return (
    <div className="min-h-screen w-full bg-[#0B0D12] text-[#F3F5F7] flex flex-col justify-center items-center px-4 antialiased">
      <div className="w-full max-w-[360px] bg-[#161B25] border border-[#232938] rounded-2xl p-6 shadow-2xl flex flex-col gap-6">
        <div className="flex flex-col gap-1 text-center">
          <h1 className="font-semibold text-xl tracking-tight text-white">OPlan</h1>
          <p className="text-xs font-mono text-[#A0A8B8]">Autentikasi Pemilik Sesi Pribadi</p>
        </div>

        <LoginForm />

        <div className="text-center pt-2 border-t border-[#232938]">
          <Link
            href="/"
            className="text-xs font-mono text-[#A0A8B8] hover:text-[#8EA6FF] transition-colors"
          >
            ← Kembali ke Mode Demo
          </Link>
        </div>
      </div>
    </div>
  );
}
