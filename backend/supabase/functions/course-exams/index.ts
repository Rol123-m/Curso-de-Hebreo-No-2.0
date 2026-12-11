import { createClient } from "npm:@supabase/supabase-js@2.95.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://rol123-m.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}
const text = (v: unknown) => String(v ?? "").trim();
const normalize = (v: unknown) => text(v).normalize("NFKC").toLocaleLowerCase("es").replace(/\s+/g, " ");
const SUBMISSION_GRACE_MS = 5000; // Margen técnico para que la entrega llegue al servidor al agotarse el contador.

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  const origin = req.headers.get("Origin");
  if (origin && origin !== "https://rol123-m.github.io" &&
      origin !== "http://localhost:5500" && origin !== "http://127.0.0.1:5500") {
    return json({ error: "Origen no autorizado." }, 403);
  }
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!url || !anonKey || !serviceKey) return json({ error: "Configuración segura incompleta." }, 500);
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return json({ error: "Inicia sesión para continuar." }, 401);
  const token = auth.slice(7);
  const userClient = createClient(url, anonKey, { global: { headers: { Authorization: auth } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "La sesión no es válida." }, 401);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    const body = await req.json();
    const action = text(body?.action);
    const { data: profile, error: profileError } = await admin.from("profiles")
      .select("id,role,account_status,is_active").eq("id", authData.user.id).maybeSingle();
    if (profileError || !profile || profile.account_status !== "active" || profile.is_active !== true) {
      return json({ error: "La cuenta no está activa." }, 403);
    }

    if (action === "start") {
      if (profile.role !== "estudiante") return json({ error: "Esta evaluación está disponible para estudiantes matriculados." }, 403);
      const examId = text(body?.exam_id);
      if (!examId) return json({ error: "No se indicó la evaluación." }, 400);
      const { data: exam, error: examError } = await admin.from("exams")
        .select("id,course_id,lesson_id,title,is_published,allow_retake,time_limit_minutes,available_from,available_until")
        .eq("id", examId).maybeSingle();
      if (examError || !exam || !exam.is_published) return json({ error: "La evaluación no está disponible." }, 404);
      const { data: enrollment, error: enrollmentError } = await admin.from("enrollments")
        .select("id").eq("course_id", exam.course_id).eq("student_id", profile.id).eq("status", "active").maybeSingle();
      if (enrollmentError || !enrollment) return json({ error: "No tienes matrícula activa en este curso." }, 403);
      const now = Date.now();
      if (exam.available_from && now < new Date(exam.available_from).getTime()) return json({ error: "La evaluación todavía no está disponible." }, 409);
      if (exam.available_until && now > new Date(exam.available_until).getTime()) return json({ error: "El plazo de esta evaluación ha terminado." }, 409);
      const { data: attempts, error: attemptsError } = await admin.from("exam_attempts")
        .select("id,attempt_number,status,started_at").eq("exam_id", examId).eq("student_id", profile.id).order("attempt_number", { ascending: false });
      if (attemptsError) throw attemptsError;
      const previous = attempts ?? [];
      const current = previous.find((a: any) => a.status === "in_progress");
      if (current) {
        const expired = exam.time_limit_minutes && now > new Date(current.started_at).getTime() + exam.time_limit_minutes * 60000 + SUBMISSION_GRACE_MS;
        if (expired) {
          await admin.from("exam_attempts").update({ status: "expired" }).eq("id", current.id).eq("status", "in_progress");
        } else {
          const { data: questions, error: questionError } = await admin.from("exam_questions")
            .select("id,question_type,prompt,options,points,sort_order").eq("exam_id", examId).order("sort_order");
          if (questionError) throw questionError;
          return json({ success: true, attempt_id: current.id, started_at: current.started_at, time_limit_minutes: exam.time_limit_minutes, exam_title: exam.title, questions: questions ?? [] });
        }
      }
      if (!exam.allow_retake && previous.length > 0) {
        return json({ error: "Esta evaluación permite un solo intento y ya existe una entrega registrada." }, 409);
      }
      const { data: questions, error: questionError } = await admin.from("exam_questions")
        .select("id,question_type,prompt,options,points,sort_order").eq("exam_id", examId).order("sort_order");
      if (questionError) throw questionError;
      if (!questions?.length) return json({ error: "El profesor todavía no ha añadido preguntas a esta evaluación." }, 409);
      const { data: attempt, error: createError } = await admin.from("exam_attempts").insert({
        exam_id: examId, course_id: exam.course_id, student_id: profile.id,
        attempt_number: previous.length + 1, answers: [], status: "in_progress",
      }).select("id,started_at").single();
      if (createError) throw createError;
      return json({ success: true, attempt_id: attempt.id, started_at: attempt.started_at, time_limit_minutes: exam.time_limit_minutes, exam_title: exam.title, questions });
    }

    if (action === "submit") {
      if (profile.role !== "estudiante") return json({ error: "Solo el estudiante puede entregar esta evaluación." }, 403);
      const attemptId = text(body?.attempt_id);
      const answers = Array.isArray(body?.answers) ? body.answers : [];
      if (!attemptId) return json({ error: "No se indicó el intento." }, 400);
      const { data: attempt, error: attemptError } = await admin.from("exam_attempts")
        .select("id,exam_id,course_id,student_id,status,started_at,score,max_score,answers").eq("id", attemptId).eq("student_id", profile.id).maybeSingle();
      if (attemptError || !attempt) return json({ error: "Este intento no está disponible." }, 409);
      const { data: exam, error: examError } = await admin.from("exams")
        .select("id,title,time_limit_minutes,passing_score").eq("id", attempt.exam_id).maybeSingle();
      if (examError || !exam) return json({ error: "No se encontró la evaluación." }, 404);

      // Reintento idempotente: si el servidor ya calificó pero la respuesta de red se perdió,
      // devuelve la nota existente y repara una nota faltante sin volver a calificar.
      if (attempt.status === "graded") {
        const { data: savedGrade, error: savedGradeError } = await admin.from("grades")
          .select("points,points_possible,feedback").eq("exam_attempt_id", attemptId).maybeSingle();
        if (savedGradeError) throw savedGradeError;
        const score = Number(savedGrade?.points ?? attempt.score) || 0;
        const maxScore = Number(savedGrade?.points_possible ?? attempt.max_score) || 0;
        if (!savedGrade) {
          const percentage = maxScore ? Math.round(score / maxScore * 100) : 0;
          const passed = exam.passing_score == null || percentage >= Number(exam.passing_score);
          const { error: repairError } = await admin.from("grades").insert({
            course_id: attempt.course_id, student_id: profile.id, exam_attempt_id: attemptId,
            title: exam.title, points: score, points_possible: maxScore,
            feedback: passed ? "Aprobado · calificación automática." : "No aprobado · calificación automática.",
          });
          if (repairError) throw repairError;
        }
        const percentage = maxScore ? Math.round(score / maxScore * 100) : 0;
        const passed = exam.passing_score == null || percentage >= Number(exam.passing_score);
        return json({ success: true, score, max_score: maxScore, percentage, passed, passing_score: exam.passing_score, message: "La evaluación ya estaba entregada y su resultado ha sido recuperado." });
      }
      if (attempt.status !== "in_progress") return json({ error: "Este intento ya no está disponible." }, 409);
      if (exam.time_limit_minutes && Date.now() > new Date(attempt.started_at).getTime() + exam.time_limit_minutes * 60000 + SUBMISSION_GRACE_MS) {
        await admin.from("exam_attempts").update({ status: "expired", submitted_at: new Date().toISOString() }).eq("id", attemptId).eq("status", "in_progress");
        return json({ error: "El tiempo de la evaluación terminó; el intento quedó cerrado." }, 409);
      }
      const { data: questions, error: questionError } = await admin.from("exam_questions")
        .select("id,question_type,answer_key,points").eq("exam_id", exam.id);
      if (questionError) throw questionError;
      const answerMap = new Map(answers.map((a: any) => [text(a.question_id), a.answer]));
      let score = 0, maxScore = 0;
      const safeAnswers = (questions ?? []).map((q: any) => {
        const points = Number(q.points) || 0; maxScore += points;
        const answer = answerMap.get(q.id);
        const correct = normalize(q.answer_key?.correct ?? q.answer_key);
        const isCorrect = normalize(answer) === correct;
        if (isCorrect) score += points;
        return { question_id: q.id, answer: answer ?? "", is_correct: isCorrect };
      });
      const now = new Date().toISOString();
      const percentage = maxScore ? Math.round(score / maxScore * 100) : 0;
      const passed = exam.passing_score == null || percentage >= Number(exam.passing_score);
      const { data: updated, error: updateError } = await admin.from("exam_attempts")
        .update({ answers: safeAnswers, score, max_score: maxScore, status: "graded", submitted_at: now, graded_at: now })
        .eq("id", attemptId).eq("status", "in_progress").select("id").maybeSingle();
      if (updateError) throw updateError;
      if (!updated) return json({ error: "El intento ya fue entregado." }, 409);
      const { error: gradeError } = await admin.from("grades").insert({
        course_id: attempt.course_id, student_id: profile.id, exam_attempt_id: attemptId,
        title: exam.title, points: score, points_possible: maxScore,
        feedback: passed ? "Aprobado · calificación automática." : "No aprobado · calificación automática.",
      });
      if (gradeError) throw gradeError;
      return json({ success: true, score, max_score: maxScore, percentage, passed, passing_score: exam.passing_score, message: "La evaluación fue entregada y calificada." });
    }
    return json({ error: "Acción no reconocida." }, 400);
  } catch (error) {
    console.error("course-exams:", error);
    return json({ error: error instanceof Error ? error.message : "No se pudo procesar la evaluación." }, 500);
  }
});