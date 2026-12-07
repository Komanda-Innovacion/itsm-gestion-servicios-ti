// Authentication security utilities
import { supabase } from "@/integrations/supabase/client";
import { nowUTC } from "@/config/timezone";

export const cleanupAuthState = () => {
  // Remove standard auth tokens
  localStorage.removeItem("supabase.auth.token");

  // Remove all Supabase auth keys from localStorage
  Object.keys(localStorage).forEach((key) => {
    if (key.startsWith("supabase.auth.") || key.includes("sb-")) {
      localStorage.removeItem(key);
    }
  });

  // Remove from sessionStorage if in use
  Object.keys(sessionStorage || {}).forEach((key) => {
    if (key.startsWith("supabase.auth.") || key.includes("sb-")) {
      sessionStorage.removeItem(key);
    }
  });

  // Remove custom secure session tokens (they may hold a stale role from
  // before a role change and would otherwise trigger forced logouts)
  localStorage.removeItem("secure_session_token");
  localStorage.removeItem("session_cookie");
  localStorage.removeItem("last_session_validation");
  sessionStorage.removeItem("secure_session_token");
  sessionStorage.removeItem("session_cookie");
};

// Helper function to get client IP and user agent
const getClientInfo = () => {
  return {
    ip_address: "client", // Browser can't access real IP, this will be logged as 'client'
    user_agent: navigator.userAgent || "Unknown",
  };
};

// Log login event to database
const logLoginEvent = async (
  email: string,
  success: boolean,
  errorMessage?: string,
  userId?: string,
) => {
  try {
    const clientInfo = getClientInfo();

    const { error } = await supabase.from("login_history").insert({
      user_id: userId || null,
      email: email,
      login_time: nowUTC(),
      ip_address: clientInfo.ip_address,
      user_agent: clientInfo.user_agent,
      success: success,
      error_message: errorMessage || null,
    });

    if (error) {
      console.error("Failed to log login event:", error);
    }
  } catch (err) {
    console.error("Exception logging login event:", err);
  }
};

export const secureSignOut = async () => {
  try {
    // Clean up auth state first
    cleanupAuthState();

    // Remove daily session tracking
    localStorage.removeItem("daily_session_date");

    // Attempt global sign out
    await supabase.auth.signOut({ scope: "global" });

    // Force page reload for clean state
    window.location.href = "/auth";
  } catch (error) {
    console.error("Error during secure sign out:", error);
    // Force reload even if sign out fails
    window.location.href = "/auth";
  }
};

export const secureSignIn = async (email: string, password: string) => {
  try {
    // Clean up existing state
    cleanupAuthState();

    // Attempt global sign out to clear any existing sessions
    try {
      await supabase.auth.signOut({ scope: "global" });
    } catch (err) {
      // Continue even if this fails
      console.warn("Could not sign out existing session:", err);
    }

    // Sign in with email/password
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      // Log failed login attempt
      await logLoginEvent(email, false, error.message);
      throw error;
    }

    // Log successful login
    if (data.user) {
      await logLoginEvent(email, true, undefined, data.user.id);
    }

    return data;
  } catch (error) {
    console.error("Error during secure sign in:", error);
    throw error;
  }
};

export const secureSignUp = async (email: string, password: string, userData?: any) => {
  try {
    // Clean up existing state
    cleanupAuthState();

    // Attempt global sign out to clear any existing sessions
    try {
      await supabase.auth.signOut({ scope: "global" });
    } catch (err) {
      // Continue even if this fails
      console.warn("Could not sign out existing session:", err);
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: userData || {},
      },
    });

    if (error) {
      // Log failed signup attempt
      await logLoginEvent(email, false, `Signup failed: ${error.message}`);
      throw error;
    }

    // Log successful signup (will be considered a login event)
    if (data.user) {
      await logLoginEvent(email, true, "User registered successfully", data.user.id);
    }

    return data;
  } catch (error) {
    console.error("Error during secure sign up:", error);
    throw error;
  }
};
