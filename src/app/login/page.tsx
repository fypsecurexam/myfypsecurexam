"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthCredential } from "firebase/auth";
import { Header } from "../components/Header";
import { useAuth } from "../context/AuthContext";
import { VerificationCodeInput } from "../components/VerificationCodeInput";

type VerificationMethod = "password" | "google" | "microsoft";

export default function LoginPage() {
  const router = useRouter();
  const { initiate2FA, verify2FAAndLogin, loginWithGoogle2FA, loginWithMicrosoft2FA, cancelVerificationLock, user, initializing } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showVerification, setShowVerification] = useState(false);
  const [userUid, setUserUid] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string>("");
  const [verificationMethod, setVerificationMethod] = useState<VerificationMethod | null>(null);
  const [providerCredential, setProviderCredential] = useState<AuthCredential | null>(null);

  useEffect(() => {
    // Only redirect if user is authenticated AND not in verification flow
    if (!initializing && user && !showVerification) {
      router.replace("/dashboard");
    }
  }, [initializing, user, showVerification, router]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);

    // Set verification mode BEFORE signing in to prevent auto-redirect
    setShowVerification(true);
    setVerificationMethod("password");
    setProviderCredential(null);

    try {
      // Initiate 2FA - sends verification code to email
      const result = await initiate2FA(email, password);
      setUserUid(result.uid);
      setUserEmail(result.email);
    } catch (err: unknown) {
      console.error(err);
      const message = err instanceof Error ? err.message : "Invalid email or password. Please try again.";
      setError(message);
      setShowVerification(false); // Reset on error
      setVerificationMethod(null);
      setProviderCredential(null);
      setUserUid(null);
      setUserEmail("");
      cancelVerificationLock();
    } finally {
      setLoading(false);
    }
  };

  const handleVerificationComplete = async (code: string) => {
    if (!userUid || !verificationMethod) {
      setError("Please start a sign in request before entering the code.");
      return;
    }

    if ((verificationMethod === "google" || verificationMethod === "microsoft") && !providerCredential) {
      setError("Missing provider credentials. Please restart the sign in process.");
      return;
    }

    setError(null);
    setLoading(true);
    try {
      await verify2FAAndLogin({
        uid: userUid,
        code,
        email: userEmail,
        password: verificationMethod === "password" ? password : undefined,
        credential: verificationMethod !== "password" ? providerCredential ?? undefined : undefined,
        strategy: verificationMethod,
      });
      router.replace("/dashboard");
    } catch (err: unknown) {
      console.error(err);
      const message = err instanceof Error ? err.message : "Invalid verification code. Please try again.";
      setError(message);
      setLoading(false);
    }
  };

  const handleBackToLogin = () => {
    setShowVerification(false);
    setUserUid(null);
    setError(null);
    setPassword("");
    setVerificationMethod(null);
    setProviderCredential(null);
    setLoading(false);
    cancelVerificationLock();
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setLoading(true);

    // Set verification mode BEFORE signing in to prevent auto-redirect
    setShowVerification(true);
    setVerificationMethod("google");
    setProviderCredential(null);

    try {
      const result = await loginWithGoogle2FA("login");
      setUserUid(result.uid);
      setUserEmail(result.email);
      setProviderCredential(result.credential);
    } catch (err: unknown) {
      console.error(err);
      const message = err instanceof Error ? err.message : "Failed to sign in with Google. Please try again.";
      setError(message);
      setShowVerification(false); // Reset on error
      setVerificationMethod(null);
      setProviderCredential(null);
      setUserUid(null);
      setUserEmail("");
      cancelVerificationLock();
    } finally {
      setLoading(false);
    }
  };

  const handleMicrosoftLogin = async () => {
    setError(null);
    setLoading(true);

    // Set verification mode BEFORE signing in to prevent auto-redirect
    setShowVerification(true);
    setVerificationMethod("microsoft");
    setProviderCredential(null);

    try {
      const result = await loginWithMicrosoft2FA("login");
      setUserUid(result.uid);
      setUserEmail(result.email);
      setProviderCredential(result.credential);
    } catch (err: unknown) {
      console.error(err);
      const message = err instanceof Error ? err.message : "Failed to sign in with Microsoft. Please try again.";
      setError(message);
      setShowVerification(false); // Reset on error
      setVerificationMethod(null);
      setProviderCredential(null);
      setUserUid(null);
      setUserEmail("");
      cancelVerificationLock();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <main className="flex min-h-[calc(100vh-80px)] items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-10 shadow-lg">
          {!showVerification ? (
            <>
              <h2 className="text-2xl font-bold text-gray-900">Sign in to SecureXam</h2>
              <p className="mt-2 text-sm text-gray-600">Welcome back! Please sign in to continue</p>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <button
              onClick={handleGoogleLogin}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              Google
            </button>
            <button
              onClick={handleMicrosoftLogin}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <svg className="h-5 w-5" viewBox="0 0 21 21">
                <path fill="#f35325" d="M0 0h10v10H0z"/>
                <path fill="#81bc06" d="M11 0h10v10H11z"/>
                <path fill="#05a6f0" d="M0 11h10v10H0z"/>
                <path fill="#ffba08" d="M11 11h10v10H11z"/>
              </svg>
              Microsoft
            </button>
          </div>

          <div className="mt-6 flex items-center">
            <div className="flex-1 border-t border-gray-300"></div>
            <span className="px-4 text-sm text-gray-500">or</span>
            <div className="flex-1 border-t border-gray-300"></div>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">Email address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                placeholder="Enter your email address"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                placeholder="Enter your password"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-gray-900 px-4 py-3 text-sm font-semibold text-white shadow transition hover:bg-gray-800 disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Continue"}
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </form>

              {error && (
                <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <p className="mt-6 text-center text-sm text-gray-600">
                Don&apos;t have an account? <Link href="/register" className="font-semibold text-blue-600 hover:text-blue-700">Sign up</Link>
              </p>
            </>
          ) : (
            <>
              <button
                onClick={handleBackToLogin}
                className="mb-4 flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                Back to login
              </button>

              <h2 className="text-2xl font-bold text-gray-900">Enter verification code</h2>
              <p className="mt-2 text-sm text-gray-600">
                We&apos;ve sent a 6-digit code to <span className="font-semibold">{userEmail}</span>
              </p>

              <div className="mt-8">
                <VerificationCodeInput
                  onComplete={handleVerificationComplete}
                  error={error}
                  loading={loading}
                />
              </div>

              <p className="mt-6 text-center text-sm text-gray-600">
                Didn&apos;t receive the code?{" "}
                <button
                  onClick={() => {
                    handleBackToLogin();
                  }}
                  className="font-semibold text-blue-600 hover:text-blue-700"
                >
                  Try again
                </button>
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
