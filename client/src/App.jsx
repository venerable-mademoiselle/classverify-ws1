import { useState, useEffect, useRef } from "react";
import "./index.css";

const API = (import.meta.env.VITE_API_URL || "http://localhost:3000") + "/api";

const localISODate = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
};

const emptyRoom = { room: "", instructor_id: "", instructor: "", code: "", title: "", student_ids: "" };

export default function App() {
  const [view, setView] = useState("scanner");
  const [adminView, setAdminView] = useState("config");
  const [scanStep, setScanStep] = useState(1);
  const [isFlashing, setIsFlashing] = useState(false);
  const [isScanning, setIsScanning] = useState(false);

  const [students, setStudents] = useState([]);
  const [barcode, setBarcode] = useState("");
  const [message, setMessage] = useState("");

  const [roomConfig, setRoomConfig] = useState(emptyRoom);
  const [activeTerminal, setActiveTerminal] = useState(null);
  const [enrollData, setEnrollData] = useState({ student_id: "", student_name: "", program: "", section: "" });
  const [instructorData, setInstructorData] = useState({ name: "", instructor_id: "", generated_barcode: "" });
  const [resetData, setResetData] = useState({ currentUsername: "", newPassword: "", confirmPassword: "" });
  const [newStaff, setNewStaff] = useState({ name: "", role: "", username: "", password: "" });
  const [isRegistered, setIsRegistered] = useState(false);

  const [loginData, setLoginData] = useState({ username: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [showStaffPassword, setShowStaffPassword] = useState(false);

  const [currentUser, setCurrentUser] = useState(null);
  const [showGreeting, setShowGreeting] = useState(false);
  const [greetingText, setGreetingText] = useState("");

  const [modal, setModal] = useState({ show: false, title: "", message: "", type: "info", action: null });
  const [fullScreenPhoto, setFullScreenPhoto] = useState(null);

  const [time, setTime] = useState(new Date());

  const [activeSubject, setActiveSubject] = useState(0);
  const [includePhotos, setIncludePhotos] = useState(true);
  const [terminalClosed, setTerminalClosed] = useState(false);

  const [teacherDate, setTeacherDate] = useState(localISODate);
  const [teacherPass, setTeacherPass] = useState({ old: "", new: "", confirm: "" });
  const [showTPass, setShowTPass] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  const [staffAccounts, setStaffAccounts] = useState([
    { username: "admin", password: "123", role: "admin", name: "System Administrator" },
    { username: "jdoe", password: "123", role: "teacher", name: "Jane Doe" },
    { username: "jsmith", password: "123", role: "teacher", name: "John Smith" },
    { username: "jdelacruz", password: "123", role: "teacher", name: "Juan Dela Cruz" }
  ]);

  const barcodeRef = useRef(null);
  const videoRef = useRef(null);
  const hiddenInputRef = useRef(null);
  const pdfLoader = useRef(null);
  const canvasLoader = useRef(null);
  const sessionTimerRef = useRef(null);

  const subjectsMap = {
    jdoe: [
      { code: "CS101", title: "Introduction to Computing", time: "10:00 AM - 12:00 PM", room: "RM101" }
    ],
    jsmith: [
      { code: "ENG101", title: "English Communication", time: "10:00 AM - 12:00 PM", room: "RM102" },
      { code: "MATH101", title: "College Algebra", time: "8:00 AM - 10:00 AM", room: "RM103" }
    ],
    jdelacruz: [
      { code: "PE101", title: "Physical Education", time: "1:00 PM - 4:00 PM", room: "GYM" }
    ]
  };

  const [teacherLogs, setTeacherLogs] = useState(() => {
    const today = localISODate();
    return [
      { id: 1, name: "Student A", time: "08:14 AM", status: "Present", photo: "SA", date: today },
      { id: 2, name: "Student B", time: "08:29 AM", status: "Late", photo: "SB", date: today },
      { id: 3, name: "Student C", time: "--:--", status: "Absent", photo: "SC", date: today }
    ];
  });

  useEffect(() => {
    document.title = "ClassVerify";
    fetchStudents();

    const fontLink = document.createElement("link");
    fontLink.href = "https://fonts.googleapis.com/css2?family=Libre+Barcode+128&display=swap";
    fontLink.rel = "stylesheet";
    document.head.appendChild(fontLink);
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let stream = null;
    if (view === "scanner" && !terminalClosed) {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        navigator.mediaDevices.getUserMedia({ video: true })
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

  const fetchStudents = async () => {
    try {
      const res = await fetch(`${API}/students`);
      const data = await res.json();
      setStudents(Array.isArray(data) ? data : []);
    } catch {
      setStudents([]);
    }
  };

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

  const closeTerminalSession = () => {
    setTerminalClosed(true);
    setTeacherLogs((prev) => prev.map((log) => (
      log.status === "Present" || log.status === "Late"
        ? log
        : { ...log, status: "Absent", time: "--:--" }
    )));
    setScanStep(1);
    setBarcode("");
  };

  const startTerminalCountdown = () => {
    if (sessionTimerRef.current) return;
    sessionTimerRef.current = setTimeout(() => {
      sessionTimerRef.current = null;
      closeTerminalSession();
    }, 30 * 60 * 1000);
  };

  const handleBarcodeSubmit = (e) => {
    e.preventDefault();
    const scanned = barcode.trim();
    if (!scanned || terminalClosed) return;

    let matchesInstructor = false;

    if (activeTerminal) {
      const allowedStudents = activeTerminal.student_ids.split(",").map((id) => id.trim()).filter(Boolean);
      const matchesStudent = allowedStudents.includes(scanned);
      matchesInstructor = scanned === activeTerminal.instructor_id.trim();
      if (!matchesStudent && !matchesInstructor) {
        setModal({
          show: true,
          title: "Scan Rejected",
          message: "This ID is not the assigned instructor or an enrolled student for this terminal.",
          type: "error"
        });
        setBarcode("");
        return;
      }
    }

    if (matchesInstructor) startTerminalCountdown();

    setIsScanning(true);
    setTimeout(() => {
      setScanStep(2);
      setIsScanning(false);
    }, 800);
  };

  const handleCaptureAndVerify = async () => {
    setIsFlashing(true);
    setTimeout(() => setIsFlashing(false), 450);
    setMessage("");

    try {
      const res = await fetch(`${API}/attendance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ barcode })
      });
      if (res.ok) {
        setMessage("Identity Verified: Attendance Logged");
      } else {
        setMessage("Verification Failed: Record not found");
      }
    } catch {
      setMessage("System Offline: Connection Timeout");
    }

    setTimeout(() => {
      setScanStep(1);
      setBarcode("");
      setMessage("");
      hiddenInputRef.current?.focus();
    }, 3500);
  };

  const handleLogin = (e) => {
    e.preventDefault();

    if (!loginData.username || !loginData.password) {
      setModal({ show: true, title: "Missing Information", message: "Please enter both your Username and Password to access the system.", type: "error" });
      return;
    }

    const account = staffAccounts.find(
      (staff) => staff.username === loginData.username && staff.password === loginData.password
    );

    if (!account) {
      setModal({ show: true, title: "Access Denied", message: "User Not Found: The username or password you entered does not match our records.", type: "error" });
      return;
    }

    const role = account.role;
    const name = account.name;
    const subjectList = role === "teacher" ? (subjectsMap[account.username] || []) : [];

    if (role === "teacher") {
      const hour = new Date().getHours();
      let timeGreet = "Good evening";
      if (hour < 12) timeGreet = "Good morning";
      else if (hour < 18) timeGreet = "Good afternoon";
      setGreetingText(`${timeGreet}, ${name}`);
      setShowGreeting(true);
      setTimeout(() => setShowGreeting(false), 3000);
    }

    setActiveSubject(0);
    setCurrentUser({ username: account.username, name, role, subjects: subjectList });
    setView(role);
    setLoginData({ username: "", password: "" });
  };

  const attemptLogout = () => {
    setModal({
      show: true,
      title: "Confirm Logout",
      message: "Are you sure you want to securely log out of your session?",
      type: "warn",
      action: () => {
        setCurrentUser(null);
        setActiveSubject(0);
        setView("scanner");
        setScanStep(1);
        setBarcode("");
        setMessage("");
        setModal({ show: false, title: "", message: "", type: "info", action: null });
      }
    });
  };

  const handleForgot = () => {
    setModal({ show: true, title: "Account Recovery", message: "If you forgot your password or need a new account, please contact the System Administrator.", type: "info" });
  };

  const handleSaveConfig = (e) => {
    e.preventDefault();
    if (!roomConfig.room || !roomConfig.instructor_id || !roomConfig.code || !roomConfig.title || !roomConfig.student_ids) {
      setModal({ show: true, title: "Incomplete Fields", message: "All configuration fields are required before deployment.", type: "error" });
      return;
    }
    setActiveTerminal({ ...roomConfig });
    setTerminalClosed(false);
    setModal({
      show: true,
      title: "Configuration Saved",
      message: `Terminal locked for ${roomConfig.code}. Only Instructor ${roomConfig.instructor_id} and the listed Student IDs can scan.`,
      type: "info"
    });
    setRoomConfig(emptyRoom);
  };

  const handleEnrollStudent = async (e) => {
    e.preventDefault();
    if (!enrollData.student_id || !enrollData.student_name || !enrollData.program || !enrollData.section) {
      setModal({ show: true, title: "Missing Fields", message: "Please fill in all student information completely.", type: "error" });
      return;
    }

    try {
      const res = await fetch(`${API}/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: enrollData.student_id,
          barcode: enrollData.student_id.toString(),
          student_name: enrollData.student_name,
          section: `${enrollData.program} ${enrollData.section}`
        })
      });

      if (res.ok) {
        setModal({ show: true, title: "Registration Complete", message: `${enrollData.student_name} has been successfully enrolled in the system.`, type: "info" });
        setEnrollData({ student_id: "", student_name: "", program: "", section: "" });
        fetchStudents();
      } else {
        setModal({ show: true, title: "Registration Failed", message: "That Student ID already exists in the database.", type: "error" });
      }
    } catch {
      setModal({ show: true, title: "Connection Error", message: "Cannot reach the database.", type: "error" });
    }
  };

  const handleRegisterInstructor = (e) => {
    e.preventDefault();

    if (isRegistered) {
      setInstructorData({ name: "", instructor_id: "", generated_barcode: "" });
      setIsRegistered(false);
      return;
    }

    if (!instructorData.name || !instructorData.instructor_id) {
      setModal({ show: true, title: "Missing Fields", message: "Please enter both the Instructor Name and ID.", type: "error" });
      return;
    }

    setIsGenerating(true);
    setInstructorData((prev) => ({ ...prev, generated_barcode: "" }));
    setTimeout(() => {
      setInstructorData((prev) => ({ ...prev, generated_barcode: prev.instructor_id }));
      setIsGenerating(false);
      setIsRegistered(true);
    }, 1000);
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
  };

  const handleResetCreds = (e) => {
    e.preventDefault();
    if (!resetData.currentUsername || !resetData.newPassword || !resetData.confirmPassword) {
      setModal({ show: true, title: "Incomplete Fields", message: "Please fill in all fields to reset credentials.", type: "error" });
      return;
    }
    if (resetData.newPassword !== resetData.confirmPassword) {
      setModal({ show: true, title: "Password Mismatch", message: "The new passwords do not match. Please try again.", type: "error" });
      return;
    }

    const userExists = staffAccounts.some((staff) => staff.username === resetData.currentUsername);
    if (!userExists) {
      setModal({ show: true, title: "User Not Found", message: "User Not Found: The username you entered does not exist in the system.", type: "error" });
      return;
    }

    setStaffAccounts((prev) => prev.map((staff) => (
      staff.username === resetData.currentUsername
        ? { ...staff, password: resetData.newPassword }
        : staff
    )));
    setModal({ show: true, title: "Credentials Updated", message: `Password for ${resetData.currentUsername} has been successfully reset.`, type: "info" });
    setResetData({ currentUsername: "", newPassword: "", confirmPassword: "" });
  };

  const handleAddStaff = (e) => {
    e.preventDefault();
    if (!newStaff.name || !newStaff.role || !newStaff.username || !newStaff.password) {
      setModal({ show: true, title: "Missing Fields", message: "Please complete every staff account field.", type: "error" });
      return;
    }

    const username = newStaff.username.trim();
    if (staffAccounts.some((staff) => staff.username === username)) {
      setModal({ show: true, title: "Account Exists", message: "That username is already taken.", type: "error" });
      return;
    }
    setStaffAccounts((prev) => [
      ...prev,
      {
        name: newStaff.name,
        username,
        password: newStaff.password,
        role: newStaff.role === "Admin" ? "admin" : "teacher"
      }
    ]);
    setModal({ show: true, title: "Account Created", message: `${newStaff.name} can now sign in as ${username}.`, type: "info" });
    setNewStaff({ name: "", role: "", username: "", password: "" });
  };

  const handleTeacherPassChange = (e) => {
    e.preventDefault();
    if (!teacherPass.old || !teacherPass.new || !teacherPass.confirm) {
      setModal({ show: true, title: "Incomplete Fields", message: "Please fill in all password fields.", type: "error" });
      return;
    }
    if (teacherPass.new !== teacherPass.confirm) {
      setModal({ show: true, title: "Password Mismatch", message: "The new passwords do not match.", type: "error" });
      return;
    }

    setStaffAccounts((prev) => prev.map((staff) => (
      staff.username === currentUser.username
        ? { ...staff, password: teacherPass.new }
        : staff
    )));

    setModal({ show: true, title: "Success", message: "Your password has been changed securely.", type: "info" });
    setTeacherPass({ old: "", new: "", confirm: "" });
  };

  const handleDownloadPDF = async () => {
    const element = document.getElementById("pdf-area");
    const currentSub = currentUser.subjects[activeSubject];
    if (!element || !currentSub) return;
    const filename = `${teacherDate}_${currentSub.code}_Attendance_Log.pdf`;
    await ensureScript(
      pdfLoader,
      "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js",
      () => window.html2pdf
    );
    element.classList.add("exporting");
    await new Promise((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => resolve());
      });
    });

    try {
      await window.html2pdf().set({
        margin: [0.5, 0.5, 0.5, 0.5],
        filename,
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, scrollY: 0 },
        jsPDF: { unit: "in", format: "letter", orientation: "portrait" }
      }).from(element).save();
    } finally {
      element.classList.remove("exporting");
    }
  };

  const visibleLogs = teacherLogs.filter((log) => log.date === teacherDate);
  const messageOk = message.startsWith("Identity");

  return (
    <div className="app-wrapper">
      {fullScreenPhoto && (
        <div className="fullscreen-overlay" onClick={() => setFullScreenPhoto(null)}>
          <div className="fullscreen-photo">{fullScreenPhoto}</div>
        </div>
      )}

      {modal.show && (
        <div className="modal-overlay">
          <div className="modal-box">
            <div className={`modal-icon ${modal.type}`}>
              {modal.type === "error" && <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>}
              {modal.type === "info" && <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>}
              {modal.type === "warn" && <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>}
            </div>
            <h3 className="modal-title">{modal.title}</h3>
            <p className="modal-desc">{modal.message}</p>
            {modal.type === "warn" ? (
              <div className="modal-actions">
                <button className="modal-btn modal-btn-alt" onClick={() => setModal({ ...modal, show: false })}>Cancel</button>
                <button className="modal-btn modal-btn-danger" onClick={modal.action}>Log out</button>
              </div>
            ) : (
              <button className="modal-btn" onClick={() => setModal({ ...modal, show: false, action: null })}>Understood</button>
            )}
          </div>
        </div>
      )}

      {showGreeting && (
        <div className="greeting-overlay">
          <h1 className="greeting-text">{greetingText}</h1>
          <p className="greeting-sub">Syncing timeline and rosters...</p>
        </div>
      )}

      <nav className="top-nav">
        <div className="nav-brand">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
          ClassVerify
        </div>

        <div className="clock-display">
          {time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
        </div>

        <div className="nav-links">
          {!currentUser ? (
            <>
              <button className={`nav-btn ${view === "scanner" ? "active" : ""}`} onClick={() => setView("scanner")}>Scanner</button>
              <button className={`nav-btn ${view === "login" ? "active" : ""}`} onClick={() => setView("login")}>Staff Login</button>
            </>
          ) : (
            <>
              <span className="nav-user">{currentUser.name}</span>
              <button className="btn-logout" onClick={attemptLogout}>Log out</button>
            </>
          )}
        </div>
      </nav>

      <main className={`main-content${view === "login" ? " center-stage" : ""}`}>
        {view === "scanner" && (
          <div className="panel glass" onClick={() => hiddenInputRef.current?.focus()}>
            <h1 className="header-text">ClassVerify Station</h1>
            {activeTerminal && !terminalClosed && (
              <div className="terminal-chip">{activeTerminal.room} · {activeTerminal.code} · {activeTerminal.title}</div>
            )}

            <div className="scanner-display">
              {terminalClosed ? (
                <div className="offline-state">
                  <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
                  Terminal Offline. Session Closed.
                </div>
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
                        aria-label="University ID barcode"
                      />
                      <div className={`prompt-text${barcode || isScanning ? " prompt-live" : ""}`}>
                        {isScanning ? "Authenticating Barcode..." : "Please scan your University ID"}
                      </div>
                    </form>
                  ) : (
                    <div className="fade-in stack-center" style={{ marginTop: "24px" }}>
                      <button type="button" onClick={handleCaptureAndVerify} className="btn-capture">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
                        Take Picture
                      </button>
                      <div className="prompt-text">Please align your face with the camera</div>
                    </div>
                  )}

                  {message && (
                    <div className={`fade-in result-text ${messageOk ? "result-ok" : "result-bad"}`}>
                      {message}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {view === "login" && (
          <div className="panel login-panel">
            <h1 className="header-text" style={{ textAlign: "center" }}>Staff Access</h1>
            <p className="sub-text" style={{ textAlign: "center" }}>Secure login for Administrators and Instructors.</p>
            <form onSubmit={handleLogin}>
              <input
                type="text"
                className="input-field"
                placeholder="Username"
                value={loginData.username}
                onChange={(e) => setLoginData({ ...loginData, username: e.target.value })}
              />
              <div className="password-wrapper">
                <input
                  type={showPassword ? "text" : "password"}
                  className="input-field"
                  placeholder="Password"
                  value={loginData.password}
                  onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                />
                <button type="button" className="eye-btn" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}>
                  {showPassword ? (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>
                  ) : (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                  )}
                </button>
              </div>
              <a className="forgot-link" onClick={handleForgot}>Forgot Credentials?</a>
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
                <p className="sub-text">Assign the physical terminal to a room schedule. Scanning stays locked to the instructor ID and enrolled student IDs.</p>
                <form onSubmit={handleSaveConfig}>
                  <div className="grid-2">
                    <div className="field-block">
                      <label className="field-label">Room Number</label>
                      <input type="text" className="input-field" placeholder="e.g. RM101" value={roomConfig.room} onChange={(e) => setRoomConfig({ ...roomConfig, room: e.target.value })} />
                    </div>
                    <div className="field-block">
                      <label className="field-label">Course Code</label>
                      <input type="text" className="input-field" placeholder="e.g. CS101" value={roomConfig.code} onChange={(e) => setRoomConfig({ ...roomConfig, code: e.target.value })} />
                    </div>
                  </div>
                  <div className="field-block">
                    <label className="field-label">Course Title</label>
                    <input type="text" className="input-field" placeholder="e.g. Introduction to Computing" value={roomConfig.title} onChange={(e) => setRoomConfig({ ...roomConfig, title: e.target.value })} />
                  </div>
                  <div className="grid-2">
                    <div className="field-block">
                      <label className="field-label">Instructor ID Number</label>
                      <input type="text" className="input-field" placeholder="e.g. INS-001" value={roomConfig.instructor_id} onChange={(e) => setRoomConfig({ ...roomConfig, instructor_id: e.target.value })} />
                    </div>
                    <div className="field-block">
                      <label className="field-label">Student ID Numbers (comma separated)</label>
                      <input type="text" className="input-field" placeholder="e.g. 202410123, 202410124" value={roomConfig.student_ids} onChange={(e) => setRoomConfig({ ...roomConfig, student_ids: e.target.value })} />
                    </div>
                  </div>
                  <button type="submit" className="btn-submit" style={{ width: "auto", padding: "12px 30px", marginTop: "10px" }}>Deploy Configuration</button>
                </form>
              </div>
            )}

            {adminView === "enroll" && (
              <div className="fade-in">
                <h1 className="header-text">Student Enrollment</h1>
                <p className="sub-text">Register a new student to the masterlist. Barcode matches Student ID.</p>
                <form onSubmit={handleEnrollStudent}>
                  <div className="grid-2">
                    <div className="field-block">
                      <label className="field-label">Student ID Number</label>
                      <input type="text" className="input-field" placeholder="e.g. 202410123" value={enrollData.student_id} onChange={(e) => setEnrollData({ ...enrollData, student_id: e.target.value })} />
                    </div>
                    <div className="field-block">
                      <label className="field-label">Program & Section</label>
                      <div className="program-row">
                        <select className="select-field" value={enrollData.program} onChange={(e) => setEnrollData({ ...enrollData, program: e.target.value })}>
                          <option value="">Select Program</option>
                          <option value="BS Information Technology">BS Information Technology</option>
                          <option value="BS Computer Science">BS Computer Science</option>
                          <option value="BS Mathematics">BS Mathematics</option>
                        </select>
                        <input type="text" className="input-field" placeholder="e.g. 3A" value={enrollData.section} onChange={(e) => setEnrollData({ ...enrollData, section: e.target.value })} />
                      </div>
                    </div>
                  </div>
                  <div className="field-block" style={{ marginBottom: "25px" }}>
                    <label className="field-label">Full Legal Name (Last Name, First Name, Middle Name)</label>
                    <input type="text" className="input-field" placeholder="e.g. Doe, Jane Smith" value={enrollData.student_name} onChange={(e) => setEnrollData({ ...enrollData, student_name: e.target.value })} />
                  </div>
                  <button type="submit" className="btn-submit">Save Student Record</button>
                </form>
              </div>
            )}

            {adminView === "instructor" && (
              <div className="fade-in">
                <h1 className="header-text">Instructor Registration</h1>
                <p className="sub-text">Create an instructor profile and generate a barcode image from the instructor ID.</p>
                <form onSubmit={handleRegisterInstructor}>
                  <div className="grid-2">
                    <div className="field-block">
                      <label className="field-label">Instructor ID Number</label>
                      <input type="text" className="input-field" placeholder="e.g. INS-001" value={instructorData.instructor_id} onChange={(e) => setInstructorData({ ...instructorData, instructor_id: e.target.value, generated_barcode: "" })} disabled={isRegistered} />
                    </div>
                    <div className="field-block">
                      <label className="field-label">Instructor Name</label>
                      <input type="text" className="input-field" placeholder="e.g. Jane Doe" value={instructorData.name} onChange={(e) => setInstructorData({ ...instructorData, name: e.target.value })} disabled={isRegistered} />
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
                      <button type="button" onClick={downloadBarcodeImage} className="btn-download" style={{ marginTop: "18px" }}>
                        Download Image
                      </button>
                    </div>
                  )}

                  <button type="submit" className="btn-submit btn-generate" style={{ marginTop: "10px" }} disabled={isGenerating}>
                    {isGenerating ? <div className="loader-spinner"></div> : isRegistered ? "Done" : "Generate Profile"}
                  </button>
                </form>
              </div>
            )}

            {adminView === "staff" && (
              <div className="fade-in">
                <h1 className="header-text">Add Staff Account</h1>
                <p className="sub-text">Register a new instructor or administrator to the system.</p>
                <form onSubmit={handleAddStaff} className="form-narrow">
                  <div className="field-block">
                    <label className="field-label">Full Name</label>
                    <input type="text" className="input-field" placeholder="e.g. Jane Doe" value={newStaff.name} onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })} />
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
                    <input type="text" className="input-field" placeholder="e.g. jdoe" value={newStaff.username} onChange={(e) => setNewStaff({ ...newStaff, username: e.target.value })} />
                  </div>
                  <div className="field-block password-wrapper" style={{ marginBottom: "25px" }}>
                    <label className="field-label">Password</label>
                    <input type={showStaffPassword ? "text" : "password"} className="input-field" placeholder="Enter temporary password" value={newStaff.password} onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })} />
                    <button type="button" className="eye-btn" onClick={() => setShowStaffPassword(!showStaffPassword)} aria-label={showStaffPassword ? "Hide password" : "Show password"}>
                      {showStaffPassword ? (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>
                      ) : (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                      )}
                    </button>
                  </div>
                  <button type="submit" className="btn-submit">Create Account</button>
                </form>
              </div>
            )}

            {adminView === "reset" && (
              <div className="fade-in">
                <h1 className="header-text">Reset Credentials</h1>
                <p className="sub-text">Update the login password for a registered staff account.</p>
                <form onSubmit={handleResetCreds} className="form-narrow">
                  <div className="field-block">
                    <label className="field-label">Staff Username</label>
                    <input type="text" className="input-field" placeholder="e.g. jdoe" value={resetData.currentUsername} onChange={(e) => setResetData({ ...resetData, currentUsername: e.target.value })} />
                  </div>
                  <div className="field-block password-wrapper">
                    <label className="field-label">New Password</label>
                    <input type={showPassword ? "text" : "password"} className="input-field" placeholder="Enter new password" value={resetData.newPassword} onChange={(e) => setResetData({ ...resetData, newPassword: e.target.value })} />
                    <button type="button" className="eye-btn" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}>
                      {showPassword ? (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>
                      ) : (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                      )}
                    </button>
                  </div>
                  <div className="field-block password-wrapper" style={{ marginBottom: "25px" }}>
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
                <h1 className="header-text">Course Timelines</h1>
                <p className="sub-text">Select a course and date to view its official attendance log.</p>
              </div>
              <form onSubmit={handleTeacherPassChange} className="pass-card">
                <h2>CHANGE PASSWORD</h2>
                <div className="password-wrapper">
                  <input type={showTPass ? "text" : "password"} className="input-field" placeholder="Old Password" value={teacherPass.old} onChange={(e) => setTeacherPass({ ...teacherPass, old: e.target.value })} />
                  <button type="button" className="eye-btn" onClick={() => setShowTPass(!showTPass)} aria-label={showTPass ? "Hide password" : "Show password"}>
                    {showTPass ? (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>
                    ) : (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                    )}
                  </button>
                </div>
                <div className="password-wrapper">
                  <input type={showTPass ? "text" : "password"} className="input-field" placeholder="New Password" value={teacherPass.new} onChange={(e) => setTeacherPass({ ...teacherPass, new: e.target.value })} />
                </div>
                <div className="password-wrapper">
                  <input type={showTPass ? "text" : "password"} className="input-field" placeholder="Confirm New" value={teacherPass.confirm} onChange={(e) => setTeacherPass({ ...teacherPass, confirm: e.target.value })} />
                </div>
                <button type="submit" className="btn-submit">Update Securely</button>
              </form>
            </div>

            <div className="subject-tabs">
              {currentUser.subjects.map((sub, index) => (
                <button
                  key={sub.code}
                  className={`sub-tab ${activeSubject === index ? "active" : ""}`}
                  onClick={() => setActiveSubject(index)}
                >
                  {sub.code} - {sub.title}
                </button>
              ))}
            </div>

            <div className="tools-bar">
              <div className="print-options">
                <input type="checkbox" id="photoToggle" checked={includePhotos} onChange={(e) => setIncludePhotos(e.target.checked)} />
                <label htmlFor="photoToggle">Include Student Photos in PDF Export</label>
              </div>
              <div className="export-group">
                <input type="date" className="input-field calendar-input" value={teacherDate} onChange={(e) => setTeacherDate(e.target.value)} />
                <button className="btn-pdf" onClick={handleDownloadPDF}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                  Export as PDF
                </button>
              </div>
            </div>

            <div id="pdf-area" className="pdf-container">
              <div className="pdf-watermark">ClassVerify</div>
              <div className="pdf-header">
                <h1>ClassVerify Attendance Log</h1>
                <div className="pdf-details">
                  <p>Course Code: {currentUser.subjects[activeSubject].code}</p>
                  <p>Course Title: {currentUser.subjects[activeSubject].title}</p>
                  <p>Instructor: {currentUser.name}</p>
                  <p>Date: {teacherDate}</p>
                </div>
              </div>

              <table className="data-table">
                <thead>
                  <tr>
                    {includePhotos && <th>Photo</th>}
                    <th>Student Name</th>
                    <th>Scan Time</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleLogs.length === 0 ? (
                    <tr>
                      <td className="empty-row" colSpan={includePhotos ? 4 : 3}>No attendance records for this date.</td>
                    </tr>
                  ) : visibleLogs.map((log) => {
                    let pillClass = "status-present";
                    if (log.status === "Late") pillClass = "status-late";
                    if (log.status === "Absent") pillClass = "status-absent";
                    return (
                      <tr key={log.id}>
                        {includePhotos && (
                          <td>
                            <div className="photo-wrapper" onClick={() => setFullScreenPhoto(log.photo)}>
                              <div className="photo-circle">{log.photo}</div>
                            </div>
                          </td>
                        )}
                        <td className="student-name">{log.name}</td>
                        <td>{log.time}</td>
                        <td><span className={`status-pill ${pillClass}`}>{log.status}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}