"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useApp } from "@/context/AppContext";
import { getLocalDateString, getLocalTimeString } from "@/lib/dateUtils";
import { breakdownEggs } from "@/lib/stockUtils";
import {
  Store,
  Camera,
  Package,
  DollarSign,
  Receipt,
  AlertTriangle,
  CheckCircle2,
  Phone,
  Sparkles,
  HelpCircle,
  FileCheck,
  Loader2,
  ChevronDown,
  ChevronUp,
  History,
  User,
  Search,
  Check,
  X,
  UserPlus
} from "lucide-react";
import SalesmanNewCustomerModal from "./SalesmanNewCustomerModal";

export default function NewSaleEntry({
  activeSalesman,
  initialCustomer = null,
  variant = "mobile",
  salesmanStockSummary = null,
  onOrderCreated = null,
}) {
  const {
    addSaleOrder,
    openReceipt,
    salesOrders,
    uploadShopImage,
    EGGS_PER_PETI,
    customers,
    fetchCustomers,
    settings,
    fetchSettings,
    stats,
    fetchStats,
  } = useApp();

  const eggCategories =
    Array.isArray(settings?.eggCategories) && settings.eggCategories.length > 0
      ? settings.eggCategories
      : [
          { name: "Flore", pricePerPeti: 6000 },
          { name: "Grade-A White (Large)", pricePerPeti: 7100 },
          { name: "Grade-A White (Medium)", pricePerPeti: 6800 },
          { name: "Golden Desi Eggs", pricePerPeti: 8500 },
        ];

  // Ensure latest settings & category stock are fetched on mount
  useEffect(() => {
    if (fetchSettings) fetchSettings();
    if (fetchStats) fetchStats();
  }, [fetchSettings, fetchStats]);

  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [paymentPreset, setPaymentPreset] = useState(""); // '' | 'full' | 'current' | 'credit' | 'custom'
  const [billItems, setBillItems] = useState([]); // Multi-category / multi-item cart list
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const initialCat = eggCategories[0];
  const initialGovtRate = String(Number(settings?.defaultGovtRate) || 7600);

  const [form, setForm] = useState({
    entryMode: "manual", // 'manual' | 'photo'
    shopName: "",
    shopkeeperName: "",
    phone: "",
    area: "",
    photoUrl: null,
    category: initialCat?.name || "Flore",
    petis: "1",       // stored as string so backspace/clear works
    trays: "",        // 1 Tray = 30 eggs
    khulayAnday: "",  // individual loose eggs
    brokenEggs: "",   // empty string = 0 for math
    govtRatePerPeti: initialGovtRate,
    discountPerPeti: "",
    ratePerPeti: initialGovtRate,
    paymentMode: "Cash",
    paidAmount: "",
  });

  // Sync Govt Rate & Given Rate from settings.defaultGovtRate (minus any entered discount)
  useEffect(() => {
    setForm((prev) => {
      const matched =
        eggCategories.find(
          (c) => c.name.toLowerCase() === (prev.category || "").toLowerCase()
        ) || eggCategories[0];
      const nextCategory = matched ? matched.name : prev.category;
      const nextGovt = String(Number(settings?.defaultGovtRate) || 7600);
      const disc = Number(prev.discountPerPeti) || 0;
      const nextRate = String(Math.max(0, Number(nextGovt) - disc));
      return {
        ...prev,
        category: nextCategory,
        govtRatePerPeti: nextGovt,
        ratePerPeti: nextRate,
        paidAmount: getSyncedPaidAmount(
          prev.petis,
          prev.trays,
          prev.khulayAnday,
          nextRate,
          prev.paidAmount
        ),
      };
    });
  }, [settings?.eggCategories, settings?.defaultGovtRate]);

  // State for previous pending udhaar lookup by phone
  const [pendingUdhaar, setPendingUdhaar] = useState({
    isLoading: false,
    hasPending: false,
    total: 0,
    orders: [],
    customerDetails: null,
  });
  const [showUdhaarDetails, setShowUdhaarDetails] = useState(false);

  // Salesman Add Customer Modal State
  const [isAddCustomerModalOpen, setIsAddCustomerModalOpen] = useState(false);
  const [customerModalPrefill, setCustomerModalPrefill] = useState({});

  // Customer suggestion & autocomplete states
  const [activeSuggestionField, setActiveSuggestionField] = useState(null); // 'shopName' | 'shopkeeperName' | 'phone'
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [apiSuggestions, setApiSuggestions] = useState([]);
  const [isSearchingCust, setIsSearchingCust] = useState(false);
  const suggestionContainerRef = useRef(null);

  // Live filter matching registered customers based on search text
  const getSuggestions = useCallback(
    (field, text) => {
      if (!text || text.trim().length < 1) {
        return [];
      }
      const q = text.toLowerCase().trim();
      const cleanDigits = q.replace(/[^0-9]/g, "");

      const allCusts = [...(customers || []), ...(apiSuggestions || [])];
      const unique = [];
      const seen = new Set();
      for (const c of allCusts) {
        const key = c.id || c._id || c.phone;
        if (key && !seen.has(key)) {
          seen.add(key);
          unique.push(c);
        }
      }

      return unique
        .filter((c) => {
          const matchShop = c.shopName && c.shopName.toLowerCase().includes(q);
          const matchKeeper = c.shopkeeperName && c.shopkeeperName.toLowerCase().includes(q);
          const matchArea = c.area && c.area.toLowerCase().includes(q);
          const matchPhone =
            (cleanDigits.length >= 2 &&
              c.phone &&
              c.phone.replace(/[^0-9]/g, "").includes(cleanDigits)) ||
            (c.phone && c.phone.toLowerCase().includes(q));
          return matchShop || matchKeeper || matchArea || matchPhone;
        })
        .slice(0, 6);
    },
    [customers, apiSuggestions]
  );

  // Debounced API search to fetch latest DB customers when typing 2+ chars
  useEffect(() => {
    if (!activeSuggestionField) return;
    const text = form[activeSuggestionField];
    if (!text || text.trim().length < 2) {
      setApiSuggestions([]);
      return;
    }

    const t = setTimeout(async () => {
      try {
        setIsSearchingCust(true);
        const res = await fetch(`/api/customers?search=${encodeURIComponent(text.trim())}&limit=8`);
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.customers) {
            setApiSuggestions(data.customers);
          }
        }
      } catch (err) {
        console.warn("Customer search error:", err);
      } finally {
        setIsSearchingCust(false);
      }
    }, 200);

    return () => clearTimeout(t);
  }, [form.shopName, form.shopkeeperName, form.phone, activeSuggestionField]);

  // Click outside listener to close suggestion dropdown
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (suggestionContainerRef.current && !suggestionContainerRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, []);

  // Handle selecting a suggested customer
  const handleSelectCustomer = useCallback((cust) => {
    if (!cust) return;
    setForm((prev) => ({
      ...prev,
      shopName: cust.shopName || prev.shopName,
      shopkeeperName: cust.shopkeeperName || prev.shopkeeperName,
      phone: cust.phone || prev.phone,
      area: cust.area || prev.area,
    }));
    setSelectedCustomer(cust);
    setShowSuggestions(false);
    setActiveSuggestionField(null);
    if (cust.phone) {
      checkPhoneUdhaar(cust.phone);
    }
  }, []);

  // Preload initialCustomer if passed from Customers tab (e.g. "Bill Now")
  useEffect(() => {
    if (initialCustomer) {
      handleSelectCustomer(initialCustomer);
    }
  }, [initialCustomer, handleSelectCustomer]);

  // Auto-lookup previous pending udhaar with instant local check + API DB query
  const checkPhoneUdhaar = async (phoneToTest) => {
    const rawDigits = (phoneToTest || "").replace(/[^0-9]/g, "");
    if (rawDigits.length < 7) {
      setPendingUdhaar({
        isLoading: false,
        hasPending: false,
        total: 0,
        orders: [],
        customerDetails: null,
      });
      return;
    }

    // 1. Instant synchronous check against in-memory salesOrders
    const last7 = rawDigits.slice(-7);
    const localMatches = (salesOrders || []).filter((o) => {
      const oDigits = (o.phone || "").replace(/[^0-9]/g, "");
      const isMatch = oDigits.endsWith(last7) || oDigits.includes(last7);
      const hasBalance = Number(o.remainingBalance) > 0 && !o.settledInOrder;
      return isMatch && hasBalance;
    });

    if (localMatches.length > 0) {
      const localTotal = localMatches.reduce((s, o) => s + (Number(o.remainingBalance) || 0), 0);
      setPendingUdhaar({
        isLoading: false,
        hasPending: true,
        total: localTotal,
        orders: localMatches.map((o) => ({
          id: o.invoiceNo || o.id,
          invoiceNo: o.invoiceNo || o.id,
          date: o.date,
          time: o.time,
          shopName: o.shopName,
          shopkeeperName: o.shopkeeperName,
          petis: o.petis,
          netEggs: o.netEggs || o.totalEggs,
          totalAmount: o.totalAmount,
          paidAmount: o.paidAmount,
          remainingBalance: o.remainingBalance,
          paymentStatus: o.paymentStatus,
        })),
        customerDetails: {
          shopName: localMatches[0].shopName,
          shopkeeperName: localMatches[0].shopkeeperName,
          phone: localMatches[0].phone,
          area: localMatches[0].area,
        },
      });

      // Auto fill shop & customer details if currently blank
      setForm((prev) => ({
        ...prev,
        shopName: prev.shopName || localMatches[0].shopName || "",
        shopkeeperName: prev.shopkeeperName || localMatches[0].shopkeeperName || "",
        area: prev.area || localMatches[0].area || "",
      }));
    }

    // 2. Query MongoDB backend for full persistent records
    try {
      setPendingUdhaar((prev) => ({ ...prev, isLoading: true }));
      const res = await fetch(`/api/orders?pendingUdhaarPhone=${encodeURIComponent(rawDigits)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setPendingUdhaar({
            isLoading: false,
            hasPending: data.hasPendingUdhaar,
            total: data.totalPendingUdhaar || 0,
            orders: data.pendingOrders || [],
            customerDetails: data.customerDetails || null,
          });

          // Auto-fill customer profile details
          if (data.customerDetails) {
            setForm((prev) => ({
              ...prev,
              shopName: prev.shopName || data.customerDetails.shopName || "",
              shopkeeperName: prev.shopkeeperName || data.customerDetails.shopkeeperName || "",
              area: prev.area || data.customerDetails.area || "",
            }));
          }
        }
      }
    } catch (err) {
      console.warn("Failed to check pending udhaar:", err);
    } finally {
      setPendingUdhaar((prev) => ({ ...prev, isLoading: false }));
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      checkPhoneUdhaar(form.phone);
    }, 250);
    return () => clearTimeout(timer);
  }, [form.phone]);

  // 1 Tray = 30 Eggs; 1 Peti = 12 Trays = 360 Eggs
  const EGGS_PER_TRAY = 30;
  const petisCount = Number(form.petis) || 0;
  const traysCount = Number(form.trays) || 0;
  const khulayAndayCount = Number(form.khulayAnday) || 0;
  const looseCount = traysCount * EGGS_PER_TRAY + khulayAndayCount;
  const grossEggs = petisCount * EGGS_PER_PETI + looseCount;
  const brokenCount = Math.min(grossEggs, Number(form.brokenEggs) || 0);
  const netEggs = Math.max(0, grossEggs - brokenCount);

  const petiRate = Number(form.ratePerPeti) || 0;
  const govtRate = Number(form.govtRatePerPeti) || 0;
  const singleEggRate = petiRate > 0 ? petiRate / EGGS_PER_PETI : 0;
  const trayRate = singleEggRate * EGGS_PER_TRAY; // Rate per tray = ratePerPeti / 12
  const traysAmount = Math.round(traysCount * trayRate);
  const khulayAndayAmount = Math.round(khulayAndayCount * singleEggRate);
  const currentEditorAmount = petisCount * petiRate + traysAmount + khulayAndayAmount;

  const currentEditorItem = {
    category: form.category || "",
    petis: petisCount,
    trays: traysCount,
    khulayAnday: khulayAndayCount,
    looseEggs: looseCount,
    grossEggs,
    brokenEggs: brokenCount,
    netEggs,
    govtRatePerPeti: govtRate || petiRate,
    ratePerPeti: petiRate,
    amount: currentEditorAmount,
  };

  // Effective bill items = added items + current editor (if non-empty, or if no items added yet)
  const effectiveItems =
    billItems.length === 0
      ? [currentEditorItem]
      : petisCount > 0 || looseCount > 0
      ? [...billItems, currentEditorItem]
      : billItems;

  const totalPetisCount = effectiveItems.reduce((s, i) => s + (Number(i.petis) || 0), 0);
  const totalTraysCount = effectiveItems.reduce((s, i) => s + (Number(i.trays) || 0), 0);
  const totalKhulayCount = effectiveItems.reduce((s, i) => s + (Number(i.khulayAnday) || 0), 0);
  const totalLooseCount = effectiveItems.reduce((s, i) => s + (Number(i.looseEggs) || 0), 0);
  const totalGrossEggs = effectiveItems.reduce((s, i) => s + (Number(i.grossEggs) || 0), 0);
  const totalBrokenCount = effectiveItems.reduce((s, i) => s + (Number(i.brokenEggs) || 0), 0);
  const totalNetEggs = effectiveItems.reduce((s, i) => s + (Number(i.netEggs) || 0), 0);
  const grossBill = effectiveItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);

  // Per business rule: Broken eggs are recorded for warehouse stock tracking, but NOT deducted from customer bill
  const brokenDeduction = 0;
  const totalBill = grossBill;

  // Previous balance and grand total math
  const previousUdhaarTotal = pendingUdhaar.hasPending ? pendingUdhaar.total : 0;
  const grandTotal = totalBill + previousUdhaarTotal;

  // Per-category available stock check across ALL effectiveItems
  // Salesmen sell ONLY from their own assigned stock; Admin direct sale uses Godam stock.
  const isSalesmanMode = activeSalesman?.role === "salesman";
  const categoryStockList = isSalesmanMode
    ? Array.isArray(salesmanStockSummary?.categoryStock)
      ? salesmanStockSummary.categoryStock
      : []
    : Array.isArray(stats?.categoryStock)
      ? stats.categoryStock
      : [];
  const hasCategoryStockData = isSalesmanMode
    ? salesmanStockSummary !== null
    : categoryStockList.length > 0;
  const selectedCatStock = categoryStockList.find(
    (c) => c.category?.toLowerCase() === (form.category || "").toLowerCase()
  );
  const alreadyInCartForSelectedCat = billItems
    .filter((i) => i.category?.toLowerCase() === (form.category || "").toLowerCase())
    .reduce((s, i) => s + (Number(i.grossEggs) || 0), 0);
  const rawAvailableCategoryEggs = selectedCatStock ? Number(selectedCatStock.availableEggs) || 0 : 0;
  const availableCategoryEggs = Math.max(0, rawAvailableCategoryEggs - alreadyInCartForSelectedCat);

  const requestedEggsByCat = {};
  for (const it of effectiveItems) {
    if (!it.category) continue;
    requestedEggsByCat[it.category] = (requestedEggsByCat[it.category] || 0) + (Number(it.grossEggs) || 0);
  }
  const outOfStockCatEntry = hasCategoryStockData
    ? Object.entries(requestedEggsByCat).find(([catName, reqEggs]) => {
        const info = categoryStockList.find(
          (c) => c.category?.toLowerCase() === catName.toLowerCase()
        );
        const avail = info ? Number(info.availableEggs) || 0 : 0;
        return reqEggs > avail;
      })
    : null;
  const isOutOfStock = Boolean(outOfStockCatEntry);

  const cartItemsTotal = billItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);

  // Helper to recompute paidAmount when quantity/rate fields change
  const getSyncedPaidAmount = (nextPetis, nextTrays, nextKhulay, nextRate, prevPaid, customCartTotal = cartItemsTotal) => {
    const tAmount = Math.round((Number(nextTrays) || 0) * ((Number(nextRate) || 0) / 12));
    const kAmount = Math.round((Number(nextKhulay) || 0) * ((Number(nextRate) || 0) / EGGS_PER_PETI));
    const editorTotal = Math.max(0, (Number(nextPetis) || 0) * (Number(nextRate) || 0) + tAmount + kAmount);
    const saleTotal = customCartTotal + editorTotal;
    if (paymentPreset === "full") return String(saleTotal + previousUdhaarTotal);
    if (paymentPreset === "current") return String(saleTotal);
    if (paymentPreset === "credit") return "0";
    return prevPaid;
  };

  const handleAddItemToBill = () => {
    if (petisCount === 0 && looseCount === 0) {
      alert("Please enter Petis, Trays, or Khulay Anday before adding to bill.");
      return;
    }
    if (hasCategoryStockData && form.category && grossEggs > availableCategoryEggs) {
      alert(
        `Insufficient stock for "${form.category}"! Remaining available: ${availableCategoryEggs.toLocaleString()} Eggs.`
      );
      return;
    }
    const nextCart = [...billItems, currentEditorItem];
    const nextCartTotal = nextCart.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    setBillItems(nextCart);
    setForm((prev) => ({
      ...prev,
      petis: "0",
      trays: "",
      khulayAnday: "",
      brokenEggs: "",
      paidAmount: getSyncedPaidAmount(0, 0, 0, prev.ratePerPeti, prev.paidAmount, nextCartTotal),
    }));
  };

  const handleRemoveBillItem = (idx) => {
    const nextCart = billItems.filter((_, i) => i !== idx);
    const nextCartTotal = nextCart.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    setBillItems(nextCart);
    setForm((prev) => ({
      ...prev,
      paidAmount: getSyncedPaidAmount(
        prev.petis,
        prev.trays,
        prev.khulayAnday,
        prev.ratePerPeti,
        prev.paidAmount,
        nextCartTotal
      ),
    }));
  };

  // Amount paid depends on preset or custom input
  const paid =
    paymentPreset === "full"
      ? grandTotal
      : paymentPreset === "current"
      ? totalBill
      : paymentPreset === "credit"
      ? 0
      : Number(form.paidAmount) || 0;

  const remainingBalance = Math.max(0, grandTotal - paid);

  const updatePetis = (newPetis) => {
    const validPetis = Math.max(0, newPetis);
    setForm((prev) => ({
      ...prev,
      petis: String(validPetis),
      paidAmount: getSyncedPaidAmount(
        validPetis,
        prev.trays,
        prev.khulayAnday,
        prev.ratePerPeti,
        prev.paidAmount
      ),
    }));
  };

  const handlePresetSelect = (preset) => {
    setPaymentPreset(preset);
    if (preset === "full") {
      setForm((prev) => ({ ...prev, paidAmount: String(grandTotal), paymentMode: "Cash" }));
    } else if (preset === "current") {
      setForm((prev) => ({ ...prev, paidAmount: String(totalBill), paymentMode: "Cash" }));
    } else if (preset === "credit") {
      setForm((prev) => ({ ...prev, paidAmount: "0", paymentMode: "Credit / Khata" }));
    }
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64 = reader.result;
        const uploadedUrl = await uploadShopImage(base64);
        setForm((prev) => ({
          ...prev,
          photoUrl: uploadedUrl,
          shopName: prev.shopName || "Photo Shop Entry",
        }));
        setIsUploading(false);
      };
      reader.readAsDataURL(file);
    } catch (err) {
      console.error("Upload error:", err);
      setIsUploading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.shopName && !form.photoUrl) {
      alert("Please enter Shop Name OR snap a shop signboard photo!");
      return;
    }

    if (totalPetisCount === 0 && totalLooseCount === 0) {
      alert("Please enter at least 1 Peti or loose eggs.");
      return;
    }

    if (isOutOfStock) {
      const [catName, reqEggs] = outOfStockCatEntry;
      alert(
        `Insufficient stock for "${catName}"! Requested: ${reqEggs.toLocaleString()} Eggs.`
      );
      return;
    }

    if (!paymentPreset) {
      alert("Please select a payment option (Full Wasooli, Today Bill, Full Udhaar, or Partial Pay).");
      return;
    }

    setShowConfirmModal(true);
  };

  const handleConfirmSaveOrder = async () => {
    setShowConfirmModal(false);
    setIsSubmitting(true);
    try {
      // Serial numbers start from 0001
      const orderId = String(salesOrders.length + 1).padStart(4, "0");
      const code = (form.shopName ? form.shopName.slice(0, 2) : "SP").toUpperCase();
      const status = remainingBalance <= 0 ? "Full Paid" : paid === 0 ? "Credit / Unpaid" : "Partial";

      const newOrder = {
        id: orderId,
        invoiceNo: orderId,
        code: code,
        salesmanId: activeSalesman?.id || "SM-1",
        salesmanName: activeSalesman?.name || "Muhammad Usman",
        shopName: form.shopName || "Shop Board Snap Entry",
        shopkeeperName: form.shopkeeperName || "Shopkeeper",
        phone: form.phone || "03001234567",
        area: form.area || activeSalesman?.route || "Market Route",
        hasPhoto: !!form.photoUrl,
        photoUrl: form.photoUrl,
        petis: totalPetisCount,
        trays: totalTraysCount,
        khulayAnday: totalKhulayCount,
        looseEggs: totalLooseCount,
        category: Array.from(new Set(effectiveItems.map((i) => i.category).filter(Boolean))).join(", "),
        items: effectiveItems,
        grossEggs: totalGrossEggs,
        brokenEggs: totalBrokenCount, // Toote hue anday
        netEggs: totalNetEggs,
        totalEggs: totalNetEggs, // Billable net eggs
        ratePerPeti: effectiveItems[0]?.ratePerPeti || petiRate,
        govtRatePerPeti: effectiveItems[0]?.govtRatePerPeti || govtRate || petiRate,
        ratePerEgg: (totalGrossEggs > 0 ? totalBill / totalGrossEggs : singleEggRate).toFixed(2),
        brokenDeduction: brokenDeduction,
        totalAmount: grandTotal,
        currentSaleAmount: totalBill,
        previousBalance: previousUdhaarTotal,
        grandTotal: grandTotal,
        previousOrdersUdhaar: pendingUdhaar.orders.map((o) => ({
          invoiceNo: o.invoiceNo,
          date: o.date,
          remainingBalance: o.remainingBalance,
          totalAmount: o.totalAmount,
          paidAmount: o.paidAmount,
        })),
        pendingOrderInvoices: pendingUdhaar.orders.map((o) => o.invoiceNo),
        paidAmount: paid,
        remainingBalance: remainingBalance,
        paymentStatus: status,
        paymentMode: form.paymentMode,
        date: getLocalDateString(),
        time: getLocalTimeString(),
        orderStatus: "Completed",
      };

      const saved = await addSaleOrder(newOrder);
      if (onOrderCreated) await onOrderCreated();
      openReceipt(saved || newOrder);

      // Reset Form for next sale
      setForm({
        entryMode: "manual",
        shopName: "",
        shopkeeperName: "",
        phone: "",
        area: "",
        photoUrl: null,
        category: (() => {
          const resetCatName = form.category || eggCategories[0]?.name || "Flore";
          return resetCatName;
        })(),
        petis: "1",
        trays: "",
        khulayAnday: "",
        brokenEggs: "",
        ...(() => {
          const resetGovtRate = String(Number(settings?.defaultGovtRate) || 7600);
          return {
            govtRatePerPeti: resetGovtRate,
            discountPerPeti: "",
            ratePerPeti: resetGovtRate,
            paymentMode: "Cash",
            paidAmount: "",
          };
        })(),
      });
      setBillItems([]);
      setPaymentPreset("");
      setSelectedCustomer(null);
      setShowSuggestions(false);
      setPendingUdhaar({
        isLoading: false,
        hasPending: false,
        total: 0,
        orders: [],
        customerDetails: null,
      });
      setShowUdhaarDetails(false);
    } catch (err) {
      console.error("Order submit error:", err);
      alert(err?.message || "Error saving sale order. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Render suggestions dropdown below active input
  const renderSuggestionsDropdown = (field) => {
    if (!showSuggestions || activeSuggestionField !== field) return null;
    const currentText = form[field] || "";
    if (currentText.trim().length < 1) return null;

    const matches = getSuggestions(field, currentText);

    // If no matches found, prompt to create new customer
    if (matches.length === 0) {
      return (
        <div className="absolute z-40 left-0 right-0 mt-1 bg-white rounded-2xl border-2 border-amber-400 shadow-2xl overflow-hidden animate-in fade-in duration-150 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span className="font-semibold">Koi saved customer nahi mila</span>
            <span className="text-[11px] text-amber-800 font-bold max-w-[120px] truncate">"{currentText}"</span>
          </div>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              setCustomerModalPrefill({
                shopName: field === "shopName" ? currentText : form.shopName || "",
                shopkeeperName: field === "shopkeeperName" ? currentText : form.shopkeeperName || "",
                phone: field === "phone" ? currentText : form.phone || "",
                area: form.area || activeSalesman?.route || "",
              });
              setIsAddCustomerModalOpen(true);
              setShowSuggestions(false);
            }}
            className="w-full py-2 px-3 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Naya Customer Add Karein (+ Add)</span>
          </button>
        </div>
      );
    }

    return (
      <div className="absolute z-40 left-0 right-0 mt-1 bg-white rounded-2xl border-2 border-amber-400 shadow-2xl overflow-hidden animate-in fade-in duration-150">
        <div className="px-3 py-1.5 bg-amber-50 border-b border-amber-200/80 flex items-center justify-between text-[11px] font-bold text-amber-900">
          <span className="flex items-center gap-1.5">
            <Store className="w-3.5 h-3.5 text-amber-700" />
            <span>Matching Customers ({matches.length})</span>
          </span>
          {isSearchingCust && <Loader2 className="w-3 h-3 animate-spin text-amber-700" />}
          <span className="text-[10px] text-amber-700/80">Tap to select & auto-fill</span>
        </div>

        <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
          {matches.map((cust) => {
            const hasUdhaar = Number(cust.pendingUdhaar) > 0;
            return (
              <button
                key={cust.id || cust._id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelectCustomer(cust);
                }}
                className="w-full text-left p-2.5 hover:bg-amber-50/70 active:bg-amber-100 transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-xl bg-amber-100 text-amber-900 font-bold flex items-center justify-center shrink-0 mt-0.5">
                    <Store className="w-3.5 h-3.5 text-amber-700" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-black text-slate-900 truncate">
                      {cust.shopName}
                    </h4>
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-slate-500 mt-0.5">
                      <span className="font-semibold text-slate-700">
                        {cust.shopkeeperName || "Customer"}
                      </span>
                      <span>•</span>
                      <span className="font-mono text-slate-700 font-bold">{cust.phone}</span>
                      {cust.area && (
                        <>
                          <span>•</span>
                          <span className="text-slate-400 truncate max-w-[100px]">
                            {cust.area}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  {hasUdhaar ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-black border border-red-200">
                      ⚠️ Rs. {Number(cust.pendingUdhaar).toLocaleString()}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-bold border border-emerald-200">
                      <Check className="w-2.5 h-2.5 text-emerald-600" />
                      <span>Clear</span>
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Quick Add New Customer Option at Bottom */}
        <div className="p-2 bg-slate-50 border-t border-slate-200">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              setCustomerModalPrefill({
                shopName: field === "shopName" ? currentText : form.shopName || "",
                shopkeeperName: field === "shopkeeperName" ? currentText : form.shopkeeperName || "",
                phone: field === "phone" ? currentText : form.phone || "",
                area: form.area || activeSalesman?.route || "",
              });
              setIsAddCustomerModalOpen(true);
              setShowSuggestions(false);
            }}
            className="w-full py-1.5 px-2.5 rounded-xl bg-white border border-amber-300 hover:bg-amber-50 text-slate-900 font-bold text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5 text-amber-700" />
            <span>Naya Customer Add Karein (+ Add New)</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      <form
        onSubmit={handleSubmit}
        className={
          variant === "desktop"
            ? "grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
            : "space-y-4"
        }
      >
      <div className={variant === "desktop" ? "lg:col-span-7 space-y-4" : "space-y-4"}>
      {/* =========================================================================
          STEP 1: SHOP & CUSTOMER INFORMATION
          ========================================================================= */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs space-y-3">
        {/* Clean Header: Title + Add Customer */}
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center shrink-0">
              1
            </span>
            <h3 className="font-extrabold text-sm text-slate-900">
              Customer Details
            </h3>
          </div>

          <button
            type="button"
            onClick={() => {
              setCustomerModalPrefill({
                shopName: form.shopName || "",
                shopkeeperName: form.shopkeeperName || "",
                phone: form.phone || "",
                area: form.area || activeSalesman?.route || "",
              });
              setIsAddCustomerModalOpen(true);
            }}
            className="px-2.5 py-1.5 text-xs font-bold rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 flex items-center gap-1.5 shadow-xs transition-transform active:scale-95 cursor-pointer shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>+ Customer</span>
          </button>
        </div>

        {/* Entry Mode Switcher Tab */}
        <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl text-xs font-bold text-slate-600">
          <button
            type="button"
            onClick={() => setForm({ ...form, entryMode: "manual" })}
            className={`py-1.5 rounded-lg transition-all text-center cursor-pointer ${
              form.entryMode === "manual"
                ? "bg-white text-slate-900 shadow-xs font-black"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            Type Details
          </button>
          <button
            type="button"
            onClick={() => setForm({ ...form, entryMode: "photo" })}
            className={`py-1.5 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              form.entryMode === "photo"
                ? "bg-white text-teal-800 shadow-xs font-black"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Camera Snap</span>
          </button>
        </div>

        {form.entryMode === "manual" ? (
            <div className="space-y-3" ref={suggestionContainerRef}>
              {/* Selected Customer Banner */}
              {selectedCustomer && (
                <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200 flex items-center justify-between gap-2 text-xs animate-in fade-in">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold text-amber-950 truncate">
                      Selected:{" "}
                      <strong className="font-black text-slate-900">
                        {selectedCustomer.shopName}
                      </strong>{" "}
                      ({selectedCustomer.phone})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCustomer(null)}
                    className="text-[11px] font-bold text-slate-500 hover:text-red-600 px-2 py-0.5 rounded hover:bg-white transition-colors cursor-pointer shrink-0"
                  >
                    Clear Selection
                  </button>
                </div>
              )}

              {/* Shop Name Input with Autocomplete */}
              <div className="relative">
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Shop Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Al-Madina Super Store"
                  value={form.shopName}
                  onFocus={() => {
                    setActiveSuggestionField("shopName");
                    setShowSuggestions(true);
                  }}
                  onChange={(e) => {
                    setForm({ ...form, shopName: e.target.value });
                    setActiveSuggestionField("shopName");
                    setShowSuggestions(true);
                    if (selectedCustomer && selectedCustomer.shopName !== e.target.value) {
                      setSelectedCustomer(null);
                    }
                  }}
                  className="w-full text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:bg-white"
                />
                {renderSuggestionsDropdown("shopName")}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Customer / Owner Name with Autocomplete */}
                <div className="relative">
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Haji Abdul"
                    value={form.shopkeeperName}
                    onFocus={() => {
                      setActiveSuggestionField("shopkeeperName");
                      setShowSuggestions(true);
                    }}
                    onChange={(e) => {
                      setForm({ ...form, shopkeeperName: e.target.value });
                      setActiveSuggestionField("shopkeeperName");
                      setShowSuggestions(true);
                    }}
                    className="w-full text-xs bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:bg-white"
                  />
                  {renderSuggestionsDropdown("shopkeeperName")}
                </div>

                {/* WhatsApp / Phone with Autocomplete & Udhaar badge */}
                <div className="relative">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700 block">
                      Phone / WhatsApp *
                    </label>
                    {pendingUdhaar.hasPending && (
                      <span className="text-[10px] font-black text-red-600 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">
                        Udhaar: Rs. {pendingUdhaar.total.toLocaleString()}
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type="tel"
                      required
                      placeholder="03001234567"
                      value={form.phone}
                      onFocus={() => {
                        setActiveSuggestionField("phone");
                        setShowSuggestions(true);
                      }}
                      onChange={(e) => {
                        setForm({ ...form, phone: e.target.value });
                        setActiveSuggestionField("phone");
                        setShowSuggestions(true);
                      }}
                      onBlur={() => checkPhoneUdhaar(form.phone)}
                      className="w-full text-xs font-medium bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:bg-white"
                    />
                    {pendingUdhaar.isLoading && (
                      <Loader2 className="w-4 h-4 animate-spin text-teal-700 absolute right-3 top-1/2 -translate-y-1/2" />
                    )}
                  </div>
                  {renderSuggestionsDropdown("phone")}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Area / Address
                </label>
                <input
                  type="text"
                  placeholder="e.g. Shop # 12, Main Bazar"
                  value={form.area}
                  onChange={(e) => setForm({ ...form, area: e.target.value })}
                  className="w-full text-xs bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:bg-white"
                />
              </div>
            </div>
          ) : (
          /* Camera Signboard Upload */
          <div className="space-y-3">
            <div className="p-4 bg-slate-50 rounded-2xl border-2 border-dashed border-teal-300 text-center">
              {form.photoUrl ? (
                <div className="space-y-2">
                  <div className="relative rounded-xl overflow-hidden max-h-40 w-full bg-slate-900 shadow-inner">
                    <img
                      src={form.photoUrl}
                      alt="Captured Shop Board"
                      className="w-full h-40 object-cover"
                    />
                    <span className="absolute bottom-2 left-2 bg-slate-900/90 text-amber-300 text-[11px] px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 shadow-sm">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      Signboard Photo Attached
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, photoUrl: null })}
                    className="text-xs text-red-600 font-bold hover:underline cursor-pointer"
                  >
                    Remove & Re-take Photo
                  </button>
                </div>
              ) : (
                <div className="py-3">
                  <div className="w-12 h-12 rounded-2xl bg-teal-100 text-teal-800 flex items-center justify-center mx-auto mb-2 shadow-xs">
                    <Camera className="w-6 h-6" />
                  </div>
                  <h4 className="text-xs font-bold text-slate-800">
                    Snap Shop Signboard Photo
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Fast logging option for field salesmen on bike/van
                  </p>

                  <label className="mt-3 px-4 py-2.5 rounded-xl bg-teal-800 text-white text-xs font-bold shadow-md hover:bg-teal-900 cursor-pointer inline-flex items-center gap-2 transition-all">
                    <Camera className="w-4 h-4" />
                    <span>{isUploading ? "Uploading..." : "Open Camera / Take Photo"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      disabled={isUploading}
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              )}
            </div>

            <div className="relative">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-slate-700 block">
                  Shopkeeper WhatsApp Number *
                </label>
                {pendingUdhaar.hasPending && (
                  <span className="text-[10px] font-black text-red-600 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">
                    Udhaar: Rs. {pendingUdhaar.total.toLocaleString()}
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  type="tel"
                  required
                  placeholder="03001234567"
                  value={form.phone}
                  onFocus={() => {
                    setActiveSuggestionField("phone");
                    setShowSuggestions(true);
                  }}
                  onChange={(e) => {
                    setForm({ ...form, phone: e.target.value });
                    setActiveSuggestionField("phone");
                    setShowSuggestions(true);
                  }}
                  onBlur={() => checkPhoneUdhaar(form.phone)}
                  className="w-full text-xs font-medium bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
                {pendingUdhaar.isLoading && (
                  <Loader2 className="w-4 h-4 animate-spin text-teal-700 absolute right-3 top-1/2 -translate-y-1/2" />
                )}
              </div>
              {renderSuggestionsDropdown("phone")}
            </div>
          </div>
        )}

        {/* PENDING UDHAAR AUTO-ALERT & BREAKDOWN */}
        {pendingUdhaar.isLoading && (
          <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs flex items-center gap-2 text-amber-800">
            <Loader2 className="w-4 h-4 animate-spin text-amber-600 shrink-0" />
            <span className="font-semibold">Checking shop previous udhaar records...</span>
          </div>
        )}

        {pendingUdhaar.hasPending && (
          <div className="mt-3 rounded-2xl bg-amber-50/70 border border-amber-200/90 p-3.5 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-300 text-amber-900 flex items-center justify-center shrink-0">
                  <History className="w-4 h-4 text-amber-800" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-800">
                      Previous Udhaar (Baqaya)
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200/80 text-amber-950 border border-amber-300">
                      {pendingUdhaar.orders.length} Unpaid {pendingUdhaar.orders.length > 1 ? "Bills" : "Bill"}
                    </span>
                  </div>
                  <p className="text-sm font-black text-red-600 mt-0.5">
                    Rs. {pendingUdhaar.total.toLocaleString()}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowUdhaarDetails((prev) => !prev)}
                className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-[11px] font-bold flex items-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer"
              >
                <span>{showUdhaarDetails ? "Hide" : "View"}</span>
                {showUdhaarDetails ? <ChevronUp className="w-3.5 h-3.5 text-slate-500" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-500" />}
              </button>
            </div>

            {/* EXPANDED PENDING INVOICES LIST */}
            {showUdhaarDetails && (
              <div className="pt-2.5 border-t border-amber-200/70 space-y-2">
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                  {pendingUdhaar.orders.map((ord) => (
                    <div
                      key={ord.id}
                      className="p-2.5 bg-white rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between text-xs hover:border-amber-300 transition-colors"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded text-[11px]">
                            #{ord.invoiceNo || ord.id}
                          </span>
                          <span className="text-[11px] text-slate-500">{ord.date}</span>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {ord.petis} Petis • Bill: Rs. {Number(ord.totalAmount).toLocaleString()} • Paid: Rs. {Number(ord.paidAmount).toLocaleString()}
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 font-semibold block uppercase tracking-wider">Due Udhaar</span>
                        <strong className="text-red-600 font-black text-xs">
                          Rs. {Number(ord.remainingBalance).toLocaleString()}
                        </strong>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* =========================================================================
          STEP 2: EGG QUANTITY & PRICING
          ========================================================================= */}
      <div className="bg-amber-50/60 p-4 rounded-2xl border border-amber-200/90 shadow-xs space-y-3.5">
        <div className="flex items-center justify-between pb-2 border-b border-amber-200/60">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-slate-900 text-amber-400 font-black text-xs flex items-center justify-center shrink-0">
              2
            </span>
            <h3 className="font-extrabold text-sm text-slate-900">
              Quantity & Pricing
            </h3>
          </div>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 border border-amber-300">
            1 Peti = {EGGS_PER_PETI} Eggs
          </span>
        </div>

        {/* Egg Category Selector (Internal Admin Record Only - Not on Invoice) */}
        <div className="bg-white p-3 rounded-xl border border-amber-200/80 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-800">
              Egg Category
            </label>
            {hasCategoryStockData && form.category ? (
              <span
                className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                  availableCategoryEggs > 0
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                    : "bg-red-50 text-red-700 border-red-200"
                }`}
              >
                {availableCategoryEggs > 0
                  ? `${isSalesmanMode ? "My Stock" : "Stock"}: ${breakdownEggs(availableCategoryEggs, EGGS_PER_PETI).shortLabel} (${availableCategoryEggs.toLocaleString()} Eggs)`
                  : isSalesmanMode
                    ? "No Assigned Stock (0 Eggs)"
                    : "Out of Stock (0 Eggs)"}
              </span>
            ) : (
              <span className="text-[10px] text-slate-400 font-medium">
                Admin record only
              </span>
            )}
          </div>
          <select
            value={form.category}
            onChange={(e) => {
              const selectedName = e.target.value;
              const nextGovt = String(Number(settings?.defaultGovtRate) || 7600);
              setForm((prev) => ({
                ...prev,
                category: selectedName,
                govtRatePerPeti: nextGovt,
                discountPerPeti: "",
                ratePerPeti: nextGovt,
                paidAmount: getSyncedPaidAmount(
                  prev.petis,
                  prev.trays,
                  prev.khulayAnday,
                  nextGovt,
                  prev.paidAmount
                ),
              }));
            }}
            className="w-full text-xs font-bold text-slate-900 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:bg-white"
          >
            {eggCategories.map((cat) => {
              const catInfo = categoryStockList.find(
                (c) => c.category?.toLowerCase() === cat.name.toLowerCase()
              );
              const catBd = catInfo ? breakdownEggs(catInfo.availableEggs, EGGS_PER_PETI) : null;
              return (
                <option key={cat.name} value={cat.name}>
                  {cat.name}
                  {catBd
                    ? ` (${catBd.shortLabel} / ${catInfo.availableEggs} Eggs)`
                    : isSalesmanMode
                      ? " (0P / 0 Eggs)"
                      : ""}
                </option>
              );
            })}
          </select>
          {isOutOfStock && (
            <p className="text-[11px] font-bold text-red-600 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
              ⚠️ {isSalesmanMode ? "Aapka assigned stock kam hai!" : "Stock kam hai!"} &quot;{form.category}&quot; mein sirf {availableCategoryEggs.toLocaleString()} Eggs available hain (Requested: {grossEggs.toLocaleString()} Eggs). Bill save nahi hoga.
            </p>
          )}
        </div>

        {/* Petis Touch Stepper */}
        <div>
          <div className="flex items-center justify-between mb-1.5 text-xs">
            <span className="font-bold text-slate-800">Peti Quantity</span>
            <span className="font-extrabold text-amber-900">
              {petisCount * EGGS_PER_PETI} Eggs
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => updatePetis(Number(form.petis) - 1)}
              className="w-13 h-12 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-2xl font-black text-slate-700 flex items-center justify-center active:scale-95 transition-all shadow-xs cursor-pointer shrink-0"
            >
              -
            </button>

            <div className="flex-1 relative">
              <input
                type="number"
                min="0"
                value={form.petis}
                onChange={(e) => {
                  const raw = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    petis: raw,
                    ...(raw !== "" && {
                      paidAmount: getSyncedPaidAmount(raw, prev.trays, prev.khulayAnday, prev.ratePerPeti, prev.paidAmount),
                    }),
                  }));
                }}
                onBlur={(e) => {
                  if (e.target.value === "" || Number(e.target.value) < 0) {
                    setForm((prev) => ({ ...prev, petis: "0" }));
                  }
                }}
                className="w-full text-center font-black text-2xl bg-white border border-amber-400 rounded-xl h-12 text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-inner"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                Petis
              </span>
            </div>

            <button
              type="button"
              onClick={() => updatePetis(Number(form.petis) + 1)}
              className="w-13 h-12 rounded-xl bg-amber-400 hover:bg-amber-500 text-2xl font-black text-slate-950 flex items-center justify-center active:scale-95 transition-all shadow-xs cursor-pointer shrink-0"
            >
              +
            </button>
          </div>

          {/* Quick Peti Preset Chips with hidden scrollbar */}
          <div className="flex items-center gap-1.5 mt-2 overflow-x-auto no-scrollbar pb-0.5">
            {[1, 2, 3, 5, 8, 10, 15].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => updatePetis(num)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all shrink-0 cursor-pointer ${
                  String(form.petis) === String(num)
                    ? "bg-slate-900 text-amber-300 border-slate-900 shadow-xs"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {num} Peti
              </button>
            ))}
          </div>
        </div>

        {/* Trays Input */}
        <div className="pt-2.5 border-t border-amber-200/70">
          <div className="flex items-center justify-between mb-1.5 text-xs">
            <span className="font-bold text-slate-800">
              Extra Trays (Loose Eggs)
            </span>
            <span className="text-[11px] text-slate-500 font-semibold">
              {traysCount > 0 ? `${traysCount * 30} Eggs (Rs. ${traysAmount.toLocaleString()})` : "1 Tray = 30 Eggs"}
            </span>
          </div>
          <div className="flex gap-2 items-center">
            <div className="relative w-28 shrink-0">
              <input
                type="number"
                min="0"
                placeholder="0"
                value={form.trays}
                onChange={(e) => {
                  const raw = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    trays: raw,
                    ...(raw !== "" && {
                      paidAmount: getSyncedPaidAmount(prev.petis, raw, prev.khulayAnday, prev.ratePerPeti, prev.paidAmount),
                    }),
                  }));
                }}
                onBlur={(e) => { if (e.target.value === "") setForm((p) => ({ ...p, trays: "" })); }}
                className="w-full text-center text-sm font-black text-slate-900 bg-white border border-slate-300 rounded-xl px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 pointer-events-none">
                Trays
              </span>
            </div>

            {/* Quick Tray Presets */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 flex-1">
              {[1, 2, 3, 4, 6].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setForm((prev) => ({
                      ...prev,
                      trays: String(t),
                      paidAmount: getSyncedPaidAmount(prev.petis, t, prev.khulayAnday, prev.ratePerPeti, prev.paidAmount),
                    }));
                  }}
                  className={`px-2.5 py-2 rounded-xl text-xs font-bold border transition-colors shrink-0 cursor-pointer ${
                    String(form.trays) === String(t)
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {t} {t === 6 ? "Half Peti" : t > 1 ? "Trays" : "Tray"}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Khulay Anday (Individual Loose Eggs) */}
        <div className="bg-white p-3 rounded-xl border border-slate-200/90 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <label className="text-xs font-bold text-slate-800 block">
              Khulay Anday (Loose Eggs)
            </label>
            <span className="text-[10px] text-slate-500 block">
              {khulayAndayCount > 0
                ? `${khulayAndayCount} Eggs = Rs. ${khulayAndayAmount.toLocaleString()}`
                : "Extra single eggs (1–29)"}
            </span>
          </div>

          <div className="w-24 shrink-0">
            <input
              type="number"
              min="0"
              placeholder="0"
              value={form.khulayAnday}
              onChange={(e) => {
                const raw = e.target.value;
                setForm((prev) => ({
                  ...prev,
                  khulayAnday: raw,
                  paidAmount: getSyncedPaidAmount(prev.petis, prev.trays, raw, prev.ratePerPeti, prev.paidAmount),
                }));
              }}
              onBlur={(e) => { if (e.target.value === "") setForm((p) => ({ ...p, khulayAnday: "" })); }}
              className="w-full text-center text-xs font-black bg-slate-50 border border-slate-300 rounded-xl py-2 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:bg-white"
            />
          </div>
        </div>

        {/* Pricing / Rates Section: Clean Govt Rate vs Given Rate */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-900 uppercase tracking-wide">
              Rate per Peti
            </span>
            {govtRate > 0 && petiRate > 0 && govtRate > petiRate && (
              <span className="text-[11px] font-black text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                Discount: Rs. {(govtRate - petiRate).toLocaleString()} / Peti
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {/* Government Rate */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600 block">
                Govt Rate (Rs)
              </label>
              <input
                type="number"
                min="0"
                placeholder="7600"
                value={form.govtRatePerPeti}
                onChange={(e) => {
                  const rawGovt = e.target.value;
                  const newGovt = Number(rawGovt) || 0;
                  const disc = Math.max(0, Number(form.discountPerPeti) || 0);
                  const newRate = String(Math.max(0, newGovt - disc));
                  setForm((prev) => ({
                    ...prev,
                    govtRatePerPeti: rawGovt,
                    ratePerPeti: newRate,
                    paidAmount: getSyncedPaidAmount(
                      prev.petis,
                      prev.trays,
                      prev.khulayAnday,
                      newRate,
                      prev.paidAmount
                    ),
                  }));
                }}
                className="w-full text-xs font-bold text-slate-700 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:bg-white"
              />
              <span className="text-[10px] text-slate-400 font-medium block">
                Rs. {(govtRate > 0 ? govtRate / EGGS_PER_PETI : 0).toFixed(2)} / egg
              </span>
            </div>

            {/* Give Discount / Peti */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-amber-800 block">
                Give Discount (Rs)
              </label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={form.discountPerPeti}
                onChange={(e) => {
                  const rawDisc = e.target.value;
                  const disc = Math.max(0, Number(rawDisc) || 0);
                  const newRate = String(Math.max(0, govtRate - disc));
                  setForm((prev) => ({
                    ...prev,
                    discountPerPeti: rawDisc,
                    ratePerPeti: newRate,
                    paidAmount: getSyncedPaidAmount(
                      prev.petis,
                      prev.trays,
                      prev.khulayAnday,
                      newRate,
                      prev.paidAmount
                    ),
                  }));
                }}
                className="w-full text-xs font-black text-amber-900 bg-amber-50/70 border border-amber-300 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:bg-white"
              />
              <span className="text-[10px] text-amber-700 font-semibold block">
                {govtRate > petiRate && petisCount > 0
                  ? `Total: -Rs. ${((govtRate - petiRate) * petisCount).toLocaleString()}`
                  : "Auto-updates Given Rate"}
              </span>
            </div>

            {/* Given Rate / Deal Rate (Hisab kitab isi par hoga) */}
            <div className="space-y-1 col-span-2 sm:col-span-1">
              <label className="text-xs font-extrabold text-slate-950 block">
                Given Rate (Rs) *
              </label>
              <input
                type="number"
                required
                min="0"
                placeholder="7300"
                value={form.ratePerPeti}
                onChange={(e) => {
                  const raw = e.target.value;
                  const newRate = Number(raw) || 0;
                  const newDisc = govtRate > newRate ? String(govtRate - newRate) : "";
                  setForm((prev) => ({
                    ...prev,
                    ratePerPeti: raw,
                    discountPerPeti: newDisc,
                    paidAmount: getSyncedPaidAmount(prev.petis, prev.trays, prev.khulayAnday, raw, prev.paidAmount),
                  }));
                }}
                onBlur={(e) => { if (e.target.value === "") setForm((p) => ({ ...p, ratePerPeti: "0" })); }}
                className="w-full text-xs font-black text-slate-950 bg-white border-2 border-emerald-500 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <span className="text-[10px] font-bold text-emerald-700 block">
                Rs. {(petiRate > 0 ? petiRate / EGGS_PER_PETI : 0).toFixed(2)} / egg (Bill)
              </span>
            </div>
          </div>
        </div>

        {/* Broken Eggs: Clean & Compact Row */}
        <div className="bg-white p-3 rounded-xl border border-slate-200/90 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <label className="text-xs font-bold text-slate-700 block">
              Broken Eggs (Toote Anday)
            </label>
            <span className="text-[10px] text-slate-400 block">
              Warehouse record only (no bill deduction)
            </span>
          </div>

          <div className="w-24 shrink-0">
            <input
              type="number"
              min="0"
              placeholder="0"
              value={form.brokenEggs}
              onChange={(e) => setForm({ ...form, brokenEggs: e.target.value })}
              onBlur={(e) => { if (e.target.value === "") setForm((p) => ({ ...p, brokenEggs: "" })); }}
              className="w-full text-center text-xs font-black bg-slate-50 border border-slate-300 rounded-xl py-2 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:bg-white"
            />
          </div>
        </div>

        {/* Add Item to Bill Button (for multi-category bills) */}
        <button
          type="button"
          onClick={handleAddItemToBill}
          className="w-full py-2.5 px-3 rounded-xl bg-white hover:bg-amber-100 text-slate-900 border-2 border-dashed border-amber-400 font-black text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <span>+ Add Item to Bill (Aur Category / Item Shamil Karein)</span>
        </button>

        {/* Added Bill Items List */}
        {billItems.length > 0 && (
          <div className="bg-white p-3 rounded-2xl border border-slate-200 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-black text-slate-900">
                Bill Items ({billItems.length})
              </span>
              <span className="font-bold text-emerald-700">
                Rs. {cartItemsTotal.toLocaleString()}
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {billItems.map((it, idx) => (
                <div key={idx} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-extrabold text-slate-900 block truncate">
                      {it.category || "Item"}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {it.petis > 0 ? `${it.petis}P` : ""}
                      {it.trays > 0 ? `${it.petis > 0 ? " + " : ""}${it.trays}T` : ""}
                      {it.khulayAnday > 0 ? `${it.petis > 0 || it.trays > 0 ? " + " : ""}${it.khulayAnday}E` : ""}
                      {" "}• @ Rs. {Number(it.ratePerPeti).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <strong className="text-slate-900 font-black">
                      Rs. {Number(it.amount).toLocaleString()}
                    </strong>
                    <button
                      type="button"
                      onClick={() => handleRemoveBillItem(idx)}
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
      </div>
      </div>

      <div className={variant === "desktop" ? "lg:col-span-5 space-y-4 lg:sticky lg:top-6" : "space-y-4"}>
        {/* Live Calculation Summary Strip */}
        <div className="bg-slate-900 text-white p-4 rounded-2xl space-y-2 shadow-md">
          <div className="flex justify-between items-center text-xs text-slate-300">
            <span>Total Eggs ({effectiveItems.length} {effectiveItems.length > 1 ? "Items" : "Item"}):</span>
            <span className="font-bold text-white">
              {totalGrossEggs.toLocaleString()} Eggs
              {totalTraysCount > 0 ? ` (${totalPetisCount}P + ${totalTraysCount}T)` : ` (${totalPetisCount} Peti)`}
            </span>
          </div>

          <div className="flex justify-between items-center text-xs text-slate-300">
            <span>Today's Sale Bill:</span>
            <span className="font-black text-white text-sm">
              Rs. {totalBill.toLocaleString()}
            </span>
          </div>

          {pendingUdhaar.hasPending && (
            <div className="flex justify-between items-center text-xs text-amber-300 pt-1.5 border-t border-slate-800">
              <span className="font-bold">Previous Udhaar:</span>
              <span className="font-black text-sm text-red-400">
                + Rs. {pendingUdhaar.total.toLocaleString()}
              </span>
            </div>
          )}

          <div className="flex justify-between items-center pt-2 border-t border-slate-800">
            <span className="font-black text-amber-400 text-sm">Grand Total (Kul Wasooli):</span>
            <span className="text-xl font-black text-amber-400">
              Rs. {grandTotal.toLocaleString()}
            </span>
          </div>
        </div>
      {/* =========================================================================
          STEP 3: PAYMENT & KHATA (UDHAAR)
          ========================================================================= */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs space-y-3.5">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-emerald-600 text-white font-black text-xs flex items-center justify-center shrink-0">
              3
            </span>
            <h3 className="font-extrabold text-sm text-slate-900">
              Payment & Khata
            </h3>
          </div>
          {pendingUdhaar.hasPending && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-red-100 text-red-800 border border-red-300">
              Includes Udhaar
            </span>
          )}
        </div>

        {/* Quick-Tap Shortcut Buttons */}
        <div className={`grid gap-2 ${pendingUdhaar.hasPending ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
          <button
            type="button"
            onClick={() => handlePresetSelect("full")}
            className={`py-2 px-2 rounded-xl text-xs font-black flex flex-col items-center gap-1 border transition-all cursor-pointer ${
              paymentPreset === "full"
                ? "bg-slate-900 text-amber-300 border-slate-900 shadow-xs"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            }`}
          >
            <span>Full Wasooli</span>
            <span className={`text-[10px] font-bold ${paymentPreset === "full" ? "text-amber-200" : "text-slate-500"}`}>
              Rs. {grandTotal.toLocaleString()}
            </span>
          </button>

          {pendingUdhaar.hasPending && (
            <button
              type="button"
              onClick={() => handlePresetSelect("current")}
              className={`py-2 px-2 rounded-xl text-xs font-black flex flex-col items-center gap-1 border transition-all cursor-pointer ${
                paymentPreset === "current"
                  ? "bg-blue-700 text-white border-blue-700 shadow-xs"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
              }`}
            >
              <span>Today Bill</span>
              <span className={`text-[10px] font-bold ${paymentPreset === "current" ? "text-blue-200" : "text-slate-500"}`}>
                Rs. {totalBill.toLocaleString()}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handlePresetSelect("credit")}
            className={`py-2 px-2 rounded-xl text-xs font-black flex flex-col items-center gap-1 border transition-all cursor-pointer ${
              paymentPreset === "credit"
                ? "bg-red-600 text-white border-red-600 shadow-xs"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            }`}
          >
            <span>Full Udhaar</span>
            <span className={`text-[10px] font-bold ${paymentPreset === "credit" ? "text-red-200" : "text-slate-500"}`}>
              Rs. 0 Paid
            </span>
          </button>

          <button
            type="button"
            onClick={() => handlePresetSelect("custom")}
            className={`py-2 px-2 rounded-xl text-xs font-black flex flex-col items-center gap-1 border transition-all cursor-pointer ${
              paymentPreset === "custom"
                ? "bg-amber-400 text-slate-950 border-amber-400 shadow-xs"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            }`}
          >
            <span>Partial Pay</span>
            <span className={`text-[10px] font-bold ${paymentPreset === "custom" ? "text-slate-900" : "text-slate-500"}`}>
              Custom
            </span>
          </button>
        </div>

        {/* Custom Payment Amount Input */}
        {paymentPreset === "custom" && (
          <div className="space-y-1.5 p-3 rounded-xl bg-amber-50 border border-amber-200">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 block">
                Cash Received (Rs)
              </label>
              <span className="text-[10px] text-slate-500 font-semibold">Max: Rs. {grandTotal.toLocaleString()}</span>
            </div>
            <input
              type="number"
              min="0"
              max={grandTotal}
              placeholder="0"
              value={form.paidAmount}
              onChange={(e) => setForm({ ...form, paidAmount: e.target.value })}
              onBlur={(e) => { if (e.target.value === "") setForm((p) => ({ ...p, paidAmount: "0" })); }}
              className="w-full text-base font-black text-slate-900 bg-white border border-amber-400 rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
        )}

        {/* Balance Status Card */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-500 block font-semibold">
              Remaining Udhaar:
            </span>
            <strong
              className={`text-lg font-black ${
                remainingBalance > 0 ? "text-red-600" : "text-emerald-700"
              }`}
            >
              Rs. {remainingBalance.toLocaleString()}
            </strong>
          </div>

          <span
            className={`text-xs font-extrabold px-3 py-1.5 rounded-xl ${
              remainingBalance <= 0
                ? "bg-emerald-100 text-emerald-800"
                : paid === 0
                ? "bg-red-100 text-red-800"
                : "bg-amber-100 text-amber-900"
            }`}
          >
            {remainingBalance <= 0 ? "✓ Full Paid" : paid === 0 ? "Full Udhaar" : "Partial Paid"}
          </span>
        </div>
      </div>

      {/* =========================================================================
          BIG SUBMIT BUTTON
          ========================================================================= */}
      <button
        type="submit"
        disabled={isSubmitting || isUploading || isOutOfStock}
        className={`w-full py-4 rounded-2xl font-black text-base shadow-lg flex items-center justify-center gap-2 transition-all ${
          isOutOfStock
            ? "bg-red-100 text-red-700 border border-red-300 cursor-not-allowed shadow-none"
            : "bg-amber-400 hover:bg-amber-500 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed text-slate-950 shadow-amber-400/25 cursor-pointer"
        }`}
      >
        {isOutOfStock ? (
          <>
            <AlertTriangle className="w-5 h-5 text-red-600" />
            <span>Out of Stock — Cannot Create Bill</span>
          </>
        ) : isSubmitting ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin text-slate-950" />
            <span>Saving Sale & Generating Receipt...</span>
          </>
        ) : (
          <>
            <Receipt className="w-5 h-5 text-slate-950" />
            <span>Save Sale & View Thermal Receipt</span>
          </>
        )}
      </button>
      </div>
    </form>

    {/* Salesman Add Customer Modal */}
    <SalesmanNewCustomerModal
      isOpen={isAddCustomerModalOpen}
      onClose={() => setIsAddCustomerModalOpen(false)}
      activeSalesman={activeSalesman}
      prefill={customerModalPrefill}
      onCustomerAdded={(newCust) => {
        handleSelectCustomer(newCust);
      }}
    />

    {/* Bill Confirmation Popup (Yes / No) */}
    {showConfirmModal && (
      <div
        onClick={() => setShowConfirmModal(false)}
        className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white w-full max-w-sm rounded-3xl shadow-2xl border border-slate-200 overflow-hidden"
        >
          <div className="bg-[#044E45] text-white p-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Receipt className="w-5 h-5 text-amber-400" />
              <h3 className="font-extrabold text-base">Confirm Bill</h3>
            </div>
            <button
              type="button"
              onClick={() => setShowConfirmModal(false)}
              className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-3 text-xs">
            <p className="font-bold text-slate-700 text-sm">
              Kya aap yeh bill save karna chahte hain?
            </p>

            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Shop:</span>
                <strong className="text-slate-900">{form.shopName || "Shop Photo Entry"}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Quantity:</span>
                <strong className="text-slate-900">
                  {totalPetisCount}P{totalTraysCount > 0 ? ` + ${totalTraysCount}T` : ""}{totalKhulayCount > 0 ? ` + ${totalKhulayCount}E` : ""} ({totalGrossEggs.toLocaleString()} Eggs)
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Grand Total:</span>
                <strong className="text-slate-950 font-black">Rs. {grandTotal.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Cash Paid:</span>
                <strong className="text-emerald-700 font-black">Rs. {paid.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between pt-1 border-t border-slate-200">
                <span className="text-slate-500 font-bold">Remaining Udhaar:</span>
                <strong className={remainingBalance > 0 ? "text-red-600 font-black" : "text-emerald-700 font-black"}>
                  Rs. {remainingBalance.toLocaleString()}
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs cursor-pointer"
              >
                No (Edit)
              </button>
              <button
                type="button"
                onClick={handleConfirmSaveOrder}
                className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md cursor-pointer"
              >
                Yes, Save Bill
              </button>
            </div>
          </div>
        </div>
      </div>
    )}
  </>
  );
}
