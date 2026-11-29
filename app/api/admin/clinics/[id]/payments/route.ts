import { z } from "zod";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { errorResponse, HttpError, json, requireAdmin } from "@/lib/server/http";
import { parseDay, platformAudit, requireClinic } from "@/lib/server/platform";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  amount: z.number().positive().max(100_000_000),
  currency: z.string().trim().min(2).max(6).default("EGP"),
  paidAt: z.string().min(8).max(40),
  /** free text now (cash, bank transfer, InstaPay...); a gateway can fill `provider`/`providerRef` later */
  method: z.string().trim().min(2).max(60),
  reference: z.string().trim().max(120).default(""),
  subscriptionId: z.string().trim().max(128).optional(),
  note: z.string().trim().max(500).default(""),
  /** a payment counts as revenue only when confirmed */
  status: z.enum(["pending", "confirmed"]).default("confirmed"),
});

/** The platform admin records a payment by hand. Nothing is considered paid until it is confirmed. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin(req);
    const { id } = await params;
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, "بيانات الدفعة غير صحيحة.");
    const d = parsed.data;
    const db = adminDb();
    await requireClinic(db, id);
    if (d.subscriptionId) {
      const sub = await db.doc(`clinicSubscriptions/${d.subscriptionId}`).get();
      if (!sub.exists || sub.data()!.clinicId !== id) throw new HttpError(400, "الاشتراك لا يخص هذه العيادة.");
    }
    const ref = await db.collection("payments").add({
      clinicId: id,
      subscriptionId: d.subscriptionId ?? "",
      amount: d.amount,
      currency: d.currency,
      method: d.method,
      reference: d.reference,
      note: d.note,
      status: d.status,
      provider: "manual",
      providerRef: "",
      paidAt: Timestamp.fromDate(parseDay(d.paidAt, "تاريخ الدفع")),
      recordedBy: admin.uid,
      createdAt: FieldValue.serverTimestamp(),
    });
    await platformAudit(db, admin, { action: "payment.create", clinicId: id, entity: "payment", entityId: ref.id, summary: `تسجيل دفعة ${d.amount} ${d.currency} (${d.method}) — ${d.status === "confirmed" ? "مؤكدة" : "غير مؤكدة"}`, reason: d.note });
    return json({ id: ref.id }, 201);
  } catch (e) {
    return errorResponse(e);
  }
}
