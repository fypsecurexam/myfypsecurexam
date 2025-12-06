 "use client";

import Link from "next/link";
import { FileText, Upload } from "lucide-react";
import { Header } from "../components/Header";
import { useAuthGuard } from "../hooks/useAuthGuard";

export default function DashboardPage() {
  useAuthGuard();

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <main className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-16">
        <div className="space-y-3 text-center">
          <h2 className="text-4xl font-bold text-gray-900">Welcome back!</h2>
          <p className="text-gray-600">
            Ready to manage your exam papers? Upload new files or access your existing collection with complete security and ease.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Link
            href="/upload"
            className="group flex min-h-[200px] flex-col justify-between rounded-2xl border border-gray-200 bg-white p-8 shadow-lg transition hover:bg-gradient-to-br hover:from-blue-600 hover:to-blue-500 hover:text-white hover:shadow-xl"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 transition group-hover:bg-white/20">
              <Upload className="h-6 w-6 text-blue-600 transition group-hover:text-white" />
            </div>
            <div className="space-y-2">
              <h3 className="text-xl font-bold text-gray-900 transition group-hover:text-white">Upload New Exam</h3>
              <p className="text-sm text-gray-600 transition group-hover:text-blue-50">
                Drag and drop your exam files or click to browse. Files are automatically encrypted and stored securely.
              </p>
            </div>
          </Link>

          <Link
            href="/files"
            className="group flex min-h-[200px] flex-col justify-between rounded-2xl border border-gray-200 bg-white p-8 shadow-lg transition hover:bg-gradient-to-br hover:from-blue-600 hover:to-blue-500 hover:text-white hover:shadow-xl"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 transition group-hover:bg-white/20">
              <FileText className="h-6 w-6 text-red-500 transition group-hover:text-white" />
            </div>
            <div className="space-y-2">
              <h3 className="text-xl font-bold text-gray-900 transition group-hover:text-white">View My Exams</h3>
              <p className="text-sm text-gray-600 transition group-hover:text-blue-50">
                Access, download, or manage your uploaded exam papers. Search and organize your files easily.
              </p>
            </div>
          </Link>
        </div>
      </main>
    </div>
  );
}
