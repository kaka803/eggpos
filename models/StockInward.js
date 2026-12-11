import mongoose from "mongoose";

const StockInwardSchema = new mongoose.Schema(
  {
    batchId: {
      type: String,
      required: true,
      unique: true,
    },
    supplier: {
      type: String,
      required: true,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    petis: {
      type: Number,
      default: 0,
      min: 0,
    },
    trays: {
      type: Number,
      default: 0,
      min: 0,
    },
    grossEggs: {
      type: Number,
      required: true,
    },
    brokenEggs: {
      type: Number,
      default: 0,
      min: 0,
    },
    netEggs: {
      type: Number,
      required: true,
    },
    ratePerPeti: {
      type: Number,
      required: true,
    },
    brokenDeduction: {
      type: Number,
      default: 0,
    },
    totalCost: {
      type: Number,
      required: true,
    },
    paidAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    remainingBalance: {
      type: Number,
      default: 0,
      min: 0,
    },
    paymentStatus: {
      type: String,
      enum: ["Paid", "Partial", "Unpaid"],
      default: "Paid",
    },
    paymentMethod: {
      type: String,
      enum: ["Cash", "Bank Transfer", "EasyPaisa", "JazzCash"],
      default: "Cash",
    },
    paymentAccountNumber: {
      type: String,
      trim: true,
      default: "",
    },
    paymentReceiptUrl: {
      type: String,
      default: null,
    },
    paymentHistory: [
      {
        amount: { type: Number, required: true },
        date: { type: String, required: true },
        time: { type: String, default: "" },
        note: { type: String, default: "" },
      },
    ],
    vehicleNo: {
      type: String,
      trim: true,
      default: "Commercial",
    },
    category: {
      type: String,
      trim: true,
      default: "Flore",
    },
    items: [
      {
        category: { type: String, trim: true, default: "" },
        petis: { type: Number, default: 0 },
        trays: { type: Number, default: 0 },
        grossEggs: { type: Number, default: 0 },
        brokenEggs: { type: Number, default: 0 },
        netEggs: { type: Number, default: 0 },
        ratePerPeti: { type: Number, default: 0 },
        brokenDeduction: { type: Number, default: 0 },
        totalCost: { type: Number, default: 0 },
      },
    ],
    grade: {
      type: String,
      default: "Grade-A White (Large)",
    },
    date: {
      type: String,
      required: true,
    },
    time: {
      type: String,
      required: true,
    },
    notes: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.models.StockInward || mongoose.model("StockInward", StockInwardSchema);
