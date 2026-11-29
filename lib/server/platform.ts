import "server-only";
import { z } from "zod";
import { FieldValue, Timestamp, type DocumentData, type Firestore } from "firebase-admin/firestore";
import { HttpError } from "./http";

/**
 * Platform-owner helpers. EVERYTHING here is a record or a read. Nothing in this module (or the routes that
 * use it) changes a clinic's access, role, claims or data because of a status or subscription value:
 * every status change is a manual decision by the platform admin, stored as a label plus an audit entry.
 */

export const CLINIC_STATUSES = ["pending_payment", "active", "expired", "suspended", "rejected", "archived"] as const;
export type ClinicStatus = (typeof CLINIC_STATUSES)[number];

/** Firestore Timestamps -> ISO strings (deep), so API responses are plain JSON. */
export function ser<T>(v: T): T {
  if (v instanceof Timestamp) return (v as unknown as Timestamp).toDate().toISOString() as unknown as T;
  if (v instanceof Date) return v.toISOString() as unknown as T;
  if (Array.isArray(v)) return v.map(ser) as unknown as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, ser(x)])) as T;
  return v;
}

export function parseDay(s: string, label: string): Date {
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) throw new HttpError(400, `تاريخ غير صحيح: ${label}`);
  return d;
}

export type Actor = { uid: string; email?: string };

/** Append-only record of every manual platform action: who, when, why. */
export async function platformAudit(
  db: Firestore,
  actor: Actor,
  entry: { action: string; clinicId?: string; entity: string; entityId: string; summary: string; reason?: string }
) {
  await db.collection("platformAudit").add({
    ...entry,
    reason: entry.reason ?? "",
    clinicId: entry.clinicId ?? "",
    byUid: actor.uid,
    byEmail: actor.email ?? "",
    at: FieldValue.serverTimestamp(),
  });
}

export type SubState = "none" | "upcoming" | "active" | "expired";

/** Display-only: derived from the dates the admin entered. It never changes anything about the clinic. */
export function subscriptionState(sub: { startsAt?: Date | null; endsAt?: Date | null } | null, now = new Date()): { state: SubState; daysLeft: number | null } {
  if (!sub?.startsAt || !sub?.endsAt) return { state: "none", daysLeft: null };
  const left = Math.ceil((sub.endsAt.getTime() - now.getTime()) / 86_400_000);
  if (sub.startsAt.getTime() > now.getTime()) return { state: "upcoming", daysLeft: left };
  return left < 0 ? { state: "expired", daysLeft: left } : { state: "active", daysLeft: left };
}

type SubDoc = { id: string; clinicId: string; startsAt: Date; endsAt: Date; cancelledAt?: Date | null; [k: string]: unknown };

export async function loadSubscriptions(db: Firestore, clinicId: string): Promise<SubDoc[]> {
  const snap = await db.collection("clinicSubscriptions").where("clinicId", "==", clinicId).get();
  return snap.docs
    .map((d) => {
      const x = d.data();
      return { ...x, id: d.id, startsAt: x.startsAt.toDate(), endsAt: x.endsAt.toDate(), cancelledAt: x.cancelledAt?.toDate?.() ?? null } as SubDoc;
    })
    .sort((a, b) => b.endsAt.getTime() - a.endsAt.getTime());
}

/** The subscription that represents the clinic now: the latest non-cancelled one by end date. */
export const currentSubscription = (subs: SubDoc[]) => subs.find((s) => !s.cancelledAt) ?? null;

export async function clinicStats(db: Firestore, clinicId: string) {
  const base = db.doc(`clinics/${clinicId}`);
  // sessions: total minus soft-deleted (deletedAt set); `== null` would miss documents that lack the field
  const [patients, sessionsAll, sessionsDeleted, appointments, users] = await Promise.all([
    base.collection("patients").count().get(),
    base.collection("sessions").count().get(),
    base.collection("sessions").where("deletedAt", "!=", null).count().get(),
    base.collection("appointments").count().get(),
    db.collection("users").where("clinicId", "==", clinicId).get(),
  ]);
  const members = users.docs.map((d) => {
    const u = d.data();
    return {
      uid: d.id,
      fullName: (u.fullName as string) ?? "",
      email: (u.email as string) ?? "",
      phone: (u.phone as string) ?? "",
      specialty: (u.specialty as string) ?? "",
      role: (u.role as string) ?? "",
      status: (u.status as string) ?? "active",
      practicing: u.practicing === true,
      createdAt: u.createdAt instanceof Timestamp ? u.createdAt.toDate().toISOString() : null,
    };
  });
  return {
    patients: patients.data().count,
    sessions: Math.max(0, sessionsAll.data().count - sessionsDeleted.data().count),
    appointments: appointments.data().count,
    managers: members.filter((m) => m.role === "manager"),
    doctors: members.filter((m) => m.role === "doctor"),
    members,
  };
}

export async function requireClinic(db: Firestore, id: string) {
  const snap = await db.doc(`clinics/${id}`).get();
  if (!snap.exists) throw new HttpError(404, "العيادة غير موجودة.");
  return snap;
}

/** Clinics that existed before the commercial layer have no `status`: they are shown as active, unchanged. */
export const statusOf = (data: DocumentData): ClinicStatus => (CLINIC_STATUSES as readonly string[]).includes(data.status) ? data.status : "active";

export const planSchema = z.object({
  name: z.string().trim().min(2).max(80),
  period: z.enum(["monthly", "yearly", "custom"]),
  price: z.number().min(0).max(10_000_000),
  currency: z.string().trim().min(2).max(6).default("EGP"),
  durationDays: z.number().int().min(1).max(3660),
  /** null = no limit. Only doctors are enforceable today (staff/branches do not exist in the product). */
  maxDoctors: z.number().int().min(1).max(10_000).nullable().default(null),
  notes: z.string().trim().max(500).default(""),
  active: z.boolean().default(true),
});

