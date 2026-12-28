import crypto from "crypto";
import { prisma } from "@/lib/prisma";

/**
 * Verify a phone OTP against the stored hash and, on success, upsert + return
 * the user. Shared by the standalone `/api/otp/verify` route and the NextAuth
 * Credentials provider so both enforce identical rules (expiry, 5-attempt cap).
 */
export async function verifyOtpAndGetUser(phone: string, otp: string) {
  const record = await prisma.otpToken.findFirst({
    where: { phone, expiresAt: { gte: new Date() } },
    orderBy: { createdAt: "desc" },
  });

  if (!record) {
    return { ok: false as const, error: "OTP expired or not found" };
  }

  // Count the attempt before looking at the code, in one conditional write, so
  // guesses sent in parallel can't all slip in under the cap.
  const { count } = await prisma.otpToken.updateMany({
    where: { id: record.id, attempts: { lt: 5 } },
    data: { attempts: { increment: 1 } },
  });
  if (count === 0) return { ok: false as const, error: "Too many failed attempts" };

  const inputHash = crypto.createHash("sha256").update(otp).digest("hex");
  if (inputHash !== record.otpHash) return { ok: false as const, error: "Invalid OTP" };

  // Expired rather than deleted: the row still counts towards the send limit. Long
  // past, not "now": the same code sent twice at once could otherwise pass twice.
  const used = await prisma.otpToken.updateMany({
    where: { id: record.id, expiresAt: { gte: new Date() } },
    data: { expiresAt: new Date(0) },
  });
  if (used.count === 0) return { ok: false as const, error: "OTP expired or not found" };

  const user = await prisma.user.upsert({
    where: { phone },
    update: {},
    create: { phone },
  });

  return { ok: true as const, user };
}
