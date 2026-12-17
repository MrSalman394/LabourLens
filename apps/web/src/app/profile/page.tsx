"use client";

import React, { useState, useEffect, Suspense, FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  User,
  UserCheck,
  Briefcase,
  Camera,
  ShieldCheck,
  Eye,
  EyeOff,
  Bell,
  Settings,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Loader2,
  KeyRound,
  Trash2,
  Lock,
  Smartphone,
  Mail,
  MapPin,
  Calendar,
  Globe,
  Wrench,
  Building2,
  ShieldAlert,
  Sliders,
  LogOut,
  AlertTriangle,
  FileCheck,
  History,
  Laptop,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { ProfileDropdown, getAvatarUrl, getUserInitials } from "@/components/profile-dropdown";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { AvatarUploadModal } from "@/components/profile/avatar-upload-modal";
import { ApiClient } from "@/lib/api";
import { WorkerProfileView } from "@/components/profile/worker-profile-view";
import { EmployerProfileView } from "@/components/profile/employer-profile-view";

type TabKey =
  | "overview"
  | "personal"
  | "professional"
  | "avatar"
  | "security"
  | "privacy"
  | "notifications"
  | "account";

function ProfilePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get("tab") as TabKey) || "overview";

  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);

  // Status message
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Personal form state
  const [personalForm, setPersonalForm] = useState({
    displayName: "",
    bio: "",
    preferredLocale: "ur-PK",
    gender: "MALE",
    dateOfBirth: "",
    headline: "",
  });
  const [savingPersonal, setSavingPersonal] = useState(false);

  // Address form state
  const [addressForm, setAddressForm] = useState({
    streetAddress: "",
    locality: "",
    city: "Islamabad",
    province: "Islamabad Capital Territory",
    isExactPrivate: true,
  });
  const [savingAddress, setSavingAddress] = useState(false);

  // Password form state
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmNewPassword: "",
    terminateOtherSessions: true,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  // Contact change states
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [savingEmail, setSavingEmail] = useState(false);

  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [newPhone, setNewPhone] = useState("");
  const [phonePassword, setPhonePassword] = useState("");
  const [savingPhone, setSavingPhone] = useState(false);

  // Sessions state
  const [sessions, setSessions] = useState<any[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);

  // Privacy form state
  const [privacyForm, setPrivacyForm] = useState({
    hideExactAddress: true,
    profileVisibility: "PUBLIC",
    hideContactInfo: true,
    showBio: true,
    showRates: true,
    showExperience: true,
  });
  const [savingPrivacy, setSavingPrivacy] = useState(false);

  // Notifications form state
  const [notificationForm, setNotificationForm] = useState({
    inApp: true,
    email: true,
    push: false,
    account: true,
    security: true,
    hiring: true,
    applications: true,
    updates: true,
    complaints: true,
    messages: true,
  });
  const [savingNotifications, setSavingNotifications] = useState(false);

  // Account management state
  const [deactivatePassword, setDeactivatePassword] = useState("");
  const [deactivating, setDeactivating] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteReason, setDeleteReason] = useState("");
  const [requestingDelete, setRequestingDelete] = useState(false);

  const fetchProfile = async () => {
    try {
      setLoading(true);
      const data = await ApiClient.getCompleteProfile();
      setProfile(data);

      setPersonalForm({
        displayName: data.displayName || "",
        bio: data.bio || "",
        preferredLocale: data.preferredLocale || "ur-PK",
        gender: data.gender || "MALE",
        dateOfBirth: data.dateOfBirth || "",
        headline: data.workerProfile?.headline || "",
      });

      if (data.address) {
        setAddressForm({
          streetAddress: data.address.streetAddress || "",
          locality: data.address.locality || "",
          city: data.address.city || "Islamabad",
          province: data.address.province || "Islamabad Capital Territory",
          isExactPrivate: data.address.isExactPrivate ?? true,
        });
      }

      if (data.privacySettings) {
        setPrivacyForm({
          hideExactAddress: data.privacySettings.hideExactAddress ?? true,
          profileVisibility: data.privacySettings.profileVisibility || "PUBLIC",
          hideContactInfo: data.privacySettings.hideContactInfo ?? true,
          showBio: data.privacySettings.showBio ?? true,
          showRates: data.privacySettings.showRates ?? true,
          showExperience: data.privacySettings.showExperience ?? true,
        });
      }

      if (data.notificationPreferences) {
        setNotificationForm({
          inApp: data.notificationPreferences.inApp ?? true,
          email: data.notificationPreferences.email ?? true,
          push: data.notificationPreferences.push ?? false,
          account: data.notificationPreferences.account ?? true,
          security: true, // always true
          hiring: data.notificationPreferences.hiring ?? true,
          applications: data.notificationPreferences.applications ?? true,
          updates: data.notificationPreferences.updates ?? true,
          complaints: data.notificationPreferences.complaints ?? true,
          messages: data.notificationPreferences.messages ?? true,
        });
      }
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err.message || "Failed to load profile" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const loadSessions = async () => {
    try {
      setLoadingSessions(true);
      const data = await ApiClient.getActiveSessions();
      setSessions(data);
    } catch (err: any) {
      // ignore
    } finally {
      setLoadingSessions(false);
    }
  };

  useEffect(() => {
    if (activeTab === "security") {
      loadSessions();
    }
  }, [activeTab]);

  const handlePersonalSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setSavingPersonal(true);
      setStatusMessage(null);
      const updated = await ApiClient.updatePersonalProfile(personalForm);
      setProfile(updated);
      ApiClient.setCurrentUser(updated);
      setStatusMessage({ type: "success", text: "Personal information saved successfully!" });
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err.message || "Failed to update profile" });
    } finally {
      setSavingPersonal(false);
    }
  };

  const handleAddressSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setSavingAddress(true);
      setStatusMessage(null);
      const updated = await ApiClient.updateProfileAddress(addressForm);
      setProfile(updated);
      setStatusMessage({ type: "success", text: "Address saved successfully!" });
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err.message || "Failed to update address" });
    } finally {
      setSavingAddress(false);
    }
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (passwordForm.newPassword !== passwordForm.confirmNewPassword) {
      setStatusMessage({ type: "error", text: "New password and confirmation do not match." });
      return;
    }
    try {
      setSavingPassword(true);
      setStatusMessage(null);
      const res = await ApiClient.changeMyPassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
        confirmNewPassword: passwordForm.confirmNewPassword,
      });
      setPasswordForm({
        currentPassword: "",
        newPassword: "",
        confirmNewPassword: "",
        terminateOtherSessions: true,
      });
      setStatusMessage({ type: "success", text: res.message || "Password changed successfully!" });
      loadSessions();
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err.message || "Failed to change password" });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setSavingEmail(true);
      setStatusMessage(null);
      const res = await ApiClient.changeEmail({ newEmail, currentPassword: emailPassword });
      setEmailModalOpen(false);
      setNewEmail("");
      setEmailPassword("");
      setStatusMessage({ type: "success", text: res.message });
      fetchProfile();
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err.message || "Failed to change email" });
    } finally {
      setSavingEmail(false);
    }
  };

  const handlePhoneSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setSavingPhone(true);
      setStatusMessage(null);
      const res = await ApiClient.changePhone({ newPhone, currentPassword: phonePassword });
      setPhoneModalOpen(false);
      setNewPhone("");
      setPhonePassword("");
      setStatusMessage({ type: "success", text: res.message });
      fetchProfile();
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err.message || "Failed to change phone" });
    } finally {
      setSavingPhone(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await ApiClient.revokeSession(sessionId);
      setStatusMessage({ type: "success", text: "Session terminated." });
      loadSessions();
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err.message || "Failed to terminate session" });
    }
  };

  const handleRevokeOtherSessions = async () => {
    if (!confirm("Are you sure you want to terminate all other active sessions across other devices?")) return;
    try {
      await ApiClient.revokeOtherSessions();
      setStatusMessage({ type: "success", text: "All other sessions terminated." });
      loadSessions();
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err.message || "Failed to terminate other sessions" });
    }
  };

  const handlePrivacySubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setSavingPrivacy(true);
      setStatusMessage(null);
      const res = await ApiClient.updatePrivacySettings(privacyForm);
      setStatusMessage({ type: "success", text: res.message || "Privacy settings updated." });
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err.message || "Failed to update privacy settings" });
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleNotificationsSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setSavingNotifications(true);
      setStatusMessage(null);
      const res = await ApiClient.updateNotificationPreferences(notificationForm);
      setStatusMessage({ type: "success", text: res.message || "Notification preferences updated." });
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err.message || "Failed to update preferences" });
    } finally {
      setSavingNotifications(false);
    }
  };

  const handleDeactivate = async (e: FormEvent) => {
    e.preventDefault();
    if (!confirm("Are you sure you want to temporarily deactivate your LabourLens account?")) return;
    try {
      setDeactivating(true);
      setStatusMessage(null);
      await ApiClient.deactivateAccount({ currentPassword: deactivatePassword });
      alert("Your account has been deactivated. You will now be redirected to the sign-in page.");
      await ApiClient.logout();
      router.push("/login");
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err.message || "Deactivation failed" });
    } finally {
      setDeactivating(false);
    }
  };

  const handleDeleteRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!confirm("Are you sure you want to request permanent account deletion? This action cannot be reversed once processed.")) return;
    try {
      setRequestingDelete(true);
      setStatusMessage(null);
      const res = await ApiClient.requestAccountDeletion({
        currentPassword: deletePassword,
        reason: deleteReason,
      });
      setStatusMessage({ type: "success", text: res.message });
      setDeletePassword("");
      setDeleteReason("");
      fetchProfile();
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err.message || "Deletion request failed" });
    } finally {
      setRequestingDelete(false);
    }
  };

  if (loading || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-xs text-muted-foreground font-medium">Loading your profile & settings...</p>
        </div>
      </div>
    );
  }

  const roles: string[] = profile.roles || [];
  const primaryRole = roles[0] || "USER";
  const avatarUrl = getAvatarUrl(profile.profilePictureUrl);
  const initials = getUserInitials(profile.displayName, profile.email);
  const completionPercentage = profile.completion?.percentage || 0;

  // Back link based on role
  let backDashboardUrl = "/";
  if (roles.includes("ADMIN")) backDashboardUrl = "/admin/dashboard";
  else if (roles.includes("MODERATOR")) backDashboardUrl = "/profile";
  else if (roles.includes("EMPLOYER")) backDashboardUrl = "/employer/dashboard";
  else if (roles.includes("WORKER")) backDashboardUrl = "/worker/dashboard";

  // Role Badge Styling
  let roleBadgeClass = "bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700";
  if (roles.includes("ADMIN")) {
    roleBadgeClass = "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950 dark:text-rose-200 dark:border-rose-900";
  } else if (roles.includes("MODERATOR")) {
    roleBadgeClass = "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950 dark:text-purple-200 dark:border-purple-900";
  } else if (roles.includes("EMPLOYER")) {
    roleBadgeClass = "bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950 dark:text-blue-200 dark:border-blue-900";
  } else if (roles.includes("WORKER")) {
    roleBadgeClass = "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:border-emerald-900";
  }

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: "overview", label: "Overview", icon: <User className="h-4 w-4" /> },
    { key: "personal", label: "Personal Info", icon: <UserCheck className="h-4 w-4" /> },
    {
      key: "professional",
      label: roles.includes("WORKER") ? "Trade & Skills" : roles.includes("EMPLOYER") ? "Company & Hiring" : "Role Governance",
      icon: <Briefcase className="h-4 w-4" />,
    },
    { key: "avatar", label: "Profile Picture", icon: <Camera className="h-4 w-4" /> },
    { key: "security", label: "Security & Passwords", icon: <ShieldCheck className="h-4 w-4" /> },
    { key: "privacy", label: "Privacy Settings", icon: <Eye className="h-4 w-4" /> },
    { key: "notifications", label: "Notifications", icon: <Bell className="h-4 w-4" /> },
    { key: "account", label: "Account Management", icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link href="/" aria-label="LabourLens Home">
              <BrandMark />
            </Link>
            <div className="hidden sm:flex items-center gap-2 border-l border-border pl-4">
              <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider ${roleBadgeClass}`}>
                {primaryRole}
              </span>
              <span className="text-xs text-muted-foreground font-medium">Profile Management Console</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <NotificationBell />
            <ThemeToggle />
            <Link
              href={backDashboardUrl}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Dashboard</span>
            </Link>
            <ProfileDropdown initialUser={profile} />
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 flex-1 w-full">
        {/* Status Alerts */}
        {statusMessage && (
          <div
            className={`mb-6 flex items-start gap-2.5 rounded-2xl border p-4 text-xs font-medium ${
              statusMessage.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
                : "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"
            }`}
          >
            {statusMessage.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            )}
            <div className="flex-1">{statusMessage.text}</div>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-muted-foreground hover:text-foreground"
            >
              ✕
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-8">
          {/* LEFT SIDEBAR: User Quick Card & Navigation Tabs */}
          <aside className="space-y-6">
            {/* Quick Profile Summary Card */}
            <div className="rounded-3xl border border-border bg-card p-6 shadow-sm flex flex-col items-center text-center">
              <div className="relative group">
                <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-border bg-gradient-to-tr from-emerald-700 to-blue-600 text-3xl font-bold text-white shadow-md">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={profile.displayName || "Avatar"} className="h-full w-full object-cover" />
                  ) : (
                    <span>{initials}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setIsAvatarModalOpen(true)}
                  className="absolute bottom-0 right-0 rounded-full bg-primary p-2 text-primary-foreground shadow-md hover:opacity-90 transition"
                  title="Change profile picture"
                >
                  <Camera className="h-4 w-4" />
                </button>
              </div>

              <h2 className="mt-4 text-base font-bold text-foreground">
                {profile.displayName || "LabourLens Member"}
              </h2>
              <p className="text-xs text-muted-foreground truncate max-w-[220px]">
                {profile.email || "Verified Account"}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
                <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${roleBadgeClass}`}>
                  {primaryRole}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                  {profile.status}
                </span>
              </div>

              {/* Dynamic Completion Score */}
              <div className="mt-5 w-full border-t border-border pt-4 text-left">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-muted-foreground">Profile Strength</span>
                  <span className="text-primary">{completionPercentage}%</span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full transition-all duration-500 ${
                      completionPercentage >= 80 ? "bg-emerald-600" : completionPercentage >= 50 ? "bg-amber-500" : "bg-primary"
                    }`}
                    style={{ width: `${completionPercentage}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Navigation Tabs Menu */}
            <nav className="rounded-3xl border border-border bg-card p-2 shadow-sm space-y-1">
              {tabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.key);
                    setStatusMessage(null);
                  }}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-xs font-semibold transition ${
                    activeTab === tab.key
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              ))}
            </nav>
          </aside>

          {/* RIGHT MAIN SECTION: Active Tab Panels */}
          <div className="space-y-6">
            {/* TAB 1: OVERVIEW */}
            {activeTab === "overview" && (
              <div className="space-y-6">
                <div className="rounded-3xl border border-border bg-card p-7 shadow-sm">
                  <h3 className="text-xl font-bold text-foreground">Welcome to your Profile Hub</h3>
                  <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                    Manage your credentials, professional portfolio, privacy visibility, and platform security.
                  </p>

                  <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="rounded-2xl border border-border bg-muted/50 p-4">
                      <span className="text-[11px] font-semibold text-muted-foreground">CNIC Number</span>
                      <p className="mt-1 text-sm font-bold font-mono text-foreground">{profile.cnicMasked || "Masked"}</p>
                      <span className="mt-1 text-[10px] text-muted-foreground block">Verified format: *****-*******-X</span>
                    </div>

                    <div className="rounded-2xl border border-border bg-muted/50 p-4">
                      <span className="text-[11px] font-semibold text-muted-foreground">Mobile Phone</span>
                      <p className="mt-1 text-sm font-bold text-foreground">{profile.phoneMasked || "Not linked"}</p>
                      <span className="mt-1 text-[10px] text-muted-foreground block">Pakistan (+92)</span>
                    </div>

                    <div className="rounded-2xl border border-border bg-muted/50 p-4">
                      <span className="text-[11px] font-semibold text-muted-foreground">Account Status</span>
                      <p className="mt-1 text-sm font-bold text-emerald-600 dark:text-emerald-400">{profile.status}</p>
                      <span className="mt-1 text-[10px] text-muted-foreground block">Member since {new Date(profile.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>

                {/* Suggestions Card */}
                {profile.completion?.suggestions?.length > 0 && (
                  <div className="rounded-3xl border border-border bg-card p-6 shadow-sm">
                    <div className="flex items-center gap-2 mb-3">
                      <Sliders className="h-4 w-4 text-primary" />
                      <h4 className="text-sm font-bold text-foreground">Recommended Actions to Reach 100%</h4>
                    </div>
                    <ul className="space-y-2 text-xs text-muted-foreground">
                      {profile.completion.suggestions.map((suggestion: string, idx: number) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="h-1.5 w-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                          <span>{suggestion}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: PERSONAL INFORMATION */}
            {activeTab === "personal" && (
              <div className="space-y-6">
                <div className="rounded-3xl border border-border bg-card p-7 shadow-sm">
                  <div className="border-b border-border pb-4 mb-6">
                    <h3 className="text-lg font-bold text-foreground">Personal Details</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Update your legal display name, biography, and communication preferences.
                    </p>
                  </div>

                  <form onSubmit={handlePersonalSubmit} className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-semibold text-foreground">Full Name / Display Name</label>
                        <input
                          type="text"
                          required
                          value={personalForm.displayName}
                          onChange={(e) => setPersonalForm({ ...personalForm, displayName: e.target.value })}
                          className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs text-foreground outline-none focus:border-primary"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-foreground">Preferred Language</label>
                        <select
                          value={personalForm.preferredLocale}
                          onChange={(e) => setPersonalForm({ ...personalForm, preferredLocale: e.target.value })}
                          className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs text-foreground outline-none focus:border-primary"
                        >
                          <option value="ur-PK">اردو (Urdu - Pakistan)</option>
                          <option value="en-PK">English (Pakistan)</option>
                        </select>
                      </div>

                      {roles.includes("WORKER") && (
                        <>
                          <div>
                            <label className="text-xs font-semibold text-foreground">Professional Headline</label>
                            <input
                              type="text"
                              placeholder="e.g. Master Industrial Electrician"
                              value={personalForm.headline}
                              onChange={(e) => setPersonalForm({ ...personalForm, headline: e.target.value })}
                              className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs text-foreground outline-none focus:border-primary"
                            />
                          </div>

                          <div>
                            <label className="text-xs font-semibold text-foreground">Gender</label>
                            <select
                              value={personalForm.gender}
                              onChange={(e) => setPersonalForm({ ...personalForm, gender: e.target.value })}
                              className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs text-foreground outline-none focus:border-primary"
                            >
                              <option value="MALE">Male</option>
                              <option value="FEMALE">Female</option>
                              <option value="OTHER">Other</option>
                            </select>
                          </div>

                          <div>
                            <label className="text-xs font-semibold text-foreground">Date of Birth</label>
                            <input
                              type="date"
                              value={personalForm.dateOfBirth}
                              onChange={(e) => setPersonalForm({ ...personalForm, dateOfBirth: e.target.value })}
                              className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs text-foreground outline-none focus:border-primary"
                            />
                          </div>
                        </>
                      )}
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-foreground">Biography / Professional Summary</label>
                      <textarea
                        rows={4}
                        value={personalForm.bio}
                        onChange={(e) => setPersonalForm({ ...personalForm, bio: e.target.value })}
                        placeholder="Write a brief overview of your background, experience, or organizational role..."
                        className="mt-1.5 w-full rounded-xl border border-border bg-background p-3 text-xs text-foreground outline-none focus:border-primary leading-relaxed"
                      />
                    </div>

                    {/* Masked CNIC Notice */}
                    <div className="rounded-2xl border border-border bg-muted/40 p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-xs font-bold text-foreground">National Identity Card (CNIC)</span>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            CNIC is verified and locked to prevent unauthorized identity tampering.
                          </p>
                        </div>
                        <span className="font-mono text-xs font-bold bg-card border border-border px-3 py-1.5 rounded-xl">
                          {profile.cnicMasked || "Masked"}
                        </span>
                      </div>
                    </div>

                    {/* Email and Phone Contact Cards with change modals */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="rounded-2xl border border-border bg-muted/40 p-4 flex items-center justify-between">
                        <div>
                          <span className="text-xs font-bold text-foreground">Email Address</span>
                          <p className="text-[11px] text-muted-foreground truncate max-w-[160px]">{profile.email || "None"}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setEmailModalOpen(true)}
                          className="rounded-xl border border-border bg-card px-2.5 py-1.5 text-[11px] font-semibold text-primary hover:bg-muted transition"
                        >
                          Change Email
                        </button>
                      </div>

                      <div className="rounded-2xl border border-border bg-muted/40 p-4 flex items-center justify-between">
                        <div>
                          <span className="text-xs font-bold text-foreground">Phone Number</span>
                          <p className="text-[11px] text-muted-foreground">{profile.phoneMasked || "None"}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPhoneModalOpen(true)}
                          className="rounded-xl border border-border bg-card px-2.5 py-1.5 text-[11px] font-semibold text-primary hover:bg-muted transition"
                        >
                          Change Phone
                        </button>
                      </div>
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="submit"
                        disabled={savingPersonal}
                        className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground hover:opacity-90 transition disabled:opacity-50"
                      >
                        {savingPersonal ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                        <span>Save Personal Information</span>
                      </button>
                    </div>
                  </form>
                </div>

                {/* Address Form Card */}
                <div className="rounded-3xl border border-border bg-card p-7 shadow-sm">
                  <div className="border-b border-border pb-4 mb-6">
                    <h3 className="text-lg font-bold text-foreground">Location & Physical Address</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Your address enables accurate spatial matching. You can keep your exact street private.
                    </p>
                  </div>

                  <form onSubmit={handleAddressSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-semibold text-foreground">City</label>
                        <select
                          value={addressForm.city}
                          onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                          className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs text-foreground outline-none focus:border-primary"
                        >
                          <option value="Islamabad">Islamabad</option>
                          <option value="Rawalpindi">Rawalpindi</option>
                          <option value="Lahore">Lahore</option>
                          <option value="Karachi">Karachi</option>
                          <option value="Peshawar">Peshawar</option>
                          <option value="Quetta">Quetta</option>
                          <option value="Multan">Multan</option>
                          <option value="Faisalabad">Faisalabad</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-foreground">Area / Locality / Sector</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. F-10, Gulberg, Clifton"
                          value={addressForm.locality}
                          onChange={(e) => setAddressForm({ ...addressForm, locality: e.target.value })}
                          className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs text-foreground outline-none focus:border-primary"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-foreground">Street / House Address</label>
                      <input
                        type="text"
                        placeholder="House / Office / Street address"
                        value={addressForm.streetAddress}
                        onChange={(e) => setAddressForm({ ...addressForm, streetAddress: e.target.value })}
                        className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs text-foreground outline-none focus:border-primary"
                      />
                    </div>

                    <div className="flex items-center gap-2 pt-2">
                      <input
                        type="checkbox"
                        id="isExactPrivate"
                        checked={addressForm.isExactPrivate}
                        onChange={(e) => setAddressForm({ ...addressForm, isExactPrivate: e.target.checked })}
                        className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                      />
                      <label htmlFor="isExactPrivate" className="text-xs text-foreground font-medium">
                        Keep exact street address private (Only show city and locality to other users)
                      </label>
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="submit"
                        disabled={savingAddress}
                        className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground hover:opacity-90 transition disabled:opacity-50"
                      >
                        {savingAddress ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                        <span>Save Location</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* TAB 3: ROLE-SPECIFIC / PROFESSIONAL */}
            {activeTab === "professional" && (
              <div className="space-y-6">
                {roles.includes("WORKER") && (
                  <div>
                    <div className="rounded-3xl border border-border bg-card p-6 shadow-sm mb-6">
                      <h3 className="text-lg font-bold text-foreground">Worker Trade & Capabilities Hub</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Manage your skills inventory, work history, availability schedule, and wage rates.
                      </p>

                      {/* Real DB Activity Stats */}
                      {profile.workerActivity && (
                        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div className="rounded-2xl border border-border bg-muted/40 p-3.5 text-center">
                            <span className="text-[11px] font-semibold text-muted-foreground">Applications</span>
                            <p className="text-xl font-bold text-foreground mt-1">{profile.workerActivity.totalApplications}</p>
                          </div>
                          <div className="rounded-2xl border border-border bg-muted/40 p-3.5 text-center">
                            <span className="text-[11px] font-semibold text-muted-foreground">Shortlisted</span>
                            <p className="text-xl font-bold text-primary mt-1">{profile.workerActivity.shortlistedApplications}</p>
                          </div>
                          <div className="rounded-2xl border border-border bg-muted/40 p-3.5 text-center">
                            <span className="text-[11px] font-semibold text-muted-foreground">Successful Hires</span>
                            <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{profile.workerActivity.successfulHires}</p>
                          </div>
                          <div className="rounded-2xl border border-border bg-muted/40 p-3.5 text-center">
                            <span className="text-[11px] font-semibold text-muted-foreground">Completed</span>
                            <p className="text-xl font-bold text-foreground mt-1">{profile.workerActivity.completedProjects}</p>
                          </div>
                        </div>
                      )}
                    </div>
                    <WorkerProfileView />
                  </div>
                )}

                {roles.includes("EMPLOYER") && (
                  <div>
                    <div className="rounded-3xl border border-border bg-card p-6 shadow-sm mb-6">
                      <h3 className="text-lg font-bold text-foreground">Employer Profile & Hiring Dashboard</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Manage your company info, contractor taxonomy, and marketplace hiring preferences.
                      </p>

                      {/* Real DB Activity Stats */}
                      {profile.employerActivity && (
                        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div className="rounded-2xl border border-border bg-muted/40 p-3.5 text-center">
                            <span className="text-[11px] font-semibold text-muted-foreground">Jobs Posted</span>
                            <p className="text-xl font-bold text-foreground mt-1">{profile.employerActivity.totalJobsPosted}</p>
                          </div>
                          <div className="rounded-2xl border border-border bg-muted/40 p-3.5 text-center">
                            <span className="text-[11px] font-semibold text-muted-foreground">Active Openings</span>
                            <p className="text-xl font-bold text-blue-600 dark:text-blue-400 mt-1">{profile.employerActivity.activeJobs}</p>
                          </div>
                          <div className="rounded-2xl border border-border bg-muted/40 p-3.5 text-center">
                            <span className="text-[11px] font-semibold text-muted-foreground">Applications</span>
                            <p className="text-xl font-bold text-foreground mt-1">{profile.employerActivity.totalApplicationsReceived}</p>
                          </div>
                          <div className="rounded-2xl border border-border bg-muted/40 p-3.5 text-center">
                            <span className="text-[11px] font-semibold text-muted-foreground">Total Hires</span>
                            <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{profile.employerActivity.successfulHires}</p>
                          </div>
                        </div>
                      )}
                    </div>
                    <EmployerProfileView />
                  </div>
                )}

                {roles.includes("ADMIN") && profile.adminInfo && (
                  <div className="rounded-3xl border border-border bg-card p-7 shadow-sm space-y-6">
                    <div>
                      <h3 className="text-lg font-bold text-foreground">Administrator Role Governance</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Internal administrative permissions and operational access tier.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="rounded-2xl border border-border bg-muted/40 p-4">
                        <span className="text-xs text-muted-foreground font-semibold">Administrator ID</span>
                        <p className="font-mono text-xs font-bold text-foreground mt-1">{profile.adminInfo.adminId}</p>
                      </div>
                      <div className="rounded-2xl border border-border bg-muted/40 p-4">
                        <span className="text-xs text-muted-foreground font-semibold">Role Tier</span>
                        <p className="text-xs font-bold text-rose-600 dark:text-rose-400 mt-1">Super Administrator</p>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 dark:border-amber-900/50 dark:bg-amber-950/30">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <div className="text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                          <strong>Administrative Safeguard Rules:</strong> Administrators cannot modify their own permissions, promote themselves, or change assigned roles. The last active Administrator account cannot be disabled or deleted.
                        </div>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold text-foreground mb-3">Assigned Platform Permissions</h4>
                      <div className="flex flex-wrap gap-2">
                        {profile.adminInfo.permissions?.length > 0 ? (
                          profile.adminInfo.permissions.map((perm: string) => (
                            <span key={perm} className="rounded-xl border border-border bg-muted px-2.5 py-1 font-mono text-[11px] text-foreground">
                              {perm}
                            </span>
                          ))
                        ) : (
                          <span className="rounded-xl border border-border bg-muted px-2.5 py-1 font-mono text-[11px] text-foreground">
                            ALL_SYSTEM_RIGHTS (Root Admin)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {roles.includes("MODERATOR") && profile.moderatorInfo && (
                  <div className="rounded-3xl border border-border bg-card p-7 shadow-sm space-y-6">
                    <div>
                      <h3 className="text-lg font-bold text-foreground">Moderator Responsibilities</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Trust & safety duties, verification queues, and dispute moderation.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="rounded-2xl border border-border bg-muted/40 p-4">
                        <span className="text-xs text-muted-foreground font-semibold">Moderator ID</span>
                        <p className="font-mono text-xs font-bold text-foreground mt-1">{profile.moderatorInfo.moderatorId}</p>
                      </div>
                      <div className="rounded-2xl border border-border bg-muted/40 p-4">
                        <span className="text-xs text-muted-foreground font-semibold">Account Status</span>
                        <p className="text-xs font-bold text-purple-600 dark:text-purple-400 mt-1">{profile.moderatorInfo.accountStatus}</p>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold text-foreground mb-3">Assigned Responsibilities</h4>
                      <div className="space-y-2">
                        {profile.moderatorInfo.assignedResponsibilities.map((resp: string) => (
                          <div key={resp} className="flex items-center gap-2 text-xs text-foreground bg-muted/50 p-2.5 rounded-xl border border-border">
                            <FileCheck className="h-4 w-4 text-purple-600" />
                            <span>{resp}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: PROFILE PICTURE */}
            {activeTab === "avatar" && (
              <div className="rounded-3xl border border-border bg-card p-7 shadow-sm">
                <div className="border-b border-border pb-4 mb-6">
                  <h3 className="text-lg font-bold text-foreground">Profile Picture Management</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Upload, preview, crop, zoom, and manage your public profile photo.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-8">
                  <div className="flex h-40 w-40 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-border bg-gradient-to-tr from-emerald-700 to-blue-600 text-4xl font-bold text-white shadow-xl">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt={profile.displayName || "Avatar"} className="h-full w-full object-cover" />
                    ) : (
                      <span>{initials}</span>
                    )}
                  </div>

                  <div className="space-y-3 text-center sm:text-left">
                    <h4 className="text-sm font-bold text-foreground">
                      {avatarUrl ? "Custom profile picture is active" : "Using default initials avatar"}
                    </h4>
                    <p className="text-xs text-muted-foreground leading-relaxed max-w-md">
                      Photos are automatically optimized, square cropped, and synced across all dashboard headers, marketplace search results, and public profiles.
                    </p>

                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setIsAvatarModalOpen(true)}
                        className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:opacity-90 transition"
                      >
                        <Camera className="h-4 w-4" />
                        <span>{avatarUrl ? "Change Photo" : "Upload Photo"}</span>
                      </button>

                      {avatarUrl && (
                        <button
                          type="button"
                          onClick={() => setIsAvatarModalOpen(true)}
                          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-300 transition"
                        >
                          <Trash2 className="h-4 w-4" />
                          <span>Remove Photo</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: SECURITY & PASSWORDS */}
            {activeTab === "security" && (
              <div className="space-y-6">
                {/* Change Password Card */}
                <div className="rounded-3xl border border-border bg-card p-7 shadow-sm">
                  <div className="border-b border-border pb-4 mb-6">
                    <h3 className="text-lg font-bold text-foreground">Change Password</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Ensure your account uses a strong, unique Argon2id-encrypted password.
                    </p>
                  </div>

                  <form onSubmit={handlePasswordSubmit} className="space-y-4 max-w-lg">
                    <div>
                      <label className="text-xs font-semibold text-foreground">Current Password</label>
                      <div className="relative mt-1">
                        <input
                          type={showPassword ? "text" : "password"}
                          required
                          value={passwordForm.currentPassword}
                          onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                          className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs text-foreground outline-none focus:border-primary pr-10"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-foreground">New Password</label>
                      <div className="relative mt-1">
                        <input
                          type={showPassword ? "text" : "password"}
                          required
                          minLength={8}
                          value={passwordForm.newPassword}
                          onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                          className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs text-foreground outline-none focus:border-primary pr-10"
                        />
                      </div>
                      <p className="text-[10px] text-muted-foreground mt-1">
                        Must contain at least 8 characters, uppercase, lowercase, number, and special character.
                      </p>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-foreground">Confirm New Password</label>
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        value={passwordForm.confirmNewPassword}
                        onChange={(e) => setPasswordForm({ ...passwordForm, confirmNewPassword: e.target.value })}
                        className="mt-1 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs text-foreground outline-none focus:border-primary"
                      />
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="checkbox"
                        id="terminateOthers"
                        checked={passwordForm.terminateOtherSessions}
                        onChange={(e) => setPasswordForm({ ...passwordForm, terminateOtherSessions: e.target.checked })}
                        className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                      />
                      <label htmlFor="terminateOthers" className="text-xs text-foreground">
                        Terminate all other active sessions across devices
                      </label>
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={savingPassword}
                        className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground hover:opacity-90 transition disabled:opacity-50"
                      >
                        {savingPassword ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                        <span>Update Password</span>
                      </button>
                    </div>
                  </form>
                </div>

                {/* Active Sessions Card */}
                <div className="rounded-3xl border border-border bg-card p-7 shadow-sm">
                  <div className="flex items-center justify-between border-b border-border pb-4 mb-6">
                    <div>
                      <h3 className="text-lg font-bold text-foreground">Active Sessions</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Review active login sessions and revoke unknown devices.
                      </p>
                    </div>
                    {sessions.length > 1 && (
                      <button
                        type="button"
                        onClick={handleRevokeOtherSessions}
                        className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-300 transition"
                      >
                        Terminate Other Sessions
                      </button>
                    )}
                  </div>

                  {loadingSessions ? (
                    <div className="flex items-center justify-center p-6">
                      <Loader2 className="h-6 w-6 animate-spin text-primary" />
                    </div>
                  ) : sessions.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No active sessions found.</p>
                  ) : (
                    <div className="space-y-3">
                      {sessions.map((sess: any) => (
                        <div
                          key={sess.id}
                          className="flex items-center justify-between rounded-2xl border border-border bg-muted/30 p-3.5"
                        >
                          <div className="flex items-center gap-3">
                            <Laptop className="h-5 w-5 text-muted-foreground" />
                            <div>
                              <p className="text-xs font-bold text-foreground truncate max-w-xs">{sess.userAgent}</p>
                              <p className="text-[10px] text-muted-foreground mt-0.5">
                                IP Hash: {sess.ipAddressHash} · Started: {new Date(sess.createdAt).toLocaleString()}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRevokeSession(sess.id)}
                            className="rounded-xl border border-border px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950 transition"
                          >
                            Revoke
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 6: PRIVACY */}
            {activeTab === "privacy" && (
              <div className="rounded-3xl border border-border bg-card p-7 shadow-sm">
                <div className="border-b border-border pb-4 mb-6">
                  <h3 className="text-lg font-bold text-foreground">Account Privacy Controls</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Configure what marketplace participants and external visitors can see.
                  </p>
                </div>

                <form onSubmit={handlePrivacySubmit} className="space-y-5">
                  {roles.includes("WORKER") && (
                    <div className="space-y-4">
                      <div>
                        <label className="text-xs font-semibold text-foreground">Marketplace Visibility</label>
                        <select
                          value={privacyForm.profileVisibility}
                          onChange={(e) => setPrivacyForm({ ...privacyForm, profileVisibility: e.target.value })}
                          className="mt-1.5 w-full max-w-sm rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs text-foreground outline-none focus:border-primary"
                        >
                          <option value="PUBLIC">Public (Visible to all employers & search)</option>
                          <option value="REGISTERED_USERS_ONLY">Registered Users Only</option>
                          <option value="PRIVATE">Private (Only visible when applying to a job)</option>
                        </select>
                      </div>

                      <div className="flex items-center justify-between border-t border-border pt-4">
                        <div>
                          <p className="text-xs font-semibold text-foreground">Hide Exact Street Address</p>
                          <p className="text-[11px] text-muted-foreground">Only show city and locality to employers.</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={privacyForm.hideExactAddress}
                          onChange={(e) => setPrivacyForm({ ...privacyForm, hideExactAddress: e.target.checked })}
                          className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                        />
                      </div>

                      <div className="flex items-center justify-between border-t border-border pt-4">
                        <div>
                          <p className="text-xs font-semibold text-foreground">Display Expected Wage Rates</p>
                          <p className="text-[11px] text-muted-foreground">Show expected daily/hourly salary in search cards.</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={privacyForm.showRates}
                          onChange={(e) => setPrivacyForm({ ...privacyForm, showRates: e.target.checked })}
                          className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                        />
                      </div>

                      <div className="flex items-center justify-between border-t border-border pt-4">
                        <div>
                          <p className="text-xs font-semibold text-foreground">Display Work History & Experience</p>
                          <p className="text-[11px] text-muted-foreground">Show past employment timeline on your public profile.</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={privacyForm.showExperience}
                          onChange={(e) => setPrivacyForm({ ...privacyForm, showExperience: e.target.checked })}
                          className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                        />
                      </div>
                    </div>
                  )}

                  {roles.includes("EMPLOYER") && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xs font-semibold text-foreground">Hide Exact Site Address</p>
                          <p className="text-[11px] text-muted-foreground">Show approximate locality until an application is accepted.</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={privacyForm.hideExactAddress}
                          onChange={(e) => setPrivacyForm({ ...privacyForm, hideExactAddress: e.target.checked })}
                          className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                        />
                      </div>

                      <div className="flex items-center justify-between border-t border-border pt-4">
                        <div>
                          <p className="text-xs font-semibold text-foreground">Hide Direct Phone & Contact Info</p>
                          <p className="text-[11px] text-muted-foreground">Require workers to connect via LabourLens messaging.</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={privacyForm.hideContactInfo}
                          onChange={(e) => setPrivacyForm({ ...privacyForm, hideContactInfo: e.target.checked })}
                          className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                        />
                      </div>
                    </div>
                  )}

                  {(roles.includes("ADMIN") || roles.includes("MODERATOR")) && (
                    <div className="rounded-2xl border border-border bg-muted/40 p-4 text-xs text-muted-foreground leading-relaxed">
                      <strong>Administrative Privacy Policy:</strong> Admin and Moderator accounts are strictly excluded from marketplace talent discovery and public listings.
                    </div>
                  )}

                  <div className="flex justify-end pt-4 border-t border-border">
                    <button
                      type="submit"
                      disabled={savingPrivacy}
                      className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground hover:opacity-90 transition disabled:opacity-50"
                    >
                      {savingPrivacy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                      <span>Save Privacy Settings</span>
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* TAB 7: NOTIFICATIONS */}
            {activeTab === "notifications" && (
              <div className="rounded-3xl border border-border bg-card p-7 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4 mb-6">
                  <div>
                    <h3 className="text-lg font-bold text-foreground">Notification Preferences</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Customize your alerts and communication delivery channels.
                    </p>
                  </div>
                  <Link
                    href="/notifications"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-1.5 text-xs font-semibold text-primary hover:bg-muted"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    Open Notification Inbox
                  </Link>
                </div>

                <form onSubmit={handleNotificationsSubmit} className="space-y-6">
                  <div>
                    <h4 className="text-xs font-bold text-foreground uppercase tracking-wider mb-3">Channels</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <label className="flex items-center gap-3 p-3.5 rounded-2xl border border-border bg-muted/30 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notificationForm.inApp}
                          onChange={(e) => setNotificationForm({ ...notificationForm, inApp: e.target.checked })}
                          className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                        />
                        <span className="text-xs font-semibold text-foreground">In-App Alerts</span>
                      </label>

                      <label className="flex items-center gap-3 p-3.5 rounded-2xl border border-border bg-muted/30 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notificationForm.email}
                          onChange={(e) => setNotificationForm({ ...notificationForm, email: e.target.checked })}
                          className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                        />
                        <span className="text-xs font-semibold text-foreground">Email Summaries</span>
                      </label>

                      <label className="flex items-center gap-3 p-3.5 rounded-2xl border border-border bg-muted/30 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notificationForm.push}
                          onChange={(e) => setNotificationForm({ ...notificationForm, push: e.target.checked })}
                          className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                        />
                        <span className="text-xs font-semibold text-foreground">Push Notifications</span>
                      </label>
                    </div>
                  </div>

                  <div className="border-t border-border pt-5 space-y-4">
                    <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">Alert Categories</h4>

                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Security & Sign-in Alerts</p>
                        <p className="text-[11px] text-muted-foreground">Password changes and new device logins (Mandatory).</p>
                      </div>
                      <input type="checkbox" checked={true} disabled className="h-4 w-4 rounded opacity-50" />
                    </div>

                    <div className="flex items-center justify-between border-t border-border pt-3">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Hiring Requests & Offers</p>
                        <p className="text-[11px] text-muted-foreground">Direct hire offers and engagement terms.</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={notificationForm.hiring}
                        onChange={(e) => setNotificationForm({ ...notificationForm, hiring: e.target.checked })}
                        className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                      />
                    </div>

                    <div className="flex items-center justify-between border-t border-border pt-3">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Job Applications & Status Updates</p>
                        <p className="text-[11px] text-muted-foreground">Shortlisting, interviews, and application decisions.</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={notificationForm.applications}
                        onChange={(e) => setNotificationForm({ ...notificationForm, applications: e.target.checked })}
                        className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                      />
                    </div>

                    <div className="flex items-center justify-between border-t border-border pt-3">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Direct Messages</p>
                        <p className="text-[11px] text-muted-foreground">Alerts when employers or workers send new messages.</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={notificationForm.messages}
                        onChange={(e) => setNotificationForm({ ...notificationForm, messages: e.target.checked })}
                        className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                      />
                    </div>

                    <div className="flex items-center justify-between border-t border-border pt-3">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Verification & Complaint Updates</p>
                        <p className="text-[11px] text-muted-foreground">Verification decisions and trust & safety report status.</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={notificationForm.complaints}
                        onChange={(e) => setNotificationForm({ ...notificationForm, complaints: e.target.checked })}
                        className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                      />
                    </div>

                    <div className="flex items-center justify-between border-t border-border pt-3">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Platform & Job Updates</p>
                        <p className="text-[11px] text-muted-foreground">Changes to saved or applied jobs and platform updates.</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={notificationForm.updates}
                        onChange={(e) => setNotificationForm({ ...notificationForm, updates: e.target.checked })}
                        className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-4 border-t border-border">
                    <button
                      type="submit"
                      disabled={savingNotifications}
                      className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground hover:opacity-90 transition disabled:opacity-50"
                    >
                      {savingNotifications ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                      <span>Save Notification Preferences</span>
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* TAB 8: ACCOUNT MANAGEMENT */}
            {activeTab === "account" && (
              <div className="space-y-6">
                {/* Deactivation Card */}
                <div className="rounded-3xl border border-border bg-card p-7 shadow-sm">
                  <h3 className="text-lg font-bold text-foreground">Temporarily Deactivate Account</h3>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    Deactivating your account hides your profile from job matching. You can reactivate anytime simply by signing back in.
                  </p>

                  <form onSubmit={handleDeactivate} className="mt-5 space-y-3 max-w-sm">
                    <div>
                      <label className="text-xs font-semibold text-foreground">Confirm Your Password</label>
                      <input
                        type="password"
                        required
                        placeholder="••••••••"
                        value={deactivatePassword}
                        onChange={(e) => setDeactivatePassword(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-xs text-foreground outline-none focus:border-primary"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={deactivating}
                      className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200 transition"
                    >
                      {deactivating ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
                      <span>Deactivate My Account</span>
                    </button>
                  </form>
                </div>

                {/* Deletion Request Card */}
                <div className="rounded-3xl border border-rose-200 bg-card p-7 shadow-sm dark:border-rose-950">
                  <h3 className="text-lg font-bold text-rose-600 dark:text-rose-400">Request Permanent Account Deletion</h3>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    Account deletion requests are processed in accordance with LabourLens data retention policies. Transaction and dispute audit logs are preserved where legally required.
                  </p>

                  {profile.accountDeletionRequestedAt ? (
                    <div className="mt-4 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-900 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">
                      <strong>Deletion Scheduled:</strong> You submitted an account closure request on {new Date(profile.accountDeletionRequestedAt).toLocaleString()}.
                    </div>
                  ) : (
                    <form onSubmit={handleDeleteRequest} className="mt-5 space-y-3 max-w-sm">
                      <div>
                        <label className="text-xs font-semibold text-foreground">Reason for Leaving (Optional)</label>
                        <input
                          type="text"
                          placeholder="e.g. Found work outside the platform"
                          value={deleteReason}
                          onChange={(e) => setDeleteReason(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-xs text-foreground outline-none focus:border-primary"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-foreground">Confirm Your Password</label>
                        <input
                          type="password"
                          required
                          placeholder="••••••••"
                          value={deletePassword}
                          onChange={(e) => setDeletePassword(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-xs text-foreground outline-none focus:border-primary"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={requestingDelete}
                        className="flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 transition"
                      >
                        {requestingDelete ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                        <span>Submit Deletion Request</span>
                      </button>
                    </form>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Avatar Modal */}
      <AvatarUploadModal
        isOpen={isAvatarModalOpen}
        onClose={() => setIsAvatarModalOpen(false)}
        currentAvatarUrl={profile.profilePictureUrl}
        displayName={profile.displayName}
        onAvatarUpdated={(newUrl) => {
          setProfile({ ...profile, profilePictureUrl: newUrl });
          ApiClient.setCurrentUser({ ...profile, profilePictureUrl: newUrl });
        }}
      />

      {/* Email Change Dialog Modal */}
      {emailModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-2xl">
            <h3 className="text-base font-bold text-foreground">Change Email Address</h3>
            <p className="text-xs text-muted-foreground mt-1">
              Enter your new email address and current password to update your login identity.
            </p>
            <form onSubmit={handleEmailSubmit} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-semibold text-foreground">New Email Address</label>
                <input
                  type="email"
                  required
                  placeholder="new@example.pk"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-xs text-foreground outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-foreground">Current Password</label>
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={emailPassword}
                  onChange={(e) => setEmailPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-xs text-foreground outline-none focus:border-primary"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEmailModalOpen(false)}
                  className="rounded-xl border border-border px-3.5 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEmail}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90"
                >
                  {savingEmail ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Email"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Phone Change Dialog Modal */}
      {phoneModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-2xl">
            <h3 className="text-base font-bold text-foreground">Change Mobile Phone</h3>
            <p className="text-xs text-muted-foreground mt-1">
              Enter your Pakistani mobile number (+923001234567 or 03001234567).
            </p>
            <form onSubmit={handlePhoneSubmit} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-semibold text-foreground">New Mobile Phone</label>
                <input
                  type="tel"
                  required
                  placeholder="+923001234567"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-xs text-foreground outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-foreground">Current Password</label>
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={phonePassword}
                  onChange={(e) => setPhonePassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-xs text-foreground outline-none focus:border-primary"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPhoneModalOpen(false)}
                  className="rounded-xl border border-border px-3.5 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPhone}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90"
                >
                  {savingPhone ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Phone"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Persistent Safety Disclaimer */}
      <footer className="mt-12 border-t border-border bg-card py-6">
        <div className="mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-2xl items-center justify-center gap-2 text-xs text-muted-foreground">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>Safety Notice:</strong> LabourLens conducts identity and document verification to enhance transparency.
              However, verification does NOT guarantee personal safety or service outcome. Always exercise independent judgment.
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function ProfileManagementPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <ProfilePageContent />
    </Suspense>
  );
}
