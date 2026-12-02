import mongoose from "mongoose";

const RecoverySchema = new mongoose.Schema(
  {
    recoveryNo: {
      type: String,
      required: true,
      unique: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      default: null,
    },
    shopName: {
      type: String,
      required: true,
      trim: true,
    },
    shopkeeperName: {
      type: String,
      default: "Customer",
      trim: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
    },
    previousUdhaar: {
      type: Number,
      default: 0,
    },
    remainingUdhaar: {
      type: Number,
      default: 0,
    },
    paymentMode: {
      type: String,
      default: "Cash",
    },
    note: {
      type: String,
      default: "",
      trim: true,
    },
    collectedByRole: {
      type: String,
      enum: ["admin", "salesman"],
      required: true,
    },
    collectedById: {
      type: String,
      default: "",
    },
    collectedByName: {
      type: String,
      required: true,
      trim: true,
    },
    appliedToOpeningBalance: {
      type: Number,
      default: 0,
    },
    appliedToOrders: [
      {
        invoiceNo: { type: String },
        amountApplied: { type: Number },
      },
    ],
    date: {
      type: String,
      required: true,
    },
    time: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.models.Recovery || mongoose.model("Recovery", RecoverySchema);
