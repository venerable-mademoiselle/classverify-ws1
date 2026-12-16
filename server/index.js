import express from "express";
import cors from "cors";
import { pool } from "./db.js";
import "dotenv/config";

const app = express();

app.use(express.json());

const allowedOrigins = [
  "http://localhost:5173",
  (process.env.CLIENT_URL || "").replace(/\/+$/, ""),
].filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin.replace(/\/+$/, ""))) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS"));
    },
  })
);

function isValidId(value) {
  return /^\d+$/.test(String(value)) && Number(value) > 0;
}

async function generateNextScheduleId() {
  const { rows } = await pool.query("SELECT schedule_id FROM schedule");
  let maxNum = 100;
  for (const row of rows) {
    const match = String(row.schedule_id || "").match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `SCH-${maxNum + 1}`;
}

async function generateNextInstructorId() {
  const { rows } = await pool.query("SELECT instructor_id FROM instructor");
  let maxNum = 0;
  for (const row of rows) {
    const match = String(row.instructor_id || "").match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `INS-${String(maxNum + 1).padStart(3, "0")}`;
}

function validateLogInput(body, hasBarcode = false) {
  const errors = [];
  const { student_id, schedule_id, photo_url, attendance_status } = body || {};

  if (!hasBarcode && (!student_id || !String(student_id).trim())) {
    errors.push("Student is required");
  }
  if (!schedule_id || !String(schedule_id).trim()) {
    errors.push("Schedule is required");
  }
  if (!photo_url || !String(photo_url).trim()) {
    errors.push("Photo URL is required");
  } else if (String(photo_url).trim().length > 255) {
    errors.push("Photo URL must be 255 characters or less");
  }
  if (!["Present", "Late"].includes(attendance_status)) {
    errors.push("Status must be Present or Late");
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

app.post("/api/students", async (req, res) => {
  const { student_id, barcode, student_name, section } = req.body || {};
  const sid = String(student_id || "").trim();
  const name = String(student_name || "").trim();
  const sec = String(section || "").trim();

  if (!sid || !name || !sec) {
    return res.status(400).json({ error: "Student ID, Name, and Section are required" });
  }
  if (sid.length > 20 || sec.length > 20) {
    return res.status(400).json({ error: "Student ID or Section is too long" });
  }

  try {
    let code = String(barcode || "").trim();
    if (!code) {
      code = `BC-${sid}`;
      const existing = await pool.query("SELECT 1 FROM student WHERE barcode = $1", [code]);
      if (existing.rows.length > 0) {
        code = `BC-${sid}-${Math.floor(100 + Math.random() * 900)}`;
      }
    }

    const { rows } = await pool.query(
      `INSERT INTO student (student_id, barcode, student_name, section)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [sid, code, name, sec]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    if (err.code === "23505") {
      return res.status(409).json({ error: "That Student ID is already registered" });
    }
    res.status(500).json({ error: "Failed to enroll student" });
  }
});

app.get("/api/instructors", async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT instructor_id, instructor_name FROM instructor ORDER BY instructor_name ASC"
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load instructors" });
  }
});

app.post("/api/instructors", async (req, res) => {
  const id = String(req.body?.instructor_id || "").trim();
  const name = String(req.body?.instructor_name || "").trim();

  if (!id || !name) {
    return res.status(400).json({ error: "Instructor ID and Name are required" });
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO instructor (instructor_id, instructor_name)
       VALUES ($1, $2)
       ON CONFLICT (instructor_id) DO UPDATE SET instructor_name = EXCLUDED.instructor_name
       RETURNING *`,
      [id, name]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to save instructor" });
  }
});

app.get("/api/rooms", async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT room_no, building_name FROM room ORDER BY room_no ASC"
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load rooms" });
  }
});

app.get("/api/schedules", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT sc.schedule_id, sc.subject_code, sc.time_start, sc.room_no, r.building_name, sc.instructor_id, i.instructor_name
       FROM schedule sc
       LEFT JOIN room r ON sc.room_no = r.room_no
       LEFT JOIN instructor i ON sc.instructor_id = i.instructor_id
       ORDER BY sc.time_start ASC, sc.schedule_id ASC`
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load schedules" });
  }
});

app.post("/api/schedules", async (req, res) => {
  const subject_code = String(req.body?.subject_code || "").trim();
  const time_start = String(req.body?.time_start || "").trim();
  const room_no = String(req.body?.room_no || "").trim();
  const building_name = String(req.body?.building_name || "IIT Building").trim();
  const instructor_id = String(req.body?.instructor_id || "").trim();
  const instructor_name = String(req.body?.instructor_name || "").trim();

  if (!subject_code || !time_start || !room_no || !instructor_id) {
    return res.status(400).json({ error: "Subject Code, Time Start, Room, and Instructor are required" });
  }

  try {
    const schedule_id = String(req.body?.schedule_id || "").trim() || (await generateNextScheduleId());

    await pool.query(
      `INSERT INTO room (room_no, building_name)
       VALUES ($1, $2)
       ON CONFLICT (room_no) DO NOTHING`,
      [room_no, building_name]
    );

    if (instructor_name) {
      await pool.query(
        `INSERT INTO instructor (instructor_id, instructor_name)
         VALUES ($1, $2)
         ON CONFLICT (instructor_id) DO NOTHING`,
        [instructor_id, instructor_name]
      );
    }

    const { rows } = await pool.query(
      `INSERT INTO schedule (schedule_id, subject_code, time_start, room_no, instructor_id)
       VALUES ($1, $2, $3::time, $4, $5)
       ON CONFLICT (schedule_id) DO UPDATE
       SET subject_code = EXCLUDED.subject_code,
           time_start = EXCLUDED.time_start,
           room_no = EXCLUDED.room_no,
           instructor_id = EXCLUDED.instructor_id
       RETURNING *`,
      [schedule_id, subject_code, time_start, room_no, instructor_id]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    if (err.code === "23503") {
      return res.status(400).json({ error: "Register the Instructor first before linking to a schedule" });
    }
    res.status(500).json({ error: "Failed to save schedule" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const username = String(req.body?.username || "").trim();
  const password = String(req.body?.password || "");

  if (!username || !password) {
    return res.status(400).json({ error: "Username and password are required" });
  }

  try {
    const { rows } = await pool.query(
      `SELECT staff_id, username, role, full_name, instructor_id
       FROM staff_account
       WHERE username = $1 AND password = $2`,
      [username, password]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: "Invalid username or password" });
    }

    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Login failed" });
  }
});

app.post("/api/staff", async (req, res) => {
  const full_name = String(req.body?.full_name || "").trim();
  const roleInput = String(req.body?.role || "").trim().toLowerCase();
  const role = roleInput === "admin" || roleInput === "administrator" ? "admin" : "teacher";
  const username = String(req.body?.username || "").trim();
  const password = String(req.body?.password || "");
  let instructor_id = String(req.body?.instructor_id || "").trim() || null;
  const subject_code = String(req.body?.subject_code || "").trim();
  const time_start = String(req.body?.time_start || "").trim();
  const room_no = String(req.body?.room_no || "").trim();
  const building_name = String(req.body?.building_name || "IIT Building").trim();

  if (!full_name || !roleInput || !username || !password) {
    return res.status(400).json({ error: "Full name, role, username, and password are required" });
  }

  try {
    let generated_schedule_id = null;

    if (role === "teacher") {
      if (!instructor_id) {
        instructor_id = await generateNextInstructorId();
      }

      await pool.query(
        `INSERT INTO instructor (instructor_id, instructor_name)
         VALUES ($1, $2)
         ON CONFLICT (instructor_id) DO UPDATE SET instructor_name = EXCLUDED.instructor_name`,
        [instructor_id, full_name]
      );

      if (subject_code && time_start && room_no) {
        generated_schedule_id = await generateNextScheduleId();
        await pool.query(
          `INSERT INTO room (room_no, building_name)
           VALUES ($1, $2)
           ON CONFLICT (room_no) DO NOTHING`,
          [room_no, building_name]
        );
        await pool.query(
          `INSERT INTO schedule (schedule_id, subject_code, time_start, room_no, instructor_id)
           VALUES ($1, $2, $3::time, $4, $5)`,
          [generated_schedule_id, subject_code, time_start, room_no, instructor_id]
        );
      }
    }

    const { rows } = await pool.query(
      `INSERT INTO staff_account (username, password, role, full_name, instructor_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING staff_id, username, role, full_name, instructor_id`,
      [username, password, role, full_name, instructor_id]
    );

    res.status(201).json({ ...rows[0], generated_schedule_id });
  } catch (err) {
    console.error(err);
    if (err.code === "23505") {
      return res.status(409).json({ error: "That username is already taken" });
    }
    res.status(500).json({ error: "Failed to create staff account" });
  }
});

app.put("/api/staff/password", async (req, res) => {
  const username = String(req.body?.username || "").trim();
  const old_password = req.body?.old_password;
  const new_password = String(req.body?.new_password || "");

  if (!username || !new_password) {
    return res.status(400).json({ error: "Username and new password are required" });
  }

  try {
    if (old_password !== undefined) {
      const check = await pool.query(
        "SELECT staff_id FROM staff_account WHERE username = $1 AND password = $2",
        [username, String(old_password)]
      );
      if (check.rows.length === 0) {
        return res.status(400).json({ error: "Old password is incorrect" });
      }
    }

    const result = await pool.query(
      "UPDATE staff_account SET password = $1 WHERE username = $2 RETURNING username",
      [new_password, username]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "User not found in the system" });
    }

    res.json({ updated: true, username });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to update password" });
  }
});

app.get("/api/attendance-logs", async (req, res) => {
  const q = (req.query.q || "").trim();
  const status = (req.query.status || "").trim();
  const schedule_id = (req.query.schedule_id || "").trim();
  const date = (req.query.date || "").trim();
  const conditions = [];
  const params = [];

  if (q) {
    params.push(`%${q}%`);
    const idx = params.length;
    conditions.push(
      `(st.student_name ILIKE $${idx} OR st.student_id ILIKE $${idx} OR st.barcode ILIKE $${idx} OR sc.subject_code ILIKE $${idx})`
    );
  }

  if (status && ["Present", "Late"].includes(status)) {
    params.push(status);
    conditions.push(`al.attendance_status = $${params.length}`);
  }

  if (schedule_id) {
    params.push(schedule_id);
    conditions.push(`al.schedule_id = $${params.length}`);
  }

  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    params.push(date);
    conditions.push(`DATE(al.scan_time) = $${params.length}::date`);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  try {
    const { rows } = await pool.query(
      `SELECT al.log_id, al.student_id, st.student_name, st.barcode, st.section,
              al.schedule_id, sc.subject_code, sc.time_start, sc.room_no, i.instructor_name,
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
  const rawBarcode = String(req.body?.barcode || "").trim();
  const errors = validateLogInput(req.body, Boolean(rawBarcode));
  if (errors.length > 0) {
    return res.status(400).json({ error: "Please fix the highlighted fields", errors });
  }

  let resolvedStudentId = String(req.body?.student_id || "").trim();
  const { schedule_id, photo_url, attendance_status, scan_time } = req.body;

  try {
    if (!resolvedStudentId && rawBarcode) {
      const lookup = await pool.query(
        "SELECT student_id FROM student WHERE barcode = $1",
        [rawBarcode]
      );
      if (lookup.rows.length === 0) {
        return res.status(404).json({ error: "Barcode ID not found in student records" });
      }
      resolvedStudentId = lookup.rows[0].student_id;
    }

    const { rows } = await pool.query(
      `INSERT INTO attendance_log (student_id, schedule_id, scan_time, photo_url, attendance_status)
       VALUES ($1, $2, COALESCE($3::timestamp, CURRENT_TIMESTAMP), $4, $5)
       RETURNING *`,
      [
        resolvedStudentId,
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