import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import SalesmanCashLog from "@/models/SalesmanCashLog";
import Expense from "@/models/Expense";
import User from "@/models/User";
import mongoose from "mongoose";
import { getLocalDateString, getLocalTimeString } from "@/lib/dateUtils";
import { computeSalesmanCashSummary } from "@/lib/salesmanStockHelper";
import { createWithUniqueSerial } from "@/lib/serialHelper";

function formatCashLog(r) {
  return {
    id: r.logNo || r._id.toString(),
    _id: r._id.toString(),
    logNo: r.logNo,
    salesmanId: r.salesmanId ? r.salesmanId.toString() : "",
    salesmanName: r.salesmanName,
    amount: Number(r.amount) || 0,
    expenseAmount: Number(r.expenseAmount) || 0,
    expenseCategory: r.expenseCategory || "",
    expenseTitle: r.expenseTitle || "",
    paymentMode: r.paymentMode || "Cash",
    note: r.note || "",
    date: r.date,
    time: r.time || "",
    createdAt: r.createdAt,
  };
}

export async function GET(req) {
  try {
    const conn = await connectDB();
    if (!conn) {
      return NextResponse.json({ success: true, logs: [] });
    }

    const { searchParams } = new URL(req.url);
    const salesmanId = searchParams.get("salesmanId");
    const limit = parseInt(searchParams.get("limit") || "150", 10);

    const filter = {};
    let smName = "";
    if (salesmanId && mongoose.Types.ObjectId.isValid(salesmanId)) {
      filter.salesmanId = new mongoose.Types.ObjectId(salesmanId);
      const sm = await User.findById(salesmanId).select("name").lean();
      smName = sm?.name || "";
    }

    const logs = await SalesmanCashLog.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    let summary = null;
    if (salesmanId && mongoose.Types.ObjectId.isValid(salesmanId)) {
      summary = await computeSalesmanCashSummary(salesmanId, smName);
    }

    return NextResponse.json({
      success: true,
      logs: logs.map(formatCashLog),
      ...(summary ? { summary } : {}),
    });
  } catch (error) {
    console.error("GET SalesmanCashLog Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const data = await req.json();
    const conn = await connectDB();

    if (!conn) {
      return NextResponse.json(
        { success: false, error: "Database not connected." },
        { status: 503 }
      );
    }

    const {
      salesmanId,
      amount,
      expenseAmount,
      expenseCategory,
      expenseTitle,
      paymentMode,
      note,
      date,
      time,
    } = data;
    if (!salesmanId || !mongoose.Types.ObjectId.isValid(salesmanId)) {
      return NextResponse.json(
        { success: false, error: "Valid Salesman ID is required." },
        { status: 400 }
      );
    }

    const sm = await User.findById(salesmanId).lean();
    if (!sm) {
      return NextResponse.json(
        { success: false, error: "Salesman not found." },
        { status: 404 }
      );
    }

    const numAmount = Math.max(0, Number(amount) || 0);
    const numExpense = Math.max(0, Number(expenseAmount) || 0);
    if (numAmount + numExpense <= 0) {
      return NextResponse.json(
        { success: false, error: "Please enter a cash amount or expense amount greater than 0." },
        { status: 400 }
      );
    }

    const ALLOWED_EXP_CATS = [
      "Fuel & Transport",
      "Labor & Wages",
      "Packaging & Trays",
      "Rent & Godam",
      "Utilities & Electricity",
      "Vehicle Maintenance",
      "Refreshments & Tea",
      "Miscellaneous",
    ];
    const validExpCategory = ALLOWED_EXP_CATS.includes(expenseCategory)
      ? expenseCategory
      : "Fuel & Transport";
    const cleanExpTitle = (expenseTitle || "").trim();

    const todayDate = date || getLocalDateString();
    const nowTime = time || getLocalTimeString();

    const newLog = await createWithUniqueSerial(
      SalesmanCashLog,
      "logNo",
      (logNo) =>
        SalesmanCashLog.create({
          logNo,
          salesmanId: sm._id,
          salesmanName: sm.name,
          amount: Math.round(numAmount),
          expenseAmount: Math.round(numExpense),
          expenseCategory: numExpense > 0 ? validExpCategory : "",
          expenseTitle: numExpense > 0 ? cleanExpTitle : "",
          paymentMode: paymentMode || "Cash",
          note: (note || "").trim(),
          date: todayDate,
          time: nowTime,
        }),
      "SMCASH-"
    );

    if (numExpense > 0) {
      const expDoc = await Expense.create({
        title: cleanExpTitle || `${sm.name} - ${validExpCategory}`,
        category: validExpCategory,
        amount: Math.round(numExpense),
        date: todayDate,
        time: nowTime,
        paidTo: sm.name,
        paymentMode: "Cash",
        notes: `Deducted in salesman cash handover (${newLog.logNo})${note ? ` — ${note.trim()}` : ""}`,
        recordedBy: "Admin",
      });
      newLog.expenseId = expDoc._id;
      await newLog.save();
    }

    const summary = await computeSalesmanCashSummary(salesmanId, sm.name);

    return NextResponse.json({
      success: true,
      log: formatCashLog(newLog),
      summary,
    });
  } catch (error) {
    console.error("POST SalesmanCashLog Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
