import Image from "next/image";
import Link from "next/link";
import { Lock, ShieldCheck, Upload } from "lucide-react";
import { Header } from "./components/Header";
import heroImg from "../media/index.png";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white">
      <Header />
      <main className="mx-auto flex max-w-6xl flex-col gap-12 px-6 py-16 lg:flex-row lg:items-center lg:gap-16 lg:py-24">
        <div className="max-w-xl space-y-6">
          <h1 className="text-5xl font-bold leading-tight text-gray-900">
            Keep your exams <span className="text-blue-600">safe & secure</span>
          </h1>
          <p className="text-lg text-gray-600">
            Upload, store, and manage your exam papers with confidence. Our platform ensures your files stay protected while remaining easily accessible when you need them.
          </p>
          <div className="flex flex-wrap gap-4">
            <Link
              href="/register"
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-blue-500"
            >
              Start Free Today
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </Link>
          </div>
          <div className="flex flex-wrap gap-8 text-sm text-gray-700">
            <div>
              <div className="text-2xl font-bold text-gray-900">256-bit</div>
              <div className="text-gray-600">Encryption</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-900">100%</div>
              <div className="text-gray-600">Secure</div>
            </div>
          </div>
        </div>
        <div className="w-full max-w-md rounded-3xl bg-white p-4 shadow-2xl">
          <div className="relative mx-auto flex h-80 w-auto items-center justify-center rounded-2xl bg-blue-50 overflow-hidden">
            <Image src={heroImg} alt="Secure exam illustration" className="h-full w-full object-cover" priority />
          </div>
        </div>
      </main>
    </div>
  );
}
