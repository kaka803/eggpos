"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useApp } from "@/context/AppContext";
import PasskeyConfirmModal from "@/components/common/PasskeyConfirmModal";
import ConfirmModal from "@/components/common/ConfirmModal";
import {
  Settings,
  Building2,
  Lock,
  User,
  Phone,
  MapPin,
  Package,
  Eye,
  EyeOff,
  Save,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  Info,
  Layers,
  Plus,
  Trash2,
  KeyRound,
  Search,
  ShieldAlert,
} from "lucide-react";

export default function SettingsView() {
  const {
    currentUser,
    login,
    setSettings,
    fetchSettings: refreshGlobalSettings,
    fetchOrders,
    fetchCustomers,
    fetchStockInwards,
    fetchSalesmen,
    fetchExpenses,
    fetchBrokenEggs,
    fetchStats,
  } = useApp();

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [activeSection, setActiveSection] = useState("godam"); // 'godam' | 'password' | 'profile'
  const [toast, setToast] = useState(null); // { type: 'success' | 'error', message: '' }

  // Godam Details
  const [godamForm, setGodamForm] = useState({
    godamName: "",
    godamAddress: "",
    godamPhone: "",
    godamCity: "",
    eggsPetiSize: "360",
    defaultGovtRate: "7600",
  });

  // Admin Profile
  const [profileForm, setProfileForm] = useState({
    name: "",
    phone: "",
  });

  // Password Change
  const [pwForm, setPwForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [showPw, setShowPw] = useState({ current: false, new: false, confirm: false });

  // Egg Categories (Name + Default Price per Peti)
  const [eggCategories, setEggCategories] = useState([
    { name: "Flore", pricePerPeti: 6000 },
  ]);
  const [newCategory, setNewCategory] = useState({ name: "", pricePerPeti: "" });

  // Delete Passkey & Data Delete Center
  const [deletePasskeyForm, setDeletePasskeyForm] = useState({
    currentDeletePasskey: "",
    newDeletePasskey: "",
  });
  const [deleteEntity, setDeleteEntity] = useState("orders"); // 'orders' | 'customers' | 'stock' | 'recoveries' | 'expenses' | 'broken_eggs' | 'salesmen'
  const [entityRecords, setEntityRecords] = useState([]);
  const [isLoadingRecords, setIsLoadingRecords] = useState(false);
  const [deleteSearch, setDeleteSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [passkeyModal, setPasskeyModal] = useState({
    isOpen: false,
    ids: [],
    title: "",
    description: "",
    cascadeWarning: "",
  });

  // Load settings on mount
  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/settings");
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.settings) {
          const s = data.settings;
          setGodamForm({
            godamName: s.godamName || "",
            godamAddress: s.godamAddress || "",
            godamPhone: s.godamPhone || "",
            godamCity: s.godamCity || "",
            eggsPetiSize: String(s.eggsPetiSize || 360),
            defaultGovtRate: String(s.defaultGovtRate || 7600),
          });
          setProfileForm({
            name: s.name || "",
            phone: s.phone || "",
          });
          if (Array.isArray(s.eggCategories)) {
            setEggCategories(s.eggCategories);
          }
        }
      }
    } catch (e) {
      console.error("fetchSettings error:", e);
    } finally {
      setIsLoading(false);
    }
  };

  const [pendingConfirm, setPendingConfirm] = useState(null);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const saveGodamSettings = (e) => {
    e.preventDefault();
    setPendingConfirm({
      title: "Confirm Save Godam Settings",
      message: "Kya aap waqai Godam details aur Govt Rate update karna chahte hain?",
      variant: "primary",
      confirmLabel: "Yes, Save Settings",
      onConfirm: async () => {
        setIsSaving(true);
        try {
          const res = await fetch("/api/settings", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              godamName: godamForm.godamName,
              godamAddress: godamForm.godamAddress,
              godamPhone: godamForm.godamPhone,
              godamCity: godamForm.godamCity,
              eggsPetiSize: Number(godamForm.eggsPetiSize) || 360,
              defaultGovtRate: Math.max(0, Number(godamForm.defaultGovtRate) || 0),
            }),
          });
          const data = await res.json();
          if (data.success) {
            showToast("success", "Godam details updated successfully!");
            const updated = {
              godamName: godamForm.godamName,
              godamAddress: godamForm.godamAddress,
              godamPhone: godamForm.godamPhone,
              godamCity: godamForm.godamCity,
              eggsPetiSize: Number(godamForm.eggsPetiSize) || 360,
              defaultGovtRate: Math.max(0, Number(godamForm.defaultGovtRate) || 0),
            };
            if (setSettings) {
              setSettings((prev) => {
                const merged = { ...prev, ...updated };
                if (typeof window !== "undefined") {
                  localStorage.setItem("andagodam_settings", JSON.stringify(merged));
                }
                return merged;
              });
            }
            if (refreshGlobalSettings) refreshGlobalSettings();
          } else {
            showToast("error", data.error || "Failed to update godam details");
          }
        } catch (err) {
          showToast("error", "Network error. Please try again.");
        } finally {
          setIsSaving(false);
          setPendingConfirm(null);
        }
      },
    });
  };

  const saveProfile = (e) => {
    e.preventDefault();
    if (!profileForm.name.trim()) {
      showToast("error", "Name cannot be empty.");
      return;
    }
    setPendingConfirm({
      title: "Confirm Update Profile",
      message: "Kya aap waqai apni profile details update karna chahte hain?",
      variant: "amber",
      confirmLabel: "Yes, Update",
      onConfirm: async () => {
        setIsSaving(true);
        try {
          const res = await fetch("/api/settings", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: profileForm.name,
              phone: profileForm.phone,
            }),
          });
          const data = await res.json();
          if (data.success) {
            if (currentUser) {
              const updated = { ...currentUser, name: profileForm.name };
              localStorage.setItem("andagodam_user", JSON.stringify(updated));
              login(updated.role, updated);
            }
            showToast("success", "Profile updated successfully!");
          } else {
            showToast("error", data.error || "Failed to update profile");
          }
        } catch (err) {
          showToast("error", "Network error. Please try again.");
        } finally {
          setIsSaving(false);
          setPendingConfirm(null);
        }
      },
    });
  };

  const changePassword = (e) => {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      showToast("error", "New passwords do not match.");
      return;
    }
    if (pwForm.newPassword.length < 4) {
      showToast("error", "New password must be at least 4 characters.");
      return;
    }
    setPendingConfirm({
      title: "Confirm Change Password",
      message: "Kya aap waqai apna login password change karna chahte hain?",
      variant: "danger",
      confirmLabel: "Yes, Change Password",
      onConfirm: async () => {
        setIsSaving(true);
        try {
          const res = await fetch("/api/settings", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              currentPassword: pwForm.currentPassword,
              newPassword: pwForm.newPassword,
            }),
          });
          const data = await res.json();
          if (data.success) {
            showToast("success", "Password changed successfully!");
            setPwForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
          } else {
            showToast("error", data.error || "Failed to change password");
          }
        } catch (err) {
          showToast("error", "Network error. Please try again.");
        } finally {
          setIsSaving(false);
          setPendingConfirm(null);
        }
      },
    });
  };

  const saveCategories = async (categoriesToSave) => {
    setIsSaving(true);
    try {
      const cleaned = categoriesToSave
        .filter((c) => String(c.name || "").trim() !== "")
        .map((c) => ({
          name: String(c.name).trim(),
          pricePerPeti: Math.max(0, Number(c.pricePerPeti) || 0),
        }));

      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eggCategories: cleaned }),
      });
      const data = await res.json();
      if (data.success) {
        const saved = data.settings?.eggCategories || cleaned;
        setEggCategories(saved);
        if (setSettings) {
          setSettings((prev) => {
            const merged = { ...prev, eggCategories: saved };
            if (typeof window !== "undefined") {
              localStorage.setItem("andagodam_settings", JSON.stringify(merged));
            }
            return merged;
          });
        }
        if (refreshGlobalSettings) refreshGlobalSettings();
        showToast("success", "Egg categories saved successfully!");
      } else {
        showToast("error", data.error || "Failed to save categories");
      }
    } catch (err) {
      showToast("error", "Network error. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddCategory = (e) => {
    e.preventDefault();
    const trimmedName = newCategory.name.trim();
    const price = Number(newCategory.pricePerPeti);
    if (!trimmedName) {
      showToast("error", "Please enter a category name.");
      return;
    }
    if (isNaN(price) || price < 0) {
      showToast("error", "Please enter a valid price per peti.");
      return;
    }
    if (eggCategories.some((c) => c.name.toLowerCase() === trimmedName.toLowerCase())) {
      showToast("error", "This category already exists.");
      return;
    }
    setPendingConfirm({
      title: "Confirm Add Category",
      message: `Kya aap waqai "${trimmedName}" (Rs. ${price.toLocaleString()} / Peti) add karna chahte hain?`,
      variant: "primary",
      confirmLabel: "Yes, Add Category",
      onConfirm: async () => {
        const updated = [...eggCategories, { name: trimmedName, pricePerPeti: price }];
        setEggCategories(updated);
        setNewCategory({ name: "", pricePerPeti: "" });
        await saveCategories(updated);
        setPendingConfirm(null);
      },
    });
  };

  const handleDeleteCategory = (index) => {
    const catName = eggCategories[index]?.name || "this category";
    setPendingConfirm({
      title: "Confirm Delete Category",
      message: `Kya aap waqai "${catName}" category delete karna chahte hain?`,
      variant: "danger",
      confirmLabel: "Yes, Delete",
      onConfirm: async () => {
        const updated = eggCategories.filter((_, i) => i !== index);
        setEggCategories(updated);
        await saveCategories(updated);
        setPendingConfirm(null);
      },
    });
  };

  // Fetch records for Delete Center when activeSection === 'delete_center' or deleteEntity changes
  const loadEntityRecords = async (entity) => {
    setIsLoadingRecords(true);
    setSelectedIds([]);
    try {
      let url = "/api/orders?dateFilter=all&limit=200";
      let key = "orders";
      if (entity === "customers") {
        url = "/api/customers?limit=250";
        key = "customers";
      } else if (entity === "stock") {
        url = "/api/stock";
        key = "stockInwards";
      } else if (entity === "recoveries") {
        url = "/api/recoveries?limit=200";
        key = "recoveries";
      } else if (entity === "expenses") {
        url = "/api/expenses?dateFilter=all";
        key = "expenses";
      } else if (entity === "broken_eggs") {
        url = "/api/broken-eggs";
        key = "actions";
      } else if (entity === "salesmen") {
        url = "/api/salesmen";
        key = "salesmen";
      }

      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const list =
          entity === "broken_eggs"
            ? data?.data?.actions || data?.actions || []
            : data[key] || [];
        setEntityRecords(Array.isArray(list) ? list : []);
      }
    } catch (err) {
      console.error("Failed to load records for delete center:", err);
      setEntityRecords([]);
    } finally {
      setIsLoadingRecords(false);
    }
  };

  useEffect(() => {
    if (activeSection === "delete_center") {
      loadEntityRecords(deleteEntity);
    }
  }, [activeSection, deleteEntity]);

  const handleSaveDeletePasskey = async (e) => {
    e.preventDefault();
    if (deletePasskeyForm.newDeletePasskey.trim().length < 4) {
      showToast("error", "New passkey must be at least 4 characters.");
      return;
    }
    setIsSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentDeletePasskey: deletePasskeyForm.currentDeletePasskey,
          newDeletePasskey: deletePasskeyForm.newDeletePasskey,
        }),
      });
      const data = await res.json();
      if (data.success) {
        showToast("success", "Delete Passkey updated successfully!");
        setDeletePasskeyForm({ currentDeletePasskey: "", newDeletePasskey: "" });
      } else {
        showToast("error", data.error || "Failed to update delete passkey");
      }
    } catch (err) {
      showToast("error", "Network error. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const getCascadeWarningForEntity = (entity) => {
    if (entity === "customers") {
      return "Connected Records: Deleting selected customer(s) will ALSO permanently delete all their connected Orders/Bills and Recovery records.";
    }
    if (entity === "salesmen") {
      return "Connected Records: Deleting selected salesman(s) will ALSO unassign their Customers and delete their connected Orders and Recoveries.";
    }
    if (entity === "recoveries") {
      return "Connected Records: Deleting recovery record(s) will automatically restore the recovered udhaar back onto the Customer/Order balance.";
    }
    if (entity === "orders") {
      return "Connected Records: Deleting order(s) will also clean up any settlement/recovery links referencing those invoices.";
    }
    return "";
  };

  const openDeleteModalForIds = (idsToDelete) => {
    if (!idsToDelete || idsToDelete.length === 0) return;
    setPasskeyModal({
      isOpen: true,
      entityType: deleteEntity,
      ids: idsToDelete,
      title: `Delete ${idsToDelete.length} ${deleteEntity.replace("_", " ")} record(s)?`,
      description: `You are about to permanently delete ${idsToDelete.length} selected record(s) from ${deleteEntity.replace("_", " ")}.`,
      cascadeWarning: getCascadeWarningForEntity(deleteEntity),
    });
  };

  const openWipeAllDataModal = () => {
    setPasskeyModal({
      isOpen: true,
      entityType: "all_data",
      ids: ["ALL"],
      title: "Delete ALL System Data?",
      description:
        "This will permanently wipe ALL Orders, Customers, Inventory Batches, Recoveries, Expenses, Broken Egg records, and Salesmen.",
      cascadeWarning:
        "Only your Admin account, Godam Settings, Egg Categories, and Delete Passkey will be preserved. All transactional data will be erased!",
    });
  };

  const executeCenterDelete = async (passkey) => {
    const targetEntity = passkeyModal.entityType || deleteEntity;
    const res = await fetch("/api/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entityType: targetEntity,
        ids: passkeyModal.ids,
        passkey,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || "Delete failed");
    }

    showToast("success", data.message || "Selected records deleted.");
    setSelectedIds([]);
    await loadEntityRecords(deleteEntity);

    // Refresh global context data
    if (fetchOrders) fetchOrders({ dateFilter: "all" });
    if (fetchCustomers) fetchCustomers();
    if (fetchStockInwards) fetchStockInwards();
    if (fetchSalesmen) fetchSalesmen();
    if (fetchExpenses) fetchExpenses("all");
    if (fetchBrokenEggs) fetchBrokenEggs();
    if (fetchStats) fetchStats();
  };

  const filteredEntityRecords = useMemo(() => {
    const q = deleteSearch.trim().toLowerCase();
    if (!q) return entityRecords;
    return entityRecords.filter((rec) =>
      JSON.stringify(rec).toLowerCase().includes(q)
    );
  }, [entityRecords, deleteSearch]);

  const sections = [
    { id: "godam", label: "Godam Details", icon: Building2 },
    { id: "categories", label: "Egg Categories", icon: Layers },
    { id: "delete_center", label: "Delete & Passkey", icon: Trash2 },
    { id: "profile", label: "Admin Profile", icon: User },
    { id: "password", label: "Change Password", icon: Lock },
  ];

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-amber-500" />
        <p className="text-sm font-semibold text-slate-600">Loading settings...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 flex items-center justify-center shadow-md shadow-amber-200">
          <Settings className="w-5 h-5 text-slate-950" />
        </div>
        <div>
          <h2 className="text-xl font-black text-slate-900">System Settings</h2>
          <p className="text-xs text-slate-500">Manage godam info, admin profile & security</p>
        </div>
        <button
          onClick={fetchSettings}
          className="ml-auto p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-500 transition-colors"
          title="Refresh settings"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`flex items-center gap-2.5 px-4 py-3 rounded-2xl text-sm font-semibold border animate-in slide-in-from-top duration-300 ${
            toast.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-red-50 text-red-800 border-red-200"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
          )}
          {toast.message}
        </div>
      )}

      {/* Section Tabs */}
      <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-2xl">
        {sections.map((s) => {
          const Icon = s.icon;
          const isActive = activeSection === s.id;
          return (
            <button
              key={s.id}
              onClick={() => setActiveSection(s.id)}
              className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                isActive
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{s.label}</span>
            </button>
          );
        })}
      </div>

      {/* ========== SECTION 1: GODAM DETAILS ========== */}
      {activeSection === "godam" && (
        <form onSubmit={saveGodamSettings} className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-teal-50 flex items-center justify-center">
                <Building2 className="w-4 h-4 text-teal-700" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">Godam / Warehouse Details</h3>
                <p className="text-[11px] text-slate-500">Shown on receipts, invoices, and reports</p>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            {/* Godam Name */}
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                Godam / Warehouse Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. AL-BARKAT EGG WHOLESALE WAREHOUSE"
                value={godamForm.godamName}
                onChange={(e) => setGodamForm({ ...godamForm, godamName: e.target.value })}
                className="w-full text-sm font-semibold bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:bg-white"
              />
            </div>

            {/* City & Phone */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1.5 flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-slate-500" /> City
                </label>
                <input
                  type="text"
                  placeholder="e.g. Lahore, Karachi"
                  value={godamForm.godamCity}
                  onChange={(e) => setGodamForm({ ...godamForm, godamCity: e.target.value })}
                  className="w-full text-sm bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:bg-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1.5 flex items-center gap-1">
                  <Phone className="w-3 h-3 text-slate-500" /> Godam Contact Number
                </label>
                <input
                  type="tel"
                  placeholder="e.g. 0300-1234567"
                  value={godamForm.godamPhone}
                  onChange={(e) => setGodamForm({ ...godamForm, godamPhone: e.target.value })}
                  className="w-full text-sm bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:bg-white"
                />
              </div>
            </div>

            {/* Address */}
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                Godam Address (Pata)
              </label>
              <textarea
                rows={2}
                placeholder="e.g. Shop # 5, Egg Market, Main Bazar, Lahore"
                value={godamForm.godamAddress}
                onChange={(e) => setGodamForm({ ...godamForm, godamAddress: e.target.value })}
                className="w-full text-sm bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:bg-white resize-none"
              />
            </div>

            {/* Peti Size & Default Government Rate */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-1.5">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-amber-600" />
                  Eggs per Peti (1 Peti = ? Andey)
                </label>
                <input
                  type="number"
                  min="1"
                  max="1000"
                  placeholder="360"
                  value={godamForm.eggsPetiSize}
                  onChange={(e) => setGodamForm({ ...godamForm, eggsPetiSize: e.target.value })}
                  onBlur={(e) => { if (!e.target.value) setGodamForm((p) => ({ ...p, eggsPetiSize: "360" })); }}
                  className="w-32 text-sm font-extrabold bg-white border border-amber-300 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-amber-400 text-slate-900"
                />
                <p className="text-[11px] text-amber-700 flex items-center gap-1">
                  <Info className="w-3 h-3" />
                  System default is 360 eggs/peti.
                </p>
              </div>

              <div className="bg-teal-50/70 border border-teal-200 rounded-2xl p-4 space-y-1.5">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-teal-700" />
                  Default Govt Rate / Peti (Rs)
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="7600"
                  value={godamForm.defaultGovtRate}
                  onChange={(e) => setGodamForm({ ...godamForm, defaultGovtRate: e.target.value })}
                  onBlur={(e) => { if (!e.target.value) setGodamForm((p) => ({ ...p, defaultGovtRate: "7600" })); }}
                  className="w-40 text-sm font-extrabold bg-white border border-teal-300 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-600 text-slate-900"
                />
                <p className="text-[11px] text-teal-800 flex items-center gap-1">
                  <Info className="w-3 h-3" />
                  Auto-fills as Government Rate on Salesman billing page.
                </p>
              </div>
            </div>
          </div>

          <div className="px-5 sm:px-6 pb-5 sm:pb-6">
            <button
              type="submit"
              disabled={isSaving}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#044E45] hover:bg-[#033c35] text-white font-bold text-sm transition-all disabled:opacity-60 cursor-pointer"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              Save Godam Details
            </button>
          </div>
        </form>
      )}

      {/* ========== SECTION 2: EGG CATEGORIES ========== */}
      {activeSection === "categories" && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center">
                <Layers className="w-4 h-4 text-amber-800" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">Egg Categories & Default Peti Rates</h3>
                <p className="text-[11px] text-slate-500">
                  Add categories like Flore with their per-peti price for auto-selection in Inventory Management
                </p>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            {/* Add New Category Form */}
            <form onSubmit={handleAddCategory} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <p className="text-xs font-extrabold text-slate-800">Add New Category</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  placeholder="Category Name (e.g. Flore)"
                  value={newCategory.name}
                  onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })}
                  className="w-full text-sm font-semibold bg-white border border-slate-300 rounded-xl px-3.5 py-2 focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Price / Peti (e.g. 6000)"
                  value={newCategory.pricePerPeti}
                  onChange={(e) => setNewCategory({ ...newCategory, pricePerPeti: e.target.value })}
                  className="w-full text-sm font-semibold bg-white border border-slate-300 rounded-xl px-3.5 py-2 focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#044E45] hover:bg-[#033c35] text-white font-bold text-xs sm:text-sm transition-all disabled:opacity-60 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Category</span>
                </button>
              </div>
            </form>

            {/* Existing Categories List */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  Saved Categories ({eggCategories.length})
                </span>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => saveCategories(eggCategories)}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 font-bold text-xs transition-all disabled:opacity-60 cursor-pointer"
                >
                  {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Save Changes</span>
                </button>
              </div>

              {eggCategories.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center border border-dashed border-slate-200 rounded-2xl">
                  No categories added yet. Add your first category above.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                  {eggCategories.map((cat, idx) => (
                    <div key={idx} className="p-3 bg-white flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                      <input
                        type="text"
                        value={cat.name}
                        onChange={(e) => {
                          const next = [...eggCategories];
                          next[idx] = { ...next[idx], name: e.target.value };
                          setEggCategories(next);
                        }}
                        className="flex-1 min-w-[140px] text-xs sm:text-sm font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-amber-400"
                      />
                      <div className="flex items-center gap-1.5 w-36">
                        <span className="text-xs font-bold text-slate-400">Rs.</span>
                        <input
                          type="number"
                          min="0"
                          value={cat.pricePerPeti}
                          onChange={(e) => {
                            const next = [...eggCategories];
                            next[idx] = { ...next[idx], pricePerPeti: e.target.value };
                            setEggCategories(next);
                          }}
                          className="w-full text-xs sm:text-sm font-black text-slate-900 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-amber-400"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(idx)}
                        className="p-2 rounded-xl text-red-500 hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
                        title="Delete category"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Card 3: Danger Zone - Delete ALL Data */}
          <div className="bg-red-50/70 rounded-3xl border-2 border-red-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h4 className="font-black text-sm text-red-900 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-red-600" />
                <span>Delete All Data (Complete Wipe)</span>
              </h4>
              <p className="text-xs text-red-700 font-medium">
                Permanently erase all Orders, Customers, Inventory, Recoveries, Expenses, Broken Eggs &amp; Salesmen. Admin settings remain safe.
              </p>
            </div>
            <button
              type="button"
              onClick={openWipeAllDataModal}
              className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm shrink-0 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete All Data</span>
            </button>
          </div>
        </div>
      )}

      {/* ========== SECTION 3: DELETE CENTER & PASSKEY ========== */}
      {activeSection === "delete_center" && (
        <div className="space-y-5">
          {/* Card 1: Delete Passkey Configuration */}
          <form
            onSubmit={handleSaveDeletePasskey}
            className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden"
          >
            <div className="p-5 border-b border-slate-100 flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-red-50 flex items-center justify-center">
                <KeyRound className="w-4 h-4 text-red-600" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">Delete Passkey Security</h3>
                <p className="text-[11px] text-slate-500">
                  Required before deleting any single or bulk records (Default: 1234)
                </p>
              </div>
            </div>

            <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Current Passkey *
                </label>
                <input
                  type="password"
                  required
                  placeholder="Default: 1234"
                  value={deletePasskeyForm.currentDeletePasskey}
                  onChange={(e) =>
                    setDeletePasskeyForm({
                      ...deletePasskeyForm,
                      currentDeletePasskey: e.target.value,
                    })
                  }
                  className="w-full text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  New Passkey *
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  placeholder="Min 4 characters"
                  value={deletePasskeyForm.newDeletePasskey}
                  onChange={(e) =>
                    setDeletePasskeyForm({
                      ...deletePasskeyForm,
                      newDeletePasskey: e.target.value,
                    })
                  }
                  className="w-full text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={isSaving}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Update Passkey</span>
              </button>
            </div>
          </form>

          {/* Card 2: Bulk & Single Record Delete Center */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-red-100 flex items-center justify-center">
                  <ShieldAlert className="w-4 h-4 text-red-700" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">Data Delete Center</h3>
                  <p className="text-[11px] text-slate-500">
                    Select records to delete — connected records are also cleaned up automatically
                  </p>
                </div>
              </div>

              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => openDeleteModalForIds(selectedIds)}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Selected ({selectedIds.length})</span>
                </button>
              )}
            </div>

            <div className="p-5 space-y-4">
              {/* Entity Type Selector */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "orders", label: "Orders / Bills" },
                  { id: "customers", label: "Customers" },
                  { id: "stock", label: "Inventory Batches" },
                  { id: "recoveries", label: "Recoveries" },
                  { id: "expenses", label: "Expenses" },
                  { id: "broken_eggs", label: "Broken Eggs" },
                  { id: "salesmen", label: "Salesmen" },
                ].map((ent) => (
                  <button
                    key={ent.id}
                    type="button"
                    onClick={() => setDeleteEntity(ent.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      deleteEntity === ent.id
                        ? "bg-slate-900 text-amber-300 border-slate-900"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {ent.label}
                  </button>
                ))}
              </div>

              {/* Cascade Info Banner */}
              {getCascadeWarningForEntity(deleteEntity) && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold">
                  {getCascadeWarningForEntity(deleteEntity)}
                </div>
              )}

              {/* Search & Select All */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search records..."
                    value={deleteSearch}
                    onChange={(e) => setDeleteSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
                  />
                </div>

                {filteredEntityRecords.length > 0 && (
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer px-3 py-2 rounded-xl bg-slate-50 border border-slate-200">
                    <input
                      type="checkbox"
                      checked={
                        filteredEntityRecords.length > 0 &&
                        filteredEntityRecords.every((r) =>
                          selectedIds.includes(r._id || r.id)
                        )
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedIds(filteredEntityRecords.map((r) => r._id || r.id));
                        } else {
                          setSelectedIds([]);
                        }
                      }}
                      className="rounded border-slate-300 text-red-600 focus:ring-red-500"
                    />
                    <span>Select All ({filteredEntityRecords.length})</span>
                  </label>
                )}
              </div>

              {/* Records List */}
              {isLoadingRecords ? (
                <div className="py-10 text-center text-slate-400 flex flex-col items-center gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-red-500" />
                  <span className="text-xs font-semibold">Loading records...</span>
                </div>
              ) : filteredEntityRecords.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                  No records found in {deleteEntity.replace("_", " ")}.
                </p>
              ) : (
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-2xl">
                  {filteredEntityRecords.map((rec) => {
                    const recId = rec._id || rec.id;
                    const isChecked = selectedIds.includes(recId);
                    const primaryTitle =
                      rec.shopName ||
                      rec.supplier ||
                      rec.name ||
                      rec.title ||
                      rec.category ||
                      rec.actionType ||
                      rec.id;
                    const subTitle = [
                      rec.invoiceNo ? `#${rec.invoiceNo}` : rec.batchId || rec.recoveryNo || "",
                      rec.phone || "",
                      rec.date || "",
                      rec.totalAmount !== undefined
                        ? `Rs. ${Number(rec.totalAmount).toLocaleString()}`
                        : rec.totalCost !== undefined
                        ? `Rs. ${Number(rec.totalCost).toLocaleString()}`
                        : rec.amount !== undefined
                        ? `Rs. ${Number(rec.amount).toLocaleString()}`
                        : rec.pendingUdhaar !== undefined
                        ? `Udhaar: Rs. ${Number(rec.pendingUdhaar).toLocaleString()}`
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" • ");

                    return (
                      <div
                        key={recId}
                        className={`p-3 flex items-center justify-between gap-3 text-xs transition-colors ${
                          isChecked ? "bg-red-50/60" : "bg-white hover:bg-slate-50"
                        }`}
                      >
                        <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedIds((prev) => [...prev, recId]);
                              } else {
                                setSelectedIds((prev) => prev.filter((id) => id !== recId));
                              }
                            }}
                            className="rounded border-slate-300 text-red-600 focus:ring-red-500 shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="font-extrabold text-slate-900 block truncate">
                              {primaryTitle}
                            </span>
                            <span className="text-[11px] text-slate-500 block truncate">
                              {subTitle}
                            </span>
                          </div>
                        </label>

                        <button
                          type="button"
                          onClick={() => openDeleteModalForIds([recId])}
                          className="p-2 rounded-xl text-red-500 hover:bg-red-100 hover:text-red-700 transition-colors cursor-pointer shrink-0"
                          title="Delete this single record"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Card 3: Danger Zone - Delete ALL Data */}
          <div className="bg-red-50/70 rounded-3xl border-2 border-red-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h4 className="font-black text-sm text-red-900 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-red-600" />
                <span>Delete All Data (Complete Wipe)</span>
              </h4>
              <p className="text-xs text-red-700 font-medium">
                Permanently erase all Orders, Customers, Inventory, Recoveries, Expenses, Broken Eggs &amp; Salesmen. Admin settings remain safe.
              </p>
            </div>
            <button
              type="button"
              onClick={openWipeAllDataModal}
              className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm shrink-0 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete All Data</span>
            </button>
          </div>
        </div>
      )}

      {/* Passkey Confirmation Modal for Delete Center */}
      <PasskeyConfirmModal
        isOpen={passkeyModal.isOpen}
        onClose={() => setPasskeyModal((p) => ({ ...p, isOpen: false }))}
        onConfirm={executeCenterDelete}
        title={passkeyModal.title}
        description={passkeyModal.description}
        cascadeWarning={passkeyModal.cascadeWarning}
      />

      {/* ========== SECTION 4: ADMIN PROFILE ========== */}
      {activeSection === "profile" && (
        <form onSubmit={saveProfile} className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-slate-900 flex items-center justify-center">
                <User className="w-4 h-4 text-amber-400" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">Admin Profile</h3>
                <p className="text-[11px] text-slate-500">Update your display name and contact info</p>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            {/* Username - Read Only */}
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                Username (Login ID) — Cannot be changed
              </label>
              <div className="w-full text-sm font-mono font-bold text-slate-500 bg-slate-100 border border-slate-200 rounded-xl px-4 py-2.5 cursor-not-allowed">
                {currentUser?.username || "admin"}
              </div>
            </div>

            {/* Display Name */}
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                Admin Display Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Muhammad Ali"
                value={profileForm.name}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                className="w-full text-sm font-semibold bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-slate-700 focus:bg-white"
              />
            </div>

            {/* Phone */}
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                Phone / WhatsApp Number
              </label>
              <input
                type="tel"
                placeholder="e.g. 0300-1234567"
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                className="w-full text-sm bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-slate-700 focus:bg-white"
              />
            </div>
          </div>

          <div className="px-5 sm:px-6 pb-5 sm:pb-6">
            <button
              type="submit"
              disabled={isSaving}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-sm transition-all disabled:opacity-60 cursor-pointer"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              Save Profile
            </button>
          </div>
        </form>
      )}

      {/* ========== SECTION 3: CHANGE PASSWORD ========== */}
      {activeSection === "password" && (
        <form onSubmit={changePassword} className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-red-50 flex items-center justify-center">
                <Lock className="w-4 h-4 text-red-600" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">Change Admin Password</h3>
                <p className="text-[11px] text-slate-500">Must enter current password to confirm changes</p>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            {/* Current Password */}
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                Current Password *
              </label>
              <div className="relative">
                <input
                  type={showPw.current ? "text" : "password"}
                  required
                  placeholder="Your current password"
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                  className="w-full text-sm font-semibold bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 pr-11 focus:outline-none focus:ring-2 focus:ring-red-400 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((p) => ({ ...p, current: !p.current }))}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showPw.current ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* New Password */}
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                New Password *
              </label>
              <div className="relative">
                <input
                  type={showPw.new ? "text" : "password"}
                  required
                  minLength={4}
                  placeholder="Min. 4 characters"
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                  className="w-full text-sm font-semibold bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 pr-11 focus:outline-none focus:ring-2 focus:ring-red-400 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((p) => ({ ...p, new: !p.new }))}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showPw.new ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Confirm New Password */}
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                Confirm New Password *
              </label>
              <div className="relative">
                <input
                  type={showPw.confirm ? "text" : "password"}
                  required
                  placeholder="Repeat new password"
                  value={pwForm.confirmPassword}
                  onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                  className={`w-full text-sm font-semibold bg-slate-50 border rounded-xl px-4 py-2.5 pr-11 focus:outline-none focus:ring-2 focus:bg-white ${
                    pwForm.confirmPassword && pwForm.newPassword !== pwForm.confirmPassword
                      ? "border-red-400 focus:ring-red-400"
                      : "border-slate-300 focus:ring-red-400"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((p) => ({ ...p, confirm: !p.confirm }))}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showPw.confirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {pwForm.confirmPassword && pwForm.newPassword !== pwForm.confirmPassword && (
                <p className="text-[11px] text-red-600 font-semibold mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> Passwords do not match
                </p>
              )}
            </div>

            {/* Strength indicator */}
            {pwForm.newPassword && (
              <div className="space-y-1">
                <div className="flex gap-1">
                  {[1, 2, 3, 4].map((level) => (
                    <div
                      key={level}
                      className={`h-1 flex-1 rounded-full transition-colors ${
                        pwForm.newPassword.length >= level * 2
                          ? level <= 1
                            ? "bg-red-400"
                            : level <= 2
                            ? "bg-amber-400"
                            : level <= 3
                            ? "bg-teal-400"
                            : "bg-emerald-500"
                          : "bg-slate-200"
                      }`}
                    />
                  ))}
                </div>
                <p className="text-[10px] text-slate-500 font-medium">
                  {pwForm.newPassword.length < 4
                    ? "Too short"
                    : pwForm.newPassword.length < 6
                    ? "Weak — use longer password"
                    : pwForm.newPassword.length < 8
                    ? "Medium strength"
                    : "Strong password ✓"}
                </p>
              </div>
            )}
          </div>

          <div className="px-5 sm:px-6 pb-5 sm:pb-6">
            <button
              type="submit"
              disabled={isSaving || (pwForm.confirmPassword && pwForm.newPassword !== pwForm.confirmPassword)}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm transition-all disabled:opacity-60 cursor-pointer"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              Change Password
            </button>
          </div>
        </form>
      )}

      {/* App Info Footer */}
      <div className="flex items-center gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-500">
        <span className="text-2xl">🥚</span>
        <div>
          <p className="font-bold text-slate-700">AndaGodam POS</p>
          <p>Wholesale Egg Management System — Built for field-ready operations</p>
        </div>
        <span className="ml-auto text-[10px] font-mono bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full">v2.0</span>
      </div>

      <ConfirmModal
        isOpen={!!pendingConfirm}
        onClose={() => !isSaving && setPendingConfirm(null)}
        onConfirm={() => pendingConfirm?.onConfirm?.()}
        isSubmitting={isSaving}
        variant={pendingConfirm?.variant || "primary"}
        title={pendingConfirm?.title || "Confirm Action"}
        message={pendingConfirm?.message || "Are you sure?"}
        confirmLabel={pendingConfirm?.confirmLabel || "Yes, Confirm"}
      />
    </div>
  );
}
