import { NextResponse, type NextRequest } from "next/server";

import { allowOpsSummary, loadOpsSummary } from "@/lib/ops-summary";
import { createSupabaseOpsDb } from "@/lib/ops-summary-db";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "cache-control": "no-store" };

function denied() {
  return new NextResponse(null, { status: 404, headers: NO_STORE });
}

/**
 * تقرير أسبوعي للبوت. التوكن في الهيدر بس، والرد أعداد.
 * التوكن الغلط والمتغير الفاضي نفس الرد، عشان محدّش يعرف المسار موجود ولا لأ.
 */
export async function GET(request: NextRequest) {
  const allowed = allowOpsSummary({
    authorization: request.headers.get("authorization"),
    search: request.nextUrl.search,
    token: process.env.OPS_SUMMARY_TOKEN,
  });
  if (!allowed) return denied();

  try {
    const summary = await loadOpsSummary(
      createSupabaseOpsDb(createAdminClient()),
      new Date(),
      process.env.AI_DAILY_MESSAGE_LIMIT,
    );
    return NextResponse.json(summary, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 500, headers: NO_STORE });
  }
}

export function POST() {
  return denied();
}

export function PUT() {
  return denied();
}

export function PATCH() {
  return denied();
}

export function DELETE() {
  return denied();
}

export function OPTIONS() {
  return denied();
}
