"use client";

import Link from "next/link";
import { AlertTriangle, Building2, CalendarDays, Clock, Dumbbell, Flag, Stethoscope, UserCog, Users, Wallet, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { useLoad } from "@/hooks/use-load";
import { getAdminCounts } from "@/services/admin.service";
import { CLINIC_STATUS_LABEL, getOverview, money, moneyMap, type ClinicStatus } from "@/services/platform.service";

function Stat({ icon: Icon, label, value, href }: { icon: LucideIcon; label: string; value: string | number | undefined; href?: string }) {
  const body = (
    <>
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent-50 text-accent-600"><Icon className="h-5 w-5" aria-hidden /></span>
      <span className="min-w-0">
        <span className="block truncate text-2xl font-bold text-primary">{value ?? 0}</span>
        <span className="block truncate text-xs text-muted">{label}</span>
      </span>
    </>
  );
  return href ? <Link href={href} className="card flex items-center gap-3 p-4 hover:shadow-pop">{body}</Link> : <div className="card flex items-center gap-3 p-4">{body}</div>;
}

const ALERT_LABEL = { expired: "اشتراك منتهي", ending_soon: "ينتهي قريبًا", pending_payment: "بانتظار الدفع", no_subscription: "بدون اشتراك" } as const;
const ALERT_TONE = { expired: "danger", ending_soon: "warning", pending_payment: "warning", no_subscription: "neutral" } as const;

function Bars({ data, fmt }: { data: [string, number][]; fmt: (n: number) => string }) {
  const max = Math.max(1, ...data.map(([, v]) => v));
  if (!data.length) return <p className="py-6 text-center text-sm text-muted">لا توجد بيانات بعد.</p>;
  return (
    <ul className="space-y-2">
      {data.map(([k, v]) => (
        <li key={k} className="flex items-center gap-3 text-sm">
          <span className="w-16 shrink-0 text-xs text-muted" dir="ltr">{k}</span>
          <span className="h-3 flex-1 overflow-hidden rounded-full bg-canvas"><span className="block h-full rounded-full bg-accent" style={{ width: `${(v / max) * 100}%` }} /></span>
          <span className="w-28 shrink-0 text-end font-semibold text-ink">{fmt(v)}</span>
        </li>
      ))}
    </ul>
  );
}

export default function AdminHome() {
  const ov = useLoad(() => getOverview(), []);
  const counts = useLoad(() => getAdminCounts(), []);
  const o = ov.data;
  const growth = Object.entries(o?.growth ?? {}).sort().slice(-12) as [string, number][];
  const rev = Object.entries(o?.monthly ?? {}).sort().slice(-12).map(([m, byCur]) => [m, Object.values(byCur).reduce((a, b) => a + b, 0)] as [string, number]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader title="لوحة إدارة المنصة" description="كل ما هنا عرض وتنبيه فقط. لا يتغيّر شيء في أي عيادة إلا بقرار منك." />

      {ov.error ? (
        <ErrorState message={ov.error} onRetry={ov.reload} />
      ) : ov.loading || !o ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat icon={Building2} label="إجمالي العيادات" value={o.clinics} href="/admin/clinics" />
            <Stat icon={UserCog} label="مديرو العيادات" value={o.managers} />
            <Stat icon={Users} label="الدكاترة" value={o.doctors} />
            <Stat icon={Users} label="المرضى" value={o.patients} />
            <Stat icon={Stethoscope} label="الجلسات" value={o.sessions} />
            <Stat icon={CalendarDays} label="المواعيد" value={o.appointments} />
            <Stat icon={Wallet} label="إيرادات الاشتراكات (مؤكدة)" value={moneyMap(o.revenue)} href="/admin/payments" />
            <Stat icon={Clock} label="تنبيهات تحتاج قرارك" value={o.alerts.length} />
          </div>

          <section className="card p-4 sm:p-5">
            <h2 className="mb-3 font-bold text-primary">العيادات حسب الحالة</h2>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(CLINIC_STATUS_LABEL) as ClinicStatus[]).map((s) => (
                <Link key={s} href={`/admin/clinics?status=${s}`}><Badge tone="neutral" className="text-sm">{CLINIC_STATUS_LABEL[s]}: {o.byStatus[s] ?? 0}</Badge></Link>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted">العيادات التي لم تُسجَّل لها حالة (القديمة) تُعرض «نشطة» ولم يتغيّر فيها شيء.</p>
          </section>

          <section className="card p-4 sm:p-5">
            <h2 className="mb-3 flex items-center gap-2 font-bold text-primary"><AlertTriangle className="h-5 w-5 text-warning" aria-hidden />تنبيهات (للعلم فقط، العيادات تعمل كالمعتاد)</h2>
            {o.alerts.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted">لا توجد تنبيهات.</p>
            ) : (
              <ul className="divide-y divide-line">
                {o.alerts.map((a, i) => (
                  <li key={i}>
                    <Link href={`/admin/clinics/${a.clinicId}`} className="flex items-center justify-between gap-2 py-2.5 hover:text-secondary">
                      <span className="min-w-0 truncate font-semibold text-ink">{a.clinicName || "(بدون اسم)"}</span>
                      <span className="flex shrink-0 items-center gap-2 text-xs text-muted">{a.detail}<Badge tone={ALERT_TONE[a.kind]}>{ALERT_LABEL[a.kind]}</Badge></span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="card p-4 sm:p-5">
              <h2 className="mb-3 font-bold text-primary">الإيرادات الشهرية (مؤكدة)</h2>
              <Bars data={rev} fmt={(n) => money(n)} />
            </section>
            <section className="card p-4 sm:p-5">
              <h2 className="mb-3 font-bold text-primary">نمو التسجيلات (عيادات جديدة)</h2>
              <Bars data={growth} fmt={(n) => `${n} عيادة`} />
            </section>
          </div>
          <p className="text-xs text-muted">غير متاح في المنتج حاليًا فلا يُعرض: الموظفون، الفروع، وإيرادات ومصروفات العيادات الداخلية.</p>
        </>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat icon={Users} label="الحسابات المسجلة" value={counts.data?.doctors} href="/admin/doctors" />
        <Stat icon={Dumbbell} label="التمارين العامة" value={counts.data?.publicExercises} href="/admin/exercises" />
        <Stat icon={Flag} label="بلاغات مفتوحة" value={counts.data?.openReports} href="/admin/reports" />
      </div>
    </div>
  );
}
