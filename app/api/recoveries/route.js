import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Recovery from "@/models/Recovery";
import Customer from "@/models/Customer";
import Order from "@/models/Order";
import mongoose from "mongoose";
import { getLocalDateString, getLocalTimeString } from "@/lib/dateUtils";
import { createWithUniqueSerial } from "@/lib/serialHelper";

function formatRecovery(r) {
  return {
    id: r.recoveryNo || r._id.toString(),
    _id: r._id.toString(),
    recoveryNo: r.recoveryNo,
    customerId: r.customerId ? r.customerId.toString() : null,
    shopName: r.shopName,
    shopkeeperName: r.shopkeeperName || "Customer",
    phone: r.phone,
    amount: Number(r.amount) || 0,
    previousUdhaar: Number(r.previousUdhaar) || 0,
    remainingUdhaar: Number(r.remainingUdhaar) || 0,
    paymentMode: r.paymentMode || "Cash",
    note: r.note || "",
    collectedByRole: r.collectedByRole || "admin",
    collectedById: r.collectedById || "",
    collectedByName: r.collectedByName || "Admin",
    appliedToOpeningBalance: Number(r.appliedToOpeningBalance) || 0,
    appliedToOrders: Array.isArray(r.appliedToOrders) ? r.appliedToOrders : [],
    date: r.date,
    time: r.time || "",
    createdAt: r.createdAt,
  };
}

function buildPhoneRegex(phone) {
  const rawDigits = String(phone || "").replace(/[^0-9]/g, "");
  if (!rawDigits) return null;
  const digitsToMatch = rawDigits.length >= 7 ? rawDigits.slice(-7) : rawDigits;
  return new RegExp(digitsToMatch.split("").join("[\\s\\-\\.]*"), "i");
}

export async function GET(req) {
  try {
    const conn = await connectDB();
    if (!conn) {
      return NextResponse.json({ success: true, recoveries: [] });
    }

    const { searchParams } = new URL(req.url);
    const salesmanId = searchParams.get("salesmanId");
    const phone = searchParams.get("phone");
    const limit = parseInt(searchParams.get("limit") || "150", 10);

    const filter = {};
    if (salesmanId) {
      filter.collectedById = salesmanId;
    }
    if (phone) {
      const reg = buildPhoneRegex(phone);
      if (reg) filter.phone = reg;
    }

    const records = await Recovery.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return NextResponse.json({
      success: true,
      recoveries: records.map(formatRecovery),
    });
  } catch (error) {
    console.error("GET Recoveries Error:", error);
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

    const amount = Number(data.amount) || 0;
    if (amount <= 0) {
      return NextResponse.json(
        { success: false, error: "Recovery amount must be greater than 0" },
        { status: 400 }
      );
    }

    if (!data.phone && !data.customerId) {
      return NextResponse.json(
        { success: false, error: "Customer phone or ID is required" },
        { status: 400 }
      );
    }

    // 1. Locate Customer record (by customerId or phone)
    let customer = null;
    if (data.customerId && mongoose.Types.ObjectId.isValid(data.customerId)) {
      customer = await Customer.findById(data.customerId);
    }
    const phoneRegex = buildPhoneRegex(data.phone || customer?.phone);
    if (!customer && phoneRegex) {
      customer = await Customer.findOne({ phone: phoneRegex, isActive: { $ne: false } });
    }

    // 2. Locate all unpaid Orders for this customer (oldest first)
    const pendingOrders = phoneRegex
      ? await Order.find({
          phone: phoneRegex,
          remainingBalance: { $gt: 0 },
          $or: [
            { settledInOrder: null },
            { settledInOrder: { $exists: false } },
            { settledInOrder: "" },
          ],
        }).sort({ createdAt: 1 })
      : [];

    const openingBal = Number(customer?.openingBalance) || 0;
    const ordersUdhaar = pendingOrders.reduce(
      (sum, o) => sum + (Number(o.remainingBalance) || 0),
      0
    );
    const previousUdhaar = openingBal + ordersUdhaar;

    // 3. Dynamically apply recovery amount:
    //    First clear customer openingBalance, then clear unpaid orders oldest-first
    let remainingToApply = amount;
    let appliedToOpeningBalance = 0;

    if (customer && openingBal > 0 && remainingToApply > 0) {
      appliedToOpeningBalance = Math.min(openingBal, remainingToApply);
      customer.openingBalance = Math.max(0, openingBal - appliedToOpeningBalance);
      await customer.save();
      remainingToApply -= appliedToOpeningBalance;
    }

    const appliedToOrders = [];
    for (const ord of pendingOrders) {
      if (remainingToApply <= 0) break;
      const ordBal = Number(ord.remainingBalance) || 0;
      if (ordBal <= 0) continue;

      const applyAmt = Math.min(ordBal, remainingToApply);
      ord.paidAmount = (Number(ord.paidAmount) || 0) + applyAmt;
      ord.remainingBalance = Math.max(0, ordBal - applyAmt);
      ord.paymentStatus =
        ord.remainingBalance <= 0
          ? "Full Paid"
          : ord.paidAmount === 0
          ? "Credit / Unpaid"
          : "Partial";
      await ord.save();

      appliedToOrders.push({
        invoiceNo: ord.invoiceNo,
        amountApplied: applyAmt,
      });
      remainingToApply -= applyAmt;
    }

    const remainingUdhaar = Math.max(0, previousUdhaar - amount);

    // 4. Create Recovery Record
    const todayDate = data.date || getLocalDateString();
    const nowTime = data.time || getLocalTimeString();

    const newRecovery = await createWithUniqueSerial(
      Recovery,
      "recoveryNo",
      (recoveryNo) =>
        Recovery.create({
          recoveryNo,
      customerId: customer ? customer._id : null,
      shopName: data.shopName || customer?.shopName || "Customer Shop",
      shopkeeperName: data.shopkeeperName || customer?.shopkeeperName || "Customer",
      phone: data.phone || customer?.phone || "",
      amount,
      previousUdhaar,
      remainingUdhaar,
      paymentMode: data.paymentMode || "Cash",
      note: (data.note || "").trim(),
      collectedByRole: data.collectedByRole === "salesman" ? "salesman" : "admin",
      collectedById: data.collectedById || "",
      collectedByName: data.collectedByName || (data.collectedByRole === "salesman" ? "Salesman" : "Admin"),
      appliedToOpeningBalance,
      appliedToOrders,
      date: todayDate,
      time: nowTime,
        })
    );

    return NextResponse.json({
      success: true,
      recovery: formatRecovery(newRecovery),
      updatedPendingUdhaar: remainingUdhaar,
    });
  } catch (error) {
    console.error("POST Recovery Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
