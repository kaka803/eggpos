import mongoose from "mongoose";

const SalesmanCashLogSchema = new mongoose.Schema(
  {
    logNo: {
      type: String,
      required: true,
      unique: true,
    },
    salesmanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    salesmanName: {
      type: String,
      required: true,
      trim: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    expenseAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    expenseCategory: {
      type: String,
      trim: true,
      default: "",
    },
    expenseTitle: {
      type: String,
      trim: true,
      default: "",
    },
    expenseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Expense",
      default: null,
    },
    paymentMode: {
      type: String,
      enum: ["Cash", "JazzCash / EasyPaisa", "Bank Transfer"],
      default: "Cash",
    },
    note: {
      type: String,
      default: "",
      trim: true,
    },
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

export default mongoose.models.SalesmanCashLog ||
  mongoose.model("SalesmanCashLog", SalesmanCashLogSchema);
