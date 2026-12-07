import { supabase } from "@/integrations/supabase/client";
import { sanitizeText } from "@/utils/inputValidation";
import { UserProfile } from "@/types/auth";
import { profileRepository } from "@/repositories/ProfileRepository";

export class ProfileService {
  static async fetchUserProfile(userId: string): Promise<UserProfile | null> {
    return profileRepository.fetchUserProfile(userId);
  }

  static async createUserProfile(userId: string): Promise<UserProfile | null> {
    return profileRepository.fetchUserProfile(userId);
  }

  static async updateProfile(userId: string, updates: Partial<UserProfile>): Promise<boolean> {
    return profileRepository.updateProfile(userId, updates);
  }

  static async upsertProfile(userId: string, email: string, metadata: any): Promise<void> {
    return profileRepository.upsertProfile(userId, email, metadata);
  }

  static async fetchByEmail(email: string): Promise<UserProfile | null> {
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("username", email)
      .single();

    if (error) return null;
    return data as UserProfile;
  }
}
