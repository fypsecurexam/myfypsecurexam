"use client";

import React from "react";
import { ExamProvider } from "./context/ExamContext";
import { AuthProvider } from "./context/AuthContext";

export const Providers = ({ children }: { children: React.ReactNode }) => {
  return (
    <AuthProvider>
      <ExamProvider>{children}</ExamProvider>
    </AuthProvider>
  );
};
