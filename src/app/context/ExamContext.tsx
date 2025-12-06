"use client";

import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from "react";
import { ExamFile } from "../types/exam";
import { db } from "../lib/firebase";
import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { useAuth } from "./AuthContext";

interface ExamContextValue {
  files: ExamFile[];
  loading: boolean;
  addFile: (file: Omit<ExamFile, "id" | "ownerId">, options?: { onProgress?: (progress: number) => void }) => Promise<ExamFile | null>;
  getFileById: (id: string) => ExamFile | undefined;
}

const ExamContext = createContext<ExamContextValue | null>(null);

export const ExamProvider = ({ children }: { children: React.ReactNode }) => {
  const [files, setFiles] = useState<ExamFile[]>([]);
  const [loading, setLoading] = useState(false);
  const { user } = useAuth();
  const FIRESTORE_INLINE_LIMIT = 950_000; // conservative limit under ~1MB field max (Firestore's hard limit)
  const CHUNK_SIZE = 800_000; // 800KB chunks to stay well under 1MB Firestore limit

  // Load saved files from Firestore for the authenticated user
  useEffect(() => {
    if (!user) {
      setFiles([]);
      return;
    }

    const load = async () => {
      setLoading(true);
      try {
        const examsRef = collection(db, "users", user.uid, "exams");
        const snapshot = await getDocs(query(examsRef, orderBy("createdAt", "desc")));
        const loaded = snapshot.docs.map((doc) => {
          const data = doc.data() as Partial<ExamFile> & { uploadDate?: string; createdAt?: { toDate: () => Date } };
          return {
            id: doc.id,
            name: data.name ?? "Untitled",
            encryptedData: data.encryptedData || undefined,
            storagePath: data.storagePath || undefined,
            chunkCount: data.chunkCount || undefined,
            hash: data.hash ?? "",
            uploadDate: data.uploadDate ?? (data.createdAt ? data.createdAt.toDate().toLocaleDateString() : ""),
            size: data.size ?? "",
            mimeType: data.mimeType ?? "application/octet-stream",
            encoding: data.encoding ?? "base64",
            ownerId: data.ownerId ?? user.uid,
          } satisfies ExamFile;
        });
        setFiles(loaded);
      } catch (err) {
        console.warn("Unable to load exams from Firestore", err);
        setFiles([]);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [user]);

  const addFile = useCallback(
    async (file: Omit<ExamFile, "id" | "ownerId">, options?: { onProgress?: (progress: number) => void }) => {
      if (!user) {
        console.warn("addFile called without an authenticated user");
        return null;
      }

      try {
        const examsRef = collection(db, "users", user.uid, "exams");
        const docRef = doc(examsRef); // pre-generate ID so we can use it for storage

        // Decide whether to store ciphertext inline or split into chunks
        const encryptedPayload = file.encryptedData ?? "";
        const payloadBytes = new TextEncoder().encode(encryptedPayload).length;
        const saveInline = payloadBytes <= FIRESTORE_INLINE_LIMIT;

        let chunkCount = 0;

        if (!saveInline) {
          // Split into chunks for large files
          console.log(`File size (${payloadBytes} bytes) exceeds inline limit. Splitting into chunks...`);
          const chunks: string[] = [];
          for (let i = 0; i < encryptedPayload.length; i += CHUNK_SIZE) {
            chunks.push(encryptedPayload.substring(i, i + CHUNK_SIZE));
          }
          chunkCount = chunks.length;
          console.log(`Split into ${chunkCount} chunks`);

          // Store each chunk in subcollection
          const chunksRef = collection(db, "users", user.uid, "exams", docRef.id, "chunks");
          for (let i = 0; i < chunks.length; i++) {
            const chunkDoc = doc(chunksRef, i.toString());
            await setDoc(chunkDoc, { data: chunks[i], index: i });

            // Report progress during chunk uploads
            const progress = 50 + Math.round((i + 1) / chunks.length * 40);
            options?.onProgress?.(progress);
          }
        } else {
          console.log(`File size (${payloadBytes} bytes) fits inline limit. Storing in Firestore...`);
          // Report progress for inline storage
          options?.onProgress?.(50);
        }

        // Build document data, excluding encryptedData when chunking
        const { encryptedData: _, ...fileWithoutEncryptedData } = file;
        const docData: Record<string, unknown> = {
          ...fileWithoutEncryptedData,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
        };

        if (saveInline) {
          docData.encryptedData = encryptedPayload;
        } else {
          docData.chunkCount = chunkCount;
        }

        await setDoc(docRef, docData);

        // Report progress after Firestore write completes
        options?.onProgress?.(95);

        const savedFile: ExamFile = {
          ...file,
          id: docRef.id,
          ownerId: user.uid,
          encryptedData: saveInline ? encryptedPayload : undefined,
          chunkCount: saveInline ? undefined : chunkCount,
        };

        setFiles((prev) => [savedFile, ...prev]);
        options?.onProgress?.(100);
        return savedFile;
      } catch (err) {
        console.error("Failed to save encrypted exam to Firestore", err);
        return null;
      }
    },
    [user]
  );

  const getFileById = useCallback(
    (id: string) => files.find((file) => file.id === id && (!user || file.ownerId === user.uid)),
    [files, user]
  );

  const value = useMemo(
    () => ({ files, loading, addFile, getFileById }),
    [files, loading, addFile, getFileById]
  );

  return <ExamContext.Provider value={value}>{children}</ExamContext.Provider>;
};

export const useExamContext = () => {
  const ctx = useContext(ExamContext);
  if (!ctx) throw new Error("useExamContext must be used within ExamProvider");
  return ctx;
};
