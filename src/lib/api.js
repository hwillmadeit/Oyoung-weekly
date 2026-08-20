import { supabase } from "./supabaseClient";

/* Supabase time columns come back as "HH:MM:SS" — trim to "HH:MM" for the UI. */
const trimTime = (t) => (t ? t.slice(0, 5) : t);

const toAppSchedule = (row) => ({
  id: row.id,
  title: row.title,
  start: trimTime(row.start_time),
  end: trimTime(row.end_time),
});

const toAppTodo = (row) => ({
  id: row.id,
  title: row.title,
  hour: row.hour,
  done: row.done,
});

/**
 * Fetch every schedule/todo between two ISO dates ("YYYY-MM-DD", inclusive)
 * and group them into the { [dateKey]: { schedules, todos } } shape the UI uses.
 */
export async function fetchRangeAsDataMap(startDateStr, endDateStr) {
  const [{ data: scheduleRows, error: e1 }, { data: todoRows, error: e2 }] = await Promise.all([
    supabase.from("schedules").select("*").gte("date", startDateStr).lte("date", endDateStr).order("start_time"),
    supabase.from("todos").select("*").gte("date", startDateStr).lte("date", endDateStr).order("hour"),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;

  const map = {};
  const ensure = (dateStr) => {
    if (!map[dateStr]) map[dateStr] = { schedules: [], todos: [] };
    return map[dateStr];
  };
  (scheduleRows ?? []).forEach((row) => ensure(row.date).schedules.push(toAppSchedule(row)));
  (todoRows ?? []).forEach((row) => ensure(row.date).todos.push(toAppTodo(row)));
  return map;
}

/* ---------------- schedules ---------------- */

export async function insertSchedule(dateStr, { title, start, end }) {
  const { data, error } = await supabase
    .from("schedules")
    .insert({ date: dateStr, title, start_time: start, end_time: end })
    .select()
    .single();
  if (error) throw error;
  return toAppSchedule(data);
}

export async function updateScheduleRow(id, patch) {
  const payload = {};
  if (patch.title !== undefined) payload.title = patch.title;
  if (patch.start !== undefined) payload.start_time = patch.start;
  if (patch.end !== undefined) payload.end_time = patch.end;
  const { error } = await supabase.from("schedules").update(payload).eq("id", id);
  if (error) throw error;
}

export async function deleteScheduleRow(id) {
  const { error } = await supabase.from("schedules").delete().eq("id", id);
  if (error) throw error;
}

/* ---------------- todos ---------------- */

export async function insertTodo(dateStr, { title, hour }) {
  const { data, error } = await supabase
    .from("todos")
    .insert({ date: dateStr, title, hour, done: false })
    .select()
    .single();
  if (error) throw error;
  return toAppTodo(data);
}

export async function updateTodoRow(id, patch) {
  const { error } = await supabase.from("todos").update(patch).eq("id", id);
  if (error) throw error;
}

export async function deleteTodoRow(id) {
  const { error } = await supabase.from("todos").delete().eq("id", id);
  if (error) throw error;
}

/* ---------------- weekly memo ---------------- */

export async function fetchMemo(weekStartStr) {
  const { data, error } = await supabase.from("memos").select("section, content").eq("week_start", weekStartStr);
  if (error) throw error;
  const bySection = {};
  (data ?? []).forEach((row) => {
    bySection[row.section] = row.content;
  });
  return bySection;
}

export async function saveMemoSection(weekStartStr, section, content) {
  const { error } = await supabase
    .from("memos")
    .upsert({ week_start: weekStartStr, section, content }, { onConflict: "user_id,week_start,section" });
  if (error) throw error;
}
