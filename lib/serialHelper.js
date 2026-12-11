/**
 * Finds the highest numeric suffix for `fieldName` in `Model` and returns a formatter
 * for sequential serial numbers (e.g. "0020", "REC-0005", "STK-0012").
 * Safe against deleted documents (never reuses/collides with existing IDs).
 */
export async function getNextSerial(Model, fieldName, prefix = "", padLength = 4) {
  const docs = await Model.find({}, { [fieldName]: 1 }).lean();
  let maxNum = 0;
  for (const doc of docs) {
    const raw = doc?.[fieldName];
    if (!raw) continue;
    const digits = String(raw).replace(/\D/g, "");
    if (!digits) continue;
    const n = parseInt(digits, 10);
    if (Number.isFinite(n) && n > maxNum) {
      maxNum = n;
    }
  }
  return {
    nextNum: maxNum + 1,
    format: (n) => `${prefix}${String(n).padStart(padLength, "0")}`,
  };
}

/**
 * Runs `createFn(serialStr)` and retries with incremented serial numbers if MongoDB
 * throws a duplicate key error (E11000) on `fieldName` due to concurrent requests.
 */
export async function createWithUniqueSerial(
  Model,
  fieldName,
  createFn,
  prefix = "",
  padLength = 4,
  maxAttempts = 5
) {
  const { nextNum, format } = await getNextSerial(Model, fieldName, prefix, padLength);
  let attemptNum = nextNum;

  for (let i = 0; i < maxAttempts; i++) {
    const serial = format(attemptNum);
    try {
      return await createFn(serial);
    } catch (err) {
      const isDup =
        err?.code === 11000 &&
        (err?.keyPattern?.[fieldName] || String(err?.message || "").includes(fieldName));
      if (!isDup || i === maxAttempts - 1) {
        throw err;
      }
      attemptNum += 1;
    }
  }
}
