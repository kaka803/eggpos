"use client";

import React, { useState, useEffect } from "react";
import { useApp } from "@/context/AppContext";
import ConfirmModal from "@/components/common/ConfirmModal";
import { getLocalDateString, getLocalTimeString } from "@/lib/dateUtils";
import { X, PlusCircle, Edit3, AlertTriangle, CheckCircle2, Upload, Loader2, Image as ImageIcon } from "lucide-react";

export default function StockModal({ isOpen, onClose, editRecord }) {
  const { addStockInward, updateStockInward, stockInwards, EGGS_PER_PETI, settings, fetchSettings, uploadShopImage } = useApp();

  useEffect(() => {
    if (isOpen && fetchSettings) {
      fetchSettings();
    }
  }, [isOpen, fetchSettings]);

  const isEditing = !!editRecord;
  const categories =
    Array.isArray(settings?.eggCategories) && settings.eggCategories.length > 0
      ? settings.eggCategories
      : [
          { name: "Flore", pricePerPeti: 6000 },
          { name: "Grade-A White (Large)", pricePerPeti: 7100 },
          { name: "Grade-A White (Medium)", pricePerPeti: 6800 },
          { name: "Golden Desi Eggs", pricePerPeti: 8500 },
        ];

  const [paymentMode, setPaymentMode] = useState("full"); // 'full' | 'custom' | 'unpaid'
  const [paymentMethod, setPaymentMethod] = useState("Cash"); // 'Cash' | 'Bank Transfer' | 'EasyPaisa' | 'JazzCash'
  const [paymentAccountNumber, setPaymentAccountNumber] = useState("");
  const [paymentReceiptUrl, setPaymentReceiptUrl] = useState(null);
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [batchItems, setBatchItems] = useState([]);
  const [form, setForm] = useState({
    supplier: "",
    phone: "",
    petis: "",
    trays: "",
    ratePerPeti: categories[0]?.pricePerPeti || 6000,
    brokenEggs: 0,
    vehicleNo: "",
    category: categories[0]?.name || "Flore",
    paidAmount: "",
  });

  // When editRecord changes, prefill the form
  useEffect(() => {
    if (editRecord) {
      const total = Number(editRecord.totalCost) || 0;
      const paid = editRecord.paidAmount !== undefined ? Number(editRecord.paidAmount) : total;
      setPaymentMode(paid >= total ? "full" : paid === 0 ? "unpaid" : "custom");
      setPaymentMethod(editRecord.paymentMethod || "Cash");
      setPaymentAccountNumber(editRecord.paymentAccountNumber || "");
      setPaymentReceiptUrl(editRecord.paymentReceiptUrl || null);

      const existingItems = Array.isArray(editRecord.items) ? editRecord.items : [];
      if (existingItems.length > 1) {
        setBatchItems(existingItems);
        setForm({
          supplier: editRecord.supplier || "",
          phone: editRecord.phone || "",
          petis: "",
          trays: "",
          ratePerPeti: categories[0]?.pricePerPeti || 6000,
          brokenEggs: 0,
          vehicleNo: editRecord.vehicleNo || "",
          category: categories[0]?.name || "Flore",
          paidAmount: String(paid),
        });
      } else {
        setBatchItems([]);
        const single = existingItems[0];
        setForm({
          supplier: editRecord.supplier || "",
          phone: editRecord.phone || "",
          petis: single ? single.petis ?? "" : editRecord.petis ?? "",
          trays: single ? single.trays ?? "" : editRecord.trays ?? "",
          ratePerPeti: single?.ratePerPeti || editRecord.ratePerPeti || 6000,
          brokenEggs: single?.brokenEggs ?? editRecord.brokenEggs ?? 0,
          vehicleNo: editRecord.vehicleNo || "",
          category: single?.category || editRecord.category || editRecord.grade || categories[0]?.name || "Flore",
          paidAmount: String(paid),
        });
      }
    } else {
      setBatchItems([]);
      setPaymentMode("full");
      setPaymentMethod("Cash");
      setPaymentAccountNumber("");
      setPaymentReceiptUrl(null);
      setForm({
        supplier: "",
        phone: "",
        petis: "",
        trays: "",
        ratePerPeti: categories[0]?.pricePerPeti || 6000,
        brokenEggs: 0,
        vehicleNo: "",
        category: categories[0]?.name || "Flore",
        paidAmount: "",
      });
    }
  }, [editRecord, isOpen]);

  // Sync default category/rate when settings.eggCategories loads for a new batch
  useEffect(() => {
    if (isOpen && !editRecord && categories.length > 0) {
      setForm((prev) => {
        const exists = categories.some((c) => c.name === prev.category);
        if (exists) return prev;
        return {
          ...prev,
          category: categories[0].name,
          ratePerPeti: categories[0].pricePerPeti ?? prev.ratePerPeti,
        };
      });
    }
  }, [isOpen, editRecord, settings?.eggCategories]);

  if (!isOpen) return null;

  // Calculation math for current item editor
  const EGGS_PER_TRAY = 30;
  const petisCount = Number(form.petis) || 0;
  const traysCount = Number(form.trays) || 0;
  const petiRate = Number(form.ratePerPeti) || 0;
  const singleEggRate = petiRate / EGGS_PER_PETI;
  const grossEggs = petisCount * EGGS_PER_PETI + traysCount * EGGS_PER_TRAY;
  const brokenCount = Math.min(grossEggs, Number(form.brokenEggs) || 0);
  const netEggs = Math.max(0, grossEggs - brokenCount);
  const traysCost = Math.round(traysCount * (petiRate / 12));
  const grossCost = petisCount * petiRate + traysCost;
  const brokenDeduction = Math.round(brokenCount * singleEggRate);
  const itemFinalCost = Math.max(0, grossCost - brokenDeduction);

  const currentEditorItem = {
    category: form.category,
    petis: petisCount,
    trays: traysCount,
    grossEggs,
    brokenEggs: brokenCount,
    netEggs,
    ratePerPeti: petiRate,
    brokenDeduction,
    totalCost: itemFinalCost,
  };

  const effectiveItems =
    batchItems.length === 0
      ? [currentEditorItem]
      : petisCount > 0 || traysCount > 0
      ? [...batchItems, currentEditorItem]
      : batchItems;

  const totalPetisCount = effectiveItems.reduce((s, i) => s + (Number(i.petis) || 0), 0);
  const totalTraysCount = effectiveItems.reduce((s, i) => s + (Number(i.trays) || 0), 0);
  const totalGrossEggs = effectiveItems.reduce((s, i) => s + (Number(i.grossEggs) || 0), 0);
  const totalBrokenCount = effectiveItems.reduce((s, i) => s + (Number(i.brokenEggs) || 0), 0);
  const totalNetEggs = effectiveItems.reduce((s, i) => s + (Number(i.netEggs) || 0), 0);
  const totalBrokenDeduction = effectiveItems.reduce((s, i) => s + (Number(i.brokenDeduction) || 0), 0);
  const finalCost = effectiveItems.reduce((s, i) => s + (Number(i.totalCost) || 0), 0);

  const effectivePaid =
    paymentMode === "full"
      ? finalCost
      : paymentMode === "unpaid"
      ? 0
      : Math.min(finalCost, Math.max(0, Number(form.paidAmount) || 0));
  const remainingBalance = Math.max(0, finalCost - effectivePaid);
  const paymentStatus = remainingBalance <= 0 ? "Paid" : effectivePaid === 0 ? "Unpaid" : "Partial";

  const handleCategoryChange = (selectedName) => {
    const matched = categories.find((c) => c.name === selectedName);
    setForm((prev) => ({
      ...prev,
      category: selectedName,
      ratePerPeti: matched ? matched.pricePerPeti : prev.ratePerPeti,
    }));
  };

  const handleAddItemToBatch = () => {
    if (petisCount <= 0 && traysCount <= 0) {
      alert("Please enter at least 1 Peti or 1 Tray before adding.");
      return;
    }
    setBatchItems((prev) => [...prev, currentEditorItem]);
    setForm((prev) => ({
      ...prev,
      petis: "",
      trays: "",
      brokenEggs: 0,
    }));
  };

  const handleRemoveBatchItem = (idx) => {
    setBatchItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.supplier || (totalPetisCount <= 0 && totalTraysCount <= 0)) {
      alert("Please enter supplier name and at least 1 Peti or 1 Tray.");
      return;
    }
    setShowConfirm(true);
  };

  const handleConfirmSubmit = () => {
    const uniqueCats = Array.from(new Set(effectiveItems.map((i) => i.category).filter(Boolean)));
    const combinedCategory = uniqueCats.join(", ") || form.category;

    if (isEditing) {
      const updated = {
        ...editRecord,
        supplier: form.supplier,
        phone: form.phone || "0300-1122334",
        petis: totalPetisCount,
        trays: totalTraysCount,
        grossEggs: totalGrossEggs,
        brokenEggs: totalBrokenCount,
        netEggs: totalNetEggs,
        eggsCount: totalNetEggs,
        ratePerPeti: effectiveItems[0]?.ratePerPeti || petiRate,
        brokenDeduction: totalBrokenDeduction,
        totalCost: finalCost,
        paidAmount: effectivePaid,
        remainingBalance,
        paymentStatus,
        paymentMethod,
        paymentAccountNumber: paymentMethod !== "Cash" ? paymentAccountNumber.trim() : "",
        paymentReceiptUrl: paymentMethod !== "Cash" ? paymentReceiptUrl : null,
        vehicleNo: form.vehicleNo || "TK-Commercial",
        category: combinedCategory,
        grade: combinedCategory,
        items: effectiveItems,
      };
      updateStockInward(updated);
    } else {
      const newId = `STK-${String(stockInwards.length + 1).padStart(4, "0")}`;
      const record = {
        id: newId,
        supplier: form.supplier,
        phone: form.phone || "0300-1122334",
        petis: totalPetisCount,
        trays: totalTraysCount,
        grossEggs: totalGrossEggs,
        brokenEggs: totalBrokenCount,
        netEggs: totalNetEggs,
        eggsCount: totalNetEggs,
        ratePerPeti: effectiveItems[0]?.ratePerPeti || petiRate,
        brokenDeduction: totalBrokenDeduction,
        totalCost: finalCost,
        paidAmount: effectivePaid,
        remainingBalance,
        paymentStatus,
        paymentMethod,
        paymentAccountNumber: paymentMethod !== "Cash" ? paymentAccountNumber.trim() : "",
        paymentReceiptUrl: paymentMethod !== "Cash" ? paymentReceiptUrl : null,
        vehicleNo: form.vehicleNo || "TK-Commercial",
        category: combinedCategory,
        grade: combinedCategory,
        items: effectiveItems,
        date: getLocalDateString(),
        time: getLocalTimeString(),
        status: "Received in Warehouse",
      };
      addStockInward(record);
    }

    setShowConfirm(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden border border-slate-200 my-auto max-h-[92vh] flex flex-col">
        {/* Modal Header */}
        <div className="bg-[#044E45] text-white p-5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            {isEditing ? (
              <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center font-bold">
                <Edit3 className="w-5 h-5" />
              </div>
            ) : (
              <div className="w-9 h-9 rounded-xl bg-teal-800 text-white flex items-center justify-center font-bold">
                <PlusCircle className="w-5 h-5" />
              </div>
            )}
            <div>
              <h3 className="font-extrabold text-base">
                {isEditing ? `Edit Inventory (${editRecord.id})` : "Add Inventory (Stock Purchase)"}
              </h3>
              <p className="text-xs text-teal-200">
                Select egg category, enter quantity & supplier payment details
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs overflow-y-auto">
          <div>
            <label className="font-bold text-slate-700 block mb-1">
              Poultry Farm / Supplier Name *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Al-Madina Poultry Farms"
              value={form.supplier}
              onChange={(e) => setForm({ ...form, supplier: e.target.value })}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-xs font-medium focus:ring-2 focus:ring-amber-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-700 block mb-1">Supplier Phone</label>
              <input
                type="tel"
                placeholder="0300-1234567"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-xs focus:ring-2 focus:ring-amber-400"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Vehicle / Truck #</label>
              <input
                type="text"
                placeholder="TKX-4821"
                value={form.vehicleNo}
                onChange={(e) => setForm({ ...form, vehicleNo: e.target.value })}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-xs focus:ring-2 focus:ring-amber-400"
              />
            </div>
          </div>

          {/* Egg Category Selector (Auto-selects Rate / Peti) */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-700">Egg Category *</label>
              <span className="text-[10px] text-teal-700 font-semibold">
                Rate auto-fills from Settings
              </span>
            </div>
            <select
              value={form.category}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-amber-400"
            >
              {categories.map((cat) => (
                <option key={cat.name} value={cat.name}>
                  {cat.name} — Rs. {Number(cat.pricePerPeti).toLocaleString()} / Peti
                </option>
              ))}
              {!categories.some((c) => c.name === form.category) && form.category && (
                <option value={form.category}>{form.category}</option>
              )}
            </select>
          </div>

          {/* Petis, Trays, Rate & Broken Eggs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Petis (Boxes)
              </label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={form.petis}
                onChange={(e) => setForm({ ...form, petis: e.target.value })}
                className="w-full bg-white border border-amber-300 rounded-xl px-3 py-2.5 font-bold text-slate-900 focus:ring-2 focus:ring-amber-400 text-sm"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">
                {petisCount * EGGS_PER_PETI} Eggs
              </span>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Trays (30 Eggs)
              </label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={form.trays}
                onChange={(e) => setForm({ ...form, trays: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 font-bold text-slate-900 focus:ring-2 focus:ring-amber-400 text-sm"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">
                {traysCount * EGGS_PER_TRAY} Eggs
              </span>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Rate / Peti (Rs) *
              </label>
              <input
                type="number"
                required
                value={form.ratePerPeti}
                onChange={(e) => setForm({ ...form, ratePerPeti: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 font-bold text-slate-900 focus:ring-2 focus:ring-amber-400 text-sm"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">
                Rs. {singleEggRate.toFixed(2)}/egg
              </span>
            </div>

            {/* BROKEN EGGS INPUT (TOOTE ANDAY / DAMAGE) */}
            <div className="bg-red-50/70 p-1.5 rounded-xl border border-red-200">
              <label className="font-bold text-red-800 block text-[11px] mb-1 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 text-red-600 shrink-0" />
                <span>Broken</span>
              </label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={form.brokenEggs}
                onChange={(e) => setForm({ ...form, brokenEggs: Number(e.target.value) })}
                className="w-full bg-white border border-red-300 rounded-lg px-2.5 py-1.5 font-black text-red-600 focus:ring-2 focus:ring-red-400 text-sm"
              />
              <span className="text-[10px] text-red-700 mt-0.5 block font-semibold">
                -Rs. {brokenDeduction.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Add Item to Batch Button (for multi-category inventory) */}
          <button
            type="button"
            onClick={handleAddItemToBatch}
            className="w-full py-2.5 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 text-slate-900 border-2 border-dashed border-amber-400 font-black text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <PlusCircle className="w-4 h-4 text-amber-700" />
            <span>+ Add Item to Batch (Aur Category Shamil Karein)</span>
          </button>

          {/* Added Batch Items List */}
          {batchItems.length > 0 && (
            <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-black text-slate-900">
                  Batch Items ({batchItems.length})
                </span>
                <span className="font-bold text-teal-800">
                  {batchItems.reduce((s, i) => s + (Number(i.netEggs) || 0), 0).toLocaleString()} Net Eggs
                </span>
              </div>
              <div className="divide-y divide-slate-200/70">
                {batchItems.map((it, idx) => (
                  <div key={idx} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-extrabold text-slate-900 block truncate">
                        {it.category}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {it.petis > 0 ? `${it.petis}P` : ""}
                        {it.trays > 0 ? `${it.petis > 0 ? " + " : ""}${it.trays}T` : ""}
                        {" "}• @ Rs. {Number(it.ratePerPeti).toLocaleString()}
                        {it.brokenEggs > 0 ? ` • Broken: ${it.brokenEggs}` : ""}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <strong className="text-slate-900 font-black">
                        Rs. {Number(it.totalCost).toLocaleString()}
                      </strong>
                      <button
                        type="button"
                        onClick={() => handleRemoveBatchItem(idx)}
                        className="p-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                        title="Remove item"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Real-time Calculation Summary Card */}
          {(totalPetisCount > 0 || totalTraysCount > 0) && (
            <div className="p-3.5 bg-teal-50/80 rounded-2xl border border-teal-200 text-teal-950 space-y-1.5 text-xs">
              <div className="flex justify-between font-medium">
                <span>Gross Eggs Received ({effectiveItems.length} {effectiveItems.length > 1 ? "Items" : "Item"}):</span>
                <span className="font-bold">
                  {totalGrossEggs.toLocaleString()} Eggs ({totalPetisCount}P{totalTraysCount > 0 ? ` + ${totalTraysCount}T` : ""})
                </span>
              </div>
              {totalBrokenCount > 0 && (
                <div className="flex justify-between text-red-700 font-bold">
                  <span>Damaged / Broken Eggs (Toot Phoot):</span>
                  <span>- {totalBrokenCount} Eggs (- Rs. {totalBrokenDeduction.toLocaleString()})</span>
                </div>
              )}
              <div className="flex justify-between text-teal-900 pt-1 border-t border-teal-200 font-black text-xs">
                <span>Net Usable Godam Stock Added:</span>
                <span>{totalNetEggs.toLocaleString()} Usable Eggs</span>
              </div>
              <div className="flex justify-between items-baseline pt-1 border-t border-teal-300">
                <span className="font-bold text-slate-800">Final Net Purchase Bill:</span>
                <strong className="text-slate-950 font-black text-base">
                  Rs. {finalCost.toLocaleString()}
                </strong>
              </div>
            </div>
          )}

          {/* Supplier Payment Section (Paid vs Baqaya / Udhaar) */}
          <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-slate-800 text-xs">
                Supplier Payment (Paise Diye)
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMode("full");
                    setForm((p) => ({ ...p, paidAmount: String(finalCost) }));
                  }}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition-colors ${
                    paymentMode === "full"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100"
                  }`}
                >
                  Full Paid
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMode("custom");
                    setForm((p) => ({
                      ...p,
                      paidAmount: String(Math.round(finalCost / 2)),
                    }));
                  }}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition-colors ${
                    paymentMode === "custom"
                      ? "bg-amber-400 text-slate-950 border-amber-400"
                      : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100"
                  }`}
                >
                  Partial
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMode("unpaid");
                    setForm((p) => ({ ...p, paidAmount: "0" }));
                  }}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition-colors ${
                    paymentMode === "unpaid"
                      ? "bg-red-600 text-white border-red-600"
                      : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100"
                  }`}
                >
                  Udhaar (0)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 items-end">
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Paid Amount (Rs)
                </label>
                <input
                  type="number"
                  min="0"
                  max={finalCost}
                  placeholder="0"
                  value={paymentMode === "full" ? finalCost : paymentMode === "unpaid" ? 0 : form.paidAmount}
                  onChange={(e) => {
                    setPaymentMode("custom");
                    setForm({ ...form, paidAmount: e.target.value });
                  }}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>

              <div className="p-2 rounded-xl bg-white border border-slate-200 flex flex-col justify-center">
                <span className="text-[10px] font-semibold text-slate-500">
                  Remaining Baqaya (Udhaar):
                </span>
                <span
                  className={`text-sm font-black ${
                    remainingBalance > 0 ? "text-red-600" : "text-emerald-700"
                  }`}
                >
                  Rs. {remainingBalance.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Payment Method (Cash / Bank Transfer / EasyPaisa / JazzCash) */}
            {paymentMode !== "unpaid" && (
              <div className="pt-2 border-t border-slate-200 space-y-2.5">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1.5">
                    Payment Method (Kis Zariye Se Payment Ki / Li)
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {["Cash", "Bank Transfer", "EasyPaisa", "JazzCash"].map((method) => (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setPaymentMethod(method)}
                        className={`px-2 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                          paymentMethod === method
                            ? "bg-[#044E45] text-white border-[#044E45]"
                            : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                        }`}
                      >
                        {method}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Online Payment Details (Account Number + Receipt Upload) */}
                {paymentMethod !== "Cash" && (
                  <div className="p-3 rounded-xl bg-white border border-teal-200 space-y-2.5">
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        {paymentMethod} Account / Mobile Number (Jis Pe Receive Hui)
                      </label>
                      <input
                        type="text"
                        placeholder={
                          paymentMethod === "Bank Transfer"
                            ? "e.g. HBL 1234-56789012 / Account Title"
                            : `e.g. 0300-1234567 (${paymentMethod})`
                        }
                        value={paymentAccountNumber}
                        onChange={(e) => setPaymentAccountNumber(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Payment Receipt Screenshot / Photo (Optional)
                      </label>
                      {paymentReceiptUrl ? (
                        <div className="flex items-center gap-3 p-2 rounded-xl bg-emerald-50 border border-emerald-200">
                          <img
                            src={paymentReceiptUrl}
                            alt="Payment Receipt"
                            className="w-14 h-14 object-cover rounded-lg border border-emerald-300 shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <span className="text-[11px] font-bold text-emerald-800 block">
                              Receipt Uploaded ✓
                            </span>
                            <a
                              href={paymentReceiptUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[10px] text-teal-700 underline font-semibold"
                            >
                              Open Full Image
                            </a>
                          </div>
                          <button
                            type="button"
                            onClick={() => setPaymentReceiptUrl(null)}
                            className="px-2 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-[10px] font-bold cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      ) : (
                        <label className="flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-xl border border-dashed border-teal-400 bg-teal-50/50 hover:bg-teal-50 text-teal-900 text-xs font-bold cursor-pointer transition-colors">
                          {isUploadingReceipt ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
                              <span>Uploading Receipt...</span>
                            </>
                          ) : (
                            <>
                              <Upload className="w-4 h-4 text-teal-700" />
                              <span>Upload Receipt Image</span>
                            </>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            disabled={isUploadingReceipt}
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              setIsUploadingReceipt(true);
                              try {
                                const reader = new FileReader();
                                reader.onload = async () => {
                                  try {
                                    const url = await uploadShopImage(reader.result);
                                    if (url) {
                                      setPaymentReceiptUrl(url);
                                    } else {
                                      alert("Receipt upload failed. Please try again.");
                                    }
                                  } catch (err) {
                                    alert("Receipt upload failed.");
                                  } finally {
                                    setIsUploadingReceipt(false);
                                  }
                                };
                                reader.readAsDataURL(file);
                              } catch {
                                setIsUploadingReceipt(false);
                              }
                            }}
                          />
                        </label>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isUploadingReceipt}
              className="px-5 py-2.5 rounded-xl bg-[#044E45] hover:bg-[#033c35] text-white font-bold shadow-md shadow-teal-900/20 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {isEditing ? <Edit3 className="w-4 h-4" /> : <PlusCircle className="w-4 h-4" />}
              <span>{isEditing ? "Update Inventory" : "Save Inventory"}</span>
            </button>
          </div>
        </form>
      </div>

      <ConfirmModal
        isOpen={showConfirm}
        onClose={() => setShowConfirm(false)}
        onConfirm={handleConfirmSubmit}
        title={isEditing ? "Confirm Update Inventory" : "Confirm Add Inventory"}
        message={
          isEditing
            ? "Kya aap waqai is inventory record ko update karna chahte hain?"
            : "Kya aap waqai ye naya stock inventory mein add karna chahte hain?"
        }
        details={
          <div className="space-y-0.5 text-[11px]">
            <div>Supplier: <strong>{form.supplier}</strong></div>
            <div>Qty: <strong>{totalPetisCount}P {totalTraysCount > 0 ? `+ ${totalTraysCount}T` : ""} ({totalNetEggs.toLocaleString()} Eggs)</strong></div>
            <div>Total Bill: <strong>Rs. {finalCost.toLocaleString()}</strong> • Paid: <strong>Rs. {effectivePaid.toLocaleString()}</strong></div>
          </div>
        }
        confirmLabel={isEditing ? "Yes, Update" : "Yes, Save Stock"}
      />
    </div>
  );
}
