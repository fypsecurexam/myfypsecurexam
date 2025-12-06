"use client";

import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from "react";
import {
  User,
  AuthCredential,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  signInWithPopup,
  signInWithCredential,
  GoogleAuthProvider,
  OAuthProvider,
  fetchSignInMethodsForEmail,
  getAdditionalUserInfo,
  deleteUser,
  updateProfile as firebaseUpdateProfile,
} from "firebase/auth";
import { auth, db } from "../lib/firebase";
import { doc, setDoc, getDoc, deleteDoc, Timestamp, updateDoc } from "firebase/firestore";
import emailjs from "@emailjs/browser";

type LoginStrategy = "password" | "google" | "microsoft";

type SignupVerificationParams =
  | { mode: "email"; email: string; password: string; code: string; displayName?: string }
  | { mode: "google" | "microsoft"; uid: string; code: string; credential: AuthCredential };

interface AuthContextValue {
  user: User | null;
  initializing: boolean;
  loginWithGoogle2FA: (
    mode?: "login" | "signup"
  ) => Promise<{ uid: string; email: string; credential: AuthCredential; mode: "login" | "signup" }>;
  loginWithMicrosoft2FA: (
    mode?: "login" | "signup"
  ) => Promise<{ uid: string; email: string; credential: AuthCredential; mode: "login" | "signup" }>;
  logout: () => Promise<void>;
  updateProfile: (updates: { displayName?: string | null; photoURL?: string | null }) => Promise<void>;
  initiate2FA: (email: string, password: string) => Promise<{ uid: string; email: string }>;
  verify2FAAndLogin: (params: {
    uid: string;
    code: string;
    email: string;
    password?: string;
    strategy: LoginStrategy;
    credential?: AuthCredential;
  }) => Promise<void>;
  startSignupVerification: (email: string) => Promise<void>;
  completeSignupVerification: (params: SignupVerificationParams) => Promise<void>;
  cancelVerificationLock: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const LOGIN_DOC_PREFIX = "login_";
const SIGNUP_DOC_PREFIX = "signup_";

const buildLoginDocRef = (uid: string) => doc(db, "verification_codes", `${LOGIN_DOC_PREFIX}${uid}`);
const buildSignupDocRef = (mode: "email" | "google" | "microsoft", identifier: string) =>
  doc(db, "verification_codes", `${SIGNUP_DOC_PREFIX}${mode === "email" ? identifier.toLowerCase() : identifier}`);

const sendVerificationEmail = async (email: string, code: string, toName?: string | null) => {
  const emailJsServiceId = process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID;
  const emailJsTemplateId = process.env.NEXT_PUBLIC_EMAILJS_TEMPLATE_ID;
  const emailJsPublicKey = process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY;

  if (!emailJsServiceId || !emailJsTemplateId || !emailJsPublicKey) {
    throw new Error("EmailJS configuration is missing. Please set up environment variables.");
  }

  await emailjs.send(
    emailJsServiceId,
    emailJsTemplateId,
    {
      to_email: email,
      to_name: toName || "User",
      verification_code: code,
    },
    emailJsPublicKey
  );
};

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [initializing, setInitializing] = useState(true);
  const verificationLockRef = React.useRef(false);

  const beginVerificationLock = useCallback(() => {
    verificationLockRef.current = true;
    setUser(null);
  }, []);

