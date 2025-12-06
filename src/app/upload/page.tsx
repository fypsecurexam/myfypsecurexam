"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle, FileText } from "lucide-react";
import { Header } from "../components/Header";
import { useExamContext } from "../context/ExamContext";
import { arrayBufferToBase64, calculateHash, encryptContent } from "../lib/crypto";
import { ExamFile } from "../types/exam";
import { useAuthGuard } from "../hooks/useAuthGuard";

type UploadStatus = "idle" | "encrypting" | "uploading" | "success";

export default function UploadPage() {
  const router = useRouter();
  const { addFile } = useExamContext();
  useAuthGuard();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadStatus, setUploadStatus] = useState<UploadStatus>("idle");
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [userPassphrase, setUserPassphrase] = useState("");
  const [generatedKey, setGeneratedKey] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleEncrypt = () => {
    if (!selectedFile) return;
    setError(null);

    // Validate passphrase
    if (!userPassphrase.trim()) {
      setError("Please enter a passphrase to encrypt your file.");
      return;
    }

    // Validate file size before encryption (large files will be chunked)
    const maxSize = 5_000_000; // ~5MB original file size limit (will be chunked if needed)
    if (selectedFile.size > maxSize) {
      setError(`File is too large (${(selectedFile.size / 1024 / 1024).toFixed(1)}MB). Maximum file size is ${(maxSize / 1024 / 1024).toFixed(0)}MB.`);
      return;
    }

    setUploadStatus("encrypting");

    const reader = new FileReader();
    reader.onload = (event) => {
      const buffer = event.target?.result;
      if (!(buffer instanceof ArrayBuffer)) {
        setError("Could not read the selected file.");
        setUploadStatus("idle");
        return;
      }
      const base64Content = arrayBufferToBase64(buffer);
      (async () => {
        try {
          const key = userPassphrase;
          const fileHash = calculateHash(base64Content);
          const encryptedData = encryptContent(base64Content, key);

          setUploadStatus("uploading");
          setUploadProgress(0);

          const newFile: Omit<ExamFile, "id" | "ownerId"> = {
            name: selectedFile.name,
            mimeType: selectedFile.type || "application/octet-stream",
            encoding: "base64",
            encryptedData,
            hash: fileHash,
            uploadDate: new Date().toLocaleDateString(),
            size: `${(selectedFile.size / 1024).toFixed(2)} KB`,
          };

          const saved = await addFile(newFile, {
            onProgress: (pct) => setUploadProgress(pct),
          });
          if (!saved) {
            setError("Could not save the encrypted file. Check browser console for details.");
            setUploadStatus("idle");
            setUploadProgress(null);
            return;
          }

          setGeneratedKey(key);
          setUploadStatus("success");
          setUploadProgress(null);
        } catch (err) {
          console.error(err);
          setError("Something went wrong while encrypting this file.");
          setUploadStatus("idle");
          setUploadProgress(null);
        }
      })();
    };
    reader.onerror = () => {
      setError("Could not read the selected file.");
      setUploadStatus("idle");
    };
    reader.readAsArrayBuffer(selectedFile);
  };

  const resetState = () => {
    setSelectedFile(null);
    setUploadStatus("idle");
    setUserPassphrase("");
    setGeneratedKey("");
    setUploadProgress(null);
  };

  const copyKey = () => {
    if (!generatedKey) return;
    navigator.clipboard?.writeText(generatedKey);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <main className="mx-auto flex max-w-3xl flex-col gap-8 px-6 py-14">
        <div className="space-y-2 text-center">
          <h1 className="text-3xl font-bold text-gray-900">Upload Exam File</h1>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-8 shadow-lg">
          {uploadStatus === "success" ? (
            <div className="space-y-6">
              <div className="flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-green-700">
                <CheckCircle className="h-5 w-5" />
                <span className="font-semibold">File uploaded successfully</span>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-6">
                <div className="flex items-center gap-2 text-amber-900">
                  <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  <span className="text-sm font-semibold">Save Your Encryption Key</span>
                </div>
                <p className="mt-2 text-sm text-amber-800">
                  Important: Save this key now! You&apos;ll need it to decrypt your exam file. This key will not be shown again.
                </p>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <input
                    readOnly
                    value={generatedKey}
                    className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 font-mono text-sm text-gray-900"
                  />
                  <button
                    onClick={copyKey}
                    className="flex shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow transition hover:bg-blue-500"
                  >
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    Copy Key
                  </button>
                </div>
                <button
                  onClick={() => alert("Key copied to clipboard!")}
                  className="mt-3 text-sm text-blue-600 hover:underline"
                >
                  I&apos;ve Saved The Key
                </button>
              </div>
              <button
                onClick={() => router.push("/files")}
                className="w-full rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow transition hover:bg-blue-500"
              >
                View My Exams
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 px-8 py-12 text-center transition hover:border-blue-400">
                <FileText className="mb-4 h-12 w-12 text-gray-400" />
                <p className="text-base font-semibold text-gray-900">Click to browse or drag and drop</p>
                <p className="text-sm text-gray-500">PDF or DOCX files only</p>
                <input
                  type="file"
                  accept=".txt,.pdf,.docx"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="mt-6 w-full text-sm text-gray-600 file:mr-4 file:rounded-full file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-blue-500"
                />
                {selectedFile && (
                  <div className="mt-4 rounded-lg bg-blue-50 px-4 py-2">
                    <p className="text-sm text-blue-900">
                      Selected file: <span className="font-semibold">{selectedFile.name}</span>
                    </p>
                  </div>
                )}
              </div>

              {selectedFile && (
                <>
                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-gray-700">Your Passphrase</label>
                    <input
                      type="password"
                      value={userPassphrase}
                      onChange={(e) => setUserPassphrase(e.target.value)}
                      placeholder="Enter your passphrase"
                      className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                    />
                    <p className="text-xs text-gray-500">
                      This passphrase will be used to encrypt your file. Keep it safe - you&apos;ll need it to decrypt later.
                    </p>
                  </div>

                  <button
                    onClick={handleEncrypt}
                    disabled={!selectedFile || !userPassphrase || uploadStatus === "encrypting" || uploadStatus === "uploading"}
                    className="w-full rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {uploadStatus === "encrypting"
                      ? "Encrypting..."
                      : uploadStatus === "uploading"
                        ? uploadProgress !== null
                          ? `Uploading... ${uploadProgress}%`
                          : "Uploading..."
                        : "Encrypt & Upload"}
                  </button>
                </>
              )}

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
