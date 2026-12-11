import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Order from "@/models/Order";
import User from "@/models/User";
import Customer from "@/models/Customer";
import StockInward from "@/models/StockInward";
import mongoose from "mongoose";
import { getLocalDateString, getLocalTimeString, getRelativeLocalDateString } from "@/lib/dateUtils";
import { computeSalesmanStockSummary } from "@/lib/salesmanStockHelper";
import { createWithUniqueSerial } from "@/lib/serialHelper";

const EGGS_PER_PETI = 360;

function resolveDateFilter(dateFilter, startDate, endDate, specificDate) {
  if (specificDate) {
    return { date: specificDate };
  }

  if (!dateFilter || dateFilter === "all") {
    return null;
  }

  const todayStr = getLocalDateString();

  if (dateFilter === "today") {
    return { date: todayStr };
  }

  if (dateFilter === "yesterday") {
    return { date: getRelativeLocalDateString(-1) };
  }

  if (dateFilter === "this_week" || dateFilter === "week" || dateFilter === "last_7_days") {
    return { date: { $gte: getRelativeLocalDateString(-6), $lte: todayStr } };
  }

  if (dateFilter === "this_month" || dateFilter === "month") {
    const firstDayStr = `${todayStr.slice(0, 8)}01`;
    return { date: { $gte: firstDayStr, $lte: todayStr } };
  }

  if (dateFilter === "custom" && startDate) {
    if (endDate) {
      return { date: { $gte: startDate, $lte: endDate } };
    }
    return { date: startDate };
  }

  return null;
}

