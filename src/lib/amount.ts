export const xlmToStroops = (value: string) => {
  if (!/^(0|[1-9]\d*)(?:\.(\d{1,7}))?$/.test(value)) throw new Error("Enter an XLM amount with at most 7 decimal places.");
  const [whole, fraction = ""] = value.split(".");
  const stroops = BigInt(whole) * 10_000_000n + BigInt(fraction.padEnd(7, "0"));
  if (stroops <= 0n || stroops > (1n << 127n) - 1n) throw new Error("Enter a positive XLM amount.");
  return stroops;
};
export const formatXlm = (stroops: bigint) => `${stroops / 10_000_000n}.${String(stroops % 10_000_000n).padStart(7, "0").replace(/0+$/, "") || "0"}`;
