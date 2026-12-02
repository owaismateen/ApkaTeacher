import { NextRequest, NextResponse } from "next/server";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import type { AccessibilityMode } from "@/types";

const VALID_MODES: AccessibilityMode[] = [
  "standard",
  "dyslexia",
  "low-vision",
  "voice",
];

function isValidMode(mode: unknown): mode is AccessibilityMode {
  return typeof mode === "string" && VALID_MODES.includes(mode as AccessibilityMode);
}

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
    const { data: student, error } = await supabase
      .from("students")
      .select("*")
      .eq("id", studentId)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!student) {
      return NextResponse.json({ error: "Student not found." }, { status: 404 });
    }

    return NextResponse.json({ student });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch student.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Supabase is not configured. Check environment variables." },
        { status: 503 }
      );
    }

    const body = (await request.json()) as {
      id?: string;
      name?: string;
      board?: string;
      grade?: string;
      studyLevel?: string;
      examFocus?: string;
      accessibility_mode?: string;
    };

    const resolvedBoard =
      typeof body.examFocus === "string" && body.examFocus.trim()
        ? body.examFocus.trim()
        : typeof body.board === "string"
          ? body.board.trim()
          : "";
    const resolvedGrade =
      typeof body.studyLevel === "string" && body.studyLevel.trim()
        ? body.studyLevel.trim()
        : typeof body.grade === "string"
          ? body.grade.trim()
          : "";

    const supabase = getSupabaseClient();

    if (body.id) {
      const updates: {
        name?: string;
        board?: string;
        grade?: string;
        accessibility_mode?: AccessibilityMode;
      } = {};

      if (typeof body.name === "string" && body.name.trim()) {
        updates.name = body.name.trim();
      }
      if (resolvedBoard) {
        updates.board = resolvedBoard;
      }
      if (resolvedGrade) {
        updates.grade = resolvedGrade;
      }
      if (isValidMode(body.accessibility_mode)) {
        updates.accessibility_mode = body.accessibility_mode;
      }

      if (Object.keys(updates).length === 0) {
        const { data: existing, error: fetchError } = await supabase
          .from("students")
          .select("*")
          .eq("id", body.id)
          .maybeSingle();

        if (fetchError) {
          return NextResponse.json({ error: fetchError.message }, { status: 500 });
        }
        if (!existing) {
          return NextResponse.json({ error: "Student not found." }, { status: 404 });
        }
        return NextResponse.json({ student: existing });
      }

      const { data: updated, error: updateError } = await supabase
        .from("students")
        .update(updates)
        .eq("id", body.id)
        .select("*")
        .single();

      if (updateError) {
        return NextResponse.json({ error: updateError.message }, { status: 500 });
      }

      return NextResponse.json({ student: updated });
    }

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const board = resolvedBoard;
    const grade = resolvedGrade;
    const mode: AccessibilityMode = isValidMode(body.accessibility_mode)
      ? body.accessibility_mode
      : "standard";

    if (!name || !board || !grade) {
      return NextResponse.json(
        {
          error:
            "name, studyLevel (grade), and examFocus (board) are required to create a learner profile.",
        },
        { status: 400 }
      );
    }

    const { data: created, error: insertError } = await supabase
      .from("students")
      .insert({
        name,
        board,
        grade,
        accessibility_mode: mode,
      })
      .select("*")
      .single();

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    return NextResponse.json({ student: created }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save student.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  return POST(request);
}
