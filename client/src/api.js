const API = (import.meta.env.VITE_API_URL || "http://localhost:3000") + "/api";

export async function getAttendanceLogs(q = "", status = "") {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (status) params.set("status", status);
  const query = params.toString() ? `?${params.toString()}` : "";
  const res = await fetch(`${API}/attendance-logs${query}`);
  if (!res.ok) throw new Error("Failed to load attendance logs");
  return res.json();
}

export async function getAttendanceLogById(id) {
  const res = await fetch(`${API}/attendance-logs/${id}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Attendance log not found");
  }
  return res.json();
}

export async function createAttendanceLog(payload) {
  const res = await fetch(`${API}/attendance-logs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error || "Failed to create attendance log");
    error.errors = data.errors || [];
    throw error;
  }
  return data;
}

export async function updateAttendanceLog(id, payload) {
  const res = await fetch(`${API}/attendance-logs/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error || "Failed to update attendance log");
    error.errors = data.errors || [];
    throw error;
  }
  return data;
}

export async function deleteAttendanceLog(id) {
  const res = await fetch(`${API}/attendance-logs/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Failed to delete attendance log");
  }
}

export async function getStudents() {
  const res = await fetch(`${API}/students`);
  if (!res.ok) throw new Error("Failed to load students");
  return res.json();
}

export async function getSchedules() {
  const res = await fetch(`${API}/schedules`);
  if (!res.ok) throw new Error("Failed to load schedules");
  return res.json();
}