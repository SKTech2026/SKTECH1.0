"use client";

import type { FormEvent } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import AuthLayout from "@/components/layouts/AuthLayout";
import PasswordInput from "@/components/auth/PasswordInput";
import { portalCallback } from "@/lib/auth-callback";

function OfficialAuthContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = portalCallback(searchParams.get("callbackUrl"), ["/dashboard/official", "/mobile/official"], "/dashboard/official");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onPasswordSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordLoading(true);
    setError(null);

    try {
      const normalizedEmail = email.trim().toLowerCase();
      const response = await signIn("credentials", {
        redirect: false,
        officialEmail: normalizedEmail,
        officialPassword: password,
        callbackUrl,
      });

      if (response?.url?.includes("error=official_blocked")) {
        setError("This Official account is inactive, rejected, or terminated. Contact your administrator.");
        return;
      }

      if (!response || response.error) {
        throw new Error("Invalid email or password.");
      }

      router.push(callbackUrl);
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "Failed to login using password.",
      );
    } finally {
      setPasswordLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Sign in as an SK Official"
      subtitle="Use the email address registered with your official account."
      portal="official"
      footer={<div className="border-t border-slate-200 pt-4 text-sm text-slate-600">KK member? <Link href="/kk/login" className="font-semibold text-blue-800 hover:underline">Open the KK Member Portal</Link>.</div>}
    >
      {error || searchParams.get("error") === "official_blocked" ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error ?? "This Official account is inactive, rejected, or terminated. Contact your administrator."}
        </p>
      ) : null}

      <form onSubmit={onPasswordSubmit} className="space-y-4" aria-busy={passwordLoading} autoComplete="on">
        <div>
          <label htmlFor="official-email" className="text-sm font-semibold text-slate-700">Email</label>
          <input
            id="official-email"
            name="officialEmail"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="registered email address"
            autoComplete="section-official username"
            required
            className="mt-2 w-full rounded-[7px] border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none transition focus:border-[#1452d9] focus:ring-4 focus:ring-[#1452d9]/10"
          />
        </div>
        <div>
          <label htmlFor="official-password" className="text-sm font-semibold text-slate-700">Password</label>
          <PasswordInput
            id="official-password"
            name="officialPassword"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
            autoComplete="section-official current-password"
            required
          />
        </div>

        <div className="text-right"><Link href="/forgot-password" className="inline-flex min-h-11 items-center text-sm font-semibold text-blue-800 hover:underline">Forgot password?</Link></div>

        <button
          type="submit"
          disabled={passwordLoading}
          className="w-full rounded-[7px] bg-[#1452d9] px-4 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-60"
        >
          {passwordLoading ? "Signing in..." : "Sign in to Official Portal"}
        </button>
      </form>

      <p className="mt-6 text-sm leading-6 text-slate-600">
        Account created by Staff? Set your password through your registered email using Forgot password.
      </p>

      <p className="mt-6 border-t border-slate-200 pt-6 text-sm text-slate-600">
        New official?{" "}
        <Link
          href="/official/auth/register"
          className="font-semibold text-[#1452d9] hover:text-[#0f43b5]"
        >
          Register as an SK Official
        </Link>
      </p>

    </AuthLayout>
  );
}

export default function OfficialAuthPage() {
  return <Suspense fallback={null}><OfficialAuthContent /></Suspense>;
}
