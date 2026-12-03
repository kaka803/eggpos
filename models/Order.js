import mongoose from "mongoose";

const OrderSchema = new mongoose.Schema(
  {
    invoiceNo: {
      type: String,
      required: true,
      unique: true,
    },
    code: {
      type: String,
      default: "SP",
    },
    salesmanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    salesmanName: {
      type: String,
      required: true,
    },
    shopName: {
      type: String,
      required: true,
      trim: true,
    },
    shopkeeperName: {
      type: String,
      default: "Customer",
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    area: {
      type: String,
      default: "Market Route",
    },
    hasPhoto: {
      type: Boolean,
      default: false,
    },
    photoUrl: {
      type: String,
      default: null,
    },
    petis: {
      type: Number,
      required: true,
      default: 0,
    },
    trays: {
      type: Number,
      default: 0,
    },
    looseEggs: {
      type: Number,
      default: 0,
    },
    category: {
      type: String,
      trim: true,
      default: "",
    },
    items: [
      {
        category: { type: String, trim: true, default: "" },
        petis: { type: Number, default: 0 },
        trays: { type: Number, default: 0 },
        khulayAnday: { type: Number, default: 0 },
        looseEggs: { type: Number, default: 0 },
        grossEggs: { type: Number, default: 0 },
        brokenEggs: { type: Number, default: 0 },
        netEggs: { type: Number, default: 0 },
        govtRatePerPeti: { type: Number, default: 0 },
        ratePerPeti: { type: Number, default: 0 },
        amount: { type: Number, default: 0 },
      },
    ],
    grossEggs: {
      type: Number,
      required: true,
    },
    brokenEggs: {
      type: Number,
      default: 0,
    },
    netEggs: {
      type: Number,
      required: true,
    },
    ratePerPeti: {
      type: Number,
      required: true,
    },
    govtRatePerPeti: {
      type: Number,
      default: 0,
    },
    ratePerEgg: {
      type: Number,
      required: true,
    },
    brokenDeduction: {
      type: Number,
      default: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
    },
    paidAmount: {
      type: Number,
      default: 0,
    },
    remainingBalance: {
      type: Number,
      default: 0,
    },
    paymentStatus: {
      type: String,
      enum: ["Full Paid", "Partial", "Credit / Unpaid"],
      default: "Full Paid",
    },
    paymentMode: {
      type: String,
      default: "Cash",
    },
    orderStatus: {
      type: String,
      default: "Completed",
    },
    date: {
      type: String,
      required: true,
    },
    time: {
      type: String,
      required: true,
    },
    currentSaleAmount: {
      type: Number,
      default: 0,
    },
    previousBalance: {
      type: Number,
      default: 0,
    },
    grandTotal: {
      type: Number,
      default: 0,
    },
    previousOrdersUdhaar: [
      {
        invoiceNo: String,
        date: String,
        remainingBalance: Number,
        totalAmount: Number,
        paidAmount: Number,
      },
    ],
    settledInOrder: {
      type: String,
      default: null,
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

OrderSchema.index({ date: -1, createdAt: -1 });
OrderSchema.index({ salesmanId: 1, date: -1 });
OrderSchema.index({ paymentStatus: 1 });

export default mongoose.models.Order || mongoose.model("Order", OrderSchema);
