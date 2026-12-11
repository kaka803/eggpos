"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useApp } from "@/context/AppContext";
import { getLocalDateString } from "@/lib/dateUtils";
import PasskeyConfirmModal from "@/components/common/PasskeyConfirmModal";
import ConfirmModal from "@/components/common/ConfirmModal";
import {
  Wallet,
  Plus,
  Search,
  Store,
  Phone,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  FileText,
  Calendar,
  UserCheck,
  RefreshCw,
  Trash2,
} from "lucide-react";

export default function RecoveryView({ mode = "admin", currentUser = null }) {
  const { fetchCustomers, fetchOrders, fetchStats } = useApp();

  const [recoveries, setRecoveries] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRecovery, setSelectedRecovery] = useState(null);
  const [recoveryToDelete, setRecoveryToDelete] = useState(null);

  const confirmDeleteRecoveryWithPasskey = async (passkey) => {
    if (!recoveryToDelete) return;
    const res = await fetch("/api/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entityType: "recoveries",
        ids: [recoveryToDelete._id || recoveryToDelete.id],
        passkey,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || "Failed to delete recovery");
    }
    setSelectedRecovery(null);
    await fetchRecoveries();
    if (fetchCustomers) fetchCustomers();
    if (fetchOrders) {
      if (mode === "salesman" && (currentUser?.id || currentUser?._id)) {
        fetchOrders({ salesmanId: currentUser.id || currentUser._id, dateFilter: "today" });
      } else {
        fetchOrders({ dateFilter: "all" });
      }
    }
    if (fetchStats) fetchStats();
  };

  // Add Recovery Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [customersList, setCustomersList] = useState([]);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState(null);

  const [amount, setAmount] = useState("");
  const [paymentMode, setPaymentMode] = useState("Cash");
  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const fetchRecoveries = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (mode === "salesman" && (currentUser?.id || currentUser?._id)) {
        params.set("salesmanId", currentUser.id || currentUser._id);
      }
      const res = await fetch(`/api/recoveries?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setRecoveries(data.recoveries || []);
        }
      }
    } catch (err) {
      console.error("Failed to fetch recoveries:", err);
    } finally {
      setIsLoading(false);
    }
  }, [mode, currentUser?.id, currentUser?._id]);

  useEffect(() => {
    fetchRecoveries();
  }, [fetchRecoveries]);

  const loadFreshCustomers = async () => {
    setIsLoadingCustomers(true);
    try {
      const res = await fetch("/api/customers?limit=250");
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          // Sort customers with pendingUdhaar > 0 first
          const sorted = [...(data.customers || [])].sort(
            (a, b) => (Number(b.pendingUdhaar) || 0) - (Number(a.pendingUdhaar) || 0)
          );
          setCustomersList(sorted);
        }
      }
    } catch (err) {
      console.error("Failed to load customers for recovery:", err);
    } finally {
      setIsLoadingCustomers(false);
    }
  };

  const handleOpenAddModal = () => {
    setSelectedCustomer(null);
    setCustomerSearch("");
    setAmount("");
    setPaymentMode("Cash");
    setNote("");
    setErrorMsg("");
    setIsModalOpen(true);
    loadFreshCustomers();
  };

  const handleSelectCustomer = (cust) => {
    setSelectedCustomer(cust);
    const pending = Number(cust.pendingUdhaar) || 0;
    setAmount(pending > 0 ? String(pending) : "");
    setErrorMsg("");
  };

  const [showRecoveryConfirm, setShowRecoveryConfirm] = useState(false);

  const handleSubmitRecovery = (e) => {
    e.preventDefault();
    if (!selectedCustomer) {
      setErrorMsg("Please select a customer first.");
      return;
    }
    const numAmount = Number(amount) || 0;
    if (numAmount <= 0) {
      setErrorMsg("Please enter a valid recovery amount greater than 0.");
      return;
    }
    setErrorMsg("");
    setShowRecoveryConfirm(true);
  };

  const handleConfirmRecovery = async () => {
    const numAmount = Number(amount) || 0;
    setIsSubmitting(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/recoveries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: selectedCustomer._id || selectedCustomer.id,
          shopName: selectedCustomer.shopName,
          shopkeeperName: selectedCustomer.shopkeeperName,
          phone: selectedCustomer.phone,
          amount: numAmount,
          paymentMode,
          note: note.trim(),
          collectedByRole: mode === "salesman" ? "salesman" : "admin",
          collectedById: currentUser?.id || currentUser?._id || "",
          collectedByName: currentUser?.name || (mode === "salesman" ? "Salesman" : "Admin"),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || "Failed to save recovery.");
        return;
      }

      if (data.recovery) {
        setRecoveries((prev) => [data.recovery, ...prev]);
      }

      // Dynamically refresh customers, orders, and dashboard stats
      if (fetchCustomers) fetchCustomers();
      if (fetchOrders) {
        if (mode === "salesman" && (currentUser?.id || currentUser?._id)) {
          fetchOrders({ salesmanId: currentUser.id || currentUser._id, dateFilter: "today" });
        } else {
          fetchOrders({ dateFilter: "all" });
        }
      }
      if (fetchStats) fetchStats();

      setShowRecoveryConfirm(false);
      setIsModalOpen(false);
    } catch (err) {
      setErrorMsg("Network error. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customersList;
    return customersList.filter(
      (c) =>
        (c.shopName && c.shopName.toLowerCase().includes(q)) ||
        (c.shopkeeperName && c.shopkeeperName.toLowerCase().includes(q)) ||
        (c.phone && c.phone.toLowerCase().includes(q)) ||
        (c.area && c.area.toLowerCase().includes(q))
    );
  }, [customersList, customerSearch]);

  const filteredRecoveries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return recoveries;
    return recoveries.filter(
      (r) =>
        (r.shopName && r.shopName.toLowerCase().includes(q)) ||
        (r.phone && r.phone.toLowerCase().includes(q)) ||
        (r.note && r.note.toLowerCase().includes(q)) ||
        (r.collectedByName && r.collectedByName.toLowerCase().includes(q)) ||
        (r.recoveryNo && r.recoveryNo.toLowerCase().includes(q))
    );
  }, [recoveries, searchQuery]);

  const todayStr = getLocalDateString();
  const todayRecovered = useMemo(
    () =>
      recoveries
        .filter((r) => r.date === todayStr)
        .reduce((sum, r) => sum + (Number(r.amount) || 0), 0),
    [recoveries, todayStr]
  );
  const totalRecovered = useMemo(
    () => recoveries.reduce((sum, r) => sum + (Number(r.amount) || 0), 0),
    [recoveries]
  );

  const selectedPending = Number(selectedCustomer?.pendingUdhaar) || 0;
  const enteredAmount = Number(amount) || 0;
  const newRemainingPreview = Math.max(0, selectedPending - enteredAmount);

  return (
    <div className={mode === "admin" ? "bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-5" : "space-y-4"}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                Udhaar Recovery (Wasooli)
              </h2>
              <p className="text-xs text-slate-500">
                Record customer udhaar payments & automatically update their khata balance
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchRecoveries}
            className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            title="Refresh recoveries"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm shadow-xs transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ Add Recovery</span>
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3">
        <div className="p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block">
            Today&apos;s Recovery
          </span>
          <strong className="text-lg sm:text-2xl font-black text-emerald-700 mt-0.5 block">
            Rs. {todayRecovered.toLocaleString()}
          </strong>
        </div>
        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
            Total Recorded ({recoveries.length})
          </span>
          <strong className="text-lg sm:text-2xl font-black text-slate-900 mt-0.5 block">
            Rs. {totalRecovered.toLocaleString()}
          </strong>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Search by shop name, phone, note, or collector..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
        />
      </div>

      {/* Recovery History List */}
      {isLoading && recoveries.length === 0 ? (
        <div className="py-12 text-center text-slate-400 flex flex-col items-center gap-2">
          <Loader2 className="w-7 h-7 animate-spin text-emerald-600" />
          <p className="text-xs font-semibold text-slate-600">Loading recovery records...</p>
        </div>
      ) : filteredRecoveries.length === 0 ? (
        <div className="py-12 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-1.5">
          <Wallet className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-600">No recovery records found</p>
          <p className="text-xs text-slate-400">
            Click &quot;+ Add Recovery&quot; to record udhaar received from a customer.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredRecoveries.map((rec) => (
            <div
              key={rec.id || rec._id}
              onClick={() => setSelectedRecovery(rec)}
              className="p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-emerald-400 hover:shadow-sm transition-all shadow-2xs space-y-2 cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                      {rec.recoveryNo || rec.id}
                    </span>
                    <h4 className="font-extrabold text-sm text-slate-900 truncate">
                      {rec.shopName}
                    </h4>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 mt-1">
                    <span className="flex items-center gap-1">
                      <Phone className="w-3 h-3" /> {rec.phone}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> {rec.date} {rec.time ? `• ${rec.time}` : ""}
                    </span>
                    <span className="flex items-center gap-1 font-semibold text-teal-800">
                      <UserCheck className="w-3 h-3" />
                      {rec.collectedByName} ({rec.collectedByRole})
                    </span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-sm sm:text-base font-black text-emerald-700 block">
                    + Rs. {Number(rec.amount).toLocaleString()}
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {rec.paymentMode || "Cash"}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
                <div className="text-slate-600 flex items-center gap-1.5 min-w-0">
                  {rec.note ? (
                    <>
                      <FileText className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span className="font-medium text-slate-700 truncate">{rec.note}</span>
                    </>
                  ) : (
                    <span className="text-slate-400 italic">No note added</span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-slate-400">
                    Prev: Rs. {Number(rec.previousUdhaar || 0).toLocaleString()}
                  </span>
                  <span
                    className={`font-black px-2 py-0.5 rounded-md ${
                      Number(rec.remainingUdhaar) > 0
                        ? "bg-red-50 text-red-700"
                        : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    Bal: Rs. {Number(rec.remainingUdhaar || 0).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ADD RECOVERY MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="bg-[#044E45] text-white p-5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center font-bold">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base">Add Udhaar Recovery</h3>
                  <p className="text-xs text-teal-200">
                    Select customer, enter received amount & note
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitRecovery} className="p-5 overflow-y-auto space-y-4 text-xs">
              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Step 1: Customer Selection */}
              {!selectedCustomer ? (
                <div className="space-y-2.5">
                  <label className="font-extrabold text-slate-800 block">
                    1. Select Customer / Shop *
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search shop name, owner, or phone..."
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-teal-700 focus:bg-white"
                    />
                  </div>

                  <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-2xl">
                    {isLoadingCustomers ? (
                      <div className="py-8 text-center text-slate-400 flex flex-col items-center gap-1.5">
                        <Loader2 className="w-5 h-5 animate-spin text-teal-700" />
                        <span>Loading customers & balances...</span>
                      </div>
                    ) : filteredCustomers.length === 0 ? (
                      <p className="py-6 text-center text-slate-400">No matching customers found.</p>
                    ) : (
                      filteredCustomers.map((cust) => {
                        const udhaar = Number(cust.pendingUdhaar) || 0;
                        return (
                          <button
                            key={cust.id || cust._id}
                            type="button"
                            onClick={() => handleSelectCustomer(cust)}
                            className="w-full text-left p-3 hover:bg-amber-50/70 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <h4 className="font-extrabold text-slate-900 truncate">
                                {cust.shopName}
                              </h4>
                              <p className="text-[11px] text-slate-500">
                                {cust.shopkeeperName || "Customer"} • {cust.phone}
                              </p>
                            </div>
                            {udhaar > 0 ? (
                              <span className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 font-black text-[11px] shrink-0">
                                Udhaar: Rs. {udhaar.toLocaleString()}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px] shrink-0">
                                Clear (Rs. 0)
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Selected Customer & Udhaar Card */}
                  <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-300 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase text-amber-800 block">
                        Selected Customer
                      </span>
                      <h4 className="font-black text-sm text-slate-900 truncate">
                        {selectedCustomer.shopName}
                      </h4>
                      <p className="text-[11px] text-slate-600">{selectedCustomer.phone}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-[10px] font-bold uppercase text-red-700 block">
                        Current Udhaar
                      </span>
                      <strong className="text-base font-black text-red-600">
                        Rs. {selectedPending.toLocaleString()}
                      </strong>
                      <button
                        type="button"
                        onClick={() => setSelectedCustomer(null)}
                        className="block ml-auto text-[10px] font-bold text-slate-500 hover:text-slate-900 underline mt-0.5 cursor-pointer"
                      >
                        Change Customer
                      </button>
                    </div>
                  </div>

                  {/* Amount Received */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="font-extrabold text-slate-800">
                        Amount Received (Rs) *
                      </label>
                      {selectedPending > 0 && (
                        <button
                          type="button"
                          onClick={() => setAmount(String(selectedPending))}
                          className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                        >
                          Full Udhaar (Rs. {selectedPending.toLocaleString()})
                        </button>
                      )}
                    </div>
                    <input
                      type="number"
                      required
                      min="1"
                      placeholder="Enter recovered amount"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="w-full bg-white border-2 border-emerald-500 rounded-xl px-3.5 py-2.5 text-base font-black text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  {/* Payment Mode */}
                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-700 block">Payment Mode</label>
                    <div className="grid grid-cols-3 gap-2">
                      {["Cash", "JazzCash / EasyPaisa", "Bank Transfer"].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setPaymentMode(m)}
                          className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                            paymentMode === m
                              ? "bg-slate-900 text-amber-300 border-slate-900"
                              : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Note Input */}
                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-800 block">
                      Note / Remarks *
                    </label>
                    <textarea
                      rows={2}
                      required
                      placeholder="e.g. Cash received by Admin / Shopkeeper cleared old udhaar"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-teal-700 focus:bg-white resize-none"
                    />
                  </div>

                  {/* Live Remaining Udhaar Preview */}
                  <div className="p-3 rounded-xl bg-slate-900 text-white flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-300">
                      New Remaining Udhaar:
                    </span>
                    <strong className="text-base font-black text-amber-400">
                      Rs. {newRemainingPreview.toLocaleString()}
                    </strong>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md transition-all disabled:opacity-60 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>Save Recovery & Update Udhaar</span>
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* RECOVERY DETAILS POPUP MODAL */}
      {selectedRecovery && (
        <div
          onClick={() => setSelectedRecovery(null)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[90vh] flex flex-col"
          >
            {/* Header */}
            <div className="bg-slate-900 text-white p-5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500 text-white flex items-center justify-center font-bold shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-extrabold text-base text-white">Recovery Details</h3>
                    <span className="font-mono text-xs font-bold text-amber-400">
                      {selectedRecovery.recoveryNo || selectedRecovery.id}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    {selectedRecovery.date}{selectedRecovery.time ? ` • ${selectedRecovery.time}` : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecovery(null)}
                className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Amount & Balance Summary */}
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block">
                  Amount Recovered (Wasooli)
                </span>
                <div className="text-2xl font-black text-emerald-700">
                  + Rs. {Number(selectedRecovery.amount || 0).toLocaleString()}
                </div>
                <span className="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white text-emerald-800 border border-emerald-200">
                  {selectedRecovery.paymentMode || "Cash"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Previous Udhaar
                  </span>
                  <strong className="text-sm font-black text-slate-900 mt-0.5 block">
                    Rs. {Number(selectedRecovery.previousUdhaar || 0).toLocaleString()}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-red-50/70 border border-red-200 text-center">
                  <span className="text-[10px] font-bold uppercase text-red-700 block">
                    Remaining Udhaar
                  </span>
                  <strong
                    className={`text-sm font-black mt-0.5 block ${
                      Number(selectedRecovery.remainingUdhaar) > 0
                        ? "text-red-600"
                        : "text-emerald-700"
                    }`}
                  >
                    Rs. {Number(selectedRecovery.remainingUdhaar || 0).toLocaleString()}
                  </strong>
                </div>
              </div>

              {/* Customer / Shop Info */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <h4 className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-amber-600" />
                  <span>Shop & Customer</span>
                </h4>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase block">Shop Name</span>
                    <strong className="text-slate-900 font-extrabold text-sm">
                      {selectedRecovery.shopName}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase block">Owner Name</span>
                    <strong className="text-slate-800">
                      {selectedRecovery.shopkeeperName || "Customer"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase block">Phone</span>
                    <a
                      href={`tel:${selectedRecovery.phone}`}
                      className="text-teal-700 font-bold hover:underline"
                    >
                      {selectedRecovery.phone}
                    </a>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase block">Collected By</span>
                    <strong className="text-slate-900 capitalize">
                      {selectedRecovery.collectedByName} ({selectedRecovery.collectedByRole})
                    </strong>
                  </div>
                </div>
              </div>

              {/* Note / Remarks */}
              <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1">
                <span className="text-[10px] font-bold uppercase text-amber-900 flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5 text-amber-700" />
                  <span>Note / Remarks</span>
                </span>
                <p className="text-xs font-semibold text-slate-800">
                  {selectedRecovery.note || "No note added."}
                </p>
              </div>

              {/* Khata Adjustment Breakdown */}
              {(Number(selectedRecovery.appliedToOpeningBalance) > 0 ||
                (selectedRecovery.appliedToOrders && selectedRecovery.appliedToOrders.length > 0)) && (
                <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-2">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Udhaar Adjusted Against
                  </span>
                  <div className="space-y-1.5">
                    {Number(selectedRecovery.appliedToOpeningBalance) > 0 && (
                      <div className="flex justify-between items-center text-xs bg-slate-50 px-2.5 py-1.5 rounded-lg">
                        <span className="font-semibold text-slate-700">Old Opening Balance</span>
                        <strong className="text-emerald-700">
                          Rs. {Number(selectedRecovery.appliedToOpeningBalance).toLocaleString()}
                        </strong>
                      </div>
                    )}
                    {(selectedRecovery.appliedToOrders || []).map((ord, idx) => (
                      <div
                        key={idx}
                        className="flex justify-between items-center text-xs bg-slate-50 px-2.5 py-1.5 rounded-lg"
                      >
                        <span className="font-semibold text-slate-700">
                          Invoice <span className="font-mono font-bold">#{ord.invoiceNo}</span>
                        </span>
                        <strong className="text-emerald-700">
                          Rs. {Number(ord.amountApplied || 0).toLocaleString()}
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRecoveryToDelete(selectedRecovery)}
                  className="px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRecovery(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Passkey Confirmation Modal for Deleting Recovery */}
      <PasskeyConfirmModal
        isOpen={!!recoveryToDelete}
        onClose={() => setRecoveryToDelete(null)}
        onConfirm={confirmDeleteRecoveryWithPasskey}
        title={`Delete Recovery ${recoveryToDelete?.recoveryNo || recoveryToDelete?.id || ""}?`}
        description={`Are you sure you want to delete this recovery of Rs. ${Number(recoveryToDelete?.amount || 0).toLocaleString()} from ${recoveryToDelete?.shopName || ""}?`}
        cascadeWarning="Connected Records: The recovered amount will be restored back onto the customer's pending udhaar balance."
      />

      <ConfirmModal
        isOpen={showRecoveryConfirm}
        onClose={() => !isSubmitting && setShowRecoveryConfirm(false)}
        onConfirm={handleConfirmRecovery}
        isSubmitting={isSubmitting}
        title="Confirm Recovery Entry"
        message={`Kya aap waqai "${selectedCustomer?.shopName || ""}" se Rs. ${Number(amount || 0).toLocaleString()} ki recovery save karna chahte hain?`}
        confirmLabel="Yes, Save Recovery"
      />
    </div>
  );
}
