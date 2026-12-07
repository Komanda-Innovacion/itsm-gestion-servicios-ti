import { supabase } from "@/integrations/supabase/client";
import { sanitizeText } from "@/utils/inputValidation";
import { UserProfile } from "@/types/auth";

const ADMIN_EMAILS = (
  import.meta.env.VITE_ADMIN_EMAILS || "eavalos@towerpizza.net,supervisorsistemas@towerpizza.net"
)
  .split(",")
  .map((email) => email.trim().toLowerCase());

export class ProfileRepository {
  async fetchUserProfile(userId: string): Promise<UserProfile | null> {
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();

      if (error) {
        return this.createUserProfile(userId);
      }

      if (data) {
        return data as UserProfile;
      }

      return this.createUserProfile(userId);
    } catch (error) {
      return this.createUserProfile(userId);
    }
  }

  private async createUserProfile(userId: string): Promise<UserProfile | null> {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.user && session.user.id === userId) {
        const user = session.user;
        const userMetadata = user.user_metadata || {};

        const role = await this.determineRole(userId, user.email || "");

        const profileData = {
          id: userId,
          full_name: sanitizeText(userMetadata?.full_name || ""),
          role: role,
          username: user.email || "",
        };

        const { data, error } = await supabase
          .from("profiles")
          .upsert(profileData, { onConflict: "id", ignoreDuplicates: false })
          .select()
          .single();

        if (error) throw error;
        return data as UserProfile;
      }

      return null;
    } catch (error) {
      return null;
    }
  }

  async updateProfile(userId: string, updates: Partial<UserProfile>): Promise<boolean> {
    try {
      const sanitizedUpdates = { ...updates };
      if (sanitizedUpdates.full_name) {
        sanitizedUpdates.full_name = sanitizeText(sanitizedUpdates.full_name);
      }
      if (sanitizedUpdates.username) {
        sanitizedUpdates.username = sanitizeText(sanitizedUpdates.username);
      }

      const { error } = await supabase
        .from("profiles")
        .upsert(
          {
            id: userId,
            ...sanitizedUpdates,
          } as any,
          { onConflict: "id", ignoreDuplicates: false },
        )
        .select()
        .single();

      if (error) throw error;
      return true;
    } catch (error) {
      return false;
    }
  }

  async upsertProfile(userId: string, email: string, metadata: any): Promise<void> {
    const role = await this.determineRole(userId, email);

    const profileData = {
      id: userId,
      full_name: sanitizeText(metadata?.full_name || ""),
      role: role,
      username: email,
    };

    const { error } = await supabase
      .from("profiles")
      .upsert(profileData, { onConflict: "id", ignoreDuplicates: false })
      .select()
      .single();

    if (error) throw error;
  }

  private async determineRole(userId: string, email: string): Promise<string> {
    try {
      const { data } = await supabase.from("profiles").select("*").eq("id", userId).single();

      if (data?.role) {
        return data.role;
      }
    } catch (error) {
      // If profile lookup fails, fall back to email-based role determination
      console.warn("Failed to lookup existing profile for role determination:", error);
    }

    const isAdminEmail = ADMIN_EMAILS.includes(email.toLowerCase());
    return isAdminEmail ? "admin" : "read_only";
  }
}

export const profileRepository = new ProfileRepository();