  const endVerificationLock = useCallback(() => {
    verificationLockRef.current = false;
    if (auth.currentUser) {
      setUser(auth.currentUser);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      if (verificationLockRef.current && nextUser) {
        setUser(null);
        setInitializing(false);
        return;
      }

      setUser(nextUser);
      setInitializing(false);
    });

    return unsubscribe;
  }, [beginVerificationLock, endVerificationLock]);

  const loginWithGoogle2FA = useCallback(async (mode: "login" | "signup" = "login") => {
    const provider = new GoogleAuthProvider();

    try {
      beginVerificationLock();
      const result = await signInWithPopup(auth, provider);
      const user = result.user;
      const credential = GoogleAuthProvider.credentialFromResult(result);

      if (!user.email) {
        throw new Error("No email associated with this Google account");
      }

      if (!credential) {
        throw new Error("Could not retrieve Google credentials for verification");
      }

      if (mode === "signup") {
        const info = getAdditionalUserInfo(result);
        if (info && !info.isNewUser) {
          throw new Error("An account already exists for this Google login. Please sign in instead.");
        }
      }

      const code = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = Timestamp.fromDate(new Date(Date.now() + 5 * 60 * 1000));
      const docRef = mode === "signup" ? buildSignupDocRef("google", user.uid) : buildLoginDocRef(user.uid);

      await setDoc(docRef, {
        code,
        email: user.email,
        expiresAt,
        attempts: 0,
        verified: false,
        purpose: mode === "signup" ? "signup" : "login",
        provider: "google",
        createdAt: Timestamp.now(),
      });

      await sendVerificationEmail(user.email, code, user.displayName);

      if (mode === "signup") {
        try {
          await deleteUser(user);
        } catch (err) {
          console.warn("Failed to delete unverified Google account", err);
        }
      }

      return { uid: user.uid, email: user.email, credential, mode };
    } catch (error) {
      console.error("Error during Google 2FA initiation:", error);
      endVerificationLock();
      throw error;
    } finally {
      if (auth.currentUser) {
        await signOut(auth);
      }
    }
  }, [beginVerificationLock, endVerificationLock]);

  const loginWithMicrosoft2FA = useCallback(async (mode: "login" | "signup" = "login") => {
    const provider = new OAuthProvider("microsoft.com");

    try {
      beginVerificationLock();
      const result = await signInWithPopup(auth, provider);
      const user = result.user;
      const credential = OAuthProvider.credentialFromResult(result);

      if (!user.email) {
        throw new Error("No email associated with this Microsoft account");
      }

      if (!credential) {
        throw new Error("Could not retrieve Microsoft credentials for verification");
      }

      if (mode === "signup") {
        const info = getAdditionalUserInfo(result);
        if (info && !info.isNewUser) {
          throw new Error("An account already exists for this Microsoft login. Please sign in instead.");
        }
      }

      const code = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = Timestamp.fromDate(new Date(Date.now() + 5 * 60 * 1000));
      const docRef = mode === "signup" ? buildSignupDocRef("microsoft", user.uid) : buildLoginDocRef(user.uid);

      await setDoc(docRef, {
        code,
        email: user.email,
        expiresAt,
        attempts: 0,
        verified: false,
        purpose: mode === "signup" ? "signup" : "login",
        provider: "microsoft",
        createdAt: Timestamp.now(),
      });

      await sendVerificationEmail(user.email, code, user.displayName);

      if (mode === "signup") {
        try {
          await deleteUser(user);
        } catch (err) {
          console.warn("Failed to delete unverified Microsoft account", err);
        }
      }

      return { uid: user.uid, email: user.email, credential, mode };
    } catch (error) {
      console.error("Error during Microsoft 2FA initiation:", error);
      endVerificationLock();
      throw error;
    } finally {
      if (auth.currentUser) {
        await signOut(auth);
      }
    }
  }, [beginVerificationLock, endVerificationLock]);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, [beginVerificationLock, endVerificationLock]);

  const updateProfile = useCallback(
    async (updates: { displayName?: string | null; photoURL?: string | null }) => {
      if (!auth.currentUser) {
        throw new Error("No user is signed in");
      }
      await firebaseUpdateProfile(auth.currentUser, updates);
      await auth.currentUser.reload();
      setUser(auth.currentUser);
    },
    []
  );

  const initiate2FA = useCallback(async (email: string, password: string) => {
    try {
      beginVerificationLock();
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const uid = userCredential.user.uid;

      const code = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = Timestamp.fromDate(new Date(Date.now() + 5 * 60 * 1000));
      const docRef = buildLoginDocRef(uid);

      await setDoc(docRef, {
        code,
        email: userCredential.user.email || email,
        expiresAt,
        attempts: 0,
        verified: false,
        purpose: "login",
        createdAt: Timestamp.now(),
      });

      await sendVerificationEmail(userCredential.user.email || email, code, userCredential.user.displayName);

      return { uid, email: userCredential.user.email || email };
    } catch (error: unknown) {
      console.error("Error in initiate2FA:", error);

      if (typeof error === "object" && error !== null) {
        const err = error as { code?: string; text?: string; message?: string };

        if (
          err.code === "auth/invalid-credential" ||
          err.code === "auth/wrong-password" ||
          err.code === "auth/user-not-found" ||
          err.code === "auth/invalid-email"
        ) {
          throw new Error("Invalid email or password");
        }

        if (err.text) {
          throw new Error(`Failed to send verification email: ${err.text}`);
        }

        if (err.message) {
          throw new Error(err.message);
        }
      }

      endVerificationLock();
      throw new Error("Failed to initiate 2FA");
    } finally {
      if (auth.currentUser) {
        await signOut(auth);
      }
    }
  }, []);

  const verify2FAAndLogin = useCallback(
    async ({
      uid,
      code,
      email,
      password,
      strategy,
      credential,
    }: {
      uid: string;
      code: string;
      email: string;
      password?: string;
      strategy: LoginStrategy;
      credential?: AuthCredential;
    }) => {
      let docRef = buildLoginDocRef(uid);
      let docSnap = await getDoc(docRef);

      // Fallback for any legacy/non-prefixed documents
      if (!docSnap.exists()) {
        const legacyRef = doc(db, "verification_codes", uid);
        const legacySnap = await getDoc(legacyRef);
        if (legacySnap.exists()) {
          docRef = legacyRef;
          docSnap = legacySnap;
        }
      }

      if (!docSnap.exists()) {
        throw new Error("Verification code not found or expired");
      }

      const data = docSnap.data();
      const attempts = typeof data.attempts === "number" ? data.attempts : 0;

      if (data.purpose && data.purpose !== "login") {
        throw new Error("This verification code is not valid for login");
      }

      if (data.expiresAt.toDate() < new Date()) {
        await deleteDoc(docRef);
        throw new Error("Verification code has expired. Please try again.");
      }

      if (attempts >= 3) {
        await deleteDoc(docRef);
        throw new Error("Too many failed attempts. Please request a new code.");
      }

      if (data.code !== code) {
        await updateDoc(docRef, {
          attempts: attempts + 1,
        });
        throw new Error("Invalid verification code");
      }

      await deleteDoc(docRef);

      if (strategy === "password") {
        if (!password) {
          throw new Error("Password is required to complete login");
        }
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        if (!credential) {
          throw new Error("Missing provider credentials");
        }
        await signInWithCredential(auth, credential);
      }
      endVerificationLock();
    },
    [endVerificationLock]
  );

  const startSignupVerification = useCallback(async (email: string) => {
    try {
      beginVerificationLock();
      const methods = await fetchSignInMethodsForEmail(auth, email);
      if (methods.length > 0) {
        throw new Error("An account with this email already exists");
      }

      const code = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = Timestamp.fromDate(new Date(Date.now() + 5 * 60 * 1000));
      const docRef = buildSignupDocRef("email", email);

      await setDoc(docRef, {
        code,
        email,
        expiresAt,
        attempts: 0,
        verified: false,
        purpose: "signup",
        createdAt: Timestamp.now(),
      });

      await sendVerificationEmail(email, code);
    } catch (error: unknown) {
      console.error("Error starting signup verification:", error);

      if (typeof error === "object" && error !== null) {
        const err = error as { text?: string; message?: string };

        if (err.text) {
          throw new Error(`Failed to send verification email: ${err.text}`);
        }

        if (err.message) {
          throw new Error(err.message);
        }
      }

      endVerificationLock();
      throw new Error("Could not start signup verification");
    }
  }, [beginVerificationLock, endVerificationLock]);

  const completeSignupVerification = useCallback(
    async (params: SignupVerificationParams) => {
      if (params.mode === "email") {
        const { email, password, code, displayName } = params;
        let docRef = buildSignupDocRef("email", email);
        let docSnap = await getDoc(docRef);

        // Fallback for any legacy/non-prefixed documents
        if (!docSnap.exists()) {
          const legacyRef = doc(db, "verification_codes", email.toLowerCase());
          const legacySnap = await getDoc(legacyRef);
          if (legacySnap.exists()) {
            docRef = legacyRef;
            docSnap = legacySnap;
          }
        }

        if (!docSnap.exists()) {
          throw new Error("Verification code not found or expired");
        }

        const data = docSnap.data();
        const attempts = typeof data.attempts === "number" ? data.attempts : 0;

        if (data.purpose && data.purpose !== "signup") {
          throw new Error("This verification code is not valid for signup");
        }

        if (data.expiresAt.toDate() < new Date()) {
          await deleteDoc(docRef);
          throw new Error("Verification code has expired. Please try again.");
        }

        if (attempts >= 3) {
          await deleteDoc(docRef);
          throw new Error("Too many failed attempts. Please request a new code.");
        }

        if (data.code !== code) {
          await updateDoc(docRef, {
            attempts: attempts + 1,
          });
          throw new Error("Invalid verification code");
        }

        await deleteDoc(docRef);

        const userCredential = await createUserWithEmailAndPassword(auth, email, password);

        if (displayName) {
          await firebaseUpdateProfile(userCredential.user, { displayName });
          await userCredential.user.reload();
          setUser(userCredential.user);
        }
        endVerificationLock();
      } else {
        const { uid, credential, code, mode } = params;
        let docRef = buildSignupDocRef(mode, uid);
        let docSnap = await getDoc(docRef);

        // Fallback for any legacy/non-prefixed documents
        if (!docSnap.exists()) {
          const legacyRef = doc(db, "verification_codes", uid);
          const legacySnap = await getDoc(legacyRef);
          if (legacySnap.exists()) {
            docRef = legacyRef;
            docSnap = legacySnap;
          }
        }

        if (!docSnap.exists()) {
          throw new Error("Verification code not found or expired");
        }

        const data = docSnap.data();
        const attempts = typeof data.attempts === "number" ? data.attempts : 0;

        if (data.purpose && data.purpose !== "signup") {
          throw new Error("This verification code is not valid for signup");
        }

        if (data.provider && data.provider !== mode) {
          throw new Error("Incorrect provider for this verification code");
        }

        if (data.expiresAt.toDate() < new Date()) {
          await deleteDoc(docRef);
          throw new Error("Verification code has expired. Please try again.");
        }

        if (attempts >= 3) {
          await deleteDoc(docRef);
          throw new Error("Too many failed attempts. Please request a new code.");
        }

        if (data.code !== code) {
          await updateDoc(docRef, {
            attempts: attempts + 1,
          });
          throw new Error("Invalid verification code");
        }

        await deleteDoc(docRef);
        await signInWithCredential(auth, credential);
        endVerificationLock();
      }
    },
    [endVerificationLock]
  );

  const value = useMemo(
    () => ({
      user,
      initializing,
      loginWithGoogle2FA,
      loginWithMicrosoft2FA,
      logout,
      updateProfile,
      initiate2FA,
      verify2FAAndLogin,
      startSignupVerification,
      completeSignupVerification,
      cancelVerificationLock: endVerificationLock,
    }),
    [
      user,
      initializing,
      loginWithGoogle2FA,
      loginWithMicrosoft2FA,
      logout,
      updateProfile,
      initiate2FA,
      verify2FAAndLogin,
      startSignupVerification,
      completeSignupVerification,
      endVerificationLock,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};
