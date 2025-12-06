"use client";

import { useState, useEffect } from "react";
import { db, auth } from "../lib/firebase";
import {
  collection,
  getDocs,
  deleteDoc,
  doc,
  query,
  collectionGroup,
  writeBatch,
} from "firebase/firestore";
import type { ExamFile } from "../types/exam";

interface UserExam {
  userId: string;
  userEmail?: string;
  exam: ExamFile & { firestoreId: string };
}

export default function DevDatabasePanel() {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(true);
  const [position, setPosition] = useState({ x: 20, y: 20 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [allExams, setAllExams] = useState<UserExam[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"exams" | "users" | "stats">("exams");

  // Only render in development
  if (process.env.NODE_ENV !== "development") {
    return null;
  }

  const loadAllExams = async () => {
    setLoading(true);
    try {
      const examsQuery = query(collectionGroup(db, "exams"));
      const snapshot = await getDocs(examsQuery);

      const exams: UserExam[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        const userId = doc.ref.parent.parent?.id || "unknown";
        exams.push({
          userId,
          userEmail: data.ownerEmail,
          exam: {
            ...data,
            firestoreId: doc.id,
            id: doc.id,
          } as ExamFile & { firestoreId: string },
        });
      });

      setAllExams(exams);
    } catch (error) {
      console.error("Error loading exams:", error);
    } finally {
      setLoading(false);
    }
  };

  const deleteExam = async (userId: string, examId: string) => {
    if (!confirm("Delete this exam?")) return;

    try {
      // Delete main exam doc
      await deleteDoc(doc(db, "users", userId, "exams", examId));

      // Delete chunks subcollection if exists
      const chunksRef = collection(db, "users", userId, "exams", examId, "chunks");
      const chunksSnapshot = await getDocs(chunksRef);
      const batch = writeBatch(db);
      chunksSnapshot.forEach((chunkDoc) => {
        batch.delete(chunkDoc.ref);
      });
      await batch.commit();

      // Reload
      await loadAllExams();
      alert("Exam deleted!");
    } catch (error) {
      console.error("Error deleting exam:", error);
      alert("Failed to delete exam");
    }
  };

  const deleteUser = async (userId: string) => {
    const userExams = allExams.filter((e) => e.userId === userId);
    if (!confirm(`Delete user and all ${userExams.length} exam(s)?`)) return;

    setLoading(true);
    try {
      const batch = writeBatch(db);
      let deleteCount = 0;

      for (const item of userExams) {
        // Delete exam document
        const examRef = doc(db, "users", item.userId, "exams", item.exam.firestoreId);
        batch.delete(examRef);
        deleteCount++;

        // Delete chunks if they exist
        if (item.exam.chunkCount) {
          const chunksRef = collection(
            db,
            "users",
            item.userId,
            "exams",
            item.exam.firestoreId,
            "chunks"
          );
          const chunksSnapshot = await getDocs(chunksRef);
          chunksSnapshot.forEach((chunkDoc) => {
            batch.delete(chunkDoc.ref);
          });
        }

        // Firestore batch limit is 500 operations
        if (deleteCount % 400 === 0) {
          await batch.commit();
        }
      }

      await batch.commit();

      // Delete user document itself
      await deleteDoc(doc(db, "users", userId));

      await loadAllExams();
      alert(`Deleted user and ${deleteCount} exam(s)!`);
    } catch (error) {
      console.error("Error deleting user:", error);
      alert("Failed to delete user");
    } finally {
      setLoading(false);
    }
  };

  const clearAllData = async () => {
    if (!confirm("⚠️ DELETE ALL EXAMS? This cannot be undone!")) return;
    if (!confirm("Are you absolutely sure? This will delete everything!")) return;

    setLoading(true);
    try {
      const batch = writeBatch(db);
      let deleteCount = 0;

      for (const item of allExams) {
        const examRef = doc(db, "users", item.userId, "exams", item.exam.firestoreId);
        batch.delete(examRef);
        deleteCount++;

        // Delete chunks if they exist
        if (item.exam.chunkCount) {
          const chunksRef = collection(
            db,
            "users",
            item.userId,
            "exams",
            item.exam.firestoreId,
            "chunks"
          );
          const chunksSnapshot = await getDocs(chunksRef);
          chunksSnapshot.forEach((chunkDoc) => {
            batch.delete(chunkDoc.ref);
          });
        }

        // Firestore batch limit is 500 operations
        if (deleteCount % 400 === 0) {
          await batch.commit();
        }
      }

      await batch.commit();
      setAllExams([]);
      alert(`Deleted ${deleteCount} exams!`);
    } catch (error) {
      console.error("Error clearing data:", error);
      alert("Failed to clear all data");
    } finally {
      setLoading(false);
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    setIsDragging(true);
    setDragOffset({
      x: e.clientX - position.x,
      y: e.clientY - position.y,
    });
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (isDragging) {
      setPosition({
        x: e.clientX - dragOffset.x,
        y: e.clientY - dragOffset.y,
      });
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  useEffect(() => {
    if (isDragging) {
      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
      return () => {
        window.removeEventListener("mousemove", handleMouseMove);
        window.removeEventListener("mouseup", handleMouseUp);
      };
    }
  }, [isDragging, dragOffset]);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      loadAllExams();
    }
  }, [isOpen, isMinimized]);

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + " KB";
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  };

  // Group exams by user
  const usersList = Array.from(new Set(allExams.map((e) => e.userId))).map((userId) => {
    const userExams = allExams.filter((e) => e.userId === userId);
    const totalSize = userExams.reduce((acc, e) => {
      const sizeNum = parseFloat(e.exam.size);
      return acc + (isNaN(sizeNum) ? 0 : sizeNum * 1024);
    }, 0);

    return {
      userId,
      examCount: userExams.length,
      totalSize,
      lastUpload: userExams.sort(
        (a, b) =>
          new Date(b.exam.uploadDate).getTime() - new Date(a.exam.uploadDate).getTime()
      )[0]?.exam.uploadDate,
    };
  });

  const stats = {
    totalExams: allExams.length,
    totalUsers: new Set(allExams.map((e) => e.userId)).size,
    totalSize: allExams.reduce((acc, e) => {
      const sizeNum = parseFloat(e.exam.size);
      return acc + (isNaN(sizeNum) ? 0 : sizeNum * 1024);
    }, 0),
    chunkedFiles: allExams.filter((e) => e.exam.chunkCount).length,
    inlineFiles: allExams.filter((e) => e.exam.encryptedData).length,
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-4 right-4 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg shadow-lg text-sm font-medium z-[9999] transition-colors"
      >
        🗄️ DB Dev Tools
      </button>
    );
  }

  return (
    <div
      style={{
        position: "fixed",
        left: position.x,
        top: position.y,
        zIndex: 9999,
        cursor: isDragging ? "grabbing" : "grab",
      }}
      onMouseDown={handleMouseDown}
      className="select-none"
    >
      <div className="bg-gray-900 text-white rounded-lg shadow-2xl border border-gray-700 overflow-hidden">
        {/* Header */}
        <div className="bg-purple-600 px-4 py-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-lg">🗄️</span>
            <span className="font-semibold">Database Dev Tools</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setIsMinimized(!isMinimized);
              }}
              className="hover:bg-purple-700 px-2 py-1 rounded text-xs"
            >
              {isMinimized ? "▼" : "▲"}
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setIsOpen(false);
              }}
              className="hover:bg-purple-700 px-2 py-1 rounded text-xs"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Content */}
        {!isMinimized && (
          <div className="w-[600px] max-h-[600px] overflow-auto">
            {/* Tabs */}
            <div className="flex border-b border-gray-700">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveTab("exams");
                }}
                className={`px-4 py-2 text-sm font-medium ${
                  activeTab === "exams"
                    ? "bg-gray-800 text-white border-b-2 border-purple-500"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                All Exams ({stats.totalExams})
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveTab("users");
                }}
                className={`px-4 py-2 text-sm font-medium ${
                  activeTab === "users"
                    ? "bg-gray-800 text-white border-b-2 border-purple-500"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                Users ({stats.totalUsers})
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveTab("stats");
                }}
                className={`px-4 py-2 text-sm font-medium ${
                  activeTab === "stats"
                    ? "bg-gray-800 text-white border-b-2 border-purple-500"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                Statistics
              </button>
            </div>

            {/* Actions */}
            <div className="p-4 bg-gray-800 border-b border-gray-700 flex gap-2">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  loadAllExams();
                }}
                disabled={loading}
                className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 px-3 py-1.5 rounded text-sm"
              >
                {loading ? "Loading..." : "🔄 Refresh"}
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  clearAllData();
                }}
                disabled={loading || allExams.length === 0}
                className="bg-red-600 hover:bg-red-700 disabled:bg-gray-600 px-3 py-1.5 rounded text-sm"
              >
                🗑️ Clear All
              </button>
              <div className="flex-1" />
              <span className="text-xs text-gray-400 self-center">
                Current User: {auth.currentUser?.email || "Not logged in"}
              </span>
            </div>

            {/* Tab Content */}
            <div className="p-4">
              {activeTab === "exams" && (
                <div className="space-y-2">
                  {loading ? (
                    <div className="text-center py-8 text-gray-400">Loading...</div>
                  ) : allExams.length === 0 ? (
                    <div className="text-center py-8 text-gray-400">
                      No exams found. Click Refresh to load.
                    </div>
                  ) : (
                    allExams.map((item, idx) => (
                      <div
                        key={idx}
                        className="bg-gray-800 p-3 rounded border border-gray-700 hover:border-gray-600"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="font-medium truncate">{item.exam.name}</div>
                            <div className="text-xs text-gray-400 mt-1 space-y-0.5">
                              <div>User ID: {item.userId.slice(0, 12)}...</div>
                              <div>
                                Size: {item.exam.size} • Type: {item.exam.mimeType}
                              </div>
                              <div>Uploaded: {item.exam.uploadDate}</div>
                              <div>
                                Storage:{" "}
                                {item.exam.chunkCount
                                  ? `${item.exam.chunkCount} chunks`
                                  : "Inline"}
                              </div>
                              <div className="font-mono text-[10px]">
                                Hash: {item.exam.hash.slice(0, 16)}...
                              </div>
                            </div>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteExam(item.userId, item.exam.firestoreId);
                            }}
                            className="bg-red-600 hover:bg-red-700 px-2 py-1 rounded text-xs flex-shrink-0"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === "users" && (
                <div className="space-y-2">
                  {loading ? (
                    <div className="text-center py-8 text-gray-400">Loading...</div>
                  ) : usersList.length === 0 ? (
                    <div className="text-center py-8 text-gray-400">
                      No users found. Click Refresh to load.
                    </div>
                  ) : (
                    usersList.map((user, idx) => (
                      <div
                        key={idx}
                        className="bg-gray-800 p-3 rounded border border-gray-700 hover:border-gray-600"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="font-medium font-mono text-sm">
                              {user.userId}
                            </div>
                            <div className="text-xs text-gray-400 mt-2 space-y-0.5">
                              <div className="flex items-center gap-4">
                                <span>📁 {user.examCount} exams</span>
                                <span>💾 {formatBytes(user.totalSize)}</span>
                              </div>
                              <div>Last upload: {user.lastUpload || "N/A"}</div>
                              {auth.currentUser?.uid === user.userId && (
                                <div className="text-purple-400 font-medium mt-1">
                                  ⭐ Current user
                                </div>
                              )}
                            </div>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteUser(user.userId);
                            }}
                            className="bg-red-600 hover:bg-red-700 px-2 py-1 rounded text-xs flex-shrink-0"
                          >
                            Delete User
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === "stats" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-gray-800 p-4 rounded">
                      <div className="text-2xl font-bold">{stats.totalExams}</div>
                      <div className="text-sm text-gray-400">Total Exams</div>
                    </div>
                    <div className="bg-gray-800 p-4 rounded">
                      <div className="text-2xl font-bold">{stats.totalUsers}</div>
                      <div className="text-sm text-gray-400">Total Users</div>
                    </div>
                    <div className="bg-gray-800 p-4 rounded">
                      <div className="text-2xl font-bold">{formatBytes(stats.totalSize)}</div>
                      <div className="text-sm text-gray-400">Total Storage</div>
                    </div>
                    <div className="bg-gray-800 p-4 rounded">
                      <div className="text-2xl font-bold">
                        {stats.inlineFiles} / {stats.chunkedFiles}
                      </div>
                      <div className="text-sm text-gray-400">Inline / Chunked</div>
                    </div>
                  </div>

                  <div className="bg-gray-800 p-4 rounded">
                    <div className="text-sm font-medium mb-2">Storage Distribution</div>
                    <div className="text-xs text-gray-400 space-y-1">
                      <div>
                        Inline files (&lt; 950KB): {stats.inlineFiles} files
                      </div>
                      <div>
                        Chunked files (&gt; 950KB): {stats.chunkedFiles} files
                      </div>
                      <div className="mt-2 pt-2 border-t border-gray-700">
                        Average file size:{" "}
                        {stats.totalExams > 0
                          ? formatBytes(stats.totalSize / stats.totalExams)
                          : "0 B"}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
