import mongoose from "mongoose";

const SalesmanStockLogSchema = new mongoose.Schema(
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
    type: {
      type: String,
      enum: ["assign", "return"],
      required: true,
    },
    category: {
      type: String,
      trim: true,
      default: "Flore",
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
    eggs: {
      type: Number,
      required: true,
      min: 1,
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

export default mongoose.models.SalesmanStockLog ||
  mongoose.model("SalesmanStockLog", SalesmanStockLogSchema);
