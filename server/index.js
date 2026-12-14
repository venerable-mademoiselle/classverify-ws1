import express from "express";
import cors from "cors";
import { pool } from "./db.js";
import "dotenv/config";

const app = express();

app.use(express.json());
app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5173" }));

function isValidId(value) {
  return /^\d+$/.test(String(value)) && Number(value) > 0;
}

function validateLogInput(body, isUpdate = false) {
  const errors = [];
  const { student_id, schedule_id, photo_url, attendance_status } = body || {};

  if (!isUpdate || student_id !== undefined) {
    if (!student_id || !String(student_id).trim()) {
      errors.push("Student is required");
    }
  }

  if (!isUpdate || schedule_id !== undefined) {
    if (!schedule_id || !String(schedule_id).trim()) {
      errors.push("Schedule is required");
    }
  }

  if (!isUpdate || photo_url !== undefined) {
    if (!photo_url || !String(photo_url).trim()) {
      errors.push("Photo URL is required");
    }
  }

  if (!isUpdate || attendance_status !== undefined) {
    if (!["Present", "Late"].includes(attendance_status)) {
      errors.push("Status must be Present or Late");
    }
  }

  return errors;
}

app.get("/api/students", async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT student_id, barcode, student_name, section FROM student ORDER BY student_name ASC"
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load students" });
  }
});

app.get("/api/schedules", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT sc.schedule_id, sc.subject_code, sc.time_start, sc.room_no, r.building_name, sc.instructor_id, i.instructor_name
       FROM schedule sc
       LEFT JOIN room r ON sc.room_no = r.room_no
       LEFT JOIN instructor i ON sc.instructor_id = i.instructor_id
       ORDER BY sc.schedule_id ASC`
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load schedules" });
  }
});

app.get("/api/attendance-logs", async (req, res) => {
  const q = (req.query.q || "").trim();
  const status = (req.query.status || "").trim();
  const conditions = [];
  const params = [];

  if (q) {
    params.push(`%${q}%`);
    const idx = params.length;
    conditions.push(
      `(st.student_name ILIKE $${idx} OR st.student_id ILIKE $${idx} OR sc.subject_code ILIKE $${idx})`
    );
  }

  if (status && ["Present", "Late"].includes(status)) {
    params.push(status);
    conditions.push(`al.attendance_status = $${params.length}`);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  try {
    const { rows } = await pool.query(
      `SELECT al.log_id, al.student_id, st.student_name, st.section,
              al.schedule_id, sc.subject_code, sc.room_no, i.instructor_name,
              al.scan_time, al.photo_url, al.attendance_status
       FROM attendance_log al
       JOIN student st ON al.student_id = st.student_id
       JOIN schedule sc ON al.schedule_id = sc.schedule_id
       LEFT JOIN instructor i ON sc.instructor_id = i.instructor_id
       ${whereClause}
       ORDER BY al.log_id DESC`,
      params
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch attendance logs" });
  }
});

app.get("/api/attendance-logs/:id", async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({ error: "Invalid log ID" });
  }

  try {
    const { rows } = await pool.query(
      `SELECT al.log_id, al.student_id, st.student_name, st.barcode, st.section,
              al.schedule_id, sc.subject_code, sc.time_start, sc.room_no, r.building_name, i.instructor_name,
              al.scan_time, al.photo_url, al.attendance_status
       FROM attendance_log al
       JOIN student st ON al.student_id = st.student_id
       JOIN schedule sc ON al.schedule_id = sc.schedule_id
       LEFT JOIN room r ON sc.room_no = r.room_no
       LEFT JOIN instructor i ON sc.instructor_id = i.instructor_id
       WHERE al.log_id = $1`,
      [Number(req.params.id)]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Attendance log not found" });
    }

    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch attendance log" });
  }
});

app.post("/api/attendance-logs", async (req, res) => {
  const errors = validateLogInput(req.body, false);
  if (errors.length > 0) {
    return res.status(400).json({ error: "Please fix the highlighted fields", errors });
  }

  const { student_id, schedule_id, photo_url, attendance_status, scan_time } = req.body;

  try {
    const { rows } = await pool.query(
      `INSERT INTO attendance_log (student_id, schedule_id, scan_time, photo_url, attendance_status)
       VALUES ($1, $2, COALESCE($3::timestamp, CURRENT_TIMESTAMP), $4, $5)
       RETURNING *`,
      [
        String(student_id).trim(),
        String(schedule_id).trim(),
        scan_time || null,
        String(photo_url).trim(),
        attendance_status,
      ]
    );

    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    if (err.code === "23503" || err.code === "22P02") {
      return res.status(400).json({ error: "Invalid student, schedule, or status value" });
    }
    res.status(500).json({ error: "Failed to create attendance log" });
  }
});

app.put("/api/attendance-logs/:id", async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({ error: "Invalid log ID" });
  }

  const errors = validateLogInput(req.body, false);
  if (errors.length > 0) {
    return res.status(400).json({ error: "Please fix the highlighted fields", errors });
  }

  const { student_id, schedule_id, photo_url, attendance_status, scan_time } = req.body;

  try {
    const result = await pool.query(
      `UPDATE attendance_log
       SET student_id = $1,
           schedule_id = $2,
           scan_time = COALESCE($3::timestamp, scan_time),
           photo_url = $4,
           attendance_status = $5
       WHERE log_id = $6
       RETURNING *`,
      [
        String(student_id).trim(),
        String(schedule_id).trim(),
        scan_time || null,
        String(photo_url).trim(),
        attendance_status,
        Number(req.params.id),
      ]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Attendance log not found" });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    if (err.code === "23503" || err.code === "22P02") {
      return res.status(400).json({ error: "Invalid student, schedule, or status value" });
    }
    res.status(500).json({ error: "Failed to update attendance log" });
  }
});

app.delete("/api/attendance-logs/:id", async (req, res) => {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({ error: "Invalid log ID" });
  }

  try {
    const result = await pool.query(
      "DELETE FROM attendance_log WHERE log_id = $1",
      [Number(req.params.id)]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Attendance log not found" });
    }

    res.status(204).end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to delete attendance log" });
  }
});

if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`API running at http://localhost:${PORT}`));
}

export default app;