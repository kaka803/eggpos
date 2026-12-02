import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import Customer from "@/models/Customer";
import Order from "@/models/Order";
import StockInward from "@/models/StockInward";
import Recovery from "@/models/Recovery";
import Expense from "@/models/Expense";
import BrokenEggAction from "@/models/BrokenEggAction";
import mongoose from "mongoose";

function buildPhoneRegex(phone) {
  const rawDigits = String(phone || "").replace(/[^0-9]/g, "");
  if (!rawDigits) return null;
  const digitsToMatch = rawDigits.length >= 7 ? rawDigits.slice(-7) : rawDigits;
  return new RegExp(digitsToMatch.split("").join("[\\s\\-\\.]*"), "i");
}

function splitIds(ids) {
  const objectIds = [];
  const stringIds = [];
  for (const id of ids || []) {
    if (!id) continue;
    const s = String(id);
    if (mongoose.Types.ObjectId.isValid(s)) {
      objectIds.push(new mongoose.Types.ObjectId(s));
    }
    stringIds.push(s);
  }
  return { objectIds, stringIds };
}

export async function POST(req) {
  try {
    const body = await req.json();
    const { entityType, ids, passkey } = body;

    if (!entityType || (entityType !== "all_data" && (!Array.isArray(ids) || ids.length === 0))) {
      return NextResponse.json(
        { success: false, error: "Please select at least one record to delete." },
        { status: 400 }
      );
    }

    const conn = await connectDB();
    if (!conn) {
      return NextResponse.json(
        { success: false, error: "Database not connected." },
        { status: 503 }
      );
    }

    // Verify Admin Delete Passkey
    const admin = await User.findOne({ role: "admin" }).lean();
    const expectedPasskey = admin?.deletePasskey || "1234";
    if (!passkey || String(passkey).trim() !== expectedPasskey) {
      return NextResponse.json(
        { success: false, error: "Invalid Delete Passkey! Deletion cancelled." },
        { status: 401 }
      );
    }

    const { objectIds, stringIds } = splitIds(ids);
    let deletedCount = 0;
    const cascadeSummary = {};

    if (entityType === "customers") {
      const custs = await Customer.find({ _id: { $in: objectIds } }).lean();
      const phoneRegexes = custs.map((c) => buildPhoneRegex(c.phone)).filter(Boolean);

      const custRes = await Customer.deleteMany({ _id: { $in: objectIds } });
      deletedCount = custRes.deletedCount || 0;

      // Cascade delete connected Orders and Recoveries
      let ordersDeleted = 0;
      let recoveriesDeleted = 0;
      if (phoneRegexes.length > 0) {
        const ordRes = await Order.deleteMany({ phone: { $in: phoneRegexes } });
        ordersDeleted = ordRes.deletedCount || 0;
      }
      const recQuery =
        phoneRegexes.length > 0
          ? { $or: [{ customerId: { $in: objectIds } }, { phone: { $in: phoneRegexes } }] }
          : { customerId: { $in: objectIds } };
      const recRes = await Recovery.deleteMany(recQuery);
      recoveriesDeleted = recRes.deletedCount || 0;

      cascadeSummary.connectedOrdersDeleted = ordersDeleted;
      cascadeSummary.connectedRecoveriesDeleted = recoveriesDeleted;
    } else if (entityType === "orders") {
      const orders = await Order.find({
        $or: [{ _id: { $in: objectIds } }, { invoiceNo: { $in: stringIds } }],
      }).lean();
      const orderIds = orders.map((o) => o._id);
      const invoiceNos = orders.map((o) => o.invoiceNo).filter(Boolean);

      const ordRes = await Order.deleteMany({ _id: { $in: orderIds } });
      deletedCount = ordRes.deletedCount || 0;

      // Clean up settledInOrder & Recovery.appliedToOrders references
      if (invoiceNos.length > 0) {
        await Order.updateMany(
          { settledInOrder: { $in: invoiceNos } },
          { $set: { settledInOrder: null } }
        );
        await Recovery.updateMany(
          { "appliedToOrders.invoiceNo": { $in: invoiceNos } },
          { $pull: { appliedToOrders: { invoiceNo: { $in: invoiceNos } } } }
        );
      }
    } else if (entityType === "stock") {
      const res = await StockInward.deleteMany({
        $or: [{ _id: { $in: objectIds } }, { batchId: { $in: stringIds } }],
      });
      deletedCount = res.deletedCount || 0;
    } else if (entityType === "recoveries") {
      const recs = await Recovery.find({
        $or: [{ _id: { $in: objectIds } }, { recoveryNo: { $in: stringIds } }],
      });

      // Reverse udhaar adjustments before deleting recoveries
      for (const rec of recs) {
        if (rec.customerId && Number(rec.appliedToOpeningBalance) > 0) {
          await Customer.findByIdAndUpdate(rec.customerId, {
            $inc: { openingBalance: Number(rec.appliedToOpeningBalance) },
          });
        }
        if (Array.isArray(rec.appliedToOrders)) {
          for (const item of rec.appliedToOrders) {
            if (!item.invoiceNo || !item.amountApplied) continue;
            const ord = await Order.findOne({ invoiceNo: item.invoiceNo });
            if (ord) {
              const amt = Number(item.amountApplied) || 0;
              ord.paidAmount = Math.max(0, (Number(ord.paidAmount) || 0) - amt);
              ord.remainingBalance = (Number(ord.remainingBalance) || 0) + amt;
              ord.paymentStatus =
                ord.remainingBalance <= 0
                  ? "Full Paid"
                  : ord.paidAmount === 0
                  ? "Credit / Unpaid"
                  : "Partial";
              await ord.save();
            }
          }
        }
      }

      const recIds = recs.map((r) => r._id);
      const res = await Recovery.deleteMany({ _id: { $in: recIds } });
      deletedCount = res.deletedCount || 0;
    } else if (entityType === "expenses") {
      const res = await Expense.deleteMany({ _id: { $in: objectIds } });
      deletedCount = res.deletedCount || 0;
    } else if (entityType === "broken_eggs") {
      const res = await BrokenEggAction.deleteMany({ _id: { $in: objectIds } });
      deletedCount = res.deletedCount || 0;
    } else if (entityType === "salesmen") {
      const smRes = await User.deleteMany({
        _id: { $in: objectIds },
        role: "salesman",
      });
      deletedCount = smRes.deletedCount || 0;

      // Cascade: unassign customers & delete connected orders/recoveries
      await Customer.updateMany(
        { salesmanId: { $in: objectIds } },
        { $set: { salesmanId: null, salesmanName: "" } }
      );
      const ordRes = await Order.deleteMany({ salesmanId: { $in: objectIds } });
      const recRes = await Recovery.deleteMany({
        collectedById: { $in: stringIds },
        collectedByRole: "salesman",
      });
      cascadeSummary.connectedOrdersDeleted = ordRes.deletedCount || 0;
      cascadeSummary.connectedRecoveriesDeleted = recRes.deletedCount || 0;
    } else if (entityType === "all_data") {
      const [ordRes, custRes, stkRes, recRes, expRes, brkRes, smRes] = await Promise.all([
        Order.deleteMany({}),
        Customer.deleteMany({}),
        StockInward.deleteMany({}),
        Recovery.deleteMany({}),
        Expense.deleteMany({}),
        BrokenEggAction.deleteMany({}),
        User.deleteMany({ role: "salesman" }),
      ]);
      deletedCount =
        (ordRes.deletedCount || 0) +
        (custRes.deletedCount || 0) +
        (stkRes.deletedCount || 0) +
        (recRes.deletedCount || 0) +
        (expRes.deletedCount || 0) +
        (brkRes.deletedCount || 0) +
        (smRes.deletedCount || 0);
      cascadeSummary.orders = ordRes.deletedCount || 0;
      cascadeSummary.customers = custRes.deletedCount || 0;
      cascadeSummary.stock = stkRes.deletedCount || 0;
      cascadeSummary.recoveries = recRes.deletedCount || 0;
      cascadeSummary.expenses = expRes.deletedCount || 0;
      cascadeSummary.brokenEggs = brkRes.deletedCount || 0;
      cascadeSummary.salesmen = smRes.deletedCount || 0;
    } else {
      return NextResponse.json(
        { success: false, error: `Unsupported entityType: ${entityType}` },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      deletedCount,
      cascadeSummary,
      message: `Successfully deleted ${deletedCount} record(s).`,
    });
  } catch (error) {
    console.error("POST /api/delete Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