export async function GET(req) {
  try {
    const conn = await connectDB();
    if (!conn) {
      return NextResponse.json({ success: true, count: 0, orders: [] });
    }

    const { searchParams } = new URL(req.url);
    const salesmanId = searchParams.get("salesmanId");
    const status = searchParams.get("status");
    const query = searchParams.get("search");
    const dateFilter = searchParams.get("dateFilter"); // 'today' | 'yesterday' | 'this_week' | 'this_month' | 'custom' | 'all'
    const specificDate = searchParams.get("date");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const limit = searchParams.get("limit");
    const summary = searchParams.get("summary") === "true";

    // Support phone-based lookup for previous pending udhaar
    const pendingPhone = searchParams.get("pendingUdhaarPhone");
    if (pendingPhone) {
      const rawDigits = pendingPhone.replace(/[^0-9]/g, "");
      const digitsToMatch = rawDigits.length >= 7 ? rawDigits.slice(-7) : rawDigits;
      const regexPattern = digitsToMatch.split("").join("[\\s\\-\\.]*");
      const phoneRegex = new RegExp(regexPattern, "i");

      // Check registered Customer profile
      let registeredCust = null;
      try {
        registeredCust = await Customer.findOne({
          phone: phoneRegex,
          isActive: { $ne: false },
        }).lean();
      } catch (err) {
        console.warn("Customer lookup error:", err);
      }

      const pendingOrders = await Order.find({
        phone: phoneRegex,
        remainingBalance: { $gt: 0 },
        $or: [
          { settledInOrder: null },
          { settledInOrder: { $exists: false } },
          { settledInOrder: "" },
        ],
      })
        .sort({ createdAt: -1 })
        .lean();

      const ordersPendingTotal = pendingOrders.reduce(
        (sum, o) => sum + (Number(o.remainingBalance) || 0),
        0
      );

      const openingBal = registeredCust ? Number(registeredCust.openingBalance) || 0 : 0;
      const totalPendingUdhaar = ordersPendingTotal + openingBal;

      const latestOrder = await Order.findOne({ phone: phoneRegex })
        .sort({ createdAt: -1 })
        .lean();

      const mappedOrders = pendingOrders.map((o) => ({
        id: o.invoiceNo || o._id.toString(),
        invoiceNo: o.invoiceNo,
        date: o.date,
        time: o.time,
        shopName: o.shopName,
        shopkeeperName: o.shopkeeperName,
        petis: o.petis,
        netEggs: o.netEggs || o.grossEggs,
        currentSaleAmount: o.currentSaleAmount || (o.totalAmount - (o.previousBalance || 0)),
        totalAmount: o.totalAmount,
        paidAmount: o.paidAmount,
        remainingBalance: o.remainingBalance,
        paymentStatus: o.paymentStatus,
      }));

      // If customer has an initial opening udhaar balance, prepend it as an invoice item
      if (openingBal > 0) {
        mappedOrders.unshift({
          id: "OPENING",
          invoiceNo: "OPENING",
          date: registeredCust.createdAt
            ? getLocalDateString(registeredCust.createdAt)
            : "Opening",
          time: "Baqaya",
          shopName: registeredCust.shopName,
          shopkeeperName: registeredCust.shopkeeperName,
          petis: 0,
          netEggs: 0,
          currentSaleAmount: openingBal,
          totalAmount: openingBal,
          paidAmount: 0,
          remainingBalance: openingBal,
          paymentStatus: "Credit / Unpaid",
        });
      }

      const customerDetails = registeredCust
        ? {
            shopName: registeredCust.shopName,
            shopkeeperName: registeredCust.shopkeeperName,
            phone: registeredCust.phone,
            area: registeredCust.area,
            openingBalance: openingBal,
          }
        : latestOrder
        ? {
            shopName: latestOrder.shopName,
            shopkeeperName: latestOrder.shopkeeperName,
            phone: latestOrder.phone,
            area: latestOrder.area,
            openingBalance: 0,
          }
        : null;

      return NextResponse.json({
        success: true,
        hasPendingUdhaar: totalPendingUdhaar > 0,
        totalPendingUdhaar,
        pendingOrders: mappedOrders,
        customerDetails,
      });
    }

    let filter = {};

    // 1. Date Range Filtering
    const dateCondition = resolveDateFilter(dateFilter, startDate, endDate, specificDate);
    if (dateCondition) {
      filter = { ...filter, ...dateCondition };
    }

    // Customer Phone Filter for Khata Ledger
    const customerPhone = searchParams.get("customerPhone");
    if (customerPhone) {
      const clean = customerPhone.replace(/[^0-9]/g, "");
      const digits = clean.length >= 7 ? clean.slice(-7) : clean;
      const reg = new RegExp(digits.split("").join("[\\s\\-\\.]*"), "i");
      filter.phone = reg;
    }

    // 2. Salesman Filter
    if (salesmanId && salesmanId !== "All") {
      filter.$or = [{ salesmanId: salesmanId }, { salesmanName: salesmanId }];
    }

    // 3. Status Filter
    if (status && status !== "All") {
      if (status === "Completed") {
        filter.paymentStatus = "Full Paid";
      } else if (status === "On Process") {
        filter.paymentStatus = { $ne: "Full Paid" };
      } else {
        filter.paymentStatus = status;
      }
    }

    // 4. Text Search
    if (query && query.trim() !== "") {
      const regex = new RegExp(query.trim(), "i");
      const searchOr = [
        { shopName: regex },
        { shopkeeperName: regex },
        { salesmanName: regex },
        { invoiceNo: regex },
        { phone: regex },
      ];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchOr }];
        delete filter.$or;
      } else {
        filter.$or = searchOr;
      }
    }

    // Projection for summary table view (leaves heavy photo/notes off for lightning fast payload)
    let queryBuilder = Order.find(filter).sort({ createdAt: -1 });

    if (summary) {
      queryBuilder = queryBuilder.select("-photoUrl -notes");
    }

    if (limit) {
      const parsedLimit = parseInt(limit, 10);
      if (!isNaN(parsedLimit) && parsedLimit > 0) {
        queryBuilder = queryBuilder.limit(parsedLimit);
      }
    }

    const orders = await queryBuilder.lean();

    const formatted = orders.map((o) => ({
      id: o.invoiceNo || o._id.toString(),
      _id: o._id.toString(),
      code: o.code || (o.shopName ? o.shopName.slice(0, 2).toUpperCase() : "SP"),
      salesmanId: o.salesmanId?.toString() || "",
      salesmanName: o.salesmanName,
      shopName: o.shopName,
      shopkeeperName: o.shopkeeperName,
      phone: o.phone,
      area: o.area,
      hasPhoto: o.hasPhoto,
      photoUrl: o.photoUrl || null,
      petis: o.petis,
      trays: o.trays || (o.looseEggs ? Math.floor(o.looseEggs / 30) : 0),
      looseEggs: o.looseEggs || 0,
      category: o.category || "",
      items: Array.isArray(o.items) ? o.items : [],
      grossEggs: o.grossEggs || o.petis * EGGS_PER_PETI + (o.looseEggs || 0),
      brokenEggs: o.brokenEggs || 0,
      netEggs: o.netEggs || (o.petis * EGGS_PER_PETI + (o.looseEggs || 0) - (o.brokenEggs || 0)),
      totalEggs: o.netEggs || (o.petis * EGGS_PER_PETI + (o.looseEggs || 0) - (o.brokenEggs || 0)),
      ratePerPeti: o.ratePerPeti,
      govtRatePerPeti: o.govtRatePerPeti || o.ratePerPeti || 0,
      ratePerEgg: o.ratePerEgg || (o.ratePerPeti ? (o.ratePerPeti / EGGS_PER_PETI).toFixed(2) : "0"),
      brokenDeduction: o.brokenDeduction || 0,
      currentSaleAmount: o.currentSaleAmount || (o.totalAmount - (o.previousBalance || 0)),
      totalAmount: o.totalAmount,
      previousBalance: o.previousBalance || 0,
      grandTotal: o.grandTotal || o.totalAmount,
      previousOrdersUdhaar: o.previousOrdersUdhaar || [],
      settledInOrder: o.settledInOrder || null,
      paidAmount: o.paidAmount,
      remainingBalance: o.remainingBalance,
      paymentStatus: o.paymentStatus,
      paymentMode: o.paymentMode,
      orderStatus: o.orderStatus || "Completed",
      date: o.date,
      time: o.time,
      notes: o.notes || "",
    }));

    return NextResponse.json({
      success: true,
      count: formatted.length,
      dateFilter: dateFilter || "all",
      orders: formatted,
    });
  } catch (error) {
    console.error("GET Orders Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const data = await req.json();
    const conn = await connectDB();

    if (!conn) {
      return NextResponse.json(
        { success: false, error: "Database not connected. Please set MONGODB_URI in .env.local" },
        { status: 503 }
      );
    }

    const EGGS_PER_TRAY = 30;

    // Normalize incoming items (supports multi-item bills OR legacy single-item payload)
    const rawItems =
      Array.isArray(data.items) && data.items.length > 0
        ? data.items
        : [
            {
              category: data.category || "",
              petis: data.petis,
              trays: data.trays,
              khulayAnday: data.khulayAnday,
              looseEggs: data.looseEggs,
              brokenEggs: data.brokenEggs,
              govtRatePerPeti: data.govtRatePerPeti,
              ratePerPeti: data.ratePerPeti,
            },
          ];

    const normalizedItems = rawItems.map((it) => {
      const iPetis = Number(it.petis) || 0;
      const iTrays = Number(it.trays) || 0;
      const iKhulay = Number(it.khulayAnday) || 0;
      const iLoose =
        it.looseEggs !== undefined && it.looseEggs !== ""
          ? Number(it.looseEggs) || 0
          : iTrays * EGGS_PER_TRAY + iKhulay;
      const iRate = Number(it.ratePerPeti) || 0;
      const iGovtRate = Number(it.govtRatePerPeti) || iRate;
      const iSingleRate = iRate / EGGS_PER_PETI;
      const iGross = iPetis * EGGS_PER_PETI + iLoose;
      const iBroken = Math.min(iGross, Number(it.brokenEggs) || 0);
      const iNet = Math.max(0, iGross - iBroken);

      const iTraysAmt = Math.round(iTrays * (iRate / 12));
      const iExtraSingle = Math.max(0, iLoose - iTrays * EGGS_PER_TRAY);
      const iExtraAmt = Math.round(iExtraSingle * iSingleRate);
      const iAmount = iPetis * iRate + iTraysAmt + iExtraAmt;

      return {
        category: (it.category || "").trim(),
        petis: iPetis,
        trays: iTrays,
        khulayAnday: iKhulay,
        looseEggs: iLoose,
        grossEggs: iGross,
        brokenEggs: iBroken,
        netEggs: iNet,
        govtRatePerPeti: iGovtRate,
        ratePerPeti: iRate,
        amount: iAmount,
      };
    });

    const petis = normalizedItems.reduce((s, i) => s + i.petis, 0);
    const trays = normalizedItems.reduce((s, i) => s + i.trays, 0);
    const looseEggs = normalizedItems.reduce((s, i) => s + i.looseEggs, 0);
    const grossEggs = normalizedItems.reduce((s, i) => s + i.grossEggs, 0);
    const brokenEggs = normalizedItems.reduce((s, i) => s + i.brokenEggs, 0);
    const netEggs = normalizedItems.reduce((s, i) => s + i.netEggs, 0);
    const grossBill = normalizedItems.reduce((s, i) => s + i.amount, 0);

    const ratePerPeti = normalizedItems[0]?.ratePerPeti || Number(data.ratePerPeti) || 0;
    const govtRatePerPeti = normalizedItems[0]?.govtRatePerPeti || Number(data.govtRatePerPeti) || ratePerPeti;
    const singleEggRate = grossEggs > 0 ? grossBill / grossEggs : ratePerPeti / EGGS_PER_PETI;

    const uniqueCats = Array.from(new Set(normalizedItems.map((i) => i.category).filter(Boolean)));
    const combinedCategory = uniqueCats.join(", ");

    // Enforce category-wise stock availability for EVERY category in the bill
    const requestedByCat = {};
    for (const it of normalizedItems) {
      if (!it.category) continue;
      requestedByCat[it.category] = (requestedByCat[it.category] || 0) + it.grossEggs;
    }

    const requestedCats = Object.keys(requestedByCat);
    if (requestedCats.length > 0) {
      const [allStocksForCat, catOrders] = await Promise.all([
        StockInward.find().select("category grade netEggs items").lean(),
        Order.find({
          $or: [
            { "items.0": { $exists: true } },
            { category: { $exists: true, $ne: "" } },
          ],
        })
          .select("category grossEggs items")
          .lean(),
      ]);

      const inwardMap = {};
      for (const stk of allStocksForCat) {
        if (Array.isArray(stk.items) && stk.items.length > 0) {
          for (const it of stk.items) {
            const c = (it.category || stk.category || stk.grade || "Flore").trim();
            inwardMap[c] = (inwardMap[c] || 0) + (Number(it.netEggs) || 0);
          }
        } else {
          const c = (stk.category || stk.grade || "Flore").trim();
          inwardMap[c] = (inwardMap[c] || 0) + (Number(stk.netEggs) || 0);
        }
      }

      const outwardMap = {};
      for (const ord of catOrders) {
        if (Array.isArray(ord.items) && ord.items.length > 0) {
          for (const it of ord.items) {
            const c = (it.category || "").trim();
            if (c) outwardMap[c] = (outwardMap[c] || 0) + (Number(it.grossEggs) || 0);
          }
        } else {
          const c = (ord.category || "").trim();
          if (c) outwardMap[c] = (outwardMap[c] || 0) + (Number(ord.grossEggs) || 0);
        }
      }

      for (const cat of requestedCats) {
        const avail = Math.max(0, (inwardMap[cat] || 0) - (outwardMap[cat] || 0));
        if (requestedByCat[cat] > avail) {
          return NextResponse.json(
            {
              success: false,
              error: `Insufficient stock for "${cat}". Available: ${avail.toLocaleString()} Eggs, Requested: ${requestedByCat[cat].toLocaleString()} Eggs.`,
            },
            { status: 400 }
          );
        }
      }

      // If order is created by a Salesman (not Admin direct sale), enforce their assigned stock
      if (data.salesmanId && mongoose.Types.ObjectId.isValid(data.salesmanId)) {
        const sellerUser = await User.findById(data.salesmanId).select("role name").lean();
        if (sellerUser && sellerUser.role === "salesman") {
          const smSummary = await computeSalesmanStockSummary(data.salesmanId, sellerUser.name);
          for (const cat of requestedCats) {
            const catEntry = smSummary.categoryStock.find(
              (c) => c.category.toLowerCase() === cat.toLowerCase()
            );
            const smAvail = catEntry ? catEntry.availableEggs : 0;
            if (requestedByCat[cat] > smAvail) {
              return NextResponse.json(
                {
                  success: false,
                  error: `Insufficient assigned stock for "${cat}". Your remaining stock: ${smAvail.toLocaleString()} Eggs, Requested: ${requestedByCat[cat].toLocaleString()} Eggs.`,
                },
                { status: 400 }
              );
            }
          }
        }
      }
    }

    // Per business rule: broken eggs are tracked for warehouse pool, but NOT deducted from customer bill
    const brokenDeduction = 0;
    const currentSaleAmount = grossBill;

    // Previous udhaar & grand total payable (Total Bill includes previous balance)
    const previousBalance = Math.max(0, Number(data.previousBalance) || 0);
    const grandTotal = currentSaleAmount + previousBalance;
    const totalAmount = grandTotal;

    const paidAmount = Number(data.paidAmount) || 0;
    const remainingBalance = Math.max(0, grandTotal - paidAmount);

    const paymentStatus =
      remainingBalance <= 0 ? "Full Paid" : paidAmount === 0 ? "Credit / Unpaid" : "Partial";

    const newOrder = await createWithUniqueSerial(Order, "invoiceNo", (invoiceNo) =>
      Order.create({
        invoiceNo,
        code: (data.shopName ? data.shopName.slice(0, 2) : "SP").toUpperCase(),
        salesmanId: data.salesmanId,
        salesmanName: data.salesmanName || "Salesman",
        shopName: data.shopName,
        shopkeeperName: data.shopkeeperName || "Shopkeeper",
        phone: data.phone || "0300-0000000",
        area: data.area || "City Route",
        hasPhoto: !!data.photoUrl,
        photoUrl: data.photoUrl || null,
        petis,
        trays,
        looseEggs,
        category: combinedCategory,
        items: normalizedItems,
        grossEggs,
        brokenEggs,
        netEggs,
        ratePerPeti,
        govtRatePerPeti,
        ratePerEgg: Number(singleEggRate.toFixed(2)),
        brokenDeduction,
        currentSaleAmount,
        previousBalance,
        grandTotal,
        totalAmount,
        previousOrdersUdhaar: data.previousOrdersUdhaar || [],
        paidAmount,
        remainingBalance,
        paymentStatus,
        paymentMode: data.paymentMode || "Cash",
        notes: data.notes || "",
        date: data.date || getLocalDateString(),
        time: data.time || getLocalTimeString(),
      })
    );

    // If previous pending orders are being settled/rolled forward, mark them and ZERO OUT their remainingBalance
    if (Array.isArray(data.pendingOrderInvoices) && data.pendingOrderInvoices.length > 0) {
      await Order.updateMany(
        {
          invoiceNo: { $in: data.pendingOrderInvoices },
        },
        {
          $set: {
            settledInOrder: newOrder.invoiceNo,
            remainingBalance: 0,
            paymentStatus: "Full Paid",
          },
        }
      );

      // If customer had an opening balance, zero it out since it was rolled forward/settled
      if (data.phone) {
        try {
          const raw = String(data.phone).replace(/[^0-9]/g, "");
          const last7 = raw.length >= 7 ? raw.slice(-7) : raw;
          const reg = new RegExp(last7.split("").join("[\\s\\-\\.]*"), "i");
          await Customer.updateMany({ phone: reg }, { $set: { openingBalance: 0 } });
        } catch (e) {
          console.warn("Error zeroing customer opening balance:", e);
        }
      }
    }

    // Auto-sync customer to Customer directory if not already created
    if (newOrder.phone) {
      try {
        const cleanPhone = newOrder.phone.trim();
        const existingCust = await Customer.findOne({ phone: cleanPhone });
        if (!existingCust) {
          await Customer.create({
            shopName: newOrder.shopName || "Customer Shop",
            shopkeeperName: newOrder.shopkeeperName || "Customer",
            phone: cleanPhone,
            area: newOrder.area || "Market Route",
            salesmanId: newOrder.salesmanId || null,
            salesmanName: newOrder.salesmanName || "",
            openingBalance: 0,
            isActive: true,
          });
        }
      } catch (custSyncErr) {
        // Non-blocking: ensure order returns even if customer sync encounters duplicate
      }
    }

    return NextResponse.json({
      success: true,
      order: {
        id: newOrder.invoiceNo,
        _id: newOrder._id.toString(),
        invoiceNo: newOrder.invoiceNo,
        code: newOrder.code,
        salesmanId: newOrder.salesmanId?.toString(),
        salesmanName: newOrder.salesmanName,
        shopName: newOrder.shopName,
        shopkeeperName: newOrder.shopkeeperName,
        phone: newOrder.phone,
        area: newOrder.area,
        hasPhoto: newOrder.hasPhoto,
        photoUrl: newOrder.photoUrl,
        petis: newOrder.petis,
        trays: newOrder.trays,
        looseEggs: newOrder.looseEggs,
        category: newOrder.category || "",
        items: newOrder.items || [],
        grossEggs: newOrder.grossEggs,
        brokenEggs: newOrder.brokenEggs,
        netEggs: newOrder.netEggs,
        totalEggs: newOrder.netEggs,
        ratePerPeti: newOrder.ratePerPeti,
        govtRatePerPeti: newOrder.govtRatePerPeti,
        ratePerEgg: newOrder.ratePerEgg,
        brokenDeduction: newOrder.brokenDeduction,
        totalAmount: newOrder.totalAmount,
        previousBalance: newOrder.previousBalance || 0,
        grandTotal: newOrder.grandTotal || newOrder.totalAmount,
        previousOrdersUdhaar: newOrder.previousOrdersUdhaar || [],
        paidAmount: newOrder.paidAmount,
        remainingBalance: newOrder.remainingBalance,
        paymentStatus: newOrder.paymentStatus,
        paymentMode: newOrder.paymentMode,
        notes: newOrder.notes || "",
        date: newOrder.date,
        time: newOrder.time,
        orderStatus: "Completed",
      },
    });
  } catch (error) {
    console.error("POST Order Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function PUT(req) {
  try {
    const data = await req.json();
    const conn = await connectDB();

    if (!conn) {
      return NextResponse.json(
        { success: false, error: "Database not connected. Please set MONGODB_URI in .env.local" },
        { status: 503 }
      );
    }

    const orderId = data._id || data.id || data.invoiceNo;
    if (!orderId) {
      return NextResponse.json({ success: false, error: "Missing order ID" }, { status: 400 });
    }

    const orConditions = [{ invoiceNo: orderId }];
    if (typeof orderId === "string" && orderId.startsWith("INV-")) {
      orConditions.push({ invoiceNo: orderId.replace("INV-", "") });
    } else if (typeof orderId === "string") {
      orConditions.push({ invoiceNo: `INV-${orderId}` });
    }
    if (mongoose.Types.ObjectId.isValid(orderId)) {
      orConditions.push({ _id: orderId });
    }

    const existing = await Order.findOne({ $or: orConditions });
    if (!existing) {
      return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
    }

    const petis = Number(data.petis ?? existing.petis) || 0;
    const looseEggs = Number(data.looseEggs ?? existing.looseEggs) || 0;
    const ratePerPeti = Number(data.ratePerPeti ?? existing.ratePerPeti) || 0;
    const singleEggRate = ratePerPeti / EGGS_PER_PETI;

    const grossEggs = petis * EGGS_PER_PETI + looseEggs;
    const brokenEggs = Math.min(grossEggs, Number(data.brokenEggs ?? existing.brokenEggs) || 0);
    const netEggs = Math.max(0, grossEggs - brokenEggs);

    const grossBill = petis * ratePerPeti + Math.round(looseEggs * singleEggRate);
    const brokenDeduction = Math.round(brokenEggs * singleEggRate);
    const totalAmount = Math.max(0, grossBill - brokenDeduction);

    const previousBalance = Math.max(0, Number(data.previousBalance ?? existing.previousBalance) || 0);
    const grandTotal = totalAmount + previousBalance;

    const paidAmount = Number(data.paidAmount ?? existing.paidAmount) || 0;
    const remainingBalance = Math.max(0, grandTotal - paidAmount);

    const paymentStatus =
      remainingBalance <= 0 ? "Full Paid" : paidAmount === 0 ? "Credit / Unpaid" : "Partial";

    const updated = await Order.findOneAndUpdate(
      { _id: existing._id },
      {
        $set: {
          shopName: data.shopName ?? existing.shopName,
          shopkeeperName: data.shopkeeperName ?? existing.shopkeeperName,
          phone: data.phone ?? existing.phone,
          area: data.area ?? existing.area,
          petis,
          looseEggs,
          category: data.category ?? existing.category ?? "",
          grossEggs,
          brokenEggs,
          netEggs,
          ratePerPeti,
          govtRatePerPeti: Number(data.govtRatePerPeti ?? existing.govtRatePerPeti ?? ratePerPeti) || ratePerPeti,
          ratePerEgg: Number(singleEggRate.toFixed(2)),
          brokenDeduction,
          totalAmount,
          previousBalance,
          grandTotal,
          paidAmount,
          remainingBalance,
          paymentStatus,
          paymentMode: data.paymentMode ?? existing.paymentMode,
          notes: data.notes ?? existing.notes,
          date: data.date ?? existing.date,
        },
      },
      { new: true }
    );

    return NextResponse.json({
      success: true,
      order: {
        id: updated.invoiceNo,
        _id: updated._id.toString(),
        invoiceNo: updated.invoiceNo,
        code: updated.code,
        salesmanId: updated.salesmanId?.toString(),
        salesmanName: updated.salesmanName,
        shopName: updated.shopName,
        shopkeeperName: updated.shopkeeperName,
        phone: updated.phone,
        area: updated.area,
        hasPhoto: updated.hasPhoto,
        photoUrl: updated.photoUrl,
        petis: updated.petis,
        trays: updated.trays,
        looseEggs: updated.looseEggs,
        category: updated.category || "",
        grossEggs: updated.grossEggs,
        brokenEggs: updated.brokenEggs,
        netEggs: updated.netEggs,
        totalEggs: updated.netEggs,
        ratePerPeti: updated.ratePerPeti,
        govtRatePerPeti: updated.govtRatePerPeti || updated.ratePerPeti,
        ratePerEgg: updated.ratePerEgg,
        brokenDeduction: updated.brokenDeduction,
        totalAmount: updated.totalAmount,
        previousBalance: updated.previousBalance || 0,
        grandTotal: updated.grandTotal || updated.totalAmount,
        previousOrdersUdhaar: updated.previousOrdersUdhaar || [],
        paidAmount: updated.paidAmount,
        remainingBalance: updated.remainingBalance,
        paymentStatus: updated.paymentStatus,
        paymentMode: updated.paymentMode,
        notes: updated.notes || "",
        date: updated.date,
        time: updated.time,
        orderStatus: updated.orderStatus || "Completed",
      },
    });
  } catch (error) {
    console.error("PUT Order Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
