"use client";

import React, { useState, useEffect } from "react";
import { Lock, AlertTriangle, Trash2, Loader2, X, Eye, EyeOff } from "lucide-react";

export default function PasskeyConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title = "Confirm Delete",
  description = "This action cannot be undone.",
  cascadeWarning = "",
  confirmLabel = "Delete Permanently",
}) {
  const [passkey, setPasskey] = useState("");
  const [showPasskey, setShowPasskey] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (isOpen) {
      setPasskey("");
      setShowPasskey(false);
      setErrorMsg("");
      setIsSubmitting(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!passkey.trim()) {
      setErrorMsg("Please enter the Delete Passkey.");
      return;
    }
    setIsSubmitting(true);
    setErrorMsg("");
    try {
      await onConfirm(passkey.trim());
      onClose();
    } catch (err) {
      setErrorMsg(err?.message || "Invalid Delete Passkey or failed to delete.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto"
      >
        {/* Header */}
        <div className="bg-red-600 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-extrabold text-base">{title}</h3>
              <p className="text-xs text-red-100">Passkey required to delete records</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <p className="text-slate-700 font-semibold leading-relaxed">{description}</p>

          {cascadeWarning && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{cascadeWarning}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold">
              {errorMsg}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="font-extrabold text-slate-800 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-red-600" />
              <span>Enter Delete Passkey *</span>
            </label>
            <div className="relative">
              <input
                type={showPasskey ? "text" : "password"}
                autoFocus
                required
                placeholder="Enter passkey (default: 1234)"
                value={passkey}
                onChange={(e) => setPasskey(e.target.value)}
                className="w-full bg-slate-50 border-2 border-slate-300 rounded-xl px-3.5 py-2.5 pr-10 text-sm font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500 focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setShowPasskey((p) => !p)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPasskey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[10px] text-slate-400">
              Admin can change the Delete Passkey anytime in Settings &rarr; Delete &amp; Passkey.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold flex items-center gap-1.5 shadow-md transition-all disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
              <span>{confirmLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
