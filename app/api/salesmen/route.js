import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import Order from "@/models/Order";
import SalesmanStockLog from "@/models/SalesmanStockLog";

import { healSettledOrders } from "@/lib/settlementHealer";
import { getLocalDateString } from "@/lib/dateUtils";

export async function GET() {
  try {
    const conn = await connectDB();
    if (!conn) {
      return NextResponse.json({ success: true, salesmen: [] });
    }

    // Auto-heal historical orders that were settled but had stale remaining balance
    await healSettledOrders();

    const salesmen = await User.find({ role: "salesman", isActive: true })
      .sort({ createdAt: -1 })
      .lean();

    const todayDate = getLocalDateString();

    // Compute today's performance for each salesman
    const enriched = await Promise.all(
      salesmen.map(async (sm) => {
        const todayOrders = await Order.find({
          $or: [{ salesmanId: sm._id }, { salesmanName: sm.name }],
          date: todayDate,
        }).lean();

        const todaySoldPetis = todayOrders.reduce((acc, o) => acc + (Number(o.petis) || 0), 0);
        const todaySoldEggs = todayOrders.reduce(
          (acc, o) => acc + (Number(o.netEggs) || Number(o.totalEggs) || 0),
          0
        );
        const cashCollected = todayOrders.reduce(
          (acc, o) => acc + (Number(o.paidAmount) || 0),
          0
        );

        // Only count ACTIVE unsettled orders for pending udhaar
        const activeUnsettled = todayOrders.filter(
          (o) =>
            (!o.settledInOrder || o.settledInOrder === "") &&
            Number(o.remainingBalance) > 0
        );
        const pendingUdhaar = activeUnsettled.reduce(
          (acc, o) => acc + (Number(o.remainingBalance) || 0),
          0
        );

        // Stock assigned vs returned vs sold all-time for this salesman
        const [stockLogs, allTimeOrders] = await Promise.all([
          SalesmanStockLog.find({ salesmanId: sm._id }).select("type eggs").lean(),
          Order.find({
            $or: [{ salesmanId: sm._id }, { salesmanName: sm.name }],
          })
            .select("grossEggs")
            .lean(),
        ]);

        const assignedEggs = stockLogs
          .filter((l) => l.type === "assign")
          .reduce((s, l) => s + (Number(l.eggs) || 0), 0);
        const returnedEggs = stockLogs
          .filter((l) => l.type === "return")
          .reduce((s, l) => s + (Number(l.eggs) || 0), 0);
        const totalSoldGrossEggs = allTimeOrders.reduce(
          (s, o) => s + (Number(o.grossEggs) || 0),
          0
        );
        const withSalesmanEggs = Math.max(
          0,
          assignedEggs - returnedEggs - totalSoldGrossEggs
        );

        return {
          id: sm._id.toString(),
          code: sm.code || sm.name.slice(0, 2).toUpperCase(),
          name: sm.name,
          phone: sm.phone,
          username: sm.username,
          password: sm.password,
          route: sm.route,
          vehicle: sm.vehicle,
          dailyTargetPetis: sm.dailyTargetPetis || 30,
          todaySoldPetis,
          todaySoldEggs,
          cashCollected,
          pendingUdhaar,
          assignedEggs,
          returnedEggs,
          withSalesmanEggs,
          status: todayOrders.length > 0 ? "On Route" : "Active",
        };
      })
    );

    return NextResponse.json({ success: true, salesmen: enriched });
  } catch (error) {
    console.error("GET Salesmen Error:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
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

    const cleanUsername = data.username.toLowerCase().trim();

    // Check duplicate username
    const exists = await User.findOne({ username: cleanUsername });
    if (exists) {
      return NextResponse.json(
        { success: false, error: "Username already taken. Please choose another username." },
        { status: 400 }
      );
    }

    const initialCode =
      (data.name ? data.name.slice(0, 1).toUpperCase() : "S") +
      Math.floor(10 + Math.random() * 90);

    const newUser = await User.create({
      name: data.name,
      code: initialCode,
      phone: data.phone || "0300-0000000",
      username: cleanUsername,
      password: data.password || "egg12345",
      role: "salesman",
      route: data.route || "Local City Route",
      vehicle: data.vehicle || "Bike Loader",
      dailyTargetPetis: Number(data.dailyTargetPetis) || 30,
    });

    return NextResponse.json({
      success: true,
      salesman: {
        id: newUser._id.toString(),
        code: newUser.code,
        name: newUser.name,
        phone: newUser.phone,
        username: newUser.username,
        password: newUser.password,
        route: newUser.route,
        vehicle: newUser.vehicle,
        dailyTargetPetis: newUser.dailyTargetPetis,
        todaySoldPetis: 0,
        todaySoldEggs: 0,
        cashCollected: 0,
        pendingUdhaar: 0,
        status: "Active",
      },
    });
  } catch (error) {
    console.error("POST Salesman Error:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

export async function PUT(req) {
  try {
    const data = await req.json();
    const conn = await connectDB();

    if (!conn) {
      return NextResponse.json(
        { success: false, error: "Database not connected." },
        { status: 503 }
      );
    }

    const id = data.id || data._id;
    if (!id) {
      return NextResponse.json(
        { success: false, error: "Salesman ID is required." },
        { status: 400 }
      );
    }

    const updateFields = {};
    if (data.name !== undefined) updateFields.name = String(data.name).trim();
    if (data.phone !== undefined) updateFields.phone = String(data.phone).trim();
    if (data.route !== undefined) updateFields.route = String(data.route).trim();
    if (data.vehicle !== undefined) updateFields.vehicle = String(data.vehicle).trim();
    if (data.dailyTargetPetis !== undefined) {
      updateFields.dailyTargetPetis = Math.max(1, Number(data.dailyTargetPetis) || 30);
    }

    const updated = await User.findByIdAndUpdate(
      id,
      { $set: updateFields },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Salesman not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      salesman: {
        id: updated._id.toString(),
        code: updated.code,
        name: updated.name,
        phone: updated.phone,
        username: updated.username,
        password: updated.password,
        route: updated.route,
        vehicle: updated.vehicle,
        dailyTargetPetis: updated.dailyTargetPetis,
      },
    });
  } catch (error) {
    console.error("PUT Salesman Error:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
