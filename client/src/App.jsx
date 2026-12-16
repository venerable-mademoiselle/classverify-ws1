import { useState, useEffect, useRef } from "react";
import "./index.css";
import {
  getAttendanceLogs,
  getAttendanceLogById,
  createAttendanceLog,
  updateAttendanceLog,
  deleteAttendanceLog,
  getStudents,
  createStudent,
  getInstructors,
  createInstructor,
  getSchedules,
  createSchedule,
  loginStaff,
  createStaffAccount,
  updateStaffPassword,
} from "./api";

const localISODate = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
};

const getInitials = (name) =>
  String(name || "ST")
    .split(/[\s,]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");

const formatTime = (value) => {
  if (!value) return "--:--";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
};

const parseTimeToMinutes = (t) => {
  if (!t) return 0;
  const parts = String(t).split(":");
  return Number(parts[0] || 0) * 60 + Number(parts[1] || 0);
};

const formatScheduleTime = (t) => {
  if (!t) return "";
  const [hStr, mStr] = String(t).split(":");
  const h = Number(hStr || 0);
  const m = String(mStr || "00").padStart(2, "0");
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${m} ${suffix}`;
};

const resolveAutoSchedule = (allSchedules, nowDate, deployedTerminal) => {
  if (!allSchedules || allSchedules.length === 0) return null;

  let pool = allSchedules;
  if (deployedTerminal?.room_no) {
    const roomOnly = allSchedules.filter((s) => s.room_no === deployedTerminal.room_no);
    if (roomOnly.length > 0) pool = roomOnly;
  }

  const ordered = [...pool].sort(
    (a, b) => parseTimeToMinutes(a.time_start) - parseTimeToMinutes(b.time_start)
  );

  const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();
  let chosen = null;

  for (const sc of ordered) {
    if (parseTimeToMinutes(sc.time_start) <= nowMins) {
      chosen = sc;
    }
  }

  return chosen || ordered[0];
};

function EyeIcon({ visible }) {
  return visible ? (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
      <line x1="1" y1="1" x2="23" y2="23"></line>
    </svg>
  ) : (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
      <circle cx="12" cy="12" r="3"></circle>
    </svg>
  );
}

function FaceIdSvg({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 8V6a2 2 0 0 1 2-2h2"></path>
      <path d="M16 4h2a2 2 0 0 1 2 2v2"></path>
      <path d="M20 16v2a2 2 0 0 1-2 2h-2"></path>
      <path d="M8 20H6a2 2 0 0 1-2-2v-2"></path>
      <line x1="9" y1="9" x2="9" y2="10.6"></line>
      <line x1="15" y1="9" x2="15" y2="10.6"></line>
      <path d="M12 9.5v3.2a1 1 0 0 1-1 1"></path>
      <path d="M9.4 15.6a3.5 3.5 0 0 0 5.2 0"></path>
    </svg>
  );
}

function CheckSvg({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" className="island-check-path"></polyline>
    </svg>
  );
}

function FaceIdOrb({ phase }) {
  return (
    <div className={`faceid-orb ${phase}`}>
      <svg className="faceid-ring-spin" viewBox="0 0 80 80" fill="none">
        <circle cx="40" cy="40" r="35" strokeWidth="3.2" className="spin-track" />
        <circle
          cx="40"
          cy="40"
          r="35"
          stroke="currentColor"
          strokeWidth="3.4"
          strokeLinecap="round"
          strokeDasharray="118 220"
          className="spin-arc"
        />
      </svg>
      <svg className="faceid-ring-done" viewBox="0 0 80 80" fill="none">
        <circle cx="40" cy="40" r="35" className="done-fill" />
        <circle cx="40" cy="40" r="35" strokeWidth="3.4" strokeLinecap="round" className="done-stroke" />
      </svg>
      <div className="faceid-face-layer">
        <FaceIdSvg size={32} />
      </div>
      <div className="faceid-check-layer">
        <CheckSvg size={34} />
      </div>
    </div>
  );
}

const emptyTerminal = {
  subject_code: "",
  time_start: "08:00",
  room_no: "",
  building_name: "IIT Building",
  instructor_id: "",
  allowed_barcodes: [],
};

const emptyLogForm = {
  log_id: null,
  student_id: "",
  schedule_id: "",
  photo_url: "",
  attendance_status: "Present",
};

const emptyEnroll = {
  student_id: "",
  student_name: "",
  program: "",
  section: "",
  generated_barcode: "",
};

const emptyStaff = {
  full_name: "",
  role: "",
  username: "",
  password: "",
  instructor_id: "",
  subject_code: "",
  time_start: "08:00",
  room_no: "",
  building_name: "IIT Building",
  selected_students: [],
};

export default function App() {
  const [view, setView] = useState("scanner");
  const [adminView, setAdminView] = useState("config");
  const [scanStep, setScanStep] = useState(1);
  const [isFlashing, setIsFlashing] = useState(false);
  const [isScanning, setIsScanning] = useState(false);

  const [students, setStudents] = useState([]);
  const [instructors, setInstructors] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [logs, setLogs] = useState([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState("");

  const [searchQ, setSearchQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [detailLog, setDetailLog] = useState(null);
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logForm, setLogForm] = useState(emptyLogForm);
  const [logFormErrors, setLogFormErrors] = useState([]);

  const [barcode, setBarcode] = useState("");
  const [message, setMessage] = useState("");
  const [roomConfig, setRoomConfig] = useState(emptyTerminal);
  const [activeTerminal, setActiveTerminal] = useState(null);
  const [terminalClosed, setTerminalClosed] = useState(false);
  const [configStudentSearch, setConfigStudentSearch] = useState("");
  const [staffStudentSearch, setStaffStudentSearch] = useState("");

  const [enrollData, setEnrollData] = useState(emptyEnroll);
  const [isStudentSaved, setIsStudentSaved] = useState(false);
  const [isStudentSaving, setIsStudentSaving] = useState(false);

  const [instructorData, setInstructorData] = useState({ name: "", instructor_id: "", generated_barcode: "" });
  const [isRegistered, setIsRegistered] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  const [newStaff, setNewStaff] = useState(emptyStaff);
  const [resetData, setResetData] = useState({ currentUsername: "", newPassword: "", confirmPassword: "" });

  const [loginData, setLoginData] = useState({ username: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [showStaffPassword, setShowStaffPassword] = useState(false);
  const [showTPass, setShowTPass] = useState(false);

  const [currentUser, setCurrentUser] = useState(null);

  const [island, setIsland] = useState({
    show: false,
    closing: false,
    mode: "success",
    phase: "verified",
    title: "",
    subtitle: "",
    id: 0,
  });

  const [modal, setModal] = useState({ show: false, title: "", message: "", type: "info", action: null });
  const [fullScreenPhoto, setFullScreenPhoto] = useState(null);
  const [time, setTime] = useState(new Date());

  const [activeSubject, setActiveSubject] = useState(0);
  const [includePhotos, setIncludePhotos] = useState(true);
  const [teacherDate, setTeacherDate] = useState(localISODate);
  const [showAllDates, setShowAllDates] = useState(true);
  const [teacherPass, setTeacherPass] = useState({ old: "", new: "", confirm: "" });

  const barcodeRef = useRef(null);
  const studentBarcodeRef = useRef(null);
  const videoRef = useRef(null);
  const hiddenInputRef = useRef(null);
  const pdfLoader = useRef(null);
  const canvasLoader = useRef(null);
  const sessionTimerRef = useRef(null);
  const islandTimersRef = useRef([]);

  const clearIslandTimers = () => {
    islandTimersRef.current.forEach((t) => clearTimeout(t));
    islandTimersRef.current = [];
  };

  const dismissIsland = () => {
    clearIslandTimers();
    setIsland((prev) => (prev.show ? { ...prev, closing: true } : prev));
    const hideTimer = setTimeout(() => {
      setIsland((prev) => ({ ...prev, show: false, closing: false }));
    }, 340);
    islandTimersRef.current.push(hideTimer);
  };

  const triggerIsland = (mode, title, subtitle = "", duration = 5000) => {
    clearIslandTimers();
    const nextId = Date.now();

    if (mode === "faceid") {
      setIsland({
        show: true,
        closing: false,
        mode: "faceid",
        phase: "scanning",
        title: "Face ID",
        subtitle: "Authenticating...",
        id: nextId,
      });

      const verifyTimer = setTimeout(() => {
        setIsland((prev) =>
          prev.id === nextId
            ? { ...prev, phase: "verified", title, subtitle }
            : prev
        );
      }, 1450);

      const closeTimer = setTimeout(() => {
        dismissIsland();
      }, 4900);

      islandTimersRef.current.push(verifyTimer, closeTimer);
      return;
    }

    setIsland({
      show: true,
      closing: false,
      mode,
      phase: "verified",
      title,
      subtitle,
      id: nextId,
    });

    const closeTimer = setTimeout(() => {
      dismissIsland();
    }, duration);
    islandTimersRef.current.push(closeTimer);
  };

  const sortedStudents = [...students].sort((a, b) =>
    String(a.student_name || "").localeCompare(String(b.student_name || ""))
  );

  const filterChecklist = (term) => {
    const q = term.trim().toLowerCase();
    if (!q) return sortedStudents;
    return sortedStudents.filter(
      (st) =>
        String(st.student_id || "").toLowerCase().includes(q) ||
        String(st.student_name || "").toLowerCase().includes(q)
    );
  };

  const configFilteredStudents = filterChecklist(configStudentSearch);
  const staffFilteredStudents = filterChecklist(staffStudentSearch);

  const autoSchedule = resolveAutoSchedule(schedules, time, activeTerminal);

  const teacherSchedules =
    currentUser?.instructor_id
      ? schedules.filter((s) => s.instructor_id === currentUser.instructor_id)
      : schedules;

  const currentTeacherSub = teacherSchedules[activeSubject] || null;

  const loadMasterData = async () => {
    try {
      const [st, ins, sc] = await Promise.all([getStudents(), getInstructors(), getSchedules()]);
      setStudents(Array.isArray(st) ? st : []);
      setInstructors(Array.isArray(ins) ? ins : []);
      setSchedules(Array.isArray(sc) ? sc : []);
    } catch {
      setLogsError("Cannot reach the server API. Check your connection.");
    }
  };

  const loadTeacherLogs = async ({
    q = searchQ,
    status = statusFilter,
    schedule_id = currentTeacherSub?.schedule_id || "",
    date = showAllDates ? "" : teacherDate,
  } = {}) => {
    if (!schedule_id) {
      setLogs([]);
      return;
    }
    setLogsLoading(true);
    setLogsError("");
    try {
      const data = await getAttendanceLogs({ q, status, schedule_id, date });
      setLogs(Array.isArray(data) ? data : []);
    } catch (err) {
      setLogsError(err.message || "Failed to load attendance logs");
    } finally {
      setLogsLoading(false);
    }
  };

  useEffect(() => {
    document.title = "ClassVerify";
    loadMasterData();
    const fontLink = document.createElement("link");
    fontLink.href = "https://fonts.googleapis.com/css2?family=Libre+Barcode+128&display=swap";
    fontLink.rel = "stylesheet";
    document.head.appendChild(fontLink);
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => {
      clearInterval(timer);
      clearIslandTimers();
    };
  }, []);

  useEffect(() => {
    if (view === "admin" || view === "teacher" || view === "scanner") {
      loadMasterData();
    }
  }, [view, adminView]);

  useEffect(() => {
    if (view === "teacher" && currentTeacherSub?.schedule_id) {
      const t = setTimeout(() => {
        loadTeacherLogs({
          q: searchQ,
          status: statusFilter,
          schedule_id: currentTeacherSub.schedule_id,
          date: showAllDates ? "" : teacherDate,
        });
      }, 200);
      return () => clearTimeout(t);
    }
  }, [view, currentTeacherSub?.schedule_id, searchQ, statusFilter, showAllDates, teacherDate]);

  useEffect(() => {
    let stream = null;
    if (view === "scanner" && !terminalClosed) {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        navigator.mediaDevices
          .getUserMedia({ video: true })
          .then((media) => {
            stream = media;
            if (videoRef.current) videoRef.current.srcObject = media;
          })
          .catch(() => {});
      }
    }
    return () => {
      if (stream) stream.getTracks().forEach((track) => track.stop());
    };
  }, [view, terminalClosed]);

  useEffect(() => {
    if (view === "scanner" && scanStep === 1 && !terminalClosed && !modal.show) {
      hiddenInputRef.current?.focus();
    }
  }, [view, scanStep, terminalClosed, modal.show]);

  useEffect(() => {
    return () => {
      if (sessionTimerRef.current) clearTimeout(sessionTimerRef.current);
    };
  }, []);

  const ensureScript = (loaderRef, src, ready) => {
    if (ready()) return Promise.resolve();
    if (!loaderRef.current) {
      loaderRef.current = new Promise((resolve) => {
        const script = document.createElement("script");
        script.src = src;
        script.onload = () => resolve();
        document.body.appendChild(script);
      });
    }
    return loaderRef.current;
  };

  const startTerminalCountdown = () => {
    if (sessionTimerRef.current) return;
    sessionTimerRef.current = setTimeout(() => {
      sessionTimerRef.current = null;
      setTerminalClosed(true);
      setScanStep(1);
      setBarcode("");
    }, 30 * 60 * 1000);
  };

  const handleBarcodeSubmit = (e) => {
    e.preventDefault();
    const scanned = barcode.trim();
    if (!scanned || terminalClosed) return;

    const matchedStudent = students.find((s) => s.barcode === scanned);
    const activeInstructorId = activeTerminal?.instructor_id || autoSchedule?.instructor_id;
    const matchedInstructor = activeInstructorId && scanned === activeInstructorId;

    if (activeTerminal && activeTerminal.allowed_barcodes.length > 0) {
      const allowed = activeTerminal.allowed_barcodes.includes(scanned);
      if (!allowed && !matchedInstructor) {
        triggerIsland("error", "Scan Rejected", "Barcode ID is not listed for this room terminal.");
        setBarcode("");
        return;
      }
    } else if (!matchedStudent && !matchedInstructor) {
      triggerIsland("error", "Barcode Not Found", "Enroll this student before scanning.");
      setBarcode("");
      return;
    }

    if (matchedInstructor) {
      startTerminalCountdown();
      setMessage("Instructor Verified: 30-Minute Session Started");
      triggerIsland("success", "Instructor Verified", "30-minute attendance window is now active.");
      setBarcode("");
      return;
    }

    setIsScanning(true);
    setTimeout(() => {
      setScanStep(2);
      setIsScanning(false);
    }, 650);
  };

  const handleCaptureAndVerify = async () => {
    setIsFlashing(true);
    setTimeout(() => setIsFlashing(false), 450);
    setMessage("");

    if (!autoSchedule?.schedule_id) {
      triggerIsland("error", "No Active Schedule", "Configure a room schedule first.");
      return;
    }

    const nowMins = time.getHours() * 60 + time.getMinutes();
    const startMins = parseTimeToMinutes(autoSchedule.time_start);
    const computedStatus = nowMins > startMins + 15 ? "Late" : "Present";

    try {
      await createAttendanceLog({
        barcode: barcode.trim(),
        schedule_id: autoSchedule.schedule_id,
        photo_url: `captures/${barcode.trim()}_${Date.now()}.jpg`,
        attendance_status: computedStatus,
      });
      setMessage(`Identity Verified: Marked ${computedStatus} (${autoSchedule.subject_code})`);
      triggerIsland("faceid", `Marked ${computedStatus}`, `${autoSchedule.subject_code} · Attendance Recorded`);
    } catch (err) {
      setMessage(`Verification Failed: ${err.message}`);
      triggerIsland("error", "Verification Failed", err.message);
    }

    setTimeout(() => {
      setScanStep(1);
      setBarcode("");
      setMessage("");
      hiddenInputRef.current?.focus();
    }, 3200);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!loginData.username || !loginData.password) {
      triggerIsland("error", "Missing Information", "Enter both your Username and Password.");
      return;
    }

    try {
      const account = await loginStaff({
        username: loginData.username.trim(),
        password: loginData.password,
      });

      const hour = new Date().getHours();
      const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
      triggerIsland("faceid", `${greet}, ${account.full_name}`, "Verified");

      setActiveSubject(0);
      setSearchQ("");
      setStatusFilter("");
      setCurrentUser(account);
      setView(account.role);
      setLoginData({ username: "", password: "" });
    } catch (err) {
      triggerIsland("error", "Access Denied", err.message || "Invalid username or password");
    }
  };

  const attemptLogout = () => {
    setModal({
      show: true,
      title: "Confirm Logout",
      message: "Are you sure you want to log out of your session?",
      type: "warn",
      action: () => {
        setCurrentUser(null);
        setActiveSubject(0);
        setLogs([]);
        setView("scanner");
        setScanStep(1);
        setBarcode("");
        setMessage("");
        setModal({ show: false, title: "", message: "", type: "info", action: null });
        triggerIsland("success", "Signed Out", "Returned to ClassVerify Station.");
      },
    });
  };

  const toggleTerminalStudent = (barcodeVal) => {
    setRoomConfig((prev) => {
      const exists = prev.allowed_barcodes.includes(barcodeVal);
      return {
        ...prev,
        allowed_barcodes: exists
          ? prev.allowed_barcodes.filter((b) => b !== barcodeVal)
          : [...prev.allowed_barcodes, barcodeVal],
      };
    });
  };

  const toggleStaffStudent = (barcodeVal) => {
    setNewStaff((prev) => {
      const exists = prev.selected_students.includes(barcodeVal);
      return {
        ...prev,
        selected_students: exists
          ? prev.selected_students.filter((b) => b !== barcodeVal)
          : [...prev.selected_students, barcodeVal],
      };
    });
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (!roomConfig.subject_code || !roomConfig.room_no || !roomConfig.instructor_id || !roomConfig.time_start) {
      triggerIsland("error", "Incomplete Fields", "Fill in subject code, room, time start, and instructor.");
      return;
    }

    const matchedIns = instructors.find((i) => i.instructor_id === roomConfig.instructor_id);
    try {
      const saved = await createSchedule({
        subject_code: roomConfig.subject_code,
        time_start: roomConfig.time_start,
        room_no: roomConfig.room_no,
        building_name: roomConfig.building_name || "IIT Building",
        instructor_id: roomConfig.instructor_id,
        instructor_name: matchedIns?.instructor_name || "",
      });

      setActiveTerminal({
        ...roomConfig,
        schedule_id: saved.schedule_id,
      });
      setTerminalClosed(false);
      await loadMasterData();
      triggerIsland(
        "success",
        `Deployed ${saved.schedule_id}`,
        `${saved.subject_code} in ${saved.room_no} saved to database.`,
        5500
      );
      setRoomConfig(emptyTerminal);
      setConfigStudentSearch("");
    } catch (err) {
      triggerIsland("error", "Save Failed", err.message);
    }
  };

  const handleEnrollStudent = async (e) => {
    e.preventDefault();
    if (isStudentSaved) {
      setEnrollData(emptyEnroll);
      setIsStudentSaved(false);
      return;
    }

    if (!enrollData.student_id || !enrollData.student_name || !enrollData.program || !enrollData.section) {
      triggerIsland("error", "Missing Fields", "Fill in Student ID, Full Name, Program, and Section.");
      return;
    }

    setIsStudentSaving(true);
    try {
      const saved = await createStudent({
        student_id: enrollData.student_id.trim(),
        student_name: enrollData.student_name.trim(),
        section: `${enrollData.program} ${enrollData.section.trim()}`,
      });
      await loadMasterData();
      setEnrollData((prev) => ({
        ...prev,
        generated_barcode: saved.barcode,
      }));
      setIsStudentSaved(true);
      triggerIsland("success", "Student Enrolled", `Generated Barcode: ${saved.barcode}`, 5500);
    } catch (err) {
      triggerIsland("error", "Registration Failed", err.message);
    } finally {
      setIsStudentSaving(false);
    }
  };

  const downloadStudentBarcodeImage = async () => {
    if (!studentBarcodeRef.current) return;
    await ensureScript(
      canvasLoader,
      "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js",
      () => window.html2canvas
    );
    const canvas = await window.html2canvas(studentBarcodeRef.current, { backgroundColor: "#ffffff" });
    const link = document.createElement("a");
    link.download = `Student_Barcode_${enrollData.student_id}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    triggerIsland("success", "Barcode Downloaded", `Saved for ${enrollData.student_id}.`);
  };

  const handleRegisterInstructor = async (e) => {
    e.preventDefault();
    if (isRegistered) {
      setInstructorData({ name: "", instructor_id: "", generated_barcode: "" });
      setIsRegistered(false);
      return;
    }
    if (!instructorData.name || !instructorData.instructor_id) {
      triggerIsland("error", "Missing Fields", "Enter both Instructor ID and Instructor Name.");
      return;
    }

    setIsGenerating(true);
    try {
      await createInstructor({
        instructor_id: instructorData.instructor_id.trim(),
        instructor_name: instructorData.name.trim(),
      });
      await loadMasterData();
      setInstructorData((prev) => ({ ...prev, generated_barcode: prev.instructor_id.trim() }));
      setIsRegistered(true);
      triggerIsland("success", "Instructor Saved", `${instructorData.name.trim()} added to database.`);
    } catch (err) {
      triggerIsland("error", "Save Failed", err.message);
    } finally {
      setIsGenerating(false);
    }
  };

  const downloadBarcodeImage = async () => {
    if (!barcodeRef.current) return;
    await ensureScript(
      canvasLoader,
      "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js",
      () => window.html2canvas
    );
    const canvas = await window.html2canvas(barcodeRef.current, { backgroundColor: "#ffffff" });
    const link = document.createElement("a");
    link.download = `Instructor_Barcode_${instructorData.instructor_id}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    triggerIsland("success", "Barcode Downloaded", `Saved for ${instructorData.instructor_id}.`);
  };

  const handleAddStaff = async (e) => {
    e.preventDefault();
    if (!newStaff.full_name || !newStaff.role || !newStaff.username || !newStaff.password) {
      triggerIsland("error", "Missing Fields", "Fill in Full Name, Role, Username, and Password.");
      return;
    }

    try {
      const saved = await createStaffAccount(newStaff);
      await loadMasterData();
      if (newStaff.role === "Instructor" && saved.generated_schedule_id && newStaff.selected_students.length > 0) {
        setActiveTerminal({
          schedule_id: saved.generated_schedule_id,
          subject_code: newStaff.subject_code,
          time_start: newStaff.time_start,
          room_no: newStaff.room_no,
          building_name: newStaff.building_name,
          instructor_id: saved.instructor_id,
          allowed_barcodes: newStaff.selected_students,
        });
      }
      const schedNote = saved.generated_schedule_id ? ` · ${saved.generated_schedule_id}` : "";
      triggerIsland("success", "Account Created", `${saved.username} ready to log in${schedNote}`, 5500);
      setNewStaff(emptyStaff);
      setStaffStudentSearch("");
    } catch (err) {
      triggerIsland("error", "Account Failed", err.message);
    }
  };

  const handleResetCreds = async (e) => {
    e.preventDefault();
    if (!resetData.currentUsername || !resetData.newPassword || !resetData.confirmPassword) {
      triggerIsland("error", "Incomplete Fields", "Fill in all fields to reset credentials.");
      return;
    }
    if (resetData.newPassword !== resetData.confirmPassword) {
      triggerIsland("error", "Password Mismatch", "The new passwords do not match.");
      return;
    }

    try {
      await updateStaffPassword({
        username: resetData.currentUsername.trim(),
        new_password: resetData.newPassword,
      });
      triggerIsland("success", "Credentials Updated", `Password reset for ${resetData.currentUsername.trim()}.`);
      setResetData({ currentUsername: "", newPassword: "", confirmPassword: "" });
    } catch (err) {
      triggerIsland("error", "Reset Failed", err.message);
    }
  };

  const handleTeacherPassChange = async (e) => {
    e.preventDefault();
    if (!teacherPass.old || !teacherPass.new || !teacherPass.confirm) {
      triggerIsland("error", "Incomplete Fields", "Fill in all password fields.");
      return;
    }
    if (teacherPass.new !== teacherPass.confirm) {
      triggerIsland("error", "Password Mismatch", "The new passwords do not match.");
      return;
    }

    try {
      await updateStaffPassword({
        username: currentUser.username,
        old_password: teacherPass.old,
        new_password: teacherPass.new,
      });
      triggerIsland("success", "Password Changed", "Your new password is saved.");
      setTeacherPass({ old: "", new: "", confirm: "" });
    } catch (err) {
      triggerIsland("error", "Update Failed", err.message);
    }
  };

  const openAddLogModal = () => {
    setLogForm({
      log_id: null,
      student_id: sortedStudents[0]?.student_id || "",
      schedule_id: currentTeacherSub?.schedule_id || teacherSchedules[0]?.schedule_id || "",
      photo_url: "",
      attendance_status: "Present",
    });
    setLogFormErrors([]);
    setLogModalOpen(true);
  };

  const openEditLogModal = (log) => {
    setLogForm({
      log_id: log.log_id,
      student_id: log.student_id,
      schedule_id: log.schedule_id,
      photo_url: log.photo_url,
      attendance_status: log.attendance_status,
    });
    setLogFormErrors([]);
    setLogModalOpen(true);
  };

  const openDetailLog = async (id) => {
    try {
      const data = await getAttendanceLogById(id);
      setDetailLog(data);
    } catch (err) {
      triggerIsland("error", "Not Found", err.message);
    }
  };

  const handleSaveLog = async (e) => {
    e.preventDefault();
    const errs = [];
    if (!logForm.student_id) errs.push("Please choose a student.");
    if (!logForm.schedule_id) errs.push("Please choose a schedule.");
    if (!logForm.photo_url.trim()) errs.push("Photo URL is required.");
    if (!["Present", "Late"].includes(logForm.attendance_status)) errs.push("Status must be Present or Late.");
    if (errs.length > 0) {
      setLogFormErrors(errs);
      return;
    }

    try {
      if (logForm.log_id) {
        await updateAttendanceLog(logForm.log_id, logForm);
        triggerIsland("success", "Log Updated", `Attendance log #${logForm.log_id} saved.`);
      } else {
        await createAttendanceLog(logForm);
        triggerIsland("success", "Log Added", "New attendance record saved.");
      }
      setLogModalOpen(false);
      await loadTeacherLogs();
    } catch (err) {
      setLogFormErrors(err.errors?.length ? err.errors : [err.message]);
    }
  };

  const confirmDeleteLog = (log) => {
    setModal({
      show: true,
      title: "Delete Attendance Log",
      message: `Delete log #${log.log_id} for ${log.student_name}?`,
      type: "warn",
      action: async () => {
        try {
          await deleteAttendanceLog(log.log_id);
          setModal({ show: false, title: "", message: "", type: "info", action: null });
          triggerIsland("success", "Log Deleted", `Removed record #${log.log_id}.`);
          await loadTeacherLogs();
        } catch (err) {
          setModal({ show: false, title: "", message: "", type: "info", action: null });
          triggerIsland("error", "Delete Failed", err.message);
        }
      },
    });
  };

  const handleDownloadPDF = async () => {
    const element = document.getElementById("pdf-area");
    if (!element) return;
    const code = currentTeacherSub?.subject_code || "Attendance";
    const filename = `${teacherDate}_${code}_Attendance_Log.pdf`;
    await ensureScript(
      pdfLoader,
      "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js",
      () => window.html2pdf
    );

    const prevScroll = window.scrollY;
    window.scrollTo(0, 0);
    element.classList.add("exporting");
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    try {
      await window.html2pdf()
        .set({
          margin: [0.45, 0.45, 0.45, 0.45],
          filename,
          image: { type: "jpeg", quality: 0.98 },
          html2canvas: { scale: 2, useCORS: true, scrollX: 0, scrollY: 0 },
          jsPDF: { unit: "in", format: "letter", orientation: "portrait" },
        })
        .from(element)
        .save();
      triggerIsland("success", "PDF Exported", filename);
    } finally {
      element.classList.remove("exporting");
      window.scrollTo(0, prevScroll);
    }
  };

  const messageOk = message.startsWith("Identity") || message.startsWith("Instructor");

  return (
    <div className="app-wrapper">
      {island.show && (
        <div className="dynamic-island-wrap">
          <div
            key={island.id}
            onClick={dismissIsland}
            className={`dynamic-island ${
              island.mode === "faceid" ? "island-faceid enter-faceid" : `island-pill enter-${island.mode}`
            }${island.closing ? " closing" : ""}`}
          >
            {island.mode === "faceid" ? (
              <>
                <FaceIdOrb phase={island.phase} />
                <div className="faceid-label">{island.title}</div>
                <div className={`faceid-status${island.phase === "scanning" ? " scanning-txt" : ""}`}>
                  {island.subtitle}
                </div>
              </>
            ) : (
              <>
                <div className={`island-badge ${island.mode === "error" ? "err" : "ok"}`}>
                  {island.mode === "error" ? <FaceIdSvg size={22} /> : <CheckSvg size={22} />}
                </div>
                <div className="island-copy">
                  <div className="island-title">{island.title}</div>
                  {island.subtitle && <div className="island-sub">{island.subtitle}</div>}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {fullScreenPhoto && (
        <div className="fullscreen-overlay" onClick={() => setFullScreenPhoto(null)}>
          <div className="fullscreen-photo">{fullScreenPhoto}</div>
        </div>
      )}

      {detailLog && (
        <div className="modal-overlay" onClick={() => setDetailLog(null)}>
          <div className="modal-box detail-box" onClick={(e) => e.stopPropagation()}>
            <h3 className="modal-title">Attendance Log #{detailLog.log_id}</h3>
            <div className="detail-grid">
              <div><strong>Student:</strong> {detailLog.student_name}</div>
              <div><strong>Student ID:</strong> {detailLog.student_id}</div>
              <div><strong>Barcode ID:</strong> {detailLog.barcode}</div>
              <div><strong>Section:</strong> {detailLog.section || "N/A"}</div>
              <div><strong>Schedule ID:</strong> {detailLog.schedule_id}</div>
              <div><strong>Subject:</strong> {detailLog.subject_code}</div>
              <div><strong>Room:</strong> {detailLog.room_no || "N/A"} ({detailLog.building_name || "N/A"})</div>
              <div><strong>Instructor:</strong> {detailLog.instructor_name || "N/A"}</div>
              <div><strong>Scan Time:</strong> {formatTime(detailLog.scan_time)}</div>
              <div><strong>Status:</strong> {detailLog.attendance_status}</div>
              <div className="detail-full"><strong>Photo URL:</strong> {detailLog.photo_url}</div>
            </div>
            <button type="button" className="modal-btn" onClick={() => setDetailLog(null)}>Close</button>
          </div>
        </div>
      )}

      {logModalOpen && (
        <div className="modal-overlay" onClick={() => setLogModalOpen(false)}>
          <div className="modal-box detail-box" onClick={(e) => e.stopPropagation()}>
            <h3 className="modal-title">{logForm.log_id ? `Edit Log #${logForm.log_id}` : "Add Attendance Log"}</h3>
            {logFormErrors.length > 0 && (
              <div className="form-error-box">
                {logFormErrors.map((err, i) => <div key={i}>{err}</div>)}
              </div>
            )}
            <form onSubmit={handleSaveLog} className="crud-form">
              <label className="field-label" htmlFor="log-student">Student</label>
              <select
                id="log-student"
                className="select-field"
                value={logForm.student_id}
                onChange={(e) => setLogForm({ ...logForm, student_id: e.target.value })}
              >
                <option value="">Select Student</option>
                {sortedStudents.map((st) => (
                  <option key={st.student_id} value={st.student_id}>
                    {st.student_name} ({st.student_id})
                  </option>
                ))}
              </select>

              <label className="field-label" htmlFor="log-schedule">Course Schedule</label>
              <select
                id="log-schedule"
                className="select-field"
                value={logForm.schedule_id}
                onChange={(e) => setLogForm({ ...logForm, schedule_id: e.target.value })}
              >
                <option value="">Select Schedule</option>
                {teacherSchedules.map((sc) => (
                  <option key={sc.schedule_id} value={sc.schedule_id}>
                    {sc.subject_code} · {sc.room_no || "TBA"} ({sc.schedule_id})
                  </option>
                ))}
              </select>

              <label className="field-label" htmlFor="log-photo">Photo URL</label>
              <input
                id="log-photo"
                type="text"
                className="input-field"
                placeholder="e.g. captures/student_photo.jpg"
                value={logForm.photo_url}
                onChange={(e) => setLogForm({ ...logForm, photo_url: e.target.value })}
              />

              <label className="field-label" htmlFor="log-status">Attendance Status</label>
              <select
                id="log-status"
                className="select-field"
                value={logForm.attendance_status}
                onChange={(e) => setLogForm({ ...logForm, attendance_status: e.target.value })}
              >
                <option value="Present">Present</option>
                <option value="Late">Late</option>
              </select>

              <div className="modal-actions">
                <button type="button" className="modal-btn modal-btn-alt" onClick={() => setLogModalOpen(false)}>Cancel</button>
                <button type="submit" className="modal-btn">{logForm.log_id ? "Save Changes" : "Create Log"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal.show && (
        <div className="modal-overlay">
          <div className="modal-box">
            <div className={`modal-icon ${modal.type}`}>
              {modal.type === "error" && "✕"}
              {modal.type === "info" && "✓"}
              {modal.type === "warn" && "!"}
            </div>
            <h3 className="modal-title">{modal.title}</h3>
            <p className="modal-desc">{modal.message}</p>
            {modal.type === "warn" ? (
              <div className="modal-actions">
                <button className="modal-btn modal-btn-alt" onClick={() => setModal({ ...modal, show: false })}>Cancel</button>
                <button className="modal-btn modal-btn-danger" onClick={modal.action}>Confirm</button>
              </div>
            ) : (
              <button className="modal-btn" onClick={() => setModal({ ...modal, show: false, action: null })}>Understood</button>
            )}
          </div>
        </div>
      )}

      <nav className="top-nav">
        <div className="nav-brand">ClassVerify</div>
        <div className="clock-display">
          {time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
        </div>
        <div className="nav-links">
          <button className={`nav-btn ${view === "scanner" ? "active" : ""}`} onClick={() => setView("scanner")}>Scanner</button>
          {!currentUser ? (
            <button className={`nav-btn ${view === "login" ? "active" : ""}`} onClick={() => setView("login")}>Staff Login</button>
          ) : (
            <>
              <button
                className={`nav-btn ${view === currentUser.role ? "active" : ""}`}
                onClick={() => setView(currentUser.role)}
              >
                {currentUser.role === "admin" ? "Admin Panel" : "My Courses"}
              </button>
              <button className="btn-logout" onClick={attemptLogout}>Log out</button>
            </>
          )}
        </div>
      </nav>

      <main className={`main-content${view === "login" ? " center-stage" : ""}`}>
        {view === "scanner" && (
          <div className="panel glass" onClick={() => hiddenInputRef.current?.focus()}>
            <h1 className="header-text">ClassVerify Station</h1>
            {autoSchedule && !terminalClosed && (
              <div className="terminal-chip">
                {autoSchedule.room_no || "Room TBA"} · {autoSchedule.subject_code} · {autoSchedule.schedule_id} · {formatScheduleTime(autoSchedule.time_start)}
              </div>
            )}

            <div className="scanner-display">
              {terminalClosed ? (
                <div className="offline-state">Terminal Offline. Session Closed.</div>
              ) : (
                <>
                  <div className={`camera-stage ${scanStep === 1 ? "landscape" : "portrait"}`}>
                    <video ref={videoRef} autoPlay playsInline muted className="webcam-feed" />
                    {scanStep === 1 && isScanning && <div className="scan-line"></div>}
                    {isFlashing && <div className="camera-flash"></div>}
                  </div>

                  {scanStep === 1 ? (
                    <form onSubmit={handleBarcodeSubmit} className="fade-in stack-center">
                      <input
                        type="text"
                        className="hidden-input"
                        value={barcode}
                        onChange={(e) => setBarcode(e.target.value)}
                        ref={hiddenInputRef}
                        autoFocus
                        aria-label="University ID barcode scanner"
                      />
                      <div className={`prompt-text${barcode || isScanning ? " prompt-live" : ""}`}>
                        {isScanning ? "Authenticating Barcode..." : "Please scan your University ID"}
                      </div>
                    </form>
                  ) : (
                    <div className="fade-in stack-center" style={{ marginTop: "24px" }}>
                      <button type="button" onClick={handleCaptureAndVerify} className="btn-capture">Take Picture</button>
                      <div className="prompt-text">Please align your face with the camera</div>
                    </div>
                  )}

                  {message && (
                    <div className={`fade-in result-text ${messageOk ? "result-ok" : "result-bad"}`}>{message}</div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {view === "login" && (
          <div className="panel login-panel">
            <h1 className="header-text" style={{ textAlign: "center" }}>Staff Access</h1>
            <p className="sub-text" style={{ textAlign: "center" }}>Sign in as Administrator or Instructor.</p>
            <form onSubmit={handleLogin}>
              <label className="field-label" htmlFor="login-user">Username</label>
              <input
                id="login-user"
                type="text"
                className="input-field"
                placeholder="Username"
                value={loginData.username}
                onChange={(e) => setLoginData({ ...loginData, username: e.target.value })}
              />
              <label className="field-label" htmlFor="login-pass">Password</label>
              <div className="password-wrapper">
                <input
                  id="login-pass"
                  type={showPassword ? "text" : "password"}
                  className="input-field"
                  placeholder="Password"
                  value={loginData.password}
                  onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                />
                <button type="button" className="eye-btn" onClick={() => setShowPassword(!showPassword)} aria-label="Toggle password">
                  <EyeIcon visible={showPassword} />
                </button>
              </div>
              <button
                type="button"
                className="forgot-link link-btn"
                onClick={() => triggerIsland("success", "Account Recovery", "Contact your System Administrator to reset credentials.")}
              >
                Forgot Credentials?
              </button>
              <button type="submit" className="btn-submit">Sign In</button>
            </form>
          </div>
        )}

        {view === "admin" && (
          <div className="panel glass">
            <div className="admin-nav">
              <button className={`admin-nav-btn ${adminView === "config" ? "active" : ""}`} onClick={() => setAdminView("config")}>Terminal Config</button>
              <button className={`admin-nav-btn ${adminView === "enroll" ? "active" : ""}`} onClick={() => setAdminView("enroll")}>Student Enrollment</button>
              <button className={`admin-nav-btn ${adminView === "instructor" ? "active" : ""}`} onClick={() => setAdminView("instructor")}>Instructor Registration</button>
              <button className={`admin-nav-btn ${adminView === "staff" ? "active" : ""}`} onClick={() => setAdminView("staff")}>Add Staff Account</button>
              <button className={`admin-nav-btn ${adminView === "reset" ? "active" : ""}`} onClick={() => setAdminView("reset")}>Reset Credentials</button>
            </div>

            {adminView === "config" && (
              <div className="fade-in">
                <h1 className="header-text">Room Terminal Configuration</h1>
                <p className="sub-text">Program a room schedule. Schedule ID is generated automatically after saving.</p>
                <form onSubmit={handleSaveConfig}>
                  <div className="grid-2">
                    <div className="field-block">
                      <label className="field-label">Subject Code</label>
                      <input type="text" className="input-field" placeholder="e.g. WS1" value={roomConfig.subject_code} onChange={(e) => setRoomConfig({ ...roomConfig, subject_code: e.target.value })} />
                    </div>
                    <div className="field-block">
                      <label className="field-label">Room Number</label>
                      <input type="text" className="input-field" placeholder="e.g. IITRM7" value={roomConfig.room_no} onChange={(e) => setRoomConfig({ ...roomConfig, room_no: e.target.value })} />
                    </div>
                    <div className="field-block">
                      <label className="field-label">Building Name</label>
                      <input type="text" className="input-field" placeholder="e.g. IIT Building" value={roomConfig.building_name} onChange={(e) => setRoomConfig({ ...roomConfig, building_name: e.target.value })} />
                    </div>
                    <div className="field-block">
                      <label className="field-label">Time Start</label>
                      <input type="time" className="input-field" value={roomConfig.time_start} onChange={(e) => setRoomConfig({ ...roomConfig, time_start: e.target.value })} />
                    </div>
                  </div>
                  <div className="field-block">
                    <label className="field-label">Assigned Instructor</label>
                    <select className="select-field" value={roomConfig.instructor_id} onChange={(e) => setRoomConfig({ ...roomConfig, instructor_id: e.target.value })}>
                      <option value="">Select Instructor from Database</option>
                      {instructors.map((ins) => (
                        <option key={ins.instructor_id} value={ins.instructor_id}>
                          {ins.instructor_name} ({ins.instructor_id})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="checklist-box">
                    <div className="checklist-top">
                      <span className="field-label">Allowed Students ({roomConfig.allowed_barcodes.length} selected)</span>
                      <div className="row-actions">
                        <button type="button" className="btn-mini" onClick={() => setRoomConfig((p) => ({ ...p, allowed_barcodes: sortedStudents.map((s) => s.barcode) }))}>Select All</button>
                        <button type="button" className="btn-mini" onClick={() => setRoomConfig((p) => ({ ...p, allowed_barcodes: [] }))}>Clear</button>
                      </div>
                    </div>
                    <input
                      type="text"
                      className="input-field checklist-search"
                      placeholder="Search Student ID or name..."
                      value={configStudentSearch}
                      onChange={(e) => setConfigStudentSearch(e.target.value)}
                    />
                    <div className="checklist-grid">
                      {configFilteredStudents.length === 0 ? (
                        <div className="meta-sub">No matching students found.</div>
                      ) : (
                        configFilteredStudents.map((st) => (
                          <label key={st.student_id} className="checklist-item">
                            <input
                              type="checkbox"
                              checked={roomConfig.allowed_barcodes.includes(st.barcode)}
                              onChange={() => toggleTerminalStudent(st.barcode)}
                            />
                            <span>
                              <strong>{st.student_name}</strong>
                              <small>{st.student_id}</small>
                            </span>
                          </label>
                        ))
                      )}
                    </div>
                  </div>

                  <button type="submit" className="btn-submit" style={{ width: "auto", padding: "14px 30px" }}>Deploy Configuration</button>
                </form>
              </div>
            )}

            {adminView === "enroll" && (
              <div className="fade-in">
                <h1 className="header-text">Student Enrollment</h1>
                <p className="sub-text">Save a student record and automatically generate a downloadable barcode image.</p>
                <form onSubmit={handleEnrollStudent}>
                  <div className="grid-2">
                    <div className="field-block">
                      <label className="field-label">Student ID Number</label>
                      <input
                        type="text"
                        className="input-field"
                        placeholder="e.g. 202410016"
                        value={enrollData.student_id}
                        onChange={(e) => setEnrollData({ ...enrollData, student_id: e.target.value, generated_barcode: "" })}
                        disabled={isStudentSaved}
                      />
                    </div>
                    <div className="field-block">
                      <label className="field-label">Program & Section</label>
                      <div className="program-row">
                        <select
                          className="select-field"
                          value={enrollData.program}
                          onChange={(e) => setEnrollData({ ...enrollData, program: e.target.value })}
                          disabled={isStudentSaved}
                        >
                          <option value="">Select Program</option>
                          <option value="BSIT">BS Information Technology</option>
                          <option value="BSCS">BS Computer Science</option>
                          <option value="BSMATH">BS Mathematics</option>
                        </select>
                        <input
                          type="text"
                          className="input-field"
                          placeholder="e.g. 3A"
                          value={enrollData.section}
                          onChange={(e) => setEnrollData({ ...enrollData, section: e.target.value })}
                          disabled={isStudentSaved}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="field-block" style={{ marginBottom: "22px" }}>
                    <label className="field-label">Full Legal Name</label>
                    <input
                      type="text"
                      className="input-field"
                      placeholder="e.g. Dela Cruz, Juan"
                      value={enrollData.student_name}
                      onChange={(e) => setEnrollData({ ...enrollData, student_name: e.target.value })}
                      disabled={isStudentSaved}
                    />
                  </div>

                  {enrollData.generated_barcode && (
                    <div className="fade-in barcode-preview">
                      <label className="field-label">Generated Student Barcode Image</label>
                      <div ref={studentBarcodeRef} className="barcode-img-box">
                        <div className="barcode-text-pattern">{enrollData.generated_barcode}</div>
                        <div className="barcode-name">{enrollData.student_name}</div>
                        <div className="barcode-id">ID: {enrollData.student_id} · Barcode: {enrollData.generated_barcode}</div>
                      </div>
                      <button type="button" onClick={downloadStudentBarcodeImage} className="btn-download" style={{ marginTop: "18px" }}>
                        Download Image
                      </button>
                    </div>
                  )}

                  <button type="submit" className="btn-submit btn-generate" disabled={isStudentSaving}>
                    {isStudentSaving ? <div className="loader-spinner"></div> : isStudentSaved ? "Done" : "Save & Generate Barcode"}
                  </button>
                </form>
              </div>
            )}

            {adminView === "instructor" && (
              <div className="fade-in">
                <h1 className="header-text">Instructor Registration</h1>
                <p className="sub-text">Save an instructor and generate a downloadable barcode image.</p>
                <form onSubmit={handleRegisterInstructor}>
                  <div className="grid-2">
                    <div className="field-block">
                      <label className="field-label">Instructor ID Number</label>
                      <input type="text" className="input-field" placeholder="e.g. INS-004" value={instructorData.instructor_id} onChange={(e) => setInstructorData({ ...instructorData, instructor_id: e.target.value, generated_barcode: "" })} disabled={isRegistered} />
                    </div>
                    <div className="field-block">
                      <label className="field-label">Instructor Name</label>
                      <input type="text" className="input-field" placeholder="e.g. Elena Cruz" value={instructorData.name} onChange={(e) => setInstructorData({ ...instructorData, name: e.target.value })} disabled={isRegistered} />
                    </div>
                  </div>

                  {instructorData.generated_barcode && (
                    <div className="fade-in barcode-preview">
                      <label className="field-label">Generated Barcode Image</label>
                      <div ref={barcodeRef} className="barcode-img-box">
                        <div className="barcode-text-pattern">{instructorData.generated_barcode}</div>
                        <div className="barcode-name">{instructorData.name}</div>
                        <div className="barcode-id">{instructorData.instructor_id}</div>
                      </div>
                      <button type="button" onClick={downloadBarcodeImage} className="btn-download" style={{ marginTop: "18px" }}>Download Image</button>
                    </div>
                  )}

                  <button type="submit" className="btn-submit btn-generate" disabled={isGenerating}>
                    {isGenerating ? <div className="loader-spinner"></div> : isRegistered ? "Done" : "Save & Generate Barcode"}
                  </button>
                </form>
              </div>
            )}

            {adminView === "staff" && (
              <div className="fade-in">
                <h1 className="header-text">Add Staff Account</h1>
                <p className="sub-text">Create a login account synced to the database. Schedule ID is auto-generated for instructors.</p>
                <form onSubmit={handleAddStaff}>
                  <div className="grid-2">
                    <div className="field-block">
                      <label className="field-label">Full Name</label>
                      <input type="text" className="input-field" placeholder="e.g. Jose Santos" value={newStaff.full_name} onChange={(e) => setNewStaff({ ...newStaff, full_name: e.target.value })} />
                    </div>
                    <div className="field-block">
                      <label className="field-label">Role</label>
                      <select className="select-field" value={newStaff.role} onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })}>
                        <option value="">Select Role</option>
                        <option value="Instructor">Instructor</option>
                        <option value="Admin">Administrator</option>
                      </select>
                    </div>
                    <div className="field-block">
                      <label className="field-label">Username</label>
                      <input type="text" className="input-field" placeholder="e.g. jsantos" value={newStaff.username} onChange={(e) => setNewStaff({ ...newStaff, username: e.target.value })} />
                    </div>
                    <div className="field-block">
                      <label className="field-label">Password</label>
                      <div className="password-wrapper">
                        <input type={showStaffPassword ? "text" : "password"} className="input-field" placeholder="e.g. teacher" value={newStaff.password} onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })} />
                        <button type="button" className="eye-btn" onClick={() => setShowStaffPassword(!showStaffPassword)}>
                          <EyeIcon visible={showStaffPassword} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {newStaff.role === "Instructor" && (
                    <div className="sub-section-box">
                      <h2 className="sub-section-title">Instructor Schedule & Student Checklist</h2>
                      <div className="grid-2">
                        <div className="field-block">
                          <label className="field-label">Instructor ID (leave blank to auto-generate)</label>
                          <input type="text" className="input-field" placeholder="e.g. INS-004" value={newStaff.instructor_id} onChange={(e) => setNewStaff({ ...newStaff, instructor_id: e.target.value })} />
                        </div>
                        <div className="field-block">
                          <label className="field-label">Subject Code</label>
                          <input type="text" className="input-field" placeholder="e.g. WS1" value={newStaff.subject_code} onChange={(e) => setNewStaff({ ...newStaff, subject_code: e.target.value })} />
                        </div>
                        <div className="field-block">
                          <label className="field-label">Time Start</label>
                          <input type="time" className="input-field" value={newStaff.time_start} onChange={(e) => setNewStaff({ ...newStaff, time_start: e.target.value })} />
                        </div>
                        <div className="field-block">
                          <label className="field-label">Room Number</label>
                          <input type="text" className="input-field" placeholder="e.g. IITRM7" value={newStaff.room_no} onChange={(e) => setNewStaff({ ...newStaff, room_no: e.target.value })} />
                        </div>
                      </div>
                      <div className="field-block">
                        <label className="field-label">Building Name</label>
                        <input type="text" className="input-field" placeholder="e.g. IIT Building" value={newStaff.building_name} onChange={(e) => setNewStaff({ ...newStaff, building_name: e.target.value })} />
                      </div>

                      <div className="checklist-box">
                        <div className="checklist-top">
                          <span className="field-label">Assign Students ({newStaff.selected_students.length} checked)</span>
                          <div className="row-actions">
                            <button type="button" className="btn-mini" onClick={() => setNewStaff((p) => ({ ...p, selected_students: sortedStudents.map((s) => s.barcode) }))}>Select All</button>
                            <button type="button" className="btn-mini" onClick={() => setNewStaff((p) => ({ ...p, selected_students: [] }))}>Clear</button>
                          </div>
                        </div>
                        <input
                          type="text"
                          className="input-field checklist-search"
                          placeholder="Search Student ID or name..."
                          value={staffStudentSearch}
                          onChange={(e) => setStaffStudentSearch(e.target.value)}
                        />
                        <div className="checklist-grid">
                          {staffFilteredStudents.length === 0 ? (
                            <div className="meta-sub">No matching students found.</div>
                          ) : (
                            staffFilteredStudents.map((st) => (
                              <label key={st.student_id} className="checklist-item">
                                <input
                                  type="checkbox"
                                  checked={newStaff.selected_students.includes(st.barcode)}
                                  onChange={() => toggleStaffStudent(st.barcode)}
                                />
                                <span>
                                  <strong>{st.student_name}</strong>
                                  <small>{st.student_id}</small>
                                </span>
                              </label>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <button type="submit" className="btn-submit" style={{ marginTop: "12px" }}>Create Account</button>
                </form>
              </div>
            )}

            {adminView === "reset" && (
              <div className="fade-in">
                <h1 className="header-text">Reset Credentials</h1>
                <p className="sub-text">Update the password of a registered staff account.</p>
                <form onSubmit={handleResetCreds} className="form-narrow">
                  <div className="field-block">
                    <label className="field-label">Staff Username</label>
                    <input type="text" className="input-field" placeholder="e.g. jsantos" value={resetData.currentUsername} onChange={(e) => setResetData({ ...resetData, currentUsername: e.target.value })} />
                  </div>
                  <div className="field-block">
                    <label className="field-label">New Password</label>
                    <div className="password-wrapper">
                      <input type={showPassword ? "text" : "password"} className="input-field" placeholder="Enter new password" value={resetData.newPassword} onChange={(e) => setResetData({ ...resetData, newPassword: e.target.value })} />
                      <button type="button" className="eye-btn" onClick={() => setShowPassword(!showPassword)}>
                        <EyeIcon visible={showPassword} />
                      </button>
                    </div>
                  </div>
                  <div className="field-block">
                    <label className="field-label">Confirm New Password</label>
                    <input type={showPassword ? "text" : "password"} className="input-field" placeholder="Re-enter new password" value={resetData.confirmPassword} onChange={(e) => setResetData({ ...resetData, confirmPassword: e.target.value })} />
                  </div>
                  <button type="submit" className="btn-submit">Update Credentials</button>
                </form>
              </div>
            )}
          </div>
        )}

        {view === "teacher" && currentUser && (
          <div className="panel glass">
            <div className="teacher-top">
              <div>
                <h1 className="header-text">Course Attendance Logs</h1>
                <p className="sub-text">Logged in as {currentUser.full_name}. Manage attendance records for your assigned courses.</p>
              </div>
              <form onSubmit={handleTeacherPassChange} className="pass-card">
                <h2>CHANGE PASSWORD</h2>
                <div className="password-wrapper">
                  <input type={showTPass ? "text" : "password"} className="input-field" placeholder="Old Password" value={teacherPass.old} onChange={(e) => setTeacherPass({ ...teacherPass, old: e.target.value })} />
                  <button type="button" className="eye-btn" onClick={() => setShowTPass(!showTPass)}>
                    <EyeIcon visible={showTPass} />
                  </button>
                </div>
                <input type={showTPass ? "text" : "password"} className="input-field" placeholder="New Password" value={teacherPass.new} onChange={(e) => setTeacherPass({ ...teacherPass, new: e.target.value })} />
                <input type={showTPass ? "text" : "password"} className="input-field" placeholder="Confirm New" value={teacherPass.confirm} onChange={(e) => setTeacherPass({ ...teacherPass, confirm: e.target.value })} />
                <button type="submit" className="btn-submit">Update Securely</button>
              </form>
            </div>

            {logsError && <div className="form-error-box">{logsError}</div>}

            <div className="subject-tabs">
              {teacherSchedules.length === 0 ? (
                <div className="meta-sub">No courses assigned to this account yet.</div>
              ) : (
                teacherSchedules.map((sub, index) => (
                  <button
                    key={sub.schedule_id}
                    className={`sub-tab ${activeSubject === index ? "active" : ""}`}
                    onClick={() => setActiveSubject(index)}
                  >
                    {sub.subject_code} · {sub.room_no || "TBA"} ({sub.schedule_id})
                  </button>
                ))
              )}
            </div>

            <div className="tools-bar">
              <div className="crud-search-group">
                <label className="sr-only" htmlFor="log-search">Search logs</label>
                <input
                  id="log-search"
                  type="text"
                  className="input-field search-input"
                  placeholder="Search student name, ID, or barcode..."
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                />
                <label className="sr-only" htmlFor="log-status-filter">Filter by status</label>
                <select
                  id="log-status-filter"
                  className="select-field status-select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="">All Statuses</option>
                  <option value="Present">Present</option>
                  <option value="Late">Late</option>
                </select>
                <button type="button" className="sub-tab" onClick={() => { loadMasterData(); loadTeacherLogs(); }}>Sync DB</button>
                <button type="button" className="btn-pdf" onClick={openAddLogModal}>+ Add Log</button>
              </div>
            </div>

            <div className="tools-bar">
              <div className="print-options">
                <input type="checkbox" id="photoToggle" checked={includePhotos} onChange={(e) => setIncludePhotos(e.target.checked)} />
                <label htmlFor="photoToggle">Include Photos</label>
                <input type="checkbox" id="allDatesToggle" checked={showAllDates} onChange={(e) => setShowAllDates(e.target.checked)} />
                <label htmlFor="allDatesToggle">All Dates</label>
              </div>
              <div className="export-group">
                {!showAllDates && (
                  <input type="date" className="input-field calendar-input" value={teacherDate} onChange={(e) => setTeacherDate(e.target.value)} />
                )}
                <button type="button" className="btn-pdf" onClick={handleDownloadPDF}>Export as PDF</button>
              </div>
            </div>

            <div id="pdf-area" className="pdf-container">
              <div className="pdf-watermark">ClassVerify</div>
              <div className="pdf-header">
                <h1>ClassVerify Attendance Log</h1>
                <div className="pdf-details">
                  <p>Course Code: {currentTeacherSub?.subject_code || "N/A"}</p>
                  <p>Schedule / Room: {currentTeacherSub ? `${currentTeacherSub.schedule_id} (${currentTeacherSub.room_no || "TBA"})` : "N/A"}</p>
                  <p>Instructor: {currentUser.full_name}</p>
                  <p>Date: {showAllDates ? "All Dates" : teacherDate}</p>
                </div>
              </div>

              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      {includePhotos && <th>Photo</th>}
                      <th>Student Name</th>
                      <th>Scan Time</th>
                      <th>Status</th>
                      <th className="no-export">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logsLoading ? (
                      <tr><td className="empty-row" colSpan={includePhotos ? 5 : 4}>Loading attendance records...</td></tr>
                    ) : logs.length === 0 ? (
                      <tr><td className="empty-row" colSpan={includePhotos ? 5 : 4}>No attendance records match this filter.</td></tr>
                    ) : (
                      logs.map((log) => (
                        <tr key={log.log_id}>
                          {includePhotos && (
                            <td>
                              <div className="photo-wrapper" onClick={() => setFullScreenPhoto(getInitials(log.student_name))}>
                                <div className="photo-circle">{getInitials(log.student_name)}</div>
                              </div>
                            </td>
                          )}
                          <td>
                            <div className="student-name">{log.student_name}</div>
                            <div className="meta-sub">{log.student_id} · {log.section || "No Section"}</div>
                          </td>
                          <td>{formatTime(log.scan_time)}</td>
                          <td>
                            <span className={`status-pill ${log.attendance_status === "Late" ? "status-late" : "status-present"}`}>
                              {log.attendance_status}
                            </span>
                          </td>
                          <td className="no-export">
                            <div className="row-actions">
                              <button type="button" className="btn-mini" onClick={() => openDetailLog(log.log_id)}>View</button>
                              <button type="button" className="btn-mini btn-mini-edit" onClick={() => openEditLogModal(log)}>Edit</button>
                              <button type="button" className="btn-mini btn-mini-del" onClick={() => confirmDeleteLog(log)}>Delete</button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
