import * as functions from "firebase-functions";
import * as admin from "firebase-admin";
import * as nodemailer from "nodemailer";

admin.initializeApp();

// Email configuration - using Gmail as example
// You'll need to set these in Firebase Functions config or use another email service
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_APP_PASSWORD, // Use App Password, not regular password
  },
});

// Helper function to generate 6-digit code
function generateVerificationCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// Helper function to send verification email
async function sendVerificationEmail(email: string, code: string): Promise<void> {
  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: email,
    subject: "Your SecureExam Login Verification Code",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">SecureExam Login Verification</h2>
        <p>Your verification code is:</p>
        <div style="background-color: #f4f4f4; padding: 20px; text-align: center; font-size: 32px; font-weight: bold; letter-spacing: 8px; margin: 20px 0;">
          ${code}
        </div>
        <p>This code will expire in 5 minutes.</p>
        <p style="color: #666; font-size: 12px;">If you didn't attempt to log in, please ignore this email.</p>
      </div>
    `,
  };

  await transporter.sendMail(mailOptions);
}

/**
 * Cloud Function to initiate 2FA login
 * Verifies email/password and sends verification code
 */
export const initiate2FA = functions.https.onCall(async (data, context) => {
  const {email, password} = data;

  if (!email || !password) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Email and password are required"
    );
  }

  try {
    // Verify credentials using Admin SDK
    // Note: Firebase Admin SDK doesn't directly verify passwords
    // We need to use the Auth REST API
    const userRecord = await admin.auth().getUserByEmail(email);

    // Verify password using Firebase Auth REST API
    const verifyPasswordUrl = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${process.env.FIREBASE_API_KEY}`;

    const response = await fetch(verifyPasswordUrl, {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({
        email,
        password,
        returnSecureToken: true,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new functions.https.HttpsError(
        "unauthenticated",
        "Invalid email or password"
      );
    }

    // Generate verification code
    const code = generateVerificationCode();
    const expiresAt = admin.firestore.Timestamp.fromDate(
      new Date(Date.now() + 5 * 60 * 1000) // 5 minutes
    );

    // Store code in Firestore
    await admin.firestore().collection("verification_codes").doc(userRecord.uid).set({
      code,
      email,
      expiresAt,
      attempts: 0,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    // Send verification email
    await sendVerificationEmail(email, code);

    return {
      success: true,
      uid: userRecord.uid,
      message: "Verification code sent to your email",
    };
  } catch (error: any) {
    console.error("Error in initiate2FA:", error);

    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    throw new functions.https.HttpsError(
      "internal",
      "An error occurred during authentication"
    );
  }
});

/**
 * Cloud Function to verify 2FA code and generate custom token
 */
export const verify2FACode = functions.https.onCall(async (data, context) => {
  const {uid, code} = data;

  if (!uid || !code) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "UID and code are required"
    );
  }

  try {
    // Get verification code from Firestore
    const docRef = admin.firestore().collection("verification_codes").doc(uid);
    const doc = await docRef.get();

    if (!doc.exists) {
      throw new functions.https.HttpsError(
        "not-found",
        "Verification code not found or expired"
      );
    }

    const data = doc.data();

    if (!data) {
      throw new functions.https.HttpsError(
        "not-found",
        "Verification code not found"
      );
    }

    // Check if code is expired
    if (data.expiresAt.toDate() < new Date()) {
      await docRef.delete();
      throw new functions.https.HttpsError(
        "deadline-exceeded",
        "Verification code has expired"
      );
    }

    // Check attempts (max 3 attempts)
    if (data.attempts >= 3) {
      await docRef.delete();
      throw new functions.https.HttpsError(
        "failed-precondition",
        "Too many failed attempts. Please request a new code."
      );
    }

    // Verify code
    if (data.code !== code) {
      // Increment attempts
      await docRef.update({
        attempts: admin.firestore.FieldValue.increment(1),
      });

      throw new functions.https.HttpsError(
        "invalid-argument",
        "Invalid verification code"
      );
    }

    // Code is valid - create custom token
    const customToken = await admin.auth().createCustomToken(uid);

    // Delete the verification code
    await docRef.delete();

    return {
      success: true,
      customToken,
      message: "Verification successful",
    };
  } catch (error: any) {
    console.error("Error in verify2FACode:", error);

    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    throw new functions.https.HttpsError(
      "internal",
      "An error occurred during verification"
    );
  }
});
