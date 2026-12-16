const API = (import.meta.env.VITE_API_URL || "http://localhost:3000") + "/api";

async function request(path, options = {}) {
  const res = await fetch(`${API}${path}`, options);
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error || "Request failed");
    error.errors = data.errors || [];
    throw error;
  }
  return data;
}

export function getAttendanceLogs({ q = "", status = "", schedule_id = "", date = "" } = {}) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (status) params.set("status", status);
  if (schedule_id) params.set("schedule_id", schedule_id);
  if (date) params.set("date", date);
  const query = params.toString() ? `?${params.toString()}` : "";
  return request(`/attendance-logs${query}`);
}

export function getAttendanceLogById(id) {
  return request(`/attendance-logs/${id}`);
}

export function createAttendanceLog(payload) {
  return request("/attendance-logs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateAttendanceLog(id, payload) {
  return request(`/attendance-logs/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function deleteAttendanceLog(id) {
  return request(`/attendance-logs/${id}`, { method: "DELETE" });
}

export function getStudents() {
  return request("/students");
}

export function createStudent(payload) {
  return request("/students", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function getInstructors() {
  return request("/instructors");
}

export function createInstructor(payload) {
  return request("/instructors", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function getSchedules() {
  return request("/schedules");
}

export function createSchedule(payload) {
  return request("/schedules", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function loginStaff(payload) {
  return request("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function createStaffAccount(payload) {
  return request("/staff", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateStaffPassword(payload) {
  return request("/staff/password", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}