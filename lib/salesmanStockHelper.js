import mongoose from "mongoose";
import SalesmanStockLog from "@/models/SalesmanStockLog";
import SalesmanCashLog from "@/models/SalesmanCashLog";
import Order from "@/models/Order";
import Recovery from "@/models/Recovery";
import { breakdownEggs, DEFAULT_EGGS_PER_PETI, DEFAULT_EGGS_PER_TRAY } from "@/lib/stockUtils";

/**
 * Computes total and category-wise assigned, returned, sold, and remaining eggs
 * for a given salesman.
 */
export async function computeSalesmanStockSummary(salesmanId, salesmanName = "") {
  const smFilter = [];
  if (salesmanId && mongoose.Types.ObjectId.isValid(salesmanId)) {
    smFilter.push({ salesmanId: new mongoose.Types.ObjectId(salesmanId) });
  }
  if (salesmanName) {
    smFilter.push({ salesmanName });
  }

  if (smFilter.length === 0) {
    return {
      assignedEggs: 0,
      returnedEggs: 0,
      soldEggs: 0,
      availableEggs: 0,
      categoryStock: [],
    };
  }

  const logQuery =
    salesmanId && mongoose.Types.ObjectId.isValid(salesmanId)
      ? { salesmanId: new mongoose.Types.ObjectId(salesmanId) }
      : { salesmanName };

  const [stockLogs, allTimeOrders] = await Promise.all([
    SalesmanStockLog.find(logQuery).select("type category eggs").lean(),
    Order.find({ $or: smFilter }).select("category grossEggs items").lean(),
  ]);

  const catMap = {};
  const ensureCat = (rawName) => {
    const clean = (rawName || "Flore").trim() || "Flore";
    const key = clean.toLowerCase();
    if (!catMap[key]) {
      catMap[key] = {
        category: clean,
        assignedEggs: 0,
        returnedEggs: 0,
        soldEggs: 0,
      };
    }
    return catMap[key];
  };

  let assignedEggs = 0;
  let returnedEggs = 0;
  for (const log of stockLogs) {
    const eggs = Number(log.eggs) || 0;
    const entry = ensureCat(log.category);
    if (log.type === "assign") {
      assignedEggs += eggs;
      entry.assignedEggs += eggs;
    } else if (log.type === "return") {
      returnedEggs += eggs;
      entry.returnedEggs += eggs;
    }
  }

  let soldEggs = 0;
  for (const ord of allTimeOrders) {
    if (Array.isArray(ord.items) && ord.items.length > 0) {
      for (const it of ord.items) {
        const eggs = Number(it.grossEggs) || 0;
        soldEggs += eggs;
        ensureCat(it.category).soldEggs += eggs;
      }
    } else {
      const eggs = Number(ord.grossEggs) || 0;
      soldEggs += eggs;
      ensureCat(ord.category).soldEggs += eggs;
    }
  }

  const availableEggs = Math.max(0, assignedEggs - returnedEggs - soldEggs);

  const categoryStock = Object.values(catMap).map((c) => {
    const avail = Math.max(0, c.assignedEggs - c.returnedEggs - c.soldEggs);
    const bd = breakdownEggs(avail, DEFAULT_EGGS_PER_PETI, DEFAULT_EGGS_PER_TRAY);
    return {
      category: c.category,
      assignedEggs: c.assignedEggs,
      returnedEggs: c.returnedEggs,
      soldEggs: c.soldEggs,
      availableEggs: avail,
      availablePetis: bd.petis,
      availableTrays: bd.trays,
      availableLoose: bd.loose,
    };
  });

  return {
    assignedEggs,
    returnedEggs,
    soldEggs,
    availableEggs,
    categoryStock,
  };
}

/**
 * Computes all-time cash collected by a salesman (from orders + recoveries),
 * customer udhaar pending on their route, total cash handed over to admin,
 * and remaining cash due from the salesman.
 */
export async function computeSalesmanCashSummary(salesmanId, salesmanName = "") {
  const smFilter = [];
  if (salesmanId && mongoose.Types.ObjectId.isValid(salesmanId)) {
    smFilter.push({ salesmanId: new mongoose.Types.ObjectId(salesmanId) });
  }
  if (salesmanName) {
    smFilter.push({ salesmanName });
  }

  if (smFilter.length === 0) {
    return {
      totalOrderCashCollected: 0,
      totalRecoveryCollected: 0,
      totalCashCollected: 0,
      totalCustomerUdhaar: 0,
      totalCashHandedOver: 0,
      remainingCashDue: 0,
    };
  }

  const recoveryFilter = { collectedByRole: "salesman", $or: [] };
  if (salesmanId) recoveryFilter.$or.push({ collectedById: String(salesmanId) });
  if (salesmanName) recoveryFilter.$or.push({ collectedByName: salesmanName });

  const cashLogQuery =
    salesmanId && mongoose.Types.ObjectId.isValid(salesmanId)
      ? { salesmanId: new mongoose.Types.ObjectId(salesmanId) }
      : { salesmanName };

  const [allOrders, allRecoveries, cashLogs] = await Promise.all([
    Order.find({ $or: smFilter })
      .select("paidAmount remainingBalance settledInOrder")
      .lean(),
    recoveryFilter.$or.length > 0
      ? Recovery.find(recoveryFilter).select("amount").lean()
      : Promise.resolve([]),
    SalesmanCashLog.find(cashLogQuery).select("amount expenseAmount").lean(),
  ]);

  const totalOrderCashCollected = allOrders.reduce(
    (sum, o) => sum + (Number(o.paidAmount) || 0),
    0
  );
  const totalCustomerUdhaar = allOrders
    .filter((o) => (!o.settledInOrder || o.settledInOrder === "") && Number(o.remainingBalance) > 0)
    .reduce((sum, o) => sum + (Number(o.remainingBalance) || 0), 0);

  const totalRecoveryCollected = allRecoveries.reduce(
    (sum, r) => sum + (Number(r.amount) || 0),
    0
  );

  const totalCashCollected = totalOrderCashCollected + totalRecoveryCollected;
  const totalCashHandedOver = cashLogs.reduce(
    (sum, l) => sum + (Number(l.amount) || 0),
    0
  );
  const totalSalesmanExpenses = cashLogs.reduce(
    (sum, l) => sum + (Number(l.expenseAmount) || 0),
    0
  );
  const remainingCashDue = Math.max(
    0,
    totalCashCollected - totalCashHandedOver - totalSalesmanExpenses
  );

  return {
    totalOrderCashCollected,
    totalRecoveryCollected,
    totalCashCollected,
    totalCustomerUdhaar,
    totalCashHandedOver,
    totalSalesmanExpenses,
    remainingCashDue,
  };
}
