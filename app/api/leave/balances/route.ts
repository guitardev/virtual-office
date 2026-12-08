import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getFiscalYear } from "@/lib/leave-utils";
import { resolveRequestActor } from "@/lib/server-session";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      userId,
      fiscalYear,
      sickDaysCarried,
      sickDaysCarriedH1,
      sickDaysCarriedH2,
      personalDaysCarried,
      personalDaysCarriedH1,
      personalDaysCarriedH2,
      maternityDaysCarried,
      vacationAccumulatedDays,
      vacationAnnualDays,
      vacationDaysCarried,
      actorId: bodyActorId,
      actorRole: bodyActorRole,
      actorName: bodyActorName,
    } = body || {};

    const auth = resolveRequestActor(req, {
      actorId: bodyActorId,
      actorName: bodyActorName,
      actorRole: bodyActorRole,
    });
    if (!auth.ok) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }
    const actorId = auth.actor.id;
    const actorRole = auth.actor.role;
    const actorName = auth.actor.name || bodyActorName || "";

    if (!userId) {
      return NextResponse.json(
        { success: false, error: "ต้องระบุ userId" },
        { status: 400 }
      );
    }

    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Supabase ยังไม่ถูกตั้งค่า" },
        { status: 500 }
      );
    }
    const db = supabase;
    let isAllowed = actorRole === "admin";
    if (!isAllowed && (actorId || actorName)) {
      const [{ data: editors }, { data: customRole }] = await Promise.all([
        db
          .from("attendance_authorized_editors")
          .select("member_id, member_name"),
        actorId
          ? db
              .from("leave_authorized_roles")
              .select("can_verify")
              .eq("user_id", actorId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      isAllowed = Boolean(
        customRole?.can_verify ||
          editors?.some(
            (e) =>
              (actorId && e.member_id === actorId) ||
              (actorName && e.member_name?.trim() === actorName.trim())
          )
      );
    }

    if (!isAllowed) {
      return NextResponse.json(
        { success: false, error: "เฉพาะ Admin หรือผู้ดูแลลงเวลาเท่านั้นที่ตั้งค่ายอดวันลาได้" },
        { status: 403 }
      );
    }

    const fy = Number(fiscalYear || getFiscalYear());
    const nowIso = new Date().toISOString();
    const round1 = (n: number) => Math.round(Number(n || 0) * 10) / 10;

    const hasSplitSick =
      sickDaysCarriedH1 !== undefined || sickDaysCarriedH2 !== undefined;
    const sickH1 = hasSplitSick
      ? round1(Number(sickDaysCarriedH1 || 0))
      : round1(Number(sickDaysCarried || 0));
    const sickH2 = hasSplitSick ? round1(Number(sickDaysCarriedH2 || 0)) : 0;
    const totalSick = hasSplitSick
      ? round1(sickH1 + sickH2)
      : round1(Number(sickDaysCarried || 0));

    const hasSplitPersonal =
      personalDaysCarriedH1 !== undefined || personalDaysCarriedH2 !== undefined;
    const personalH1 = hasSplitPersonal
      ? round1(Number(personalDaysCarriedH1 || 0))
      : round1(Number(personalDaysCarried || 0));
    const personalH2 = hasSplitPersonal
      ? round1(Number(personalDaysCarriedH2 || 0))
      : 0;
    const totalPersonal = hasSplitPersonal
      ? round1(personalH1 + personalH2)
      : round1(Number(personalDaysCarried || 0));

    const basePayload = {
      user_id: userId,
      fiscal_year: fy,
      sick_days_carried: totalSick,
      personal_days_carried: totalPersonal,
      maternity_days_carried: round1(Number(maternityDaysCarried || 0)),
      vacation_accumulated_days: round1(Number(vacationAccumulatedDays || 0)),
      vacation_annual_days: round1(Number(vacationAnnualDays ?? 10)),
      vacation_days_carried: round1(Number(vacationDaysCarried || 0)),
      updated_by: actorName || actorId || null,
      updated_at: nowIso,
    };

    const splitPayload = {
      ...basePayload,
      sick_days_carried_h1: sickH1,
      sick_days_carried_h2: sickH2,
      personal_days_carried_h1: personalH1,
      personal_days_carried_h2: personalH2,
    };

    let needsHalfYearBalanceMigration = false;
    let { data, error } = await db
      .from("leave_balances")
      .upsert(splitPayload, { onConflict: "user_id,fiscal_year" })
      .select("*")
      .single();

    if (
      error &&
      (error.code === "42703" ||
        error.code === "PGRST204" ||
        /sick_days_carried_h1|sick_days_carried_h2|personal_days_carried_h1|personal_days_carried_h2/i.test(
          error.message || ""
        ))
    ) {
      needsHalfYearBalanceMigration = true;
      const fallbackRes = await db
        .from("leave_balances")
        .upsert(basePayload, { onConflict: "user_id,fiscal_year" })
        .select("*")
        .single();
      data = fallbackRes.data;
      error = fallbackRes.error;
    }

    if (error) throw error;

    return NextResponse.json({
      success: true,
      needsHalfYearBalanceMigration,
      balance: {
        id: data.id,
        userId: data.user_id,
        fiscalYear: data.fiscal_year,
        sickDaysCarried: Number(data.sick_days_carried || 0),
        sickDaysCarriedH1:
          data.sick_days_carried_h1 !== undefined &&
          data.sick_days_carried_h1 !== null
            ? Number(data.sick_days_carried_h1)
            : sickH1,
        sickDaysCarriedH2:
          data.sick_days_carried_h2 !== undefined &&
          data.sick_days_carried_h2 !== null
            ? Number(data.sick_days_carried_h2)
            : sickH2,
        personalDaysCarried: Number(data.personal_days_carried || 0),
        personalDaysCarriedH1:
          data.personal_days_carried_h1 !== undefined &&
          data.personal_days_carried_h1 !== null
            ? Number(data.personal_days_carried_h1)
            : personalH1,
        personalDaysCarriedH2:
          data.personal_days_carried_h2 !== undefined &&
          data.personal_days_carried_h2 !== null
            ? Number(data.personal_days_carried_h2)
            : personalH2,
        maternityDaysCarried: Number(data.maternity_days_carried || 0),
        vacationAccumulatedDays: Number(data.vacation_accumulated_days || 0),
        vacationAnnualDays: Number(data.vacation_annual_days ?? 10),
        vacationDaysCarried: Number(data.vacation_days_carried || 0),
        updatedBy: data.updated_by,
        updatedAt: data.updated_at,
      },
    });
  } catch (err) {
    console.error("POST /api/leave/balances error:", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "ไม่สามารถบันทึกยอดวันลาได้",
      },
      { status: 500 }
    );
  }
}
