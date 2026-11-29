import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { errorResponse, HttpError, json, requireAdmin } from "@/lib/server/http";
import { planSchema, platformAudit, ser } from "@/lib/server/platform";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Plans are created ONLY by the platform admin. There are no default plans or prices. */
export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const snap = await adminDb().collection("platformPlans").orderBy("createdAt", "desc").limit(200).get();
    return json({ plans: snap.docs.map((d) => ser({ id: d.id, ...d.data() })) });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const parsed = planSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, "بيانات الباقة غير صحيحة.");
    const db = adminDb();
    const ref = await db.collection("platformPlans").add({ ...parsed.data, createdBy: admin.uid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    await platformAudit(db, admin, { action: "plan.create", entity: "plan", entityId: ref.id, summary: `إنشاء باقة ${parsed.data.name}` });
    return json({ id: ref.id }, 201);
  } catch (e) {
    return errorResponse(e);
  }
}
