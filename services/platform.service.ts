import { apiFetch } from "@/lib/api-client";

/** Platform-owner API client. All calls are authorised on the server (admin claim); nothing here is automatic. */

export type ClinicStatus = "pending_payment" | "active" | "expired" | "suspended" | "rejected" | "archived";
export const CLINIC_STATUS_LABEL: Record<ClinicStatus, string> = {
  pending_payment: "بانتظار الدفع",
  active: "نشطة",
  expired: "منتهية",
  suspended: "موقوفة",
  rejected: "مرفوضة",
  archived: "مؤرشفة",
};
export const CLINIC_STATUS_TONE: Record<ClinicStatus, "success" | "warning" | "danger" | "neutral" | "info"> = {
  pending_payment: "warning",
  active: "success",
  expired: "danger",
  suspended: "danger",
  rejected: "danger",
  archived: "neutral",
};
export type SubState = "none" | "upcoming" | "active" | "expired";
export const SUB_STATE_LABEL: Record<SubState, string> = { none: "بدون اشتراك", upcoming: "لم يبدأ بعد", active: "ساري", expired: "منتهي" };

export type ClinicRow = {
  id: string;
  name: string;
  phone: string;
  email: string;
  status: ClinicStatus;
  statusIsDefault: boolean;
  createdAt: string | null;
  patients: number;
  sessions: number;
  appointments: number;
  doctorsCount: number;
  managers: { uid: string; fullName: string; email: string }[];
  subscription: { id: string; planName: string; startsAt: string; endsAt: string; state: SubState; daysLeft: number | null } | null;
};

export type Member = { uid: string; fullName: string; email: string; phone: string; specialty: string; role: string; status: string; practicing: boolean; createdAt: string | null };
export type Subscription = { id: string; planId: string; planName: string; period: string; price: number; currency: string; maxDoctors: number | null; startsAt: string; endsAt: string; note: string; cancelledAt: string | null; createdAt: string };
export type Payment = { id: string; clinicId: string; clinicName?: string; subscriptionId: string; amount: number; currency: string; method: string; reference: string; note: string; status: "pending" | "confirmed" | "void"; paidAt: string; statusReason?: string };
export type AuditEntry = { id: string; action: string; summary: string; reason: string; byEmail: string; at: string };
export type Plan = { id: string; name: string; period: "monthly" | "yearly" | "custom"; price: number; currency: string; durationDays: number; maxDoctors: number | null; notes: string; active: boolean };

export type ClinicDetail = {
  clinic: { id: string; name: string; phone: string; email: string; address: string; logoUrl: string; status: ClinicStatus; statusIsDefault: boolean; createdAt: string | null };
  stats: { patients: number; sessions: number; appointments: number };
  managers: Member[];
  doctors: Member[];
  subscriptionState: { state: SubState; daysLeft: number | null };
  currentSubscriptionId: string | null;
  subscriptions: Subscription[];
  payments: Payment[];
  audit: AuditEntry[];
};

export type Overview = {
  clinics: number;
  byStatus: Record<string, number>;
  managers: number;
  doctors: number;
  patients: number;
  sessions: number;
  appointments: number;
  revenue: Record<string, number>;
  monthly: Record<string, Record<string, number>>;
  growth: Record<string, number>;
  alerts: { clinicId: string; clinicName: string; kind: "expired" | "ending_soon" | "pending_payment" | "no_subscription"; detail: string }[];
};

const j = (body: unknown) => ({ body: JSON.stringify(body) });

export const getOverview = () => apiFetch<Overview>("/api/admin/overview");
export const getClinics = () => apiFetch<{ clinics: ClinicRow[] }>("/api/admin/clinics").then((r) => r.clinics);
export const getClinicDetail = (id: string) => apiFetch<ClinicDetail>(`/api/admin/clinics/${id}`);
export const updateClinicAdmin = (id: string, patch: { name?: string; phone?: string; email?: string; address?: string; status?: ClinicStatus; reason?: string }) =>
  apiFetch(`/api/admin/clinics/${id}`, { method: "PATCH", ...j(patch) });

export const getPlans = () => apiFetch<{ plans: Plan[] }>("/api/admin/plans").then((r) => r.plans);
export type PlanInput = Omit<Plan, "id">;
export const createPlan = (p: PlanInput) => apiFetch("/api/admin/plans", { method: "POST", ...j(p) });
export const updatePlan = (id: string, p: Partial<PlanInput>) => apiFetch(`/api/admin/plans/${id}`, { method: "PATCH", ...j(p) });

export const addSubscription = (clinicId: string, s: { planId: string; startsAt: string; endsAt?: string; note?: string }) =>
  apiFetch(`/api/admin/clinics/${clinicId}/subscriptions`, { method: "POST", ...j(s) });
export const editSubscription = (clinicId: string, sid: string, s: { startsAt?: string; endsAt?: string; cancel?: boolean; reason: string }) =>
  apiFetch(`/api/admin/clinics/${clinicId}/subscriptions/${sid}`, { method: "PATCH", ...j(s) });

export const addPayment = (clinicId: string, p: { amount: number; currency: string; paidAt: string; method: string; reference?: string; subscriptionId?: string; note?: string; status: "pending" | "confirmed" }) =>
  apiFetch(`/api/admin/clinics/${clinicId}/payments`, { method: "POST", ...j(p) });
export const setPaymentStatus = (pid: string, status: "confirmed" | "void", reason: string) => apiFetch(`/api/admin/payments/${pid}`, { method: "PATCH", ...j({ status, reason }) });
export const getPayments = () => apiFetch<{ payments: Payment[]; monthly: Record<string, Record<string, number>>; total: Record<string, number> }>("/api/admin/payments");

export const money = (n: number, cur = "EGP") => `${new Intl.NumberFormat("ar-EG").format(n)} ${cur === "EGP" ? "ج.م" : cur}`;
export const moneyMap = (m: Record<string, number>) => {
  const e = Object.entries(m);
  return e.length ? e.map(([c, v]) => money(v, c)).join(" + ") : money(0);
};
export const toDate = (s?: string | null) => (s ? new Date(s) : null);
