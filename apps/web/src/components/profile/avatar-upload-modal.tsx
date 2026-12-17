"use client";

import React, { useState, useRef, ChangeEvent } from "react";
import {
  Camera,
  Upload,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ImageIcon,
} from "lucide-react";
import { ApiClient } from "@/lib/api";
import { getAvatarUrl, getUserInitials } from "@/components/profile-dropdown";

interface AvatarUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentAvatarUrl?: string | null;
  displayName?: string | null;
  onAvatarUpdated: (newUrl: string | null) => void;
}

export function AvatarUploadModal({
  isOpen,
  onClose,
  currentAvatarUrl,
  displayName,
  onAvatarUpdated,
}: AvatarUploadModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [isUploading, setIsUploading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);

  if (!isOpen) return null;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setSuccessMessage(null);
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate size (max 5 MB)
    if (file.size > 5 * 1024 * 1024) {
      setError("File exceeds 5 MB. Please select a smaller photo.");
      return;
    }

    // Validate type (JPG, PNG, WebP)
    const validTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!validTypes.includes(file.type)) {
      setError("Unsupported format. Please upload JPG, PNG, or WebP images only.");
      return;
    }

    setSelectedFile(file);
    const objectUrl = URL.createObjectURL(file);
    setPreviewSrc(objectUrl);
    setZoom(1);

    // Preload image onto canvas
    const img = new Image();
    img.src = objectUrl;
    img.onload = () => {
      imageRef.current = img;
      renderCanvas(img, 1);
    };
  };

  const renderCanvas = (img: HTMLImageElement, zoomLevel: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = 400;
    canvas.height = 400;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Compute center crop with zoom
    const minDim = Math.min(img.width, img.height);
    const cropSize = minDim / zoomLevel;
    const startX = (img.width - cropSize) / 2;
    const startY = (img.height - cropSize) / 2;

    ctx.drawImage(img, startX, startY, cropSize, cropSize, 0, 0, canvas.width, canvas.height);
  };

  const handleZoomChange = (newZoom: number) => {
    setZoom(newZoom);
    if (imageRef.current) {
      renderCanvas(imageRef.current, newZoom);
    }
  };

  const handleSaveCrop = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    try {
      setIsUploading(true);
      setError(null);
      setProgress(20);

      canvas.toBlob(async (blob) => {
        if (!blob) {
          setError("Failed to generate cropped image");
          setIsUploading(false);
          return;
        }

        setProgress(50);
        const formData = new FormData();
        const extension = selectedFile?.name.split(".").pop() || "jpg";
        formData.append("file", blob, `avatar-cropped.${extension}`);

        setProgress(75);
        try {
          const res = await ApiClient.uploadAvatar(formData);
          setProgress(100);
          setSuccessMessage("Profile picture updated successfully!");
          onAvatarUpdated(res.profilePictureUrl);
          setTimeout(() => {
            onClose();
          }, 800);
        } catch (err: any) {
          setError(err.message || "Upload failed. Please check file and try again.");
        } finally {
          setIsUploading(false);
        }
      }, "image/jpeg", 0.9);
    } catch (err: any) {
      setError(err.message || "Failed to process image");
      setIsUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Are you sure you want to remove your profile picture?")) return;
    try {
      setIsDeleting(true);
      setError(null);
      await ApiClient.removeAvatar();
      setSuccessMessage("Profile picture removed.");
      onAvatarUpdated(null);
      setTimeout(() => {
        onClose();
      }, 700);
    } catch (err: any) {
      setError(err.message || "Failed to remove profile picture");
    } finally {
      setIsDeleting(false);
    }
  };

  const currentDisplayUrl = getAvatarUrl(currentAvatarUrl);
  const initials = getUserInitials(displayName, "");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-6 text-foreground shadow-2xl relative">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-primary" />
            <h3 className="text-base font-bold text-foreground">Manage Profile Picture</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Alerts */}
        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {successMessage && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Upload Progress Bar */}
        {isUploading && (
          <div className="mt-4">
            <div className="flex justify-between text-[11px] font-medium text-muted-foreground mb-1">
              <span>Uploading & optimizing thumbnail...</span>
              <span>{progress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Main Preview Area */}
        <div className="mt-5 flex flex-col items-center justify-center">
          {previewSrc ? (
            <div className="flex flex-col items-center">
              <div className="relative h-56 w-56 overflow-hidden rounded-2xl border-2 border-primary shadow-inner bg-slate-950">
                <canvas ref={canvasRef} className="h-full w-full object-cover" />
                <span className="absolute bottom-2 right-2 rounded-md bg-black/60 px-2 py-0.5 text-[10px] text-white backdrop-blur">
                  Square 1:1 Preview
                </span>
              </div>

              {/* Zoom & Reposition Slider */}
              <div className="mt-4 flex w-full max-w-xs items-center gap-3">
                <ZoomOut className="h-4 w-4 text-muted-foreground shrink-0" />
                <input
                  type="range"
                  min="1"
                  max="3"
                  step="0.05"
                  value={zoom}
                  onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
                  className="w-full accent-primary h-1.5 bg-muted rounded-lg cursor-pointer"
                />
                <ZoomIn className="h-4 w-4 text-muted-foreground shrink-0" />
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center">
              <div className="flex h-44 w-44 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-border bg-gradient-to-tr from-emerald-700 to-blue-600 text-3xl font-bold text-white shadow-lg">
                {currentDisplayUrl ? (
                  <img
                    src={currentDisplayUrl}
                    alt={displayName || "Avatar"}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>{initials}</span>
                )}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                {currentDisplayUrl ? "Current profile photo active" : "Default initials avatar displayed"}
              </p>
            </div>
          )}
        </div>

        {/* Hidden File Input */}
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
        />

        {/* Actions */}
        <div className="mt-6 flex flex-col gap-2.5">
          {previewSrc ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPreviewSrc(null);
                  setSelectedFile(null);
                }}
                disabled={isUploading}
                className="flex-1 rounded-xl border border-border py-2.5 text-xs font-semibold text-muted-foreground hover:bg-muted transition"
              >
                Cancel Crop
              </button>
              <button
                type="button"
                onClick={handleSaveCrop}
                disabled={isUploading}
                className="flex-[2] flex items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-xs font-semibold text-primary-foreground hover:opacity-90 transition disabled:opacity-50 shadow-sm"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Saving...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" /> Save & Update Picture
                  </>
                )}
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading || isDeleting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-xs font-semibold text-primary-foreground hover:opacity-90 transition disabled:opacity-50 shadow-sm"
              >
                <Upload className="h-4 w-4" />
                <span>Upload New Photo (JPG, PNG, WebP)</span>
              </button>

              {currentDisplayUrl && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isUploading || isDeleting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50/50 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-300 transition"
                >
                  {isDeleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  <span>Remove Current Picture</span>
                </button>
              )}
            </>
          )}

          <div className="pt-2 text-center text-[10px] text-muted-foreground">
            Recommended: Minimum 300 × 300 px, max 5 MB. Thumbnails are automatically generated and securely stored.
          </div>
        </div>
      </div>
    </div>
  );
}
