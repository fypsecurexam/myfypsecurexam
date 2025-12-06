export interface ExamFile {
  id: string;
  name: string;
  encryptedData?: string; // present if stored inline (small files)
  storagePath?: string; // present if stored in Firebase Storage (legacy)
  chunkCount?: number; // present if file is split into chunks (large files)
  hash: string;
  uploadDate: string;
  size: string;
  mimeType: string;
  encoding?: "base64" | "utf8";
  ownerId: string;
}
