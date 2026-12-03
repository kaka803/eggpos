import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import SalesmanStockLog from "@/models/SalesmanStockLog";
import User from "@/models/User";
import mongoose from "mongoose";

const EGGS_PER_PETI = 360;
const EGGS_PER_TRAY = 30;

function formatLog(r) {
  return {
    id: r.logNo || r._id.toString(),
    _id: r._id.toString(),
    logNo: r.logNo,
    salesmanId: r.salesmanId ? r.salesmanId.toString() : "",
    salesmanName: r.salesmanName,
    type: r.type, // 'assign' | 'return'
    category: r.category || "Flore",
    petis: Number(r.petis) || 0,
    trays: Number(r.trays) || 0,
    eggs: Number(r.eggs) || 0,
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
    if (salesmanId && mongoose.Types.ObjectId.isValid(salesmanId)) {
      filter.salesmanId = new mongoose.Types.ObjectId(salesmanId);
    }

    const logs = await SalesmanStockLog.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return NextResponse.json({
      success: true,
      logs: logs.map(formatLog),
    });
  } catch (error) {
    console.error("GET SalesmanStockLog Error:", error);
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

    const { salesmanId, type, category, petis, trays, note, date, time } = data;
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

    const pCount = Math.max(0, Number(petis) || 0);
    const tCount = Math.max(0, Number(trays) || 0);
    const totalEggs = pCount * EGGS_PER_PETI + tCount * EGGS_PER_TRAY;

    if (totalEggs <= 0) {
      return NextResponse.json(
        { success: false, error: "Please enter at least 1 Peti or 1 Tray." },
        { status: 400 }
      );
    }

    const count = await SalesmanStockLog.countDocuments();
    const logNo = `SMSTK-${String(count + 1).padStart(4, "0")}`;
    const todayDate = date || new Date().toISOString().split("T")[0];
    const nowTime =
      time || new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    const newLog = await SalesmanStockLog.create({
      logNo,
      salesmanId: sm._id,
      salesmanName: sm.name,
      type: type === "return" ? "return" : "assign",
      category: (category || "Flore").trim(),
      petis: pCount,
      trays: tCount,
      eggs: totalEggs,
      note: (note || "").trim(),
      date: todayDate,
      time: nowTime,
    });

    return NextResponse.json({
      success: true,
      log: formatLog(newLog),
    });
  } catch (error) {
    console.error("POST SalesmanStockLog Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
