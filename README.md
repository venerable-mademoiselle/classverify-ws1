# ClassVerify

ClassVerify is a full-stack web application built on top of our Database project for room-based attendance tracking. It lets instructors manage attendance logs for their assigned courses (search, filter, view details, add, edit, delete, and export PDF reports) while admins can enroll students with auto-generated barcodes, register instructors, configure room schedules, and manage staff accounts.

## Live URL
- Web App: https://classverify-ws1-wyge.vercel.app
- API Server: https://classverify-ws1.vercel.app

## Author & Role
- Jimrex Bengoa Lorenzana (BSIT 3A) - Solo completion of React frontend, Node/Express API, PostgreSQL migration on Supabase, and Vercel deployment.

## Demo Login Credentials
- Admin: `admin` / `admin`
- Instructor (IM1 & WS1): `jsantos` / `teacher`
- Instructor (IAS1): `mreyes` / `teacher`
- Instructor (ITP2): `cmendoza` / `teacher`

## Major Table Structure (`attendance_log`)
- `log_id` (`SERIAL PRIMARY KEY`) - Auto-increment log identifier
- `student_id` (`VARCHAR(20)`, NOT NULL, FK -> `student.student_id`) - Enrolled student
- `schedule_id` (`VARCHAR(20)`, NOT NULL, FK -> `schedule.schedule_id`) - Assigned class schedule
- `scan_time` (`TIMESTAMP`, DEFAULT `CURRENT_TIMESTAMP`) - Date and time recorded
- `photo_url` (`VARCHAR(255)`, NOT NULL) - Captured photo reference path
- `attendance_status` (`VARCHAR(20)`, CHECK `IN ('Present', 'Late')`) - Attendance status

Supporting tables used for lookups and authentication:
- `student` (`student_id`, `barcode`, `student_name`, `section`)
- `schedule` (`schedule_id`, `subject_code`, `time_start`, `room_no`, `instructor_id`)
- `room` (`room_no`, `building_name`)
- `instructor` (`instructor_id`, `instructor_name`)
- `staff_account` (`staff_id`, `username`, `password`, `role`, `full_name`, `instructor_id`)

## API Routes
| Method | Route | Description |
| --- | --- | --- |
| GET | `/api/attendance-logs` | List logs with search (`q`), `status`, `schedule_id`, and `date` filters |
| GET | `/api/attendance-logs/:id` | Get full details of one attendance log |
| POST | `/api/attendance-logs` | Create a new attendance log (via student ID or barcode) |
| PUT | `/api/attendance-logs/:id` | Update an existing attendance log |
| DELETE | `/api/attendance-logs/:id` | Delete an attendance log |
| GET / POST | `/api/students` | List enrolled students or enroll a student with auto-generated barcode |
| GET / POST | `/api/instructors` | List or register instructors |
| GET / POST | `/api/schedules` | List schedules or create a room schedule with auto-generated ID |
| GET | `/api/rooms` | List rooms |
| POST | `/api/auth/login` | Authenticate staff account |
| POST | `/api/staff` | Create admin or instructor account |
| PUT | `/api/staff/password` | Reset or update staff password |

## Running Locally
1. Clone the repository:
   ```bash
   git clone [https://github.com/venerable-mademoiselle/classverify-ws1.git](https://github.com/venerable-mademoiselle/classverify-ws1.git)
