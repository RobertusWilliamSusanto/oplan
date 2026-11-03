'use client';

import { useActionState } from 'react';
import { loginAction, type LoginActionResult } from '@/server/actions/auth';

export function LoginForm() {
  const [state, formAction, isPending] = useActionState<LoginActionResult | null, FormData>(
    loginAction,
    null
  );

  const hasError = state !== null && !state.success;

  return (
    <form action={formAction} className="flex flex-col gap-4 w-full">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="password" className="text-xs font-mono text-[#A0A8B8]">
          Kata Sandi Pemilik
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoFocus
          disabled={isPending}
          autoComplete="current-password"
          aria-describedby={hasError ? 'password-error' : undefined}
          aria-invalid={hasError ? 'true' : undefined}
          placeholder="••••••••••••"
          className="w-full bg-[#11151D] border border-[#232938] focus:border-[#8EA6FF] text-[#F3F5F7] px-3.5 py-2.5 rounded-xl font-mono text-sm outline-none transition-colors"
        />
      </div>

      {hasError && (
        <div
          id="password-error"
          role="alert"
          className="p-3 bg-[#2A1515] border border-[#F28B82]/40 rounded-xl text-xs font-mono text-[#F28B82] text-center"
        >
          {state.error || 'Password salah'}
        </div>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="w-full bg-[#8EA6FF] hover:bg-[#A3B8FF] disabled:opacity-50 text-[#0B0D12] font-semibold font-mono text-sm py-2.5 rounded-xl transition-colors cursor-pointer mt-1"
      >
        {isPending ? 'Memverifikasi...' : 'Masuk'}
      </button>
    </form>
  );
}
