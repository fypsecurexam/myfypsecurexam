"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, Lock } from "lucide-react";
import { Header } from "../../components/Header";
import { useExamContext } from "../../context/ExamContext";
import { base64ToArrayBuffer, calculateHash, decryptContent } from "../../lib/crypto";
import { useAuthGuard } from "../../hooks/useAuthGuard";
import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { db } from "../../lib/firebase";

type IntegrityStatus = "pending" | "verified" | "tampered";

export default function DecryptPage() {
  const params = useParams<{ id: string }>();
  const { getFileById, loading } = useExamContext();
  const file = useMemo(() => getFileById(params.id), [getFileById, params.id]);
  useAuthGuard();

  const [decryptionKey, setDecryptionKey] = useState("");
  const [ciphertext, setCiphertext] = useState<string | null>(file?.encryptedData ?? null);
  const [cipherLoading, setCipherLoading] = useState(false);
  const [cipherError, setCipherError] = useState<string | null>(null);
  const [decryptedContent, setDecryptedContent] = useState<string | null>(null); // raw decrypted payload (base64 or utf8)
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [integrityStatus, setIntegrityStatus] = useState<IntegrityStatus>("pending");

  const decodeBase64ToText = (base64: string) => {
    try {
      const buffer = base64ToArrayBuffer(base64);
      return new TextDecoder().decode(new Uint8Array(buffer));
    } catch {
      return null;
    }
  };

  useEffect(() => {
    // Clean up previous PDF blob URL if exists
    if (pdfBlobUrl) {
      URL.revokeObjectURL(pdfBlobUrl);
    }
    setCiphertext(file?.encryptedData ?? null);
    setCipherError(null);
    setDecryptedContent(null);
    setPreviewText(null);
    setPdfBlobUrl(null);
    setIntegrityStatus("pending");
  }, [file]);

  // Cleanup blob URL on unmount
  useEffect(() => {
    return () => {
      if (pdfBlobUrl) {
        URL.revokeObjectURL(pdfBlobUrl);
      }
    };
  }, [pdfBlobUrl]);

  // Load chunks if file is chunked
  useEffect(() => {
    let cancelled = false;
    const loadChunks = async () => {
      if (!file?.chunkCount || ciphertext) return;

      setCipherLoading(true);
      setCipherError(null);

      try {
        const user = file.ownerId;
        if (!user) {
          throw new Error("File owner not found");
        }

        const chunksRef = collection(db, "users", user, "exams", file.id, "chunks");
        const chunksQuery = query(chunksRef, orderBy("index", "asc"));
        const snapshot = await getDocs(chunksQuery);

        if (snapshot.empty) {
          throw new Error("No chunks found for this file");
        }

        // Reassemble chunks in order
        const chunks = snapshot.docs.map(doc => doc.data().data as string);
        const assembled = chunks.join("");

        if (!cancelled) {
          setCiphertext(assembled);
          console.log(`Loaded and assembled ${chunks.length} chunks`);
        }
      } catch (err) {
        console.error("Failed to load chunks:", err);
        if (!cancelled) {
          setCipherError("Could not load encrypted file chunks. Please try again.");
        }
      } finally {
        if (!cancelled) {
          setCipherLoading(false);
        }
      }
    };

    loadChunks();
    return () => {
      cancelled = true;
    };
  }, [file, ciphertext]);

  if (loading || cipherLoading) {
    return (
      <div className="min-h-screen text-slate-100">
        <Header />
        <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-16 text-center">
          <p className="text-sm text-slate-300">Loading exam...</p>
        </main>
      </div>
    );
  }

  if (!file) {
    return (
      <div className="min-h-screen text-slate-100">
        <Header />
        <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-16 text-center">
          <p className="text-sm text-slate-300">We could not find that encrypted file.</p>
          <Link
            href="/files"
            className="mx-auto rounded-xl border border-sky-500 px-6 py-3 text-sm font-semibold text-sky-100 transition hover:-translate-y-0.5 hover:border-sky-400 hover:text-white"
          >
            Back to my exams
          </Link>
        </main>
      </div>
    );
  }

  const handleDecrypt = () => {
    if (!decryptionKey) return;

    if (!ciphertext) {
      setCipherError("No encrypted data available for this file.");
      return;
    }

    const decryptedPayload = decryptContent(ciphertext, decryptionKey);

    if (!decryptedPayload) {
      setIntegrityStatus("tampered");
      setDecryptedContent(null);
      setPreviewText(null);
      return;
    }

    const isValid = calculateHash(decryptedPayload) === file.hash;
    setIntegrityStatus(isValid ? "verified" : "tampered");

    if (isValid) {
      setDecryptedContent(decryptedPayload);

      if (file.encoding === "base64") {
        const isTextLike = file.mimeType?.startsWith("text/") || file.mimeType === "application/json";
        const isPdf = file.mimeType === "application/pdf";

        if (isTextLike) {
          const text = decodeBase64ToText(decryptedPayload);
          setPreviewText(text);
          setPdfBlobUrl(null);
        } else if (isPdf) {
          // Create blob URL for PDF preview
          const buffer = base64ToArrayBuffer(decryptedPayload);
          const blob = new Blob([buffer], { type: "application/pdf" });
          const url = URL.createObjectURL(blob);
          setPdfBlobUrl(url);
          setPreviewText(null);
        } else {
          setPreviewText(null);
          setPdfBlobUrl(null);
        }
      } else {
        setPreviewText(decryptedPayload);
        setPdfBlobUrl(null);
      }
    } else {
      setDecryptedContent(null);
      setPreviewText(null);
      setPdfBlobUrl(null);
    }
  };

  const handleDownload = () => {
    if (!decryptedContent) return;

    try {
      const blob =
        file.encoding === "base64"
          ? new Blob([base64ToArrayBuffer(decryptedContent)], {
              type: file.mimeType || "application/octet-stream",
            })
          : new Blob([decryptedContent], { type: file.mimeType || "text/plain" });

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = file.name;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Failed to download decrypted file", err);
    }
  };

  const resetState = () => {
    if (pdfBlobUrl) {
      URL.revokeObjectURL(pdfBlobUrl);
    }
    setDecryptionKey("");
    setDecryptedContent(null);
    setPreviewText(null);
    setPdfBlobUrl(null);
    setIntegrityStatus("pending");
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <main className="mx-auto max-w-3xl px-6 py-14">
        <Link
          href="/files"
          className="flex items-center gap-2 text-sm text-blue-600 hover:text-blue-700"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to exams
        </Link>

        <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-8 shadow-lg">
          <div className="space-y-2">
            <h1 className="text-2xl font-bold text-gray-900">{file.name}</h1>
          </div>

          {decryptedContent ? (
            <div className="mt-8 space-y-5">
              {pdfBlobUrl ? (
                <div className="rounded-xl border border-gray-200 bg-gray-50 overflow-hidden">
                  <embed
                    src={pdfBlobUrl}
                    type="application/pdf"
                    className="w-full h-[600px]"
                    title="PDF Preview"
                  />
                </div>
              ) : previewText ? (
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 font-mono text-sm text-gray-900 shadow-inner max-h-64 overflow-auto whitespace-pre-wrap">
                  {previewText}
                </div>
              ) : (
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-600">
                  Preview unavailable for this file type. Use the download button to retrieve the original file.
                </div>
              )}

              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                <div className="text-sm text-gray-600">
                  <p><span className="font-semibold text-gray-900">File Name:</span> {file.name}</p>
                  <p className="mt-1"><span className="font-semibold text-gray-900">File Type:</span> PDF Document</p>
                  <p className="mt-1"><span className="font-semibold text-gray-900">File Size:</span> {file.size}</p>
                  <p className="mt-1"><span className="font-semibold text-gray-900">Upload Date:</span> {file.uploadDate}</p>
                </div>
              </div>

              <button
                onClick={handleDownload}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow transition hover:bg-blue-500"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Decrypt and Download
              </button>
            </div>
          ) : (
            <div className="mt-8 space-y-6">
              <div className="space-y-2">
                <label className="text-sm font-semibold text-gray-700">Enter Decryption Key</label>
                <input
                  type="text"
                  value={decryptionKey}
                  onChange={(e) => setDecryptionKey(e.target.value)}
                  placeholder="Enter your decryption key"
                  className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 font-mono text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                />
              </div>

              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                <h3 className="text-sm font-semibold text-gray-900 mb-3">File Details</h3>
                <div className="text-sm text-gray-600 space-y-1">
                  <p><span className="font-semibold text-gray-900">File Name:</span> {file.name}</p>
                  <p><span className="font-semibold text-gray-900">File Size:</span> {file.size}</p>
                  <p><span className="font-semibold text-gray-900">Upload Date:</span> {file.uploadDate}</p>
                </div>
              </div>

              <button
                onClick={handleDecrypt}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow transition hover:bg-blue-500"
              >
                <Lock className="h-4 w-4" /> Decrypt and Download
              </button>

              {cipherError && (
                <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  <AlertCircle className="h-4 w-4" />
                  <span>{cipherError}</span>
                </div>
              )}

              {integrityStatus === "tampered" && (
                <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  <AlertCircle className="h-4 w-4" />
                  <span>Integrity check failed or the key is incorrect.</span>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
