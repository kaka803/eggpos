import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import StockInward from "@/models/StockInward";
import { getLocalDateString, getLocalTimeString } from "@/lib/dateUtils";
import { createWithUniqueSerial } from "@/lib/serialHelper";

const EGGS_PER_PETI = 360;
const EGGS_PER_TRAY = 30;

function formatStockRecord(r) {
  const totalCost = Number(r.totalCost) || 0;
  // Backward compatibility: older records without paidAmount were assumed settled
  const hasPaidField = r.paidAmount !== undefined && r.paidAmount !== null;
  const paidAmount = hasPaidField ? Math.min(totalCost, Math.max(0, Number(r.paidAmount) || 0)) : totalCost;
  const remainingBalance = hasPaidField
    ? Math.max(0, r.remainingBalance !== undefined ? Number(r.remainingBalance) : totalCost - paidAmount)
    : 0;
  const paymentStatus =
    r.paymentStatus || (remainingBalance <= 0 ? "Paid" : paidAmount === 0 ? "Unpaid" : "Partial");

  return {
    id: r.batchId || r._id.toString(),
    _id: r._id.toString(),
    supplier: r.supplier,
    phone: r.phone,
    petis: r.petis || 0,
    trays: r.trays || 0,
    grossEggs: r.grossEggs,
    brokenEggs: r.brokenEggs || 0,
    netEggs: r.netEggs,
    eggsCount: r.netEggs,
    ratePerPeti: r.ratePerPeti,
    brokenDeduction: r.brokenDeduction || 0,
    totalCost,
    paidAmount,
    remainingBalance,
    paymentStatus,
    paymentMethod: r.paymentMethod || "Cash",
    paymentAccountNumber: r.paymentAccountNumber || "",
    paymentReceiptUrl: r.paymentReceiptUrl || null,
    paymentHistory: Array.isArray(r.paymentHistory)
      ? r.paymentHistory.map((p) => ({
          id: p._id ? p._id.toString() : undefined,
          amount: Number(p.amount) || 0,
          date: p.date || "",
          time: p.time || "",
          note: p.note || "",
        }))
      : [],
    vehicleNo: r.vehicleNo,
    category: r.category || r.grade || "Flore",
    grade: r.grade || r.category || "Grade-A White (Large)",
    items: Array.isArray(r.items) ? r.items : [],
    date: r.date,
    time: r.time,
    status: "Received in Warehouse",
  };
}

