import React, { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/AuthContext";
import { ProfileService } from "@/services/profileService";
import { uploadAvatar, deleteAvatar } from "@/utils/fileUpload";
import { toast } from "sonner";
import { Upload, Trash2 } from "lucide-react";

const AvatarSection: React.FC = () => {
  const { user, profile } = useAuth();
  const [isUploading, setIsUploading] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const getInitials = (name: string) => {
    return name
      ? name
          .split(" ")
          .map((n) => n[0])
          .join("")
          .toUpperCase()
          .substring(0, 2)
      : "U";
  };

  const displayName = profile?.full_name || user?.email;
  const initials = profile?.full_name
    ? getInitials(profile.full_name)
    : user?.email?.substring(0, 2).toUpperCase();

  const handleFileSelect = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !user?.id) return;

    setIsUploading(true);
    let uploadedUrl: string | null = null;

    try {
      console.log("Starting avatar upload process...");

      // Upload new avatar first
      uploadedUrl = await uploadAvatar(file, user.id);
      console.log("Avatar uploaded successfully, URL:", uploadedUrl);

      // Update profile with new URL
      console.log("Updating profile with new avatar URL...");
      const success = await ProfileService.updateProfile(user.id, {
        avatar_url: uploadedUrl,
      });

      if (!success) {
        throw new Error("No se pudo actualizar el perfil con la nueva imagen.");
      }

      console.log("Profile updated successfully with new avatar");

      // Remove old avatar if exists (after successful profile update)
      if (profile?.avatar_url && profile.avatar_url !== uploadedUrl) {
        try {
          await deleteAvatar(profile.avatar_url);
          console.log("Old avatar removed successfully");
        } catch (error) {
          console.warn("Warning removing old avatar:", error);
          // Don't fail the whole process if old avatar deletion fails
        }
      }

      toast.success("Avatar actualizado correctamente");

      // Force page reload to update avatar everywhere
      setTimeout(() => {
        window.location.reload();
      }, 1000);
    } catch (error: any) {
      console.error("Error uploading avatar:", error);

      // If profile update failed and we uploaded a file, try to clean it up
      if (uploadedUrl) {
        try {
          await deleteAvatar(uploadedUrl);
          console.log("Cleaned up uploaded avatar after profile update failure");
        } catch (cleanupError) {
          console.warn("Failed to cleanup uploaded avatar:", cleanupError);
        }
      }

      toast.error(error.message || "Error al subir el avatar. Intente nuevamente.");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleRemoveAvatar = async () => {
    if (!user?.id || !profile?.avatar_url) return;

    setIsRemoving(true);
    try {
      console.log("Starting avatar removal process...");

      // Update profile to remove URL first
      console.log("Updating profile to remove avatar URL...");
      const success = await ProfileService.updateProfile(user.id, {
        avatar_url: null,
      });

      if (!success) {
        throw new Error("No se pudo actualizar el perfil para eliminar la imagen");
      }

      // Remove file from storage after successful profile update
      try {
        await deleteAvatar(profile.avatar_url);
        console.log("Avatar file removed from storage");
      } catch (storageError) {
        console.warn("Warning removing avatar from storage:", storageError);
        // Don't fail the whole process if file deletion fails
      }

      console.log("Profile updated successfully, avatar removed");
      toast.success("Avatar eliminado correctamente");

      // Force page reload to update avatar everywhere
      setTimeout(() => {
        window.location.reload();
      }, 1000);
    } catch (error: any) {
      console.error("Error removing avatar:", error);
      toast.error(error.message || "Error al eliminar el avatar. Intente nuevamente.");
    } finally {
      setIsRemoving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center space-x-6">
        <Avatar className="h-24 w-24 ring-2 ring-white/15">
          <AvatarImage src={profile?.avatar_url} />
          <AvatarFallback className="bg-white/[0.06] text-2xl text-slate-200">
            {initials}
          </AvatarFallback>
        </Avatar>

        <div className="space-y-2">
          <p className="text-sm font-medium">{displayName}</p>
          <p className="type-meta">
            Formatos soportados: JPG, PNG, GIF (máximo 2MB)
          </p>
        </div>
      </div>

      <div className="flex gap-4">
        <Button
          onClick={handleFileSelect}
          disabled={isUploading}
          className="flex items-center gap-2 bg-indigo-600 text-white hover:bg-indigo-500 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
        >
          <Upload className="h-4 w-4" />
          {isUploading ? "Subiendo..." : "Subir Nueva Foto"}
        </Button>

        {profile?.avatar_url && (
          <Button
            variant="outline"
            onClick={handleRemoveAvatar}
            disabled={isRemoving}
            className="flex items-center gap-2 border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.06] hover:text-slate-100 focus-visible:ring-indigo-500/30 focus-visible:ring-offset-0"
          >
            <Trash2 className="h-4 w-4" />
            {isRemoving ? "Eliminando..." : "Eliminar Foto"}
          </Button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />
    </div>
  );
};

export default AvatarSection;
