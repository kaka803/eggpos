"use client";

import React from "react";
import { AlertCircle, CheckCircle2, HelpCircle, Loader2, X } from "lucide-react";

/**
 * Reusable Yes / No double-check confirmation popup for Add, Edit, and Delete actions.
 */
export default function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title = "Confirm Action",
  message = "Are you sure you want to proceed?",
  details = null,
  confirmLabel = "Yes, Confirm",
  cancelLabel = "No, Cancel",
  variant = "primary", // 'primary' | 'amber' | 'danger'
  isSubmitting = false,
}) {
  if (!isOpen) return null;

  const headerBg =
    variant === "danger"
      ? "bg-red-600"
      : variant === "amber"
        ? "bg-amber-500 text-slate-950"
        : "bg-[#044E45]";

  const confirmBtnCls =
    variant === "danger"
      ? "bg-red-600 hover:bg-red-700 text-white"
      : variant === "amber"
        ? "bg-amber-400 hover:bg-amber-500 text-slate-950"
        : "bg-[#044E45] hover:bg-[#033c35] text-white";

  return (
    <div
      onClick={() => !isSubmitting && onClose()}
      className="fixed inset-0 z-[80] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-sm rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto"
      >
        <div className={`${headerBg} ${variant === "amber" ? "text-slate-950" : "text-white"} p-4 flex items-center justify-between`}>
          <div className="flex items-center gap-2">
            {variant === "danger" ? (
              <AlertCircle className="w-5 h-5 shrink-0" />
            ) : (
              <HelpCircle className="w-5 h-5 shrink-0" />
            )}
            <h3 className="font-extrabold text-sm">{title}</h3>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-black/10 hover:bg-black/20 flex items-center justify-center cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <p className="text-slate-800 font-bold leading-relaxed">{message}</p>

          {details && (
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-slate-700 space-y-1">
              {details}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="py-2.5 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-black cursor-pointer disabled:opacity-50"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onConfirm}
              className={`py-2.5 px-3 rounded-xl font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 ${confirmBtnCls}`}
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>{confirmLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