export async function GET() {
  try {
    const conn = await connectDB();
    if (!conn) {
      return NextResponse.json({ success: true, stockInwards: [] });
    }

    const records = await StockInward.find().sort({ createdAt: -1 }).lean();
    const formatted = records.map(formatStockRecord);

    return NextResponse.json({ success: true, stockInwards: formatted });
  } catch (error) {
    console.error("GET Stock Inward Error:", error);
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

    const rawItems =
      Array.isArray(data.items) && data.items.length > 0
        ? data.items
        : [
            {
              category: data.category || data.grade || "Flore",
              petis: data.petis,
              trays: data.trays,
              brokenEggs: data.brokenEggs,
              ratePerPeti: data.ratePerPeti,
            },
          ];

    const normalizedItems = rawItems.map((it) => {
      const iPetis = Number(it.petis) || 0;
      const iTrays = Number(it.trays) || 0;
      const iRate = Number(it.ratePerPeti) || 0;
      const iGross = iPetis * EGGS_PER_PETI + iTrays * EGGS_PER_TRAY;
      const iBroken = Math.min(iGross, Number(it.brokenEggs) || 0);
      const iNet = Math.max(0, iGross - iBroken);
      const iSingleRate = iRate / EGGS_PER_PETI;
      const iBrokenDed = Math.round(iBroken * iSingleRate);
      const iGrossCost = iPetis * iRate + Math.round(iTrays * (iRate / 12));
      const iTotalCost = Math.max(0, iGrossCost - iBrokenDed);
      return {
        category: (it.category || data.category || data.grade || "Flore").trim(),
        petis: iPetis,
        trays: iTrays,
        grossEggs: iGross,
        brokenEggs: iBroken,
        netEggs: iNet,
        ratePerPeti: iRate,
        brokenDeduction: iBrokenDed,
        totalCost: iTotalCost,
      };
    });

    const petis = normalizedItems.reduce((s, i) => s + i.petis, 0);
    const trays = normalizedItems.reduce((s, i) => s + i.trays, 0);
    const grossEggs = normalizedItems.reduce((s, i) => s + i.grossEggs, 0);
    const brokenEggs = normalizedItems.reduce((s, i) => s + i.brokenEggs, 0);
    const netEggs = normalizedItems.reduce((s, i) => s + i.netEggs, 0);
    const brokenDeduction = normalizedItems.reduce((s, i) => s + i.brokenDeduction, 0);
    const totalCost = normalizedItems.reduce((s, i) => s + i.totalCost, 0);
    const ratePerPeti = normalizedItems[0]?.ratePerPeti || Number(data.ratePerPeti) || 0;

    const rawPaid = data.paidAmount !== undefined && data.paidAmount !== "" ? Number(data.paidAmount) : totalCost;
    const paidAmount = Math.min(totalCost, Math.max(0, Number.isFinite(rawPaid) ? rawPaid : 0));
    const remainingBalance = Math.max(0, totalCost - paidAmount);
    const paymentStatus = remainingBalance <= 0 ? "Paid" : paidAmount === 0 ? "Unpaid" : "Partial";

    const todayDate = data.date || getLocalDateString();
    const nowTime = data.time || getLocalTimeString();
    const paymentHistory =
      paidAmount > 0
        ? [
            {
              amount: paidAmount,
              date: todayDate,
              time: nowTime,
              note: data.paymentNote || "Initial payment at stock inward",
            },
          ]
        : [];

    const uniqueCats = Array.from(new Set(normalizedItems.map((i) => i.category).filter(Boolean)));
    const categoryName = uniqueCats.join(", ") || "Flore";

    const paymentMethod = data.paymentMethod || "Cash";
    const isOnlinePayment = paymentMethod !== "Cash";

    const newRecord = await createWithUniqueSerial(
      StockInward,
      "batchId",
      (batchId) =>
        StockInward.create({
          batchId,
      supplier: data.supplier,
      phone: data.phone || "0300-1122334",
      petis,
      trays,
      grossEggs,
      brokenEggs,
      netEggs,
      ratePerPeti,
      brokenDeduction,
      totalCost,
      paidAmount,
      remainingBalance,
      paymentStatus,
      paymentMethod,
      paymentAccountNumber: isOnlinePayment ? (data.paymentAccountNumber || "").trim() : "",
      paymentReceiptUrl: isOnlinePayment ? data.paymentReceiptUrl || null : null,
      paymentHistory,
      vehicleNo: data.vehicleNo || "TK-Commercial",
      category: categoryName,
      grade: categoryName,
      items: normalizedItems,
      date: todayDate,
      time: nowTime,
        })
    );

    return NextResponse.json({
      success: true,
      stockInward: formatStockRecord(newRecord),
    });
  } catch (error) {
    console.error("POST Stock Inward Error:", error);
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

    const rawItems =
      Array.isArray(data.items) && data.items.length > 0
        ? data.items
        : [
            {
              category: data.category || data.grade || "Flore",
              petis: data.petis,
              trays: data.trays,
              brokenEggs: data.brokenEggs,
              ratePerPeti: data.ratePerPeti,
            },
          ];

    const normalizedItems = rawItems.map((it) => {
      const iPetis = Number(it.petis) || 0;
      const iTrays = Number(it.trays) || 0;
      const iRate = Number(it.ratePerPeti) || 0;
      const iGross = iPetis * EGGS_PER_PETI + iTrays * EGGS_PER_TRAY;
      const iBroken = Math.min(iGross, Number(it.brokenEggs) || 0);
      const iNet = Math.max(0, iGross - iBroken);
      const iSingleRate = iRate / EGGS_PER_PETI;
      const iBrokenDed = Math.round(iBroken * iSingleRate);
      const iGrossCost = iPetis * iRate + Math.round(iTrays * (iRate / 12));
      const iTotalCost = Math.max(0, iGrossCost - iBrokenDed);
      return {
        category: (it.category || data.category || data.grade || "Flore").trim(),
        petis: iPetis,
        trays: iTrays,
        grossEggs: iGross,
        brokenEggs: iBroken,
        netEggs: iNet,
        ratePerPeti: iRate,
        brokenDeduction: iBrokenDed,
        totalCost: iTotalCost,
      };
    });

    const petis = normalizedItems.reduce((s, i) => s + i.petis, 0);
    const trays = normalizedItems.reduce((s, i) => s + i.trays, 0);
    const grossEggs = normalizedItems.reduce((s, i) => s + i.grossEggs, 0);
    const brokenEggs = normalizedItems.reduce((s, i) => s + i.brokenEggs, 0);
    const netEggs = normalizedItems.reduce((s, i) => s + i.netEggs, 0);
    const brokenDeduction = normalizedItems.reduce((s, i) => s + i.brokenDeduction, 0);
    const totalCost = normalizedItems.reduce((s, i) => s + i.totalCost, 0);
    const ratePerPeti = normalizedItems[0]?.ratePerPeti || Number(data.ratePerPeti) || 0;

    const query = data._id ? { _id: data._id } : { batchId: data.id };
    const existing = await StockInward.findOne(query);
    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Stock record not found to update" },
        { status: 404 }
      );
    }

    const rawPaid =
      data.paidAmount !== undefined && data.paidAmount !== ""
        ? Number(data.paidAmount)
        : existing.paidAmount !== undefined
        ? existing.paidAmount
        : totalCost;
    const paidAmount = Math.min(totalCost, Math.max(0, Number.isFinite(rawPaid) ? rawPaid : 0));
    const remainingBalance = Math.max(0, totalCost - paidAmount);
    const paymentStatus = remainingBalance <= 0 ? "Paid" : paidAmount === 0 ? "Unpaid" : "Partial";
    const uniqueCats = Array.from(new Set(normalizedItems.map((i) => i.category).filter(Boolean)));
    const categoryName = uniqueCats.join(", ") || existing.category || "Flore";

    const paymentMethod = data.paymentMethod || existing.paymentMethod || "Cash";
    const isOnlinePayment = paymentMethod !== "Cash";

    existing.supplier = data.supplier;
    existing.phone = data.phone;
    existing.petis = petis;
    existing.trays = trays;
    existing.grossEggs = grossEggs;
    existing.brokenEggs = brokenEggs;
    existing.netEggs = netEggs;
    existing.ratePerPeti = ratePerPeti;
    existing.brokenDeduction = brokenDeduction;
    existing.totalCost = totalCost;
    existing.paidAmount = paidAmount;
    existing.remainingBalance = remainingBalance;
    existing.paymentStatus = paymentStatus;
    existing.paymentMethod = paymentMethod;
    existing.paymentAccountNumber = isOnlinePayment ? (data.paymentAccountNumber || "").trim() : "";
    existing.paymentReceiptUrl = isOnlinePayment ? data.paymentReceiptUrl || null : null;
    existing.vehicleNo = data.vehicleNo;
    existing.category = categoryName;
    existing.grade = categoryName;
    existing.items = normalizedItems;

    await existing.save();

    return NextResponse.json({
      success: true,
      stockInward: formatStockRecord(existing),
    });
  } catch (error) {
    console.error("PUT Stock Inward Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

// PATCH: Record a supplier payment to clear/reduce remainingBalance (udhaar on us)
export async function PATCH(req) {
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
        { success: false, error: "Payment amount must be greater than 0" },
        { status: 400 }
      );
    }

    const query = data._id ? { _id: data._id } : { batchId: data.id };
    const record = await StockInward.findOne(query);
    if (!record) {
      return NextResponse.json(
        { success: false, error: "Stock record not found" },
        { status: 404 }
      );
    }

    const totalCost = Number(record.totalCost) || 0;
    const currentPaid = record.paidAmount !== undefined ? Number(record.paidAmount) : 0;
    const newPaidAmount = Math.min(totalCost, currentPaid + amount);
    const actualAdded = Math.max(0, newPaidAmount - currentPaid);
    const remainingBalance = Math.max(0, totalCost - newPaidAmount);
    const paymentStatus = remainingBalance <= 0 ? "Paid" : newPaidAmount === 0 ? "Unpaid" : "Partial";

    const payDate = data.date || getLocalDateString();
    const payTime = getLocalTimeString();

    record.paidAmount = newPaidAmount;
    record.remainingBalance = remainingBalance;
    record.paymentStatus = paymentStatus;
    record.paymentHistory = [
      ...(record.paymentHistory || []),
      {
        amount: actualAdded > 0 ? actualAdded : amount,
        date: payDate,
        time: payTime,
        note: (data.note || "Supplier balance payment").trim(),
      },
    ];

    await record.save();

    return NextResponse.json({
      success: true,
      stockInward: formatStockRecord(record),
    });
  } catch (error) {
    console.error("PATCH Stock Payment Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
