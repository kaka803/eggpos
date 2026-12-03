import mongoose from "mongoose";

const UserSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    code: {
      type: String,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    password: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ["admin", "salesman"],
      default: "salesman",
    },
    route: {
      type: String,
      trim: true,
      default: "Local City Route",
    },
    vehicle: {
      type: String,
      trim: true,
      default: "Bike Loader",
    },
    dailyTargetPetis: {
      type: Number,
      default: 30,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    // Godam / Warehouse details (stored on admin user record)
    godamName: {
      type: String,
      trim: true,
      default: "AL-BARKAT EGG WHOLESALE WAREHOUSE",
    },
    godamAddress: {
      type: String,
      trim: true,
      default: "",
    },
    godamPhone: {
      type: String,
      trim: true,
      default: "",
    },
    godamCity: {
      type: String,
      trim: true,
      default: "",
    },
    eggsPetiSize: {
      type: Number,
      default: 360,
    },
    defaultGovtRate: {
      type: Number,
      default: 7600,
    },
    deletePasskey: {
      type: String,
      trim: true,
      default: "1234",
    },
    eggCategories: {
      type: [
        {
          name: { type: String, required: true, trim: true },
          pricePerPeti: { type: Number, required: true, min: 0 },
        },
      ],
      default: [
        { name: "Flore", pricePerPeti: 6000 },
        { name: "Grade-A White (Large)", pricePerPeti: 7100 },
        { name: "Grade-A White (Medium)", pricePerPeti: 6800 },
        { name: "Golden Desi Eggs", pricePerPeti: 8500 },
      ],
    },
  },
  {
    timestamps: true,
  }
);

// Prevent re-compilation of model in Next.js hot reload
export default mongoose.models.User || mongoose.model("User", UserSchema);
