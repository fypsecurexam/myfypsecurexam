"use client";

import Link from "next/link";
import { FileText, Lock } from "lucide-react";
import { Header } from "../components/Header";
import { useExamContext } from "../context/ExamContext";
import { useAuthGuard } from "../hooks/useAuthGuard";

export default function FilesPage() {
  useAuthGuard();
  const { files, loading } = useExamContext();

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <main className="mx-auto max-w-6xl px-6 py-14">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">My Exams</h1>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-sm">
              <button className="rounded-lg bg-blue-600 px-3 py-2 text-white">Date</button>
              <button className="rounded-lg bg-white px-3 py-2 text-gray-700 border border-gray-200">Name</button>
              <button className="rounded-lg bg-white p-2 text-gray-700 border border-gray-200">
                <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M5 3a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2V5a2 2 0 00-2-2H5zM5 11a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 00-2-2H5zM11 5a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V5zM11 13a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                </svg>
              </button>
              <button className="rounded-lg bg-white p-2 text-gray-700 border border-gray-200">
                <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M3 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" />
                </svg>
              </button>
            </div>
            <Link
              href="/upload"
              className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-blue-500"
            >
              + Upload New Exam
            </Link>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {loading && (
            <div className="col-span-3 rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-500">
              Loading files...
            </div>
          )}

          {!loading && files.length === 0 && (
            <div className="col-span-3 rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-500">
              No files uploaded yet.
            </div>
          )}

          {files.map((file) => (
            <div
              key={file.id}
              className="flex h-full flex-col rounded-xl border border-gray-200 bg-white p-6 shadow-sm transition hover:shadow-md"
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="flex items-center gap-1 rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700">
                  <Lock className="h-3 w-3" /> Encrypted
                </span>
              </div>
              <FileText className="h-12 w-12 text-gray-400" />
              <h3 className="mt-3 text-base font-semibold text-gray-900 truncate" title={file.name}>
                {file.name}
              </h3>
              <p className="mt-1 text-xs text-gray-500">Created {file.uploadDate}</p>
              <div className="mt-auto pt-6">
                <Link
                  href={`/decrypt/${file.id}`}
                  className="flex w-full items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500"
                >
                  View Details
                </Link>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
