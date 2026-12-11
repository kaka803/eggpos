"use client";

import React, { useState, useMemo } from "react";
import { useApp } from "@/context/AppContext";
import { breakdownEggs } from "@/lib/stockUtils";
import NewCustomerModal from "./NewCustomerModal";
import CustomerLedgerModal from "./CustomerLedgerModal";
import PasskeyConfirmModal from "@/components/common/PasskeyConfirmModal";
import ConfirmModal from "@/components/common/ConfirmModal";
import {
  UserPlus,
  Phone,
  Key,
  ShieldCheck,
  FileText,
  User,
  Loader2,
  Store,
  MapPin,
  Search,
  DollarSign,
  AlertTriangle,
  Edit2,
  Trash2,
  MessageCircle,
  Truck,
  CheckCircle2,
  History,
  Layers,
  Package,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  X
} from "lucide-react";

export default function SalesmenView({ onOpenAddSalesman, onSelectReport }) {
  const {
    salesmen,
    isSalesmenLoading,
    fetchSalesmen,
    customers,
    isCustomersLoading,
    fetchCustomers,
    fetchOrders,
    fetchStats,
    settings,
    EGGS_PER_PETI,
  } = useApp();

  const [customerToDelete, setCustomerToDelete] = useState(null);

  // Edit Salesman & Target Modal state
  const [editingSalesman, setEditingSalesman] = useState(null);
  const [smEditForm, setSmEditForm] = useState({
    name: "",
    phone: "",
    route: "",
    vehicle: "",
    dailyTargetPetis: "30",
  });
  const [isSavingSalesman, setIsSavingSalesman] = useState(false);

  // Assign / Return Stock Modal state
  const [stockModalSalesman, setStockModalSalesman] = useState(null);
  const [stockActionType, setStockActionType] = useState("assign"); // 'assign' | 'return'
  const [stockForm, setStockForm] = useState({
    category: "",
    petis: "",
    trays: "",
    note: "",
  });
  const [salesmanStockLogs, setSalesmanStockLogs] = useState([]);
  const [stockModalSummary, setStockModalSummary] = useState(null);
  const [isLoadingStockLogs, setIsLoadingStockLogs] = useState(false);
  const [isSavingStockLog, setIsSavingStockLog] = useState(false);

  // Salesman Cash Handover (Jama / Baki) Modal state
  const [cashModalSalesman, setCashModalSalesman] = useState(null);
  const [cashModalSummary, setCashModalSummary] = useState(null);
  const [salesmanCashLogs, setSalesmanCashLogs] = useState([]);
  const [isLoadingCashLogs, setIsLoadingCashLogs] = useState(false);
  const [isSavingCashLog, setIsSavingCashLog] = useState(false);
  const [cashForm, setCashForm] = useState({
    amount: "",
    expenseAmount: "",
    expenseCategory: "Fuel & Transport",
    expenseTitle: "",
    paymentMode: "Cash",
    note: "",
  });
  const [pendingConfirm, setPendingConfirm] = useState(null);

  const handleOpenEditSalesman = (sm) => {
    setEditingSalesman(sm);
    setSmEditForm({
      name: sm.name || "",
      phone: sm.phone || "",
      route: sm.route || "",
      vehicle: sm.vehicle || "",
      dailyTargetPetis: String(sm.dailyTargetPetis || 30),
    });
  };

  const handleSaveSalesmanEdit = (e) => {
    e.preventDefault();
    if (!editingSalesman) return;
    setPendingConfirm({
      title: "Confirm Update Salesman",
      message: `Kya aap waqai "${smEditForm.name}" ki details / target update karna chahte hain?`,
      variant: "amber",
      confirmLabel: "Yes, Update",
      onConfirm: async () => {
        setIsSavingSalesman(true);
        try {
          const res = await fetch("/api/salesmen", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: editingSalesman.id || editingSalesman._id,
              name: smEditForm.name,
              phone: smEditForm.phone,
              route: smEditForm.route,
              vehicle: smEditForm.vehicle,
              dailyTargetPetis: Number(smEditForm.dailyTargetPetis) || 30,
            }),
          });
          const data = await res.json();
          if (!res.ok || !data.success) {
            alert(data.error || "Failed to update salesman.");
            return;
          }
          setEditingSalesman(null);
          if (fetchSalesmen) await fetchSalesmen();
        } catch (err) {
          alert("Network error updating salesman.");
        } finally {
          setIsSavingSalesman(false);
          setPendingConfirm(null);
        }
      },
    });
  };

  const loadSalesmanStockLogs = async (smId) => {
    setIsLoadingStockLogs(true);
    try {
      const res = await fetch(`/api/salesman-stock?salesmanId=${encodeURIComponent(smId)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setSalesmanStockLogs(data.logs || []);
          if (data.summary) setStockModalSummary(data.summary);
        }
      }
    } catch (err) {
      console.error("Failed to load salesman stock logs:", err);
    } finally {
      setIsLoadingStockLogs(false);
    }
  };

  const handleOpenStockModal = (sm, initialType = "assign") => {
    const defaultCat =
      (initialType === "return"
        ? sm.categoryStock?.find((c) => c.availableEggs > 0)?.category
        : null) ||
      settings?.eggCategories?.[0]?.name ||
      "Flore";
    setStockModalSalesman(sm);
    setStockModalSummary({
      assignedEggs: sm.assignedEggs || 0,
      returnedEggs: sm.returnedEggs || 0,
      soldEggs: sm.totalSoldGrossEggs || 0,
      availableEggs: sm.withSalesmanEggs || 0,
      categoryStock: sm.categoryStock || [],
    });
    setStockActionType(initialType);
    setStockForm({
      category: defaultCat,
      petis: "",
      trays: "",
      note: "",
    });
    loadSalesmanStockLogs(sm.id || sm._id);
  };

  const handleSubmitStockLog = (e) => {
    e.preventDefault();
    if (!stockModalSalesman) return;
    const p = Number(stockForm.petis) || 0;
    const t = Number(stockForm.trays) || 0;
    if (p <= 0 && t <= 0) {
      alert("Please enter at least 1 Peti or 1 Tray.");
      return;
    }
    const isAssign = stockActionType === "assign";
    setPendingConfirm({
      title: isAssign ? "Confirm Assign Stock" : "Confirm Return Stock",
      message: isAssign
        ? `Kya aap waqai ${stockModalSalesman.name} ko ${p}P ${t > 0 ? `+ ${t}T ` : ""}(${stockForm.category}) assign karna chahte hain?`
        : `Kya aap waqai ${stockModalSalesman.name} se ${p}P ${t > 0 ? `+ ${t}T ` : ""}(${stockForm.category}) return record karna chahte hain?`,
      variant: isAssign ? "primary" : "amber",
      confirmLabel: isAssign ? "Yes, Assign" : "Yes, Return",
      onConfirm: async () => {
        setIsSavingStockLog(true);
        try {
          const res = await fetch("/api/salesman-stock", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              salesmanId: stockModalSalesman.id || stockModalSalesman._id,
              type: stockActionType,
              category: stockForm.category,
              petis: p,
              trays: t,
              note: stockForm.note.trim(),
            }),
          });
          const data = await res.json();
          if (!res.ok || !data.success) {
            alert(data.error || "Failed to save stock record.");
            return;
          }
          if (data.log) {
            setSalesmanStockLogs((prev) => [data.log, ...prev]);
          }
          if (data.summary) {
            setStockModalSummary(data.summary);
          }
          setStockForm((prev) => ({ ...prev, petis: "", trays: "", note: "" }));
          if (fetchSalesmen) await fetchSalesmen();
        } catch (err) {
          alert("Network error saving stock log.");
        } finally {
          setIsSavingStockLog(false);
          setPendingConfirm(null);
        }
      },
    });
  };

  const loadSalesmanCashLogs = async (smId) => {
    setIsLoadingCashLogs(true);
    try {
      const res = await fetch(`/api/salesman-cash?salesmanId=${encodeURIComponent(smId)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setSalesmanCashLogs(data.logs || []);
          if (data.summary) setCashModalSummary(data.summary);
        }
      }
    } catch (err) {
      console.error("Failed to load salesman cash logs:", err);
    } finally {
      setIsLoadingCashLogs(false);
    }
  };

  const handleOpenCashModal = (sm) => {
    setCashModalSalesman(sm);
    setCashModalSummary({
      totalCashCollected: sm.totalCashCollected || 0,
      totalCustomerUdhaar: sm.totalCustomerUdhaar || 0,
      totalCashHandedOver: sm.totalCashHandedOver || 0,
      totalSalesmanExpenses: sm.totalSalesmanExpenses || 0,
      remainingCashDue: sm.remainingCashDue || 0,
    });
    setCashForm({
      amount: "",
      expenseAmount: "",
      expenseCategory: "Fuel & Transport",
      expenseTitle: "",
      paymentMode: "Cash",
      note: "",
    });
    loadSalesmanCashLogs(sm.id || sm._id);
  };

  const handleSubmitCashLog = (e) => {
    e.preventDefault();
    if (!cashModalSalesman) return;
    const amt = Math.max(0, Number(cashForm.amount) || 0);
    const expAmt = Math.max(0, Number(cashForm.expenseAmount) || 0);
    if (amt + expAmt <= 0) {
      alert("Please enter a cash amount or expense amount greater than 0.");
      return;
    }
    const expText = expAmt > 0 ? ` + Expense Rs. ${expAmt.toLocaleString()} (${cashForm.expenseCategory})` : "";
    setPendingConfirm({
      title: "Confirm Cash Jama & Expense",
      message: `Kya aap waqai ${cashModalSalesman.name} ke liye Cash Rs. ${amt.toLocaleString()}${expText} save karna chahte hain?`,
      variant: "primary",
      confirmLabel: "Yes, Save Record",
      onConfirm: async () => {
        setIsSavingCashLog(true);
        try {
          const res = await fetch("/api/salesman-cash", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              salesmanId: cashModalSalesman.id || cashModalSalesman._id,
              amount: amt,
              expenseAmount: expAmt,
              expenseCategory: cashForm.expenseCategory,
              expenseTitle: cashForm.expenseTitle.trim(),
              paymentMode: cashForm.paymentMode,
              note: cashForm.note.trim(),
            }),
          });
          const data = await res.json();
          if (!res.ok || !data.success) {
            alert(data.error || "Failed to save cash record.");
            return;
          }
          if (data.log) {
            setSalesmanCashLogs((prev) => [data.log, ...prev]);
          }
          if (data.summary) {
            setCashModalSummary(data.summary);
          }
          setCashForm((prev) => ({
            ...prev,
            amount: "",
            expenseAmount: "",
            expenseTitle: "",
            note: "",
          }));
          if (fetchSalesmen) await fetchSalesmen();
        } catch (err) {
          alert("Network error saving cash handover.");
        } finally {
          setIsSavingCashLog(false);
          setPendingConfirm(null);
        }
      },
    });
  };

  // Sub-tab: 'salesmen' | 'customers'
  const [subTab, setSubTab] = useState("salesmen");

  // Customer search & filter state
  const [customerSearch, setCustomerSearch] = useState("");
  const [salesmanFilter, setSalesmanFilter] = useState("all");

  // Customer modal state
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [customerToEdit, setCustomerToEdit] = useState(null);
  const [isDeletingId, setIsDeletingId] = useState(null);

  // Customer Ledger (Hisab Kitab) Modal state
  const [selectedLedgerCustomer, setSelectedLedgerCustomer] = useState(null);
  const [isLedgerModalOpen, setIsLedgerModalOpen] = useState(false);

  // Filtered customers
  const filteredCustomers = useMemo(() => {
    return (customers || []).filter((c) => {
      const q = customerSearch.trim().toLowerCase();
      const matchesSearch =
        !q ||
        (c.shopName && c.shopName.toLowerCase().includes(q)) ||
        (c.shopkeeperName && c.shopkeeperName.toLowerCase().includes(q)) ||
        (c.phone && c.phone.includes(q)) ||
        (c.area && c.area.toLowerCase().includes(q));

      const matchesSalesman =
        salesmanFilter === "all" ||
        c.salesmanId === salesmanFilter ||
        c.salesmanName === salesmanFilter;

      return matchesSearch && matchesSalesman;
    });
  }, [customers, customerSearch, salesmanFilter]);

  // Customer KPIs
  const totalMarketUdhaar = useMemo(() => {
    return (customers || []).reduce((sum, c) => sum + (Number(c.pendingUdhaar) || 0), 0);
  }, [customers]);

  const customersWithUdhaarCount = useMemo(() => {
    return (customers || []).filter((c) => Number(c.pendingUdhaar) > 0).length;
  }, [customers]);

  const handleOpenAddCustomer = () => {
    setCustomerToEdit(null);
    setIsCustomerModalOpen(true);
  };

  const handleEditCustomer = (cust) => {
    setCustomerToEdit(cust);
    setIsCustomerModalOpen(true);
  };

  const handleDeleteCustomer = (cust) => {
    setCustomerToDelete(cust);
  };

  const confirmDeleteCustomerWithPasskey = async (passkey) => {
    if (!customerToDelete) return;
    const targetId = customerToDelete.id || customerToDelete._id;
    setIsDeletingId(targetId);
    try {
      const res = await fetch("/api/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType: "customers",
          ids: [targetId],
          passkey,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to delete customer");
      }
      await fetchCustomers();
      if (fetchOrders) fetchOrders({ dateFilter: "all" });
      if (fetchStats) fetchStats();
    } finally {
      setIsDeletingId(null);
    }
  };

  const getWhatsAppLink = (cust) => {
    const raw = (cust.phone || "").replace(/[^0-9]/g, "");
    let phoneNum = raw;
    if (phoneNum.startsWith("0")) {
      phoneNum = "92" + phoneNum.slice(1);
    }
    const balance = Number(cust.pendingUdhaar) || 0;
    const text = encodeURIComponent(
      `*── AndaGodam Warehouse: Customer Balance Notice ──*\nDear ${cust.shopkeeperName || "Customer"},\nThis is a notification regarding your shop *${cust.shopName}*.\nYour current outstanding balance is *Rs. ${balance.toLocaleString()}*.\nThank you!\n*AndaGodam Egg Wholesale Management*`
    );
    return `https://wa.me/${phoneNum}?text=${text}`;
  };

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-6">
      {/* Top Header with Switcher Tabs & Action Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-extrabold text-slate-900">
              Salesmen & Direct Customers Directory
            </h2>
            {(isSalesmenLoading || isCustomersLoading) && (
              <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />
                <span>Loading directory...</span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage delivery drivers, direct customer shop profiles, and market udhaar records
          </p>
        </div>

        {/* View Switcher Sub-Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="bg-slate-100 p-1 rounded-2xl flex items-center">
            <button
              onClick={() => setSubTab("salesmen")}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                subTab === "salesmen"
                  ? "bg-white text-slate-950 shadow-xs font-black"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Truck className="w-3.5 h-3.5 text-teal-700" />
              <span>Salesmen ({salesmen.length})</span>
            </button>
            <button
              onClick={() => setSubTab("customers")}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                subTab === "customers"
                  ? "bg-amber-400 text-slate-950 shadow-xs font-black"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Store className="w-3.5 h-3.5 text-slate-950" />
              <span>Direct Customers ({(customers || []).length})</span>
            </button>
          </div>

          {/* Action Buttons */}
          {subTab === "salesmen" ? (
            <button
              onClick={onOpenAddSalesman}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs sm:text-sm font-bold shadow-xs hover:bg-amber-500 transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>+ Create New Salesman</span>
            </button>
          ) : (
            <button
              onClick={handleOpenAddCustomer}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#044E45] text-white text-xs sm:text-sm font-bold shadow-xs hover:bg-[#033c35] transition-colors cursor-pointer"
            >
              <Store className="w-4 h-4" />
              <span>+ Add Direct Customer</span>
            </button>
          )}
        </div>
      </div>

      {/* =========================================================================
          SUB-TAB 1: SALESMEN DIRECTORY
          ========================================================================= */}
      {subTab === "salesmen" && (
        <>
          {isSalesmenLoading && salesmen.length === 0 ? (
            <div className="p-12 bg-slate-50 rounded-2xl border border-dashed border-slate-300 text-center flex flex-col items-center justify-center gap-2">
              <Loader2 className="w-7 h-7 animate-spin text-amber-500" />
              <p className="font-semibold text-sm text-slate-700">
                Loading salesmen directory from database...
              </p>
            </div>
          ) : salesmen.length === 0 ? (
            <div className="p-8 bg-slate-50 rounded-2xl border border-dashed border-slate-300 text-center">
              <p className="text-sm font-bold text-slate-700">No salesmen created yet.</p>
              <p className="text-xs text-slate-500 mt-1">
                Click "+ Create New Salesman" above to add your first delivery driver or field salesman.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {salesmen.map((sm) => (
                <div
                  key={sm.id || sm._id}
                  className="p-5 rounded-2xl border border-slate-200 bg-white hover:border-amber-300 transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-slate-900 text-amber-400 font-extrabold text-base flex items-center justify-center">
                          <User className="w-6 h-6 text-amber-400" />
                        </div>
                        <div>
                          <h3 className="font-extrabold text-base text-slate-900">{sm.name}</h3>
                          <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            <span>{sm.phone}</span>
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200/50">
                          {sm.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOpenEditSalesman(sm)}
                          className="p-1.5 rounded-xl bg-slate-100 hover:bg-amber-100 text-slate-600 hover:text-amber-900 transition-colors cursor-pointer"
                          title="Edit Salesman & Daily Target"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Credentials & Details Box */}
                    <div className="mt-4 p-3 bg-slate-50 rounded-xl space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Delivery Route:</span>
                        <span className="font-bold text-slate-800">{sm.route}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Vehicle / Loader:</span>
                        <span className="font-medium text-slate-700">{sm.vehicle}</span>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-slate-200/60">
                        <span className="text-slate-500 flex items-center gap-1">
                          <Key className="w-3 h-3 text-amber-600" /> App Username:
                        </span>
                        <span className="font-mono font-bold text-amber-800">{sm.username}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3 text-slate-400" /> Password:
                        </span>
                        <span className="font-mono text-slate-700">{sm.password}</span>
                      </div>
                    </div>

                    {/* Daily Target Progress */}
                    <div className="mt-4">
                      <div className="flex justify-between text-xs font-semibold mb-1">
                        <span className="text-slate-600">Daily Target: {sm.dailyTargetPetis} Petis</span>
                        <span className="text-teal-800 font-bold">
                          Delivered: {sm.todaySoldPetis} Petis (
                          {Number(sm.todaySoldEggs).toLocaleString()} Eggs)
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-amber-400 rounded-full"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round((sm.todaySoldPetis / sm.dailyTargetPetis) * 100)
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                    {/* Assigned / Sold / Returned / Remaining Stock Summary (Exact Peti, Tray & Khulay Anday) */}
                    {(() => {
                      const perPeti = EGGS_PER_PETI || 360;
                      const assignedBd = breakdownEggs(sm.assignedEggs, perPeti);
                      const soldBd = breakdownEggs(sm.totalSoldGrossEggs, perPeti);
                      const returnedBd = breakdownEggs(sm.returnedEggs, perPeti);
                      const remainingBd = breakdownEggs(sm.withSalesmanEggs, perPeti);
                      const catList = Array.isArray(sm.categoryStock)
                        ? sm.categoryStock.filter(
                            (c) => c.assignedEggs > 0 || c.soldEggs > 0 || c.availableEggs > 0
                          )
                        : [];

                      return (
                        <div className="mt-3 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-2 text-[11px]">
                          <div className="grid grid-cols-4 gap-1.5 text-center">
                            <div className="bg-white/70 rounded-lg p-1.5 border border-amber-100">
                              <span className="text-slate-500 block text-[10px] font-bold">Assigned</span>
                              <strong className="text-slate-900 font-black block leading-tight">
                                {assignedBd.shortLabel}
                              </strong>
                              <span className="text-[9px] text-slate-500 font-semibold">
                                {assignedBd.totalEggs.toLocaleString()}E
                              </span>
                            </div>
                            <div className="bg-white/70 rounded-lg p-1.5 border border-amber-100">
                              <span className="text-slate-500 block text-[10px] font-bold">Sold</span>
                              <strong className="text-blue-700 font-black block leading-tight">
                                {soldBd.shortLabel}
                              </strong>
                              <span className="text-[9px] text-slate-500 font-semibold">
                                {soldBd.totalEggs.toLocaleString()}E
                              </span>
                            </div>
                            <div className="bg-white/70 rounded-lg p-1.5 border border-amber-100">
                              <span className="text-slate-500 block text-[10px] font-bold">Returned</span>
                              <strong className="text-amber-800 font-black block leading-tight">
                                {returnedBd.shortLabel}
                              </strong>
                              <span className="text-[9px] text-slate-500 font-semibold">
                                {returnedBd.totalEggs.toLocaleString()}E
                              </span>
                            </div>
                            <div className="bg-teal-50 rounded-lg p-1.5 border border-teal-200">
                              <span className="text-teal-800 block text-[10px] font-bold">Remaining</span>
                              <strong className="text-teal-900 font-black block leading-tight">
                                {remainingBd.shortLabel}
                              </strong>
                              <span className="text-[9px] text-teal-700 font-bold">
                                {remainingBd.totalEggs.toLocaleString()}E
                              </span>
                            </div>
                          </div>

                          {catList.length > 0 && (
                            <div className="pt-1.5 border-t border-amber-200/70">
                              <span className="text-[10px] font-bold text-slate-600 block mb-1">
                                Remaining Inventory (Category-wise):
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {catList.map((c) => {
                                  const bd = breakdownEggs(c.availableEggs, perPeti);
                                  return (
                                    <span
                                      key={c.category}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                        c.availableEggs > 0
                                          ? "bg-white text-teal-900 border-teal-200"
                                          : "bg-red-50 text-red-700 border-red-200"
                                      }`}
                                    >
                                      <span>{c.category}:</span>
                                      <strong className="font-black">{bd.shortLabel}</strong>
                                      <span className="opacity-75">({c.availableEggs.toLocaleString()}E)</span>
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Cash Handover Summary (Collected vs Jama vs Baki) */}
                    <div className="mt-2 p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 grid grid-cols-3 gap-1.5 text-center text-[11px]">
                      <div>
                        <span className="text-slate-500 block text-[10px] font-bold">Cash Collected</span>
                        <strong className="text-slate-900 font-black">
                          Rs. {Number(sm.totalCashCollected || 0).toLocaleString()}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px] font-bold">Jama (Paid)</span>
                        <strong className="text-emerald-800 font-black">
                          Rs. {Number(sm.totalCashHandedOver || 0).toLocaleString()}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px] font-bold">Baki (Due)</span>
                        <strong
                          className={`font-black ${
                            Number(sm.remainingCashDue || 0) > 0 ? "text-red-700" : "text-teal-800"
                          }`}
                        >
                          Rs. {Number(sm.remainingCashDue || 0).toLocaleString()}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenStockModal(sm, "assign")}
                        className="px-2 py-1.5 rounded-xl bg-[#044E45] hover:bg-[#033c35] text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        <span>Assign</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenStockModal(sm, "return")}
                        className="px-2 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                        <span>Return</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenCashModal(sm)}
                        className="px-2 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>Cash Jama</span>
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => onSelectReport(sm.id || sm._id)}
                        className="text-xs font-bold text-teal-800 hover:text-teal-950 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50 border border-teal-200 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Sales Report &amp; Khata</span>
                      </button>

                      <a
                        href={`tel:${sm.phone}`}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 flex items-center gap-1.5 transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5 text-slate-500" />
                        <span>Call</span>
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* =========================================================================
          SUB-TAB 2: DIRECT CUSTOMERS DIRECTORY
          ========================================================================= */}
      {subTab === "customers" && (
        <div className="space-y-5">
          {/* Summary KPI Cards for Customers */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">
                  Total Direct Shops
                </p>
                <h3 className="text-2xl font-black text-slate-900 mt-0.5">
                  {(customers || []).length}
                </h3>
              </div>
              <div className="w-10 h-10 rounded-xl bg-amber-400/20 text-amber-800 flex items-center justify-center font-bold">
                <Store className="w-5 h-5 text-amber-700" />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-red-50/70 border border-red-200 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-red-800 uppercase tracking-wider">
                  Total Market Udhaar (Baqaya)
                </p>
                <h3 className="text-2xl font-black text-red-600 mt-0.5">
                  Rs. {totalMarketUdhaar.toLocaleString()}
                </h3>
              </div>
              <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center font-bold">
                <DollarSign className="w-5 h-5 text-red-600" />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-teal-50/70 border border-teal-200 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-teal-800 uppercase tracking-wider">
                  Shops with Pending Udhaar
                </p>
                <h3 className="text-2xl font-black text-teal-900 mt-0.5">
                  {customersWithUdhaarCount} Shops
                </h3>
              </div>
              <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center font-bold">
                <AlertTriangle className="w-5 h-5 text-teal-700" />
              </div>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="flex flex-col sm:flex-row items-center gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200/80">
            <div className="relative flex-1 w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by shop name, customer name, phone number, or area..."
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                className="w-full text-xs font-medium bg-white border border-slate-300 rounded-xl pl-9 pr-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              {customerSearch && (
                <button
                  onClick={() => setCustomerSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 hover:text-slate-600"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="w-full sm:w-auto flex items-center gap-2">
              <select
                value={salesmanFilter}
                onChange={(e) => setSalesmanFilter(e.target.value)}
                className="text-xs font-semibold bg-white border border-slate-300 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-amber-400 w-full sm:w-auto"
              >
                <option value="all">All Delivery Routes / Salesmen</option>
                {salesmen.map((sm) => (
                  <option key={sm.id || sm._id} value={sm.id || sm._id}>
                    Route: {sm.name} ({sm.route})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Customer Cards Grid */}
          {isCustomersLoading && (!customers || customers.length === 0) ? (
            <div className="p-12 bg-slate-50 rounded-2xl border border-dashed border-slate-300 text-center flex flex-col items-center justify-center gap-2">
              <Loader2 className="w-7 h-7 animate-spin text-amber-500" />
              <p className="font-semibold text-sm text-slate-700">Loading customers directory...</p>
            </div>
          ) : filteredCustomers.length === 0 ? (
            <div className="p-12 bg-slate-50 rounded-2xl border border-dashed border-slate-300 text-center space-y-3">
              <Store className="w-10 h-10 text-slate-400 mx-auto" />
              <div>
                <p className="text-sm font-bold text-slate-700">
                  {customerSearch ? "No matching customers found." : "No direct customers registered yet."}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {customerSearch
                    ? "Try clearing your search query or route filter."
                    : "Add direct customers so they are auto-suggested on the salesman billing page."}
                </p>
              </div>
              <button
                onClick={handleOpenAddCustomer}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold shadow-xs cursor-pointer inline-flex items-center gap-1.5"
              >
                <Store className="w-3.5 h-3.5" />
                <span>+ Register First Customer</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredCustomers.map((cust) => {
                const hasUdhaar = Number(cust.pendingUdhaar) > 0;
                return (
                  <div
                    key={cust.id || cust._id}
                    onClick={() => {
                      setSelectedLedgerCustomer(cust);
                      setIsLedgerModalOpen(true);
                    }}
                    className="p-4 rounded-2xl border border-slate-200 bg-white hover:border-amber-400 hover:shadow-md transition-all flex flex-col justify-between shadow-2xs group cursor-pointer"
                  >
                    <div>
                      {/* Shop Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-900 font-black flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                            <Store className="w-5 h-5 text-amber-700" />
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <h3 className="font-extrabold text-sm text-slate-900 group-hover:text-amber-800 transition-colors">
                                {cust.shopName}
                              </h3>
                              <span className="text-[10px] text-amber-700 font-bold opacity-0 group-hover:opacity-100 transition-opacity">
                                ➔ View Ledger
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5 font-medium">
                              <User className="w-3 h-3 text-slate-400" />
                              <span>{cust.shopkeeperName || "Customer"}</span>
                            </p>
                          </div>
                        </div>

                        {/* Balance Status Badge */}
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                            hasUdhaar
                              ? "bg-red-50 text-red-700 border-red-200"
                              : "bg-emerald-50 text-emerald-800 border-emerald-200"
                          }`}
                        >
                          {hasUdhaar ? "⚠️ Pending" : "✓ Settled"}
                        </span>
                      </div>

                      {/* Details Box */}
                      <div className="mt-3.5 p-2.5 bg-slate-50 rounded-xl space-y-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500 flex items-center gap-1">
                            <Phone className="w-3 h-3 text-slate-400" /> Phone:
                          </span>
                          <span className="font-mono font-bold text-slate-800">{cust.phone}</span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-slate-500 flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-slate-400" /> Area:
                          </span>
                          <span className="font-medium text-slate-700 truncate max-w-[150px]">
                            {cust.area || "Market Route"}
                          </span>
                        </div>

                        {cust.salesmanName && (
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500 flex items-center gap-1">
                              <Truck className="w-3 h-3 text-slate-400" /> Route:
                            </span>
                            <span className="font-bold text-teal-800">{cust.salesmanName}</span>
                          </div>
                        )}

                        {cust.openingBalance > 0 && (
                          <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 text-[11px]">
                            <span className="text-slate-500">Opening Balance:</span>
                            <span className="font-semibold text-slate-700">
                              Rs. {Number(cust.openingBalance).toLocaleString()}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Outstanding Khata Balance Card */}
                      <div
                        className={`mt-3 p-2.5 rounded-xl border flex items-center justify-between ${
                          hasUdhaar
                            ? "bg-red-50/50 border-red-200"
                            : "bg-emerald-50/40 border-emerald-200"
                        }`}
                      >
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                            Current Pending Balance
                          </span>
                          <span
                            className={`text-base font-black ${
                              hasUdhaar ? "text-red-600" : "text-emerald-700"
                            }`}
                          >
                            Rs. {Number(cust.pendingUdhaar || 0).toLocaleString()}
                          </span>
                        </div>

                        {cust.pendingOrdersCount > 0 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-red-100 text-red-800">
                            {cust.pendingOrdersCount} Unpaid
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Customer Action Footer */}
                    <div
                      className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        onClick={() => {
                          setSelectedLedgerCustomer(cust);
                          setIsLedgerModalOpen(true);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-950 font-extrabold text-xs flex items-center gap-1 transition-colors cursor-pointer border border-amber-200"
                        title="View Complete Customer History & Ledger"
                      >
                        <FileText className="w-3.5 h-3.5 text-amber-700" />
                        <span>Customer Ledger</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleEditCustomer(cust)}
                          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                          title="Edit Customer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteCustomer(cust)}
                          disabled={isDeletingId === (cust.id || cust._id)}
                          className="p-1.5 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                          title="Delete Customer"
                        >
                          {isDeletingId === (cust.id || cust._id) ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-red-600" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <a
                          href={getWhatsAppLink(cust)}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 transition-colors"
                          title="WhatsApp Reminder"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Customer Create & Edit Modal */}
      <NewCustomerModal
        isOpen={isCustomerModalOpen}
        onClose={() => setIsCustomerModalOpen(false)}
        customerToEdit={customerToEdit}
      />

      {/* Customer Hisab Kitab Ledger Modal */}
      <CustomerLedgerModal
        isOpen={isLedgerModalOpen}
        onClose={() => {
          setIsLedgerModalOpen(false);
          setSelectedLedgerCustomer(null);
        }}
        customer={selectedLedgerCustomer}
      />

      {/* Passkey Confirmation Modal for Customer Delete */}
      <PasskeyConfirmModal
        isOpen={!!customerToDelete}
        onClose={() => setCustomerToDelete(null)}
        onConfirm={confirmDeleteCustomerWithPasskey}
        title={`Delete Customer "${customerToDelete?.shopName || ""}"?`}
        description={`Are you sure you want to delete ${customerToDelete?.shopName || "this customer"} (${customerToDelete?.phone || ""})?`}
        cascadeWarning="Connected Records: All Orders/Bills and Recovery records linked to this customer will also be permanently deleted."
      />

      {/* Edit Salesman & Daily Target Modal */}
      {editingSalesman && (
        <div
          onClick={() => setEditingSalesman(null)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="bg-slate-900 text-white p-5 flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-base">Edit Salesman &amp; Target</h3>
                <p className="text-xs text-slate-400">{editingSalesman.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingSalesman(null)}
                className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSalesmanEdit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Daily Target (Petis) *</label>
                <input
                  type="number"
                  required
                  min="1"
                  value={smEditForm.dailyTargetPetis}
                  onChange={(e) => setSmEditForm({ ...smEditForm, dailyTargetPetis: e.target.value })}
                  className="w-full bg-amber-50 border-2 border-amber-400 rounded-xl px-3.5 py-2.5 text-sm font-black text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Name *</label>
                  <input
                    type="text"
                    required
                    value={smEditForm.name}
                    onChange={(e) => setSmEditForm({ ...smEditForm, name: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Phone</label>
                  <input
                    type="tel"
                    value={smEditForm.phone}
                    onChange={(e) => setSmEditForm({ ...smEditForm, phone: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Route</label>
                  <input
                    type="text"
                    value={smEditForm.route}
                    onChange={(e) => setSmEditForm({ ...smEditForm, route: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Vehicle</label>
                  <input
                    type="text"
                    value={smEditForm.vehicle}
                    onChange={(e) => setSmEditForm({ ...smEditForm, vehicle: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingSalesman(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingSalesman}
                  className="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 font-black cursor-pointer disabled:opacity-60"
                >
                  {isSavingSalesman ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign / Return Stock to Salesman Modal */}
      {stockModalSalesman && (
        <div
          onClick={() => setStockModalSalesman(null)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[90vh] flex flex-col"
          >
            <div className="bg-[#044E45] text-white p-5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center font-bold">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base">
                    Salesman Stock ({stockModalSalesman.name})
                  </h3>
                  <p className="text-xs text-teal-200">
                    Assign stock to salesman or record returned unsold stock
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStockModalSalesman(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Toggle Assign vs Return */}
              <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl font-bold">
                <button
                  type="button"
                  onClick={() => setStockActionType("assign")}
                  className={`py-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    stockActionType === "assign"
                      ? "bg-[#044E45] text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <ArrowUpRight className="w-4 h-4" />
                  <span>Assign Stock (Dena)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStockActionType("return")}
                  className={`py-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    stockActionType === "return"
                      ? "bg-amber-400 text-slate-950 shadow-xs font-black"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <ArrowDownLeft className="w-4 h-4" />
                  <span>Return Stock (Wapsi)</span>
                </button>
              </div>

              {/* Remaining Stock With Salesman (Live Summary & Quick Return Helper) */}
              {(() => {
                const perPeti = EGGS_PER_PETI || 360;
                const liveSummary = stockModalSummary || {
                  availableEggs: stockModalSalesman.withSalesmanEggs || 0,
                  categoryStock: stockModalSalesman.categoryStock || [],
                };
                const totalRemBd = breakdownEggs(liveSummary.availableEggs, perPeti);
                const catEntry = (liveSummary.categoryStock || []).find(
                  (c) => c.category?.toLowerCase() === (stockForm.category || "").toLowerCase()
                );
                const catRemEggs = catEntry ? Number(catEntry.availableEggs) || 0 : 0;
                const catRemBd = breakdownEggs(catRemEggs, perPeti);

                return (
                  <div className="p-3 rounded-2xl bg-teal-50/80 border border-teal-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-teal-700 block">
                          Total Remaining With {stockModalSalesman.name}
                        </span>
                        <strong className="text-sm font-black text-teal-950">
                          {totalRemBd.detailLabel}{" "}
                          <span className="text-xs font-bold text-teal-700">
                            ({totalRemBd.totalEggs.toLocaleString()} Eggs)
                          </span>
                        </strong>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] font-bold uppercase text-slate-600 block">
                          {stockForm.category} Remaining
                        </span>
                        <strong
                          className={`text-sm font-black ${
                            catRemEggs > 0 ? "text-emerald-800" : "text-red-700"
                          }`}
                        >
                          {catRemBd.shortLabel} ({catRemEggs.toLocaleString()}E)
                        </strong>
                      </div>
                    </div>

                    {stockActionType === "return" && catRemEggs > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setStockForm((prev) => ({
                            ...prev,
                            petis: String(catRemBd.petis),
                            trays: String(catRemBd.trays),
                            note: prev.note || `Returned remaining ${stockForm.category} stock`,
                          }))
                        }
                        className="w-full py-1.5 px-3 rounded-xl bg-amber-200/80 hover:bg-amber-300 text-amber-950 font-black text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                        <span>
                          Fill All Remaining ({catRemBd.petis}P{catRemBd.trays > 0 ? ` + ${catRemBd.trays}T` : ""}) for {stockForm.category}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })()}

              <form onSubmit={handleSubmitStockLog} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Egg Category</label>
                  <select
                    value={stockForm.category}
                    onChange={(e) => setStockForm({ ...stockForm, category: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
                  >
                    {(settings?.eggCategories?.length > 0
                      ? settings.eggCategories
                      : [{ name: "Flore" }]
                    ).map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Petis (Boxes)</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="e.g. 10"
                      value={stockForm.petis}
                      onChange={(e) => setStockForm({ ...stockForm, petis: e.target.value })}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-black text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Trays (30 Eggs)</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={stockForm.trays}
                      onChange={(e) => setStockForm({ ...stockForm, trays: e.target.value })}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-black text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Note (Optional)</label>
                  <input
                    type="text"
                    placeholder={
                      stockActionType === "assign"
                        ? "e.g. Morning load / Extra 10 peti"
                        : "e.g. Unsold stock returned to godam"
                    }
                    value={stockForm.note}
                    onChange={(e) => setStockForm({ ...stockForm, note: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSavingStockLog}
                  className={`w-full py-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                    stockActionType === "assign"
                      ? "bg-[#044E45] hover:bg-[#033c35] text-white"
                      : "bg-amber-400 hover:bg-amber-500 text-slate-950"
                  }`}
                >
                  {isSavingStockLog ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>
                    {stockActionType === "assign" ? "Save Stock Assignment" : "Save Stock Return"}
                  </span>
                </button>
              </form>

              {/* History List */}
              <div className="space-y-2">
                <h4 className="font-extrabold text-slate-800 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-slate-500" />
                  <span>Stock Assign &amp; Return History ({salesmanStockLogs.length})</span>
                </h4>
                {isLoadingStockLogs ? (
                  <div className="py-6 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto" />
                  </div>
                ) : salesmanStockLogs.length === 0 ? (
                  <p className="text-center text-slate-400 py-4 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                    No stock assignments or returns recorded yet.
                  </p>
                ) : (
                  <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {salesmanStockLogs.map((log) => (
                      <div key={log.id} className="p-2.5 bg-white flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                                log.type === "assign"
                                  ? "bg-teal-100 text-teal-800"
                                  : "bg-amber-100 text-amber-900"
                              }`}
                            >
                              {log.type === "assign" ? "Assigned" : "Returned"}
                            </span>
                            <span className="font-bold text-slate-900">{log.category}</span>
                            <span className="text-[10px] text-slate-400 font-mono">{log.logNo}</span>
                          </div>
                          <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                            {log.date} {log.time ? `• ${log.time}` : ""}
                            {log.note ? ` — ${log.note}` : ""}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <strong className="text-slate-900 font-black block">
                            {log.petis > 0 ? `${log.petis}P` : ""}
                            {log.trays > 0 ? `${log.petis > 0 ? " + " : ""}${log.trays}T` : ""}
                          </strong>
                          <span className="text-[10px] text-slate-500">
                            {Number(log.eggs).toLocaleString()} Eggs
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          SALESMAN CASH HANDOVER (JAMA / BAKI) MODAL
          ========================================================================= */}
      {cashModalSalesman && (
        <div
          onClick={() => setCashModalSalesman(null)}
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="bg-[#044E45] text-white p-5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-400 text-slate-950 flex items-center justify-center font-bold">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base">
                    Cash Hisaab &amp; Jama ({cashModalSalesman.name})
                  </h3>
                  <p className="text-xs text-teal-200">
                    Record cash received from salesman &amp; track remaining balance
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCashModalSalesman(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Live Cash Summary */}
              {(() => {
                const s = cashModalSummary || {
                  totalCashCollected: cashModalSalesman.totalCashCollected || 0,
                  totalCustomerUdhaar: cashModalSalesman.totalCustomerUdhaar || 0,
                  totalCashHandedOver: cashModalSalesman.totalCashHandedOver || 0,
                  totalSalesmanExpenses: cashModalSalesman.totalSalesmanExpenses || 0,
                  remainingCashDue: cashModalSalesman.remainingCashDue || 0,
                };
                return (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] font-bold uppercase text-slate-500 block">
                        Cash Collected (Sales + Recovery)
                      </span>
                      <strong className="text-base font-black text-slate-900">
                        Rs. {Number(s.totalCashCollected || 0).toLocaleString()}
                      </strong>
                    </div>
                    <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200">
                      <span className="text-[10px] font-bold uppercase text-amber-800 block">
                        Market Udhaar (Customers Baki)
                      </span>
                      <strong className="text-base font-black text-amber-900">
                        Rs. {Number(s.totalCustomerUdhaar || 0).toLocaleString()}
                      </strong>
                    </div>
                    <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
                      <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                        Paid to Admin (Jama)
                      </span>
                      <strong className="text-base font-black text-emerald-900">
                        Rs. {Number(s.totalCashHandedOver || 0).toLocaleString()}
                      </strong>
                      {Number(s.totalSalesmanExpenses || 0) > 0 && (
                        <span className="text-[10px] text-rose-700 font-bold block mt-0.5">
                          + Expense: Rs. {Number(s.totalSalesmanExpenses).toLocaleString()}
                        </span>
                      )}
                    </div>
                    <div
                      className={`p-3 rounded-2xl border ${
                        Number(s.remainingCashDue || 0) > 0
                          ? "bg-red-50 border-red-200"
                          : "bg-teal-50 border-teal-200"
                      }`}
                    >
                      <span
                        className={`text-[10px] font-bold uppercase block ${
                          Number(s.remainingCashDue || 0) > 0 ? "text-red-700" : "text-teal-700"
                        }`}
                      >
                        Remaining Baki With Salesman
                      </span>
                      <strong
                        className={`text-base font-black ${
                          Number(s.remainingCashDue || 0) > 0 ? "text-red-800" : "text-teal-900"
                        }`}
                      >
                        Rs. {Number(s.remainingCashDue || 0).toLocaleString()}
                      </strong>
                    </div>
                  </div>
                );
              })()}

              {/* Record Cash Handover Form */}
              <form
                onSubmit={handleSubmitCashLog}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-700">Amount Received (Rs.)</label>
                  {Number((cashModalSummary?.remainingCashDue ?? cashModalSalesman.remainingCashDue) || 0) > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setCashForm((prev) => ({
                          ...prev,
                          amount: String(
                            cashModalSummary?.remainingCashDue ?? cashModalSalesman.remainingCashDue ?? 0
                          ),
                        }))
                      }
                      className="text-[11px] font-black text-emerald-800 bg-emerald-100 hover:bg-emerald-200 px-2.5 py-0.5 rounded-full cursor-pointer"
                    >
                      Fill Full Baki (Rs.{" "}
                      {Number(
                        (cashModalSummary?.remainingCashDue ?? cashModalSalesman.remainingCashDue) || 0
                      ).toLocaleString()}
                      )
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 25000"
                    value={cashForm.amount}
                    onChange={(e) => setCashForm({ ...cashForm, amount: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-black text-slate-900"
                  />
                  <select
                    value={cashForm.paymentMode}
                    onChange={(e) => setCashForm({ ...cashForm, paymentMode: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
                  >
                    <option value="Cash">Cash</option>
                    <option value="JazzCash / EasyPaisa">JazzCash / EasyPaisa</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </div>

                {/* Optional Salesman Expense (Petrol / Food / Other) */}
                <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-rose-900 text-[11px]">
                      Salesman Expense (Optional — Petrol / Food / Other)
                    </span>
                    <span className="text-[10px] text-rose-700 font-semibold">
                      Expenses mein bhi save hoga
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min="0"
                      placeholder="Expense Rs. (e.g. 500)"
                      value={cashForm.expenseAmount}
                      onChange={(e) => setCashForm({ ...cashForm, expenseAmount: e.target.value })}
                      className="w-full bg-white border border-rose-200 rounded-xl px-3 py-1.5 text-xs font-black text-rose-900"
                    />
                    <select
                      value={cashForm.expenseCategory}
                      onChange={(e) => setCashForm({ ...cashForm, expenseCategory: e.target.value })}
                      className="w-full bg-white border border-rose-200 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-800"
                    >
                      <option value="Fuel & Transport">Petrol / Fuel</option>
                      <option value="Refreshments & Tea">Food / Tea</option>
                      <option value="Vehicle Maintenance">Vehicle Repair</option>
                      <option value="Miscellaneous">Other Expense</option>
                    </select>
                  </div>
                  {Number(cashForm.expenseAmount || 0) > 0 && (
                    <input
                      type="text"
                      placeholder="Expense detail (e.g. Bike petrol & lunch)"
                      value={cashForm.expenseTitle}
                      onChange={(e) => setCashForm({ ...cashForm, expenseTitle: e.target.value })}
                      className="w-full bg-white border border-rose-200 rounded-xl px-3 py-1.5 text-xs"
                    />
                  )}
                  {(Number(cashForm.amount || 0) > 0 || Number(cashForm.expenseAmount || 0) > 0) && (
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 pt-1 border-t border-rose-200/70">
                      <span>Total Settled (Cash + Expense):</span>
                      <strong className="text-slate-950">
                        Rs.{" "}
                        {(
                          (Number(cashForm.amount) || 0) + (Number(cashForm.expenseAmount) || 0)
                        ).toLocaleString()}
                      </strong>
                    </div>
                  )}
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Note (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Evening cash jama / Partial payment"
                    value={cashForm.note}
                    onChange={(e) => setCashForm({ ...cashForm, note: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSavingCashLog}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isSavingCashLog ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>Save Cash Jama</span>
                </button>
              </form>

              {/* Cash Handover History */}
              <div className="space-y-2">
                <h4 className="font-extrabold text-slate-800 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-slate-500" />
                  <span>Cash Jama History ({salesmanCashLogs.length})</span>
                </h4>
                {isLoadingCashLogs ? (
                  <div className="py-6 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto" />
                  </div>
                ) : salesmanCashLogs.length === 0 ? (
                  <p className="text-center text-slate-400 py-4 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                    No cash handovers recorded yet.
                  </p>
                ) : (
                  <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {salesmanCashLogs.map((log) => (
                      <div key={log.id} className="p-2.5 bg-white flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                              {log.paymentMode}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">{log.logNo}</span>
                          </div>
                          <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                            {log.date} {log.time ? `• ${log.time}` : ""}
                            {log.note ? ` — ${log.note}` : ""}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <strong className="text-emerald-800 font-black block">
                            Rs. {Number(log.amount).toLocaleString()}
                          </strong>
                          {Number(log.expenseAmount) > 0 && (
                            <span className="text-[10px] font-bold text-rose-700 block">
                              + Exp: Rs. {Number(log.expenseAmount).toLocaleString()} ({log.expenseCategory})
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={!!pendingConfirm}
        onClose={() =>
          !isSavingSalesman && !isSavingStockLog && !isSavingCashLog && setPendingConfirm(null)
        }
        onConfirm={() => pendingConfirm?.onConfirm?.()}
        isSubmitting={isSavingSalesman || isSavingStockLog || isSavingCashLog}
        variant={pendingConfirm?.variant || "primary"}
        title={pendingConfirm?.title || "Confirm Action"}
        message={pendingConfirm?.message || "Are you sure?"}
        confirmLabel={pendingConfirm?.confirmLabel || "Yes, Confirm"}
      />
    </div>
  );
}
