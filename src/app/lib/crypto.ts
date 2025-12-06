"use client";

import CryptoJS from "crypto-js";

export const generateEncryptionKey = () =>
  CryptoJS.lib.WordArray.random(16).toString(); // 128-bit key

export const calculateHash = (content: string) =>
  CryptoJS.SHA256(content).toString();

export const encryptContent = (content: string, key: string) =>
  CryptoJS.AES.encrypt(content, key).toString();

export const arrayBufferToBase64 = (buffer: ArrayBuffer) => {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000; // process in chunks to avoid stack limits

  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }

  return btoa(binary);
};

export const base64ToArrayBuffer = (base64: string) => {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return buffer;
};

export const decryptContent = (encryptedData: string, key: string) => {
  try {
    const bytes = CryptoJS.AES.decrypt(encryptedData, key);
    return bytes.toString(CryptoJS.enc.Utf8);
  } catch (err) {
    // Return empty string so callers can treat this as a failed integrity check.
    return "";
  }
};
