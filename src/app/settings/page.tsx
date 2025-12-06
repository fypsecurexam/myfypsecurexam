"use client";

import Image from "next/image";
import { FormEvent, useEffect, useState } from "react";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { Header } from "../components/Header";
import { useAuth } from "../context/AuthContext";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { storage } from "../lib/firebase";

export default function SettingsPage() {
  useAuthGuard();
  const { user, updateProfile } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(user?.displayName || "");
    setPhotoPreview(user?.photoURL || null);
  }, [user]);

  const handleFileChange = (file: File | null) => {
    setSelectedFile(file);
    setError(null);
    setSuccess(null);
    if (!file) {
      setPhotoPreview(user?.photoURL || null);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPhotoPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      let photoURL = photoPreview || null;
      if (selectedFile) {
        const storageRef = ref(storage, `avatars/${user.uid}`);
        const buffer = await selectedFile.arrayBuffer();
        await uploadBytes(storageRef, new Uint8Array(buffer), {
          contentType: selectedFile.type || "image/png",
        });
        photoURL = await getDownloadURL(storageRef);
      }
      await updateProfile({
        displayName: displayName.trim() || null,
        photoURL,
      });
      setSuccess("Profile updated successfully.");
      setSelectedFile(null);
    } catch (err) {
      console.error(err);
      setError("Could not update profile. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (!user) return null;

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <main className="mx-auto flex max-w-3xl flex-col gap-10 px-6 py-14">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">User Settings</h1>
          <p className="text-sm text-gray-600">Update your display name and avatar.</p>
        </div>

        <form onSubmit={handleSubmit} className="rounded-2xl border border-gray-200 bg-white p-8 shadow-lg space-y-6">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 overflow-hidden rounded-full bg-gray-100">
              {photoPreview ? (
                <Image src={photoPreview} alt="Avatar preview" width={64} height={64} className="h-16 w-16 object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-lg font-semibold text-gray-500">
                  {user.displayName?.[0]?.toUpperCase() || "U"}
                </div>
              )}
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700">Profile Photo</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                className="mt-2 block text-sm text-gray-600 file:mr-3 file:rounded-md file:border-0 file:bg-blue-600 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-blue-500"
              />
              <p className="mt-1 text-xs text-gray-500">JPG or PNG up to a few MB.</p>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700" htmlFor="displayName">
              Display Name
            </label>
            <input
              id="displayName"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              placeholder="Enter your name"
            />
          </div>

          {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          {success && <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{success}</div>}

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setDisplayName(user.displayName || "");
                setPhotoPreview(user.photoURL || null);
                setSelectedFile(null);
                setError(null);
                setSuccess(null);
              }}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              Reset
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-blue-500 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
