import { NextRequest, NextResponse } from "next/server";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";

export async function GET(request: NextRequest) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Supabase is not configured. Check environment variables." },
        { status: 503 }
      );
    }

    const studentId = request.nextUrl.searchParams.get("studentId");
    if (!studentId) {
      return NextResponse.json(
        { error: "studentId query parameter is required." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseClient();

    const [studentRes, masteryRes, sessionsRes] = await Promise.all([
      supabase.from("students").select("*").eq("id", studentId).maybeSingle(),
      supabase
        .from("mastery_tracker")
        .select("*")
        .eq("student_id", studentId)
        .order("updated_at", { ascending: false }),
      supabase
        .from("study_sessions")
        .select("*")
        .eq("student_id", studentId)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    if (studentRes.error) {
      return NextResponse.json({ error: studentRes.error.message }, { status: 500 });
    }
    if (masteryRes.error) {
      return NextResponse.json({ error: masteryRes.error.message }, { status: 500 });
    }
    if (sessionsRes.error) {
      return NextResponse.json({ error: sessionsRes.error.message }, { status: 500 });
    }

    const mastery = masteryRes.data ?? [];
    const sessions = sessionsRes.data ?? [];
    const overallReadiness =
      mastery.length > 0
        ? Math.round(
            mastery.reduce((sum, item) => sum + (item.mastery_score ?? 0), 0) /
              mastery.length
          )
        : 0;

    return NextResponse.json({
      student: studentRes.data ?? null,
      mastery,
      sessions,
      overallReadiness,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch mastery dashboard data.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
