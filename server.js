const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const root = __dirname;
const bundledDataFile = path.join(root, "data.json");
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const SESSION_SECRET = process.env.SESSION_SECRET || "swarg-hospital-session-secret-change-in-production";

function isRootWritable() {
    if (process.env.VERCEL || process.env.NOW_REGION) return false;
    try {
        fs.accessSync(root, fs.constants.W_OK);
        return true;
    } catch (err) {
        return false;
    }
}

function resolveDataFile() {
    if (process.env.DATA_FILE) return process.env.DATA_FILE;
    if (isRootWritable()) return bundledDataFile;
    const tmpFile = path.join(os.tmpdir(), "swarg-hospital-data.json");
    if (!fs.existsSync(tmpFile) && fs.existsSync(bundledDataFile)) {
        fs.copyFileSync(bundledDataFile, tmpFile);
    }
    return tmpFile;
}

const dataFile = resolveDataFile();
const emptyData = { patients: [], doctors: [], appointments: [], payments: [], prescriptions: [], staffDuties: [], receptionists: [], staff: [], departments: [], admins: [] };
const paymentMethods = ["Cash", "UPI", "Card"];
const allowedDutyShifts = [
    "Morning (08:00 AM - 02:00 PM)",
    "Evening (02:00 PM - 08:00 PM)",
    "Night (08:00 PM - 08:00 AM)"
];
const allowedDutyTransitions = {
    "Scheduled": ["On Duty", "Completed"],
    "On Duty": ["Completed"],
    "Completed": []
};
const receptionistAccount = {
    receptionistId: "REC-1001",
    fullName: "Priya Sharma",
    phone: "9800001001",
    passwordHash: "8a121ae7552880ac68d971e6f3898fc6:b8bf10f3323110d8760d75aff210caf58e323febe2f6cad84486702438bcaf436488c5223590daad7483d385735ac2b998568b796c784efa888cb5958e7665c5",
    active: true
};
const staffAccounts = [
    {
        staffId: "STF-1001",
        fullName: "Anjali Verma",
        department: "Cardiology",
        phone: "9800002001",
        passwordHash: "6188255d4754fce500517061ef30b9a2:bee76d3ef8078f50926256a5169a3811f235cd61be095409d47efd022a7291a03c474dd606cf15987ef314b79b411d6408e7e233faaa9df62a1eadfcef331166",
        active: true
    },
    {
        staffId: "STF-1002",
        fullName: "Rohan Mehta",
        department: "General Medicine",
        phone: "9800002002",
        passwordHash: "d68ada26e053651c42688ca242d02156:17a4922b2b0c86b0acb86093c2581bc22baf570061a2c95ab6d85c7e75e1187106223ee33a34832f27f202fed4aaa164b196ed7063b74bf8f53a56ad246ff5cb",
        active: true
    }
];
function defaultAdmins() {
    return [
        {
            adminId: "SWG-A-1001",
            fullName: "Hospital Administrator",
            phone: "9800000001",
            passwordHash: "d89b2e1bcbfd7689c00d57a734e3c12e:8f575e8a8d6b0ef683e0571322f9a2761ae035669860e91c4f62b6febb5a7993596a7b9102a39f8d17270223450f7577e9b7282d5f1fb52b1147563323dd6ca4",
            active: true,
            createdAt: "2026-11-25T00:00:00.000Z"
        }
    ];
}
function defaultDepartments() {
    return [
        { departmentId: "DEPT-1001", name: "Cardiology", description: "Heart and cardiovascular care.", active: true },
        { departmentId: "DEPT-1002", name: "Neurology", description: "Brain, spine, and nerve care.", active: true },
        { departmentId: "DEPT-1003", name: "Gynecology", description: "Women's health and maternity care.", active: true },
        { departmentId: "DEPT-1004", name: "Orthopedics", description: "Bone, joint, and musculoskeletal care.", active: true },
        { departmentId: "DEPT-1005", name: "Pediatrics", description: "Child and infant healthcare.", active: true },
        { departmentId: "DEPT-1006", name: "General Medicine", description: "General diagnosis and primary care.", active: true }
    ];
}
function defaultStaffDuties() {
    return [
        {
            dutyId: "DUTY-1001",
            staffId: "STF-1001",
            department: "Cardiology",
            dutyDate: "2026-11-25",
            shift: "Morning (08:00 AM - 02:00 PM)",
            status: "Scheduled"
        },
        {
            dutyId: "DUTY-1002",
            staffId: "STF-1001",
            department: "Cardiology",
            dutyDate: "2026-11-26",
            shift: "Evening (02:00 PM - 08:00 PM)",
            status: "Scheduled"
        },
        {
            dutyId: "DUTY-1003",
            staffId: "STF-1002",
            department: "General Medicine",
            dutyDate: "2026-11-25",
            shift: "Night (08:00 PM - 08:00 AM)",
            status: "Scheduled"
        }
    ];
}

function readData() {
    if (!fs.existsSync(dataFile)) {
        if (dataFile !== bundledDataFile && fs.existsSync(bundledDataFile)) {
            fs.copyFileSync(bundledDataFile, dataFile);
        } else {
            fs.writeFileSync(dataFile, JSON.stringify(emptyData, null, 2));
        }
    }
    const data = JSON.parse(fs.readFileSync(dataFile, "utf8").replace(/^\uFEFF/, ""));
    const hadStaffDuties = Array.isArray(data.staffDuties);
    const hadDepartments = Array.isArray(data.departments) && data.departments.length > 0;
    const hadAdmins = Array.isArray(data.admins) && data.admins.length > 0;
    for (const key of Object.keys(emptyData)) if (!Array.isArray(data[key])) data[key] = [];
    if (!hadStaffDuties) data.staffDuties = defaultStaffDuties();
    if (!hadDepartments) data.departments = defaultDepartments();
    if (!hadAdmins) data.admins = defaultAdmins();
    if (!data.receptionists.some(function (item) { return item.receptionistId === receptionistAccount.receptionistId; })) {
        data.receptionists.unshift(Object.assign({}, receptionistAccount));
    }
    staffAccounts.forEach(function (entry) {
        if (!data.staff.some(function (item) { return item.staffId === entry.staffId; })) {
            data.staff.push(Object.assign({}, entry));
        }
    });
    return data;
}
function saveData(data) {
    const temp = dataFile + ".tmp";
    const json = JSON.stringify(data, null, 2);
    fs.writeFileSync(temp, json);
    try {
        fs.renameSync(temp, dataFile);
    } catch (err) {
        if (err && (err.code === "EPERM" || err.code === "EACCES")) {
            fs.writeFileSync(dataFile, json);
            try { fs.unlinkSync(temp); } catch (e) {}
        } else {
            throw err;
        }
    }
}
function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[char];
    });
}
function render(res, file, values, statusCode) {
    const safeValues = values || {};
    let html = fs.readFileSync(path.join(root, file), "utf8").replace(/^\uFEFF/, "");
    html = html.replace(/\{\{([^}]+)\}\}/g, function (_, rawKey) {
        const key = String(rawKey || "").trim();
        return safeValues[key] == null ? "" : String(safeValues[key]);
    });
    res.writeHead(statusCode || 200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store"
    });
    res.end(html);
}
function redirect(res, location, cookie) {
    const headers = { Location: location };
    if (cookie) headers["Set-Cookie"] = cookie;
    res.writeHead(303, headers);
    res.end();
}
function sendJson(res, statusCode, payload) {
    res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(payload));
}
function sanitizePatient(patient) {
    const active = isAccountActive(patient);
    return {
        patientId: patient.patientId || "",
        fullName: patient.fullName || "",
        dateOfBirth: patient.dateOfBirth || "",
        gender: patient.gender || "",
        phone: patient.phone || "",
        email: patient.email || "",
        address: patient.address || "",
        createdAt: patient.createdAt || "",
        active: active,
        status: active ? "Active" : "Inactive"
    };
}
function parseRequestBodyText(body, contentType) {
    if (contentType.indexOf("application/json") >= 0) {
        if (!body.trim()) return {};
        try {
            const parsed = JSON.parse(body);
            if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
                const objErr = new Error("Invalid JSON request body.");
                objErr.statusCode = 400;
                throw objErr;
            }
            return parsed;
        } catch (e) {
            if (e && e.statusCode) throw e;
            const jsonErr = new Error("Invalid JSON request body.");
            jsonErr.statusCode = 400;
            throw jsonErr;
        }
    }
    return Object.fromEntries(new URLSearchParams(body));
}
function readForm(req) {
    const contentType = String(req.headers["content-type"] || "").toLowerCase();
    if (req.body !== undefined) {
        try {
            if (Buffer.isBuffer(req.body)) {
                return Promise.resolve(parseRequestBodyText(req.body.toString("utf8"), contentType));
            }
            if (typeof req.body === "string") {
                return Promise.resolve(parseRequestBodyText(req.body, contentType));
            }
            if (typeof req.body === "object" && req.body !== null && !Array.isArray(req.body)) {
                return Promise.resolve(req.body);
            }
            const bodyErr = new Error("Invalid JSON request body.");
            bodyErr.statusCode = 400;
            return Promise.reject(bodyErr);
        } catch (err) {
            return Promise.reject(err);
        }
    }
    if (req.readableEnded) {
        return Promise.resolve({});
    }
    return new Promise(function (resolve, reject) {
        let body = "";
        req.on("data", function (chunk) {
            body += chunk;
            if (body.length > 1000000) {
                const err = new Error("Form too large");
                err.statusCode = 413;
                reject(err);
                req.destroy();
            }
        });
        req.on("end", function () {
            try {
                resolve(parseRequestBodyText(body, contentType));
            } catch (err) {
                reject(err);
            }
        });
        req.on("error", reject);
    });
}
function required(form, keys) {
    return keys.every(function (key) { return String(form[key] || "").trim() !== ""; });
}
function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString("hex");
    return salt + ":" + crypto.scryptSync(password, salt, 64).toString("hex");
}
function passwordMatches(password, saved) {
    if (!saved || saved.indexOf(":") < 0) return false;
    const parts = saved.split(":");
    const actual = crypto.scryptSync(password, parts[0], 64);
    const expected = Buffer.from(parts[1], "hex");
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}
function makeId(prefix) {
    return prefix + "-" + Date.now() + "-" + crypto.randomBytes(3).toString("hex");
}
function cookieValue(req, name) {
    const parts = (req.headers.cookie || "").split(";");
    for (let i = 0; i < parts.length; i++) {
        const part = parts[i].trim();
        if (part.indexOf(name + "=") === 0) {
            return decodeURIComponent(part.slice(name.length + 1));
        }
    }
    return "";
}
function isHttpsRequest(req) {
    if (req.socket && req.socket.encrypted) return true;
    const proto = String((req.headers && req.headers["x-forwarded-proto"]) || "").split(",")[0].trim().toLowerCase();
    return proto === "https";
}
function signSessionToken(role, id) {
    const payload = Buffer.from(JSON.stringify({
        r: role,
        id: id,
        exp: Date.now() + SESSION_TTL_MS
    }), "utf8").toString("base64url");
    const sig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
    return payload + "." + sig;
}
function verifySessionToken(token, expectedRole) {
    if (!token || typeof token !== "string") return null;
    const dot = token.indexOf(".");
    if (dot <= 0) return null;
    const payload = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    const expectedSig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
    const sigBuf = Buffer.from(sig, "utf8");
    const expectedBuf = Buffer.from(expectedSig, "utf8");
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
        return null;
    }
    try {
        const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
        if (!parsed || parsed.r !== expectedRole || !parsed.id || typeof parsed.exp !== "number") return null;
        if (parsed.exp < Date.now()) return null;
        return parsed;
    } catch (e) {
        return null;
    }
}
function setSession(req, res, role, id) {
    const token = signSessionToken(role, id);
    const secure = isHttpsRequest(req) ? "; Secure" : "";
    res.setHeader("Set-Cookie", "hospital_" + role + "=" + encodeURIComponent(token) + "; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800" + secure);
}
function clearRoleSessions() {
    // Stateless HMAC cookies are validated against current account status on each request.
}
function currentUser(req, role, data) {
    const token = cookieValue(req, "hospital_" + role);
    const session = verifySessionToken(token, role);
    if (!session) {
        return null;
    }
    if (role === "admin") {
        return data.admins.find(function (item) {
            return item.adminId === session.id && isAccountActive(item);
        }) || null;
    }
    if (role === "receptionist") {
        return data.receptionists.find(function (item) {
            return item.receptionistId === session.id && isReceptionistApproved(item) && isAccountActive(item);
        }) || null;
    }
    if (role === "staff") {
        return data.staff.find(function (staff) {
            return staff.staffId === session.id && isStaffApproved(staff) && isAccountActive(staff);
        }) || null;
    }
    if (role === "doctor") {
        return data.doctors.find(function (user) {
            return user.doctorId === session.id && isDoctorApproved(user) && isAccountActive(user);
        }) || null;
    }
    return data.patients.find(function (user) {
        return user.patientId === session.id && isAccountActive(user);
    }) || null;
}
function dateLabel(value) {
    if (!value) return "";
    const parts = String(value).split("-");
    if (parts.length !== 3) return String(value);
    return parts[2] + " " + (["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(parts[1]) - 1] || "") + " " + parts[0];
}
function ageFrom(dob) {
    if (!dob) return "";
    const birth = new Date(dob + "T00:00:00");
    if (Number.isNaN(birth.getTime())) return "";
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    if (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())) age--;
    return String(age);
}
function doctorOwnsAppointment(appointment, doctor) {
    return appointment.doctorId === doctor.doctorId;
}
function isAccountActive(account) {
    return Boolean(account && account.active !== false && account.status !== "Inactive" && account.status !== "Deactivated" && account.status !== "Rejected");
}
function isDoctorApproved(doctor) {
    return Boolean(doctor && doctor.doctorId && doctor.status !== "Pending Verification" && doctor.status !== "Rejected");
}
function isReceptionistApproved(rec) {
    return Boolean(rec && rec.receptionistId && rec.status !== "Pending Verification" && rec.status !== "Rejected");
}
function isStaffApproved(staff) {
    return Boolean(staff && staff.staffId && staff.status !== "Pending Verification" && staff.status !== "Rejected");
}
function effectiveVisitType(apt) {
    return apt && apt.visitType === "Walk-in" ? "Walk-in" : "Online";
}
function effectiveVisitStatus(apt) {
    const s = String((apt && apt.status) || "Pending Reception").trim();
    if (s === "Pending") return apt && apt.doctorId ? "Confirmed" : "Pending Reception";
    if (s === "Booked") return apt && apt.doctorId ? "Confirmed" : "Pending Reception";
    return s;
}
function departmentIdForName(data, deptName) {
    const match = (data.departments || []).find(function (d) { return d.name === deptName; });
    return match ? match.departmentId : "";
}
function recordStatusChange(apt, newStatus, role, accountId) {
    if (!Array.isArray(apt.statusHistory)) apt.statusHistory = [];
    const nowIso = new Date().toISOString();
    apt.statusHistory.push({
        previousStatus: apt.status || null,
        newStatus: newStatus,
        changedAt: nowIso,
        role: role,
        accountId: accountId
    });
    apt.status = newStatus;
    apt.updatedAt = nowIso;
}
function formatTimestamp(iso) {
    if (!iso) return "-";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return dateLabel(iso.slice(0, 10)) + " " + iso.slice(11, 16) + " UTC";
}
function formatStatusHistoryRows(apt) {
    const history = Array.isArray(apt && apt.statusHistory) ? apt.statusHistory : [];
    if (!history.length) {
        return "<tr><td>-</td><td>" + escapeHtml(effectiveVisitStatus(apt)) + "</td><td>system</td><td>-</td><td>" +
            escapeHtml(formatTimestamp(apt && apt.createdAt)) + "</td></tr>";
    }
    return history.map(function (entry) {
        return "<tr><td>" + escapeHtml(entry.previousStatus || "-") + "</td><td>" +
            escapeHtml(entry.newStatus || "-") + "</td><td>" + escapeHtml(entry.role || "-") + "</td><td>" +
            escapeHtml(entry.accountId || "-") + "</td><td>" + escapeHtml(formatTimestamp(entry.changedAt)) + "</td></tr>";
    }).join("");
}
function isValidFutureOrTodayDate(dateStr) {
    const text = String(dateStr || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
    const parts = text.split("-").map(Number);
    const parsed = new Date(text + "T00:00:00");
    if (Number.isNaN(parsed.getTime()) ||
        parsed.getFullYear() !== parts[0] ||
        parsed.getMonth() + 1 !== parts[1] ||
        parsed.getDate() !== parts[2]) {
        return false;
    }
    return text >= todayLocalIso();
}
function activeDepartmentNames(data) {
    return (data.departments || []).filter(function (dept) {
        return isAccountActive(dept);
    }).map(function (dept) { return dept.name; });
}
function departmentOptionsHtml(data, placeholder, selectedValue) {
    const activeNames = activeDepartmentNames(data);
    let html = '<option value="">' + escapeHtml(placeholder || "Select Department") + "</option>";
    if (selectedValue && activeNames.indexOf(selectedValue) < 0) {
        html += '<option value="' + escapeHtml(selectedValue) + '" selected>' + escapeHtml(selectedValue + " (Inactive)") + "</option>";
    }
    html += activeNames.map(function (name) {
        const sel = selectedValue === name ? " selected" : "";
        return '<option value="' + escapeHtml(name) + '"' + sel + ">" + escapeHtml(name) + "</option>";
    }).join("");
    return html;
}
function nextHospitalId(prefix, existingIds) {
    const used = new Set(existingIds.filter(Boolean).map(String));
    const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp("^" + escaped + "(\\d+)$");
    let maxNum = 1000;
    used.forEach(function (id) {
        const match = pattern.exec(id);
        if (match) {
            const num = Number(match[1]);
            if (num > maxNum) maxNum = num;
        }
    });
    let candidateNum = maxNum + 1;
    while (used.has(prefix + candidateNum)) {
        candidateNum++;
    }
    return prefix + candidateNum;
}
function extractValidIndianMobile(raw) {
    const cleaned = String(raw || "").trim().replace(/\s+/g, "");
    if (/^\d{10}$/.test(cleaned)) return cleaned;
    const withCode = /^\+91(\d{10})$/.exec(cleaned);
    return withCode ? withCode[1] : null;
}
function normalizeEmail(raw) {
    return String(raw || "").trim().toLowerCase();
}
function isValidEmail(raw) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(raw));
}
function hasDuplicateMobile(collection, phone, ignoreRejected) {
    return (collection || []).some(function (item) {
        if (ignoreRejected && item.status === "Rejected") return false;
        const stored = extractValidIndianMobile(item.phone);
        return Boolean(stored && phone && stored === phone);
    });
}
function hasDuplicateEmail(collection, email, ignoreRejected) {
    const normalized = normalizeEmail(email);
    if (!normalized) return false;
    return (collection || []).some(function (item) {
        if (ignoreRejected && item.status === "Rejected") return false;
        const stored = normalizeEmail(item.email);
        return Boolean(stored && stored === normalized);
    });
}
function isValidPastOrTodayDate(dateStr) {
    const text = String(dateStr || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
    const parts = text.split("-").map(Number);
    const parsed = new Date(text + "T00:00:00");
    if (Number.isNaN(parsed.getTime()) ||
        parsed.getFullYear() !== parts[0] ||
        parsed.getMonth() + 1 !== parts[1] ||
        parsed.getDate() !== parts[2]) {
        return false;
    }
    return text <= todayLocalIso();
}
function todayLocalIso() {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function parsePositiveAmount(raw) {
    const text = String(raw || "").trim();
    if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
    const value = Number(text);
    if (!Number.isFinite(value) || value <= 0) return null;
    return value;
}
function isDoctorAvailable(data, doctorId, date, time, excludeAppointmentId) {
    return !data.appointments.some(function (item) {
        return item.appointmentId !== excludeAppointmentId &&
            item.doctorId === doctorId &&
            item.date === date &&
            item.time === time &&
            item.status !== "Cancelled";
    });
}
function fail(res, page, message) {
    redirect(res, page + "?message=" + encodeURIComponent(message));
}
function renderEmptyRow(message, columns) {
    return "<tr><td colspan=\"" + columns + "\">" + escapeHtml(message) + "</td></tr>";
}
function patientPages(res, url, data, user) {
    const name = escapeHtml(user.fullName);
    const patientId = escapeHtml(user.patientId);
    if (url.pathname === "/patient/patient-details.html") {
        return render(res, "patient/patient-details.html", {
            patientId: patientId, fullName: name, age: escapeHtml(ageFrom(user.dateOfBirth)),
            gender: escapeHtml(user.gender), dateOfBirth: escapeHtml(user.dateOfBirth),
            phone: escapeHtml(user.phone), email: escapeHtml(user.email), address: escapeHtml(user.address)
        });
    }
    if (url.pathname === "/patient/appointment.html") {
        const options = departmentOptionsHtml(data, "Select Department");
        const now = new Date();
        const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        return render(res, "patient/appointment.html", {
            patientId: patientId, fullName: name, departmentOptions: options, minDate: today,
            message: escapeHtml(url.searchParams.get("message") || "")
        });
    }
    if (url.pathname === "/patient/patient-appointments.html") {
        const list = data.appointments.filter(function (item) { return item.patientId === user.patientId; })
            .sort(function (a, b) { return (b.createdAt || "").localeCompare(a.createdAt || ""); });
        const rows = list.length ? list.map(function (item) {
            const assignedDoctor = item.doctorId
                ? (data.doctors.find(function (entry) { return entry.doctorId === item.doctorId; }) || null)
                : null;
            const doctorDisplay = item.doctorId
                ? (assignedDoctor ? assignedDoctor.fullName : (item.doctorName || "Assigned"))
                : (item.doctorName || item.doctor || "Not Assigned");
            const bill = data.payments.find(function (entry) {
                return entry.appointmentId === item.appointmentId && entry.patientId === user.patientId;
            });
            let paymentCell = "Not billed";
            if (bill) {
                if (bill.status === "Paid") {
                    paymentCell = '<a href="payment-confirmation.html?paymentId=' + encodeURIComponent(bill.paymentId) + '" style="color:#d87093;font-weight:bold;">Paid (Receipt)</a>';
                } else if (bill.status === "Pending") {
                    paymentCell = '<a href="patient-payment.html?billId=' + encodeURIComponent(bill.billId) + '" style="color:#d87093;font-weight:bold;">Pending (View Bill)</a>';
                } else {
                    paymentCell = escapeHtml(bill.status || "Recorded");
                }
            }
            return "<tr><td>" + escapeHtml(item.appointmentId) + "</td><td>" + escapeHtml(doctorDisplay) + "</td><td>" +
                escapeHtml(item.department) + "</td><td>" + escapeHtml(dateLabel(item.date)) + "</td><td>" +
                escapeHtml(item.time) + "</td><td>" + escapeHtml(item.status || "Pending") + "</td><td>" + paymentCell + "</td></tr>";
        }).join("") : renderEmptyRow("No appointments booked yet.", 7);
        return render(res, "patient/patient-appointments.html", { patientId: patientId, fullName: name, appointmentRows: rows });
    }
    if (url.pathname === "/patient/patient-prescriptions.html") {
        const list = data.prescriptions.filter(function (item) { return item.patientId === user.patientId; })
            .sort(function (a, b) { return (b.createdAt || "").localeCompare(a.createdAt || ""); });
        const rows = list.length ? list.map(function (item) {
            const doctor = data.doctors.find(function (entry) { return entry.doctorId === item.doctorId; });
            return "<tr><td>" + escapeHtml(dateLabel((item.createdAt || "").slice(0, 10))) + "</td><td>" +
                escapeHtml(doctor ? doctor.fullName : "Doctor") + "</td><td>" + escapeHtml(item.diagnosis) + "</td><td>" +
                escapeHtml(item.medicines).replace(/\r?\n/g, "<br>") + "</td></tr>";
        }).join("") : renderEmptyRow("No prescriptions have been added yet.", 4);
        return render(res, "patient/patient-prescriptions.html", { patientId: patientId, fullName: name, prescriptionRows: rows });
    }
    if (url.pathname === "/patient/appointment-confirmation.html") {
        const appointment = data.appointments.find(function (item) {
            return item.appointmentId === url.searchParams.get("appointmentId") && item.patientId === user.patientId;
        });
        if (!appointment) return redirect(res, "/patient/patient-appointments.html");
        const assignedDoctor = appointment.doctorId
            ? (data.doctors.find(function (entry) { return entry.doctorId === appointment.doctorId; }) || null)
            : null;
        const doctorName = appointment.doctorId
            ? (assignedDoctor ? assignedDoctor.fullName : appointment.doctorName)
            : "";
        const doctorRow = doctorName
            ? '<div class="info-row"><span class="info-label">Doctor:</span><span class="info-value">' + escapeHtml(doctorName) + "</span></div>"
            : "";
        const isConfirmed = Boolean(doctorName);
        const status = appointment.status || "Pending";
        let confirmationTitle = "Appointment Request Submitted";
        let confirmationMessage = "Your appointment request has been submitted successfully and is pending doctor assignment.";
        if (status === "Completed") {
            confirmationTitle = "Appointment Completed";
            confirmationMessage = "Your consultation for this appointment has been completed.";
        } else if (status === "Cancelled") {
            confirmationTitle = "Appointment Cancelled";
            confirmationMessage = "This appointment has been cancelled.";
        } else if (isConfirmed) {
            confirmationTitle = "Appointment Confirmed";
            confirmationMessage = "Your appointment has been confirmed with an assigned doctor.";
        }
        return render(res, "patient/appointment-confirmation.html", {
            confirmationTitle: confirmationTitle,
            confirmationMessage: confirmationMessage,
            patientId: patientId, appointmentId: escapeHtml(appointment.appointmentId),
            doctorRow: doctorRow, department: escapeHtml(appointment.department),
            date: escapeHtml(dateLabel(appointment.date)), time: escapeHtml(appointment.time),
            reason: escapeHtml(appointment.reason), status: escapeHtml(status),
            fee: escapeHtml(appointment.fee || "500")
        });
    }
    if (url.pathname === "/patient/patient-payment.html") {
        const billIdParam = url.searchParams.get("billId");
        const appointmentIdParam = url.searchParams.get("appointmentId");
        const myPayments = data.payments.filter(function (item) { return item.patientId === user.patientId; })
            .sort(function (a, b) { return (b.createdAt || "").localeCompare(a.createdAt || ""); });
        let record = null;
        if (billIdParam || appointmentIdParam) {
            record = myPayments.find(function (item) {
                return (billIdParam && item.billId === billIdParam) ||
                    (appointmentIdParam && item.appointmentId === appointmentIdParam);
            }) || null;
            if (!record) {
                return fail(res, "/patient/patient-payments-history.html", "Bill not found.");
            }
        } else {
            record = myPayments.find(function (item) { return item.status === "Pending"; }) || myPayments[0] || null;
        }
        let paymentContent = '<p class="empty-state">No bills are currently available for your account.</p>';
        if (record) {
            const isPaid = record.status === "Paid" || record.status === "Recorded (demo)";
            const actionBlock = isPaid
                ? '<div style="text-align:center;margin-top:20px;">' +
                    '<a href="payment-confirmation.html?paymentId=' + encodeURIComponent(record.paymentId) + '" class="btn btn-primary" style="width:auto;">View Receipt</a> ' +
                    '<a href="patient-payments-history.html" class="btn btn-secondary" style="width:auto;">Payment History</a></div>'
                : '<p class="demo-notice">Please pay this bill at the hospital reception desk using Cash, UPI, or Card.</p>' +
                    '<div style="text-align:center;margin-top:15px;"><a href="patient-payments-history.html" class="btn btn-secondary" style="width:auto;">Back to Payment History</a></div>';
            paymentContent =
                '<div class="patient-info-card">' +
                '<h3>Bill Details</h3>' +
                '<div class="info-row"><span class="info-label">Bill ID:</span><span class="info-value">' + escapeHtml(record.billId || record.paymentId) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Patient ID:</span><span class="info-value">' + patientId + '</span></div>' +
                '<div class="info-row"><span class="info-label">Appointment ID:</span><span class="info-value">' + escapeHtml(record.appointmentId || "-") + '</span></div>' +
                '<div class="info-row"><span class="info-label">Description:</span><span class="info-value">' + escapeHtml(record.description || "Consultation") + '</span></div>' +
                '<div class="info-row"><span class="info-label">Bill Date:</span><span class="info-value">' + escapeHtml(dateLabel(record.billDate || (record.createdAt || "").slice(0, 10))) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Amount:</span><span class="info-value">₹' + escapeHtml(record.amount) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Status:</span><span class="info-value">' + escapeHtml(record.status) + '</span></div>' +
                (record.paymentId ? '<div class="info-row"><span class="info-label">Payment ID:</span><span class="info-value">' + escapeHtml(record.paymentId) + '</span></div>' : "") +
                (record.paymentMethod ? '<div class="info-row"><span class="info-label">Payment Method:</span><span class="info-value">' + escapeHtml(record.paymentMethod) + '</span></div>' : "") +
                '</div>' + actionBlock;
        }
        return render(res, "patient/patient-payment.html", {
            message: escapeHtml(url.searchParams.get("message") || ""),
            paymentContent: paymentContent
        });
    }
    if (url.pathname === "/patient/patient-payments-history.html") {
        const list = data.payments.filter(function (item) { return item.patientId === user.patientId; })
            .sort(function (a, b) { return (b.createdAt || "").localeCompare(a.createdAt || ""); });
        const rows = list.length ? list.map(function (item) {
            const displayId = item.billId || item.paymentId;
            const dateText = dateLabel(item.paymentDate || item.billDate || (item.createdAt || "").slice(0, 10));
            const isPaid = item.status === "Paid" || item.status === "Recorded (demo)";
            let actionLink = "-";
            if (isPaid && item.paymentId) {
                actionLink = '<a href="payment-confirmation.html?paymentId=' + encodeURIComponent(item.paymentId) + '" style="color:#d87093;font-weight:bold;">View Receipt</a>';
            } else if (item.status === "Pending" && item.billId) {
                actionLink = '<a href="patient-payment.html?billId=' + encodeURIComponent(item.billId) + '" style="color:#d87093;font-weight:bold;">View Bill</a>';
            }
            return "<tr><td>" + escapeHtml(displayId) + "</td><td>" + escapeHtml(item.appointmentId || "-") + "</td><td>" +
                escapeHtml(item.description || "Consultation") + "</td><td>" + escapeHtml(dateText) + "</td><td>₹" +
                escapeHtml(item.amount) + "</td><td>" + escapeHtml(item.paymentMethod || "-") + "</td><td>" +
                escapeHtml(item.status) + "</td><td>" + actionLink + "</td></tr>";
        }).join("") : renderEmptyRow("No bills or payment records available.", 8);
        return render(res, "patient/patient-payments-history.html", {
            patientId: patientId,
            fullName: name,
            message: escapeHtml(url.searchParams.get("message") || ""),
            paymentRows: rows
        });
    }
    if (url.pathname === "/patient/payment-confirmation.html") {
        const paymentIdParam = url.searchParams.get("paymentId");
        const billIdParam = url.searchParams.get("billId");
        const record = data.payments.find(function (item) {
            if (item.patientId !== user.patientId) return false;
            if (item.status !== "Paid" && item.status !== "Recorded (demo)") return false;
            return (paymentIdParam && item.paymentId === paymentIdParam) ||
                (billIdParam && item.billId === billIdParam);
        });
        if (!record) {
            return fail(res, "/patient/patient-payments-history.html", "Payment receipt not found.");
        }
        return render(res, "patient/payment-confirmation.html", {
            paymentId: escapeHtml(record.paymentId),
            billId: escapeHtml(record.billId || "-"),
            patientId: patientId,
            patientName: name,
            appointmentId: escapeHtml(record.appointmentId || "-"),
            description: escapeHtml(record.description || "Consultation"),
            amount: escapeHtml(record.amount),
            paymentMethod: escapeHtml(record.paymentMethod || "-"),
            paymentDate: escapeHtml(dateLabel(record.paymentDate || (record.createdAt || "").slice(0, 10))),
            status: escapeHtml(record.status)
        });
    }
    return false;
}
function doctorPages(res, url, data, user) {
    if (url.pathname === "/doctor/doctor-dashboard.html") {
        const list = data.appointments.filter(function (item) { return doctorOwnsAppointment(item, user); })
            .sort(function (a, b) { return ((a.date || "") + (a.time || "")).localeCompare((b.date || "") + (b.time || "")); });
        const activeList = list.filter(function (item) { return effectiveVisitStatus(item) !== "Cancelled"; });
        const today = todayLocalIso();
        const completedList = activeList.filter(function (item) { return effectiveVisitStatus(item) === "Completed"; });
        const activeSchedule = activeList.filter(function (item) { return effectiveVisitStatus(item) !== "Completed"; });

        function renderDocRow(item, includeComplete) {
            const status = effectiveVisitStatus(item);
            const patientRec = (data.patients || []).find(function (p) { return p.patientId === item.patientId; });
            const phone = patientRec && patientRec.phone ? "+91 " + patientRec.phone : "-";
            const visitLabel = (item.visitId || item.appointmentId) + (item.visitId && item.visitId !== item.appointmentId ? " / " + item.appointmentId : "");
            const canComplete = includeComplete && Boolean(item.doctorId) && (status === "Confirmed" || status === "Doctor Assigned");
            const completeAction = canComplete
                ? ' <form action="/api/appointments/complete" method="POST" style="display:inline;margin-left:6px;" data-demo-form="action" data-confirm="Mark this appointment as Completed?">' +
                    '<input type="hidden" name="appointment-id" value="' + escapeHtml(item.appointmentId) + '">' +
                    '<button type="submit" class="btn btn-small">Mark Completed</button></form>'
                : "";
            return "<tr><td>" + escapeHtml(visitLabel) + "</td><td>" +
                escapeHtml(dateLabel(item.date) + " " + (item.time || "")) + "</td><td>" +
                escapeHtml((item.patientName || (patientRec ? patientRec.fullName : "-")) + " (" + item.patientId + ")") + "</td><td>" +
                escapeHtml(phone) + "</td><td>" + escapeHtml(item.department || "-") + "</td><td>" +
                escapeHtml(effectiveVisitType(item)) + "</td><td>" + escapeHtml(item.reason || "-") + "</td><td>" +
                escapeHtml(status) + '</td><td><a class="btn btn-small" href="doctor-patient-view.html?appointmentId=' +
                encodeURIComponent(item.appointmentId) + '">View Patient</a>' + completeAction + "</td></tr>";
        }

        const rows = activeSchedule.length
            ? activeSchedule.map(function (item) { return renderDocRow(item, true); }).join("")
            : renderEmptyRow("No active or upcoming visits assigned to you yet.", 9);
        const completedRows = completedList.length
            ? completedList.slice().reverse().map(function (item) { return renderDocRow(item, false); }).join("")
            : renderEmptyRow("No completed appointments recorded yet.", 9);

        return render(res, "doctor/doctor-dashboard.html", {
            doctorName: escapeHtml(user.fullName), department: escapeHtml(user.department),
            totalPatients: String(new Set(activeList.map(function (item) { return item.patientId; })).size),
            totalAppointments: String(activeList.filter(function (item) { return item.date === today; }).length),
            completedAppointments: String(completedList.length), pendingAppointments: String(activeSchedule.length),
            appointmentRows: rows, completedRows: completedRows, message: escapeHtml(url.searchParams.get("message") || "")
        });
    }
    if (url.pathname === "/doctor/doctor-patient-view.html") {
        const appointment = data.appointments.find(function (item) {
            return item.appointmentId === url.searchParams.get("appointmentId") && doctorOwnsAppointment(item, user);
        });
        if (!appointment) return redirect(res, "/doctor/doctor-dashboard.html");
        const patient = data.patients.find(function (item) { return item.patientId === appointment.patientId; });
        if (!patient) return redirect(res, "/doctor/doctor-dashboard.html");
        const status = effectiveVisitStatus(appointment);
        const canComplete = Boolean(appointment.doctorId) && (status === "Confirmed" || status === "Doctor Assigned");
        const completeButton = canComplete
            ? '<form action="/api/appointments/complete" method="POST" style="margin-top:15px;" data-demo-form="action" data-confirm="Mark this appointment as Completed?">' +
                '<input type="hidden" name="appointment-id" value="' + escapeHtml(appointment.appointmentId) + '">' +
                '<button type="submit" class="btn btn-primary">Mark Appointment Completed</button></form>'
            : "";
        return render(res, "doctor/doctor-patient-view.html", {
            visitId: escapeHtml(appointment.visitId || appointment.appointmentId),
            visitType: escapeHtml(effectiveVisitType(appointment)),
            department: escapeHtml(appointment.department || "-"),
            reason: escapeHtml(appointment.reason || "-"),
            patientName: escapeHtml(patient.fullName), patientId: escapeHtml(patient.patientId),
            age: escapeHtml(patient.dateOfBirth ? ageFrom(patient.dateOfBirth) : (patient.age || "-")),
            gender: escapeHtml(patient.gender),
            date: escapeHtml(dateLabel(appointment.date)), time: escapeHtml(appointment.time),
            status: escapeHtml(status),
            phone: escapeHtml(patient.phone ? "+91 " + patient.phone : "-"), email: escapeHtml(patient.email || "-"),
            appointmentId: escapeHtml(appointment.appointmentId),
            completeButton: completeButton,
            message: escapeHtml(url.searchParams.get("message") || "")
        });
    }
    return false;
}
function receptionistPages(res, url, data, user) {
    if (url.pathname === "/receptionist/receptionist-dashboard.html") {
        const today = todayLocalIso();
        const allApts = data.appointments.slice().sort(function (a, b) {
            return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
        });
        const patientsRegisteredToday = (data.patients || []).filter(function (p) {
            return String(p.createdAt || "").slice(0, 10) === today;
        }).length;
        const onlineApts = allApts.filter(function (item) { return effectiveVisitType(item) === "Online"; });
        const walkInTodayCount = allApts.filter(function (item) {
            return effectiveVisitType(item) === "Walk-in" && (item.date === today || String(item.createdAt || "").slice(0, 10) === today);
        }).length;
        const waitingForStaffCount = allApts.filter(function (item) { return effectiveVisitStatus(item) === "Forwarded to Staff"; }).length;
        const processingCount = allApts.filter(function (item) {
            const st = effectiveVisitStatus(item);
            return st === "Processing" || st === "Processed";
        }).length;
        const assignedToDoctorsCount = allApts.filter(function (item) {
            const st = effectiveVisitStatus(item);
            return Boolean(item.doctorId) && st !== "Completed" && st !== "Cancelled";
        }).length;
        const confirmedTodayCount = allApts.filter(function (item) {
            const st = effectiveVisitStatus(item);
            return (st === "Confirmed" || st === "Doctor Assigned") && item.date === today;
        }).length;
        const completedVisitsCount = allApts.filter(function (item) { return effectiveVisitStatus(item) === "Completed"; }).length;
        const cancelledVisitsCount = allApts.filter(function (item) { return effectiveVisitStatus(item) === "Cancelled"; }).length;

        function billingActionFor(item) {
            const bill = data.payments.find(function (entry) {
                return entry.appointmentId === item.appointmentId && entry.status !== "Cancelled";
            });
            if (effectiveVisitStatus(item) === "Cancelled") return "";
            if (!bill && item.doctorId) {
                return ' <a class="btn btn-small" href="receptionist-billing.html?appointmentId=' + encodeURIComponent(item.appointmentId) + '">Generate Bill</a>';
            }
            if (bill && bill.status === "Pending") {
                return ' <a class="btn btn-small" href="receptionist-billing.html?billId=' + encodeURIComponent(bill.billId) + '">Record Payment</a>';
            }
            if (bill && (bill.status === "Paid" || bill.status === "Recorded (demo)")) {
                return ' <a class="btn btn-small-outline" href="receptionist-billing.html?billId=' + encodeURIComponent(bill.billId) + '">View Receipt</a>';
            }
            return "";
        }

        function doctorLabelFor(item) {
            const assignedDoctor = item.doctorId
                ? (data.doctors.find(function (entry) { return entry.doctorId === item.doctorId; }) || null)
                : null;
            const doctorName = item.doctorId
                ? (assignedDoctor ? assignedDoctor.fullName : (item.doctorName || "Assigned"))
                : (item.doctorName || item.doctor || "");
            return item.doctorId
                ? (doctorName + " (" + item.doctorId + ")")
                : (doctorName || "Not Assigned");
        }

        function patientPhoneFor(patientId) {
            const pat = (data.patients || []).find(function (p) { return p.patientId === patientId; });
            return pat && pat.phone ? "+91 " + pat.phone : "-";
        }

        const onlineRequestRows = onlineApts.length ? onlineApts.map(function (item) {
            const st = effectiveVisitStatus(item);
            const docLabel = doctorLabelFor(item);
            const canForward = st === "Pending Reception";
            let actionCell = '<div class="action-group"><a class="btn btn-small-outline" href="receptionist-assign.html?appointmentId=' + encodeURIComponent(item.appointmentId) + '">Open Details</a>';
            if (canForward) {
                actionCell += '<form action="/api/receptionist/visits/forward" method="POST" style="display:inline;" data-demo-form="action" data-confirm="Forward this online request to the staff queue?">' +
                    '<input type="hidden" name="appointment-id" value="' + escapeHtml(item.appointmentId) + '">' +
                    '<button type="submit" class="btn btn-small">Forward to Staff</button></form>';
            }
            actionCell += billingActionFor(item) + "</div>";
            const statusCol = escapeHtml(st) + (item.doctorId ? "<br><small>" + escapeHtml(docLabel) + "</small>" : "");
            return "<tr><td>" + escapeHtml(item.appointmentId) + "</td><td>" + escapeHtml(item.patientId) + "</td><td>" +
                escapeHtml(item.patientName) + "</td><td>" + escapeHtml(patientPhoneFor(item.patientId)) + "</td><td>" +
                escapeHtml(item.department) + "</td><td>" + escapeHtml(dateLabel(item.date)) + "</td><td>" +
                escapeHtml(item.time) + "</td><td>" + escapeHtml(item.reason) + "</td><td>" +
                statusCol + "</td><td>" + actionCell + "</td></tr>";
        }).join("") : renderEmptyRow("No online appointment requests found.", 10);

        const queueFilters = [
            { key: "all", label: "All Visits" },
            { key: "online", label: "New Online Requests" },
            { key: "walkin", label: "New Walk-in Patients" },
            { key: "forwarded", label: "Forwarded to Staff" },
            { key: "processed", label: "Processed by Staff" },
            { key: "assigned", label: "Doctor Assigned" },
            { key: "completed", label: "Completed Visits" },
            { key: "cancelled", label: "Cancelled Visits" }
        ];
        const rawQueue = String(url.searchParams.get("queue") || "all").trim().toLowerCase();
        const activeQueue = queueFilters.some(function (q) { return q.key === rawQueue; }) ? rawQueue : "all";
        const queueFilterLinks = queueFilters.map(function (f) {
            const cls = f.key === activeQueue ? "filter-link active" : "filter-link";
            return '<a class="' + cls + '" href="receptionist-dashboard.html?queue=' + encodeURIComponent(f.key) + '#queue-section">' + escapeHtml(f.label) + "</a>";
        }).join("");

        const queuedVisits = allApts.filter(function (item) {
            const st = effectiveVisitStatus(item);
            const vt = effectiveVisitType(item);
            if (activeQueue === "online") return vt === "Online" && st === "Pending Reception";
            if (activeQueue === "walkin") return vt === "Walk-in" && st === "Registered at Reception";
            if (activeQueue === "forwarded") return st === "Forwarded to Staff";
            if (activeQueue === "processed") return st === "Processing" || st === "Processed";
            if (activeQueue === "assigned") return st === "Doctor Assigned" || st === "Confirmed";
            if (activeQueue === "completed") return st === "Completed";
            if (activeQueue === "cancelled") return st === "Cancelled";
            return true;
        });

        const queueRows = queuedVisits.length ? queuedVisits.map(function (item) {
            const st = effectiveVisitStatus(item);
            const vt = effectiveVisitType(item);
            const idDisplay = (item.visitId || item.appointmentId) + (item.visitId && item.visitId !== item.appointmentId ? " (" + item.appointmentId + ")" : "");
            const canForward = st === "Pending Reception" || st === "Registered at Reception";
            let actions = '<div class="action-group"><a class="btn btn-small-outline" href="receptionist-assign.html?appointmentId=' + encodeURIComponent(item.appointmentId) + '">Open / Edit</a>';
            if (canForward) {
                actions += '<form action="/api/receptionist/visits/forward" method="POST" style="display:inline;" data-demo-form="action" data-confirm="Forward this visit to the staff queue?">' +
                    '<input type="hidden" name="appointment-id" value="' + escapeHtml(item.appointmentId) + '">' +
                    '<button type="submit" class="btn btn-small">Forward to Staff</button></form>';
            }
            actions += billingActionFor(item) + "</div>";
            return "<tr><td>" + escapeHtml(idDisplay) + "</td><td>" + escapeHtml(vt) + "</td><td>" +
                escapeHtml((item.patientName || "-") + " (" + item.patientId + ")") + "</td><td>" +
                escapeHtml(item.department) + "</td><td>" + escapeHtml(dateLabel(item.date) + " " + (item.time || "")) + "</td><td>" +
                escapeHtml(doctorLabelFor(item)) + "</td><td>" + escapeHtml(st) + "</td><td>" + actions + "</td></tr>";
        }).join("") : renderEmptyRow("No patient visits match this queue filter.", 8);

        const searchQ = String(url.searchParams.get("q") || "").trim();
        let searchResultsContent = '<p class="empty-state">Enter a Patient Name, Patient ID, Mobile Number, or Visit / Appointment ID to look up records.</p>';
        if (searchQ) {
            const ql = searchQ.toLowerCase();
            const qDigits = ql.replace(/^\+91/, "").replace(/\s+/g, "");
            const matchedPatients = (data.patients || []).filter(function (p) {
                const phoneLower = String(p.phone || "").toLowerCase();
                return String(p.fullName || "").toLowerCase().indexOf(ql) >= 0 ||
                    String(p.patientId || "").toLowerCase().indexOf(ql) >= 0 ||
                    String(p.email || "").toLowerCase().indexOf(ql) >= 0 ||
                    phoneLower.indexOf(ql) >= 0 ||
                    (Boolean(qDigits) && phoneLower.indexOf(qDigits) >= 0);
            });
            const matchedVisits = allApts.filter(function (a) {
                const phoneLower = patientPhoneFor(a.patientId).toLowerCase();
                return String(a.appointmentId || "").toLowerCase().indexOf(ql) >= 0 ||
                    String(a.visitId || "").toLowerCase().indexOf(ql) >= 0 ||
                    String(a.patientId || "").toLowerCase().indexOf(ql) >= 0 ||
                    String(a.patientName || "").toLowerCase().indexOf(ql) >= 0 ||
                    phoneLower.indexOf(ql) >= 0 ||
                    (Boolean(qDigits) && phoneLower.indexOf(qDigits) >= 0);
            });
            const patRows = matchedPatients.length ? matchedPatients.map(function (p) {
                return "<tr><td>" + escapeHtml(p.patientId) + "</td><td>" + escapeHtml(p.fullName) + "</td><td>" +
                    escapeHtml(p.phone ? "+91 " + p.phone : "-") + "</td><td>" + escapeHtml(p.email || "-") + "</td><td>" +
                    escapeHtml(p.gender || "-") + '</td><td><a class="btn btn-small" href="receptionist-dashboard.html?walkinPatientId=' +
                    encodeURIComponent(p.patientId) + '#walkin-section">Register Walk-in Visit</a></td></tr>';
            }).join("") : renderEmptyRow("No matching patients found.", 6);
            const visRows = matchedVisits.length ? matchedVisits.map(function (a) {
                return "<tr><td>" + escapeHtml(a.visitId || a.appointmentId) + "</td><td>" + escapeHtml(a.appointmentId) + "</td><td>" +
                    escapeHtml(effectiveVisitType(a)) + "</td><td>" + escapeHtml((a.patientName || "-") + " (" + a.patientId + ")") + "</td><td>" +
                    escapeHtml(a.department) + "</td><td>" + escapeHtml(dateLabel(a.date) + " " + (a.time || "")) + "</td><td>" +
                    escapeHtml(effectiveVisitStatus(a)) + '</td><td><a class="btn btn-small-outline" href="receptionist-assign.html?appointmentId=' +
                    encodeURIComponent(a.appointmentId) + '">Open Visit</a></td></tr>';
            }).join("") : renderEmptyRow("No matching visits found.", 8);
            searchResultsContent =
                '<h4 style="margin:12px 0 6px;color:#d87093;">Matching Patients (' + matchedPatients.length + ")</h4>" +
                "<table><thead><tr><th>Patient ID</th><th>Name</th><th>Mobile</th><th>Email</th><th>Gender</th><th>Action</th></tr></thead><tbody>" + patRows + "</tbody></table>" +
                '<h4 style="margin:18px 0 6px;color:#d87093;">Matching Visits &amp; Appointments (' + matchedVisits.length + ")</h4>" +
                "<table><thead><tr><th>Visit ID</th><th>Appointment ID</th><th>Type</th><th>Patient (ID)</th><th>Department</th><th>Date &amp; Time</th><th>Status</th><th>Action</th></tr></thead><tbody>" + visRows + "</tbody></table>";
        }

        const walkinPatientId = String(url.searchParams.get("walkinPatientId") || "").trim();
        const linkedPatient = walkinPatientId
            ? (data.patients || []).find(function (p) { return p.patientId === walkinPatientId; }) || null
            : null;
        const walkinLinkedBanner = linkedPatient
            ? '<div class="form-message" style="background:#fff5f7;border:1px solid #d87093;">Linking new walk-in visit to existing permanent Patient ID: <strong>' +
                escapeHtml(linkedPatient.patientId) + '</strong> (' + escapeHtml(linkedPatient.fullName) + ') ' +
                '<a href="receptionist-dashboard.html#walkin-section" style="margin-left:10px;color:#d87093;text-decoration:underline;">Clear Linked Patient</a></div>'
            : "";
        const selectedGender = linkedPatient ? (linkedPatient.gender || "") : "";
        const walkinGenderOptions = '<option value="">Select Gender</option>' + ["Male", "Female", "Other"].map(function (g) {
            return '<option value="' + g + '"' + (selectedGender === g ? " selected" : "") + ">" + g + "</option>";
        }).join("");

        const bills = data.payments.filter(function (entry) {
            return entry.status === "Pending" || entry.status === "Paid" || entry.status === "Recorded (demo)";
        }).slice().sort(function (a, b) {
            return (b.createdAt || "").localeCompare(a.createdAt || "");
        });
        const pendingBillsCount = bills.filter(function (entry) { return entry.status === "Pending"; }).length;
        const paidBills = bills.filter(function (entry) { return entry.status === "Paid" || entry.status === "Recorded (demo)"; });
        const totalCollectedNum = paidBills.reduce(function (sum, entry) {
            return sum + (Number(entry.amount) || 0);
        }, 0);
        const totalCollected = Number.isInteger(totalCollectedNum) ? String(totalCollectedNum) : totalCollectedNum.toFixed(2);
        const billRows = bills.length ? bills.map(function (entry) {
            const billAction = entry.status === "Pending"
                ? '<a class="btn btn-small" href="receptionist-billing.html?billId=' + encodeURIComponent(entry.billId) + '">Record Payment</a>'
                : (entry.billId
                    ? '<a class="btn btn-small-outline" href="receptionist-billing.html?billId=' + encodeURIComponent(entry.billId) + '">View Receipt</a>'
                    : "Recorded (" + escapeHtml(entry.paymentId || "-") + ")");
            return "<tr><td>" + escapeHtml(entry.billId || entry.paymentId || "-") + "</td><td>" + escapeHtml(entry.patientName || "-") + "</td><td>" +
                escapeHtml(entry.patientId) + "</td><td>" + escapeHtml(entry.appointmentId || "-") + "</td><td>" +
                escapeHtml(entry.description || "Consultation") + "</td><td>" +
                escapeHtml(dateLabel(entry.billDate || (entry.createdAt || "").slice(0, 10))) + "</td><td>₹" +
                escapeHtml(entry.amount) + "</td><td>" + escapeHtml(entry.paymentMethod || "-") + "</td><td>" +
                escapeHtml(entry.status) + "</td><td>" + billAction + "</td></tr>";
        }).join("") : renderEmptyRow("No bills generated yet.", 10);

        return render(res, "receptionist/receptionist-dashboard.html", {
            receptionistName: escapeHtml(user.fullName),
            receptionistId: escapeHtml(user.receptionistId),
            patientsRegisteredToday: String(patientsRegisteredToday),
            onlineRequestsCount: String(onlineApts.length),
            walkInTodayCount: String(walkInTodayCount),
            waitingForStaffCount: String(waitingForStaffCount),
            processingCount: String(processingCount),
            assignedToDoctorsCount: String(assignedToDoctorsCount),
            confirmedTodayCount: String(confirmedTodayCount),
            completedVisitsCount: String(completedVisitsCount),
            cancelledVisitsCount: String(cancelledVisitsCount),
            searchQuery: escapeHtml(searchQ),
            searchResultsContent: searchResultsContent,
            onlineRequestRows: onlineRequestRows,
            walkinExistingPatientId: linkedPatient ? escapeHtml(linkedPatient.patientId) : "",
            walkinLinkedBanner: walkinLinkedBanner,
            walkinFullName: linkedPatient ? escapeHtml(linkedPatient.fullName || "") : "",
            walkinPhone: linkedPatient ? escapeHtml(linkedPatient.phone || "") : "",
            walkinEmail: linkedPatient ? escapeHtml(linkedPatient.email || "") : "",
            walkinDob: linkedPatient ? escapeHtml(linkedPatient.dateOfBirth || "") : "",
            walkinAge: linkedPatient && linkedPatient.age ? escapeHtml(linkedPatient.age) : "",
            walkinGenderOptions: walkinGenderOptions,
            walkinAddress: linkedPatient ? escapeHtml(linkedPatient.address || "") : "",
            activeDepartmentOptions: departmentOptionsHtml(data, "Select Department"),
            todayDate: today,
            maxDate: today,
            queueFilterLinks: queueFilterLinks,
            queueRows: queueRows,
            totalBills: String(bills.length),
            pendingBills: String(pendingBillsCount),
            paidBills: String(paidBills.length),
            totalCollected: totalCollected,
            billRows: billRows,
            message: escapeHtml(url.searchParams.get("message") || "")
        });
    }
    if (url.pathname === "/receptionist/receptionist-assign.html") {
        const appointment = data.appointments.find(function (item) {
            return item.appointmentId === url.searchParams.get("appointmentId");
        });
        if (!appointment) {
            return fail(res, "/receptionist/receptionist-dashboard.html", "Visit record not found.");
        }
        const patient = (data.patients || []).find(function (p) { return p.patientId === appointment.patientId; });
        const st = effectiveVisitStatus(appointment);
        const canForward = st === "Pending Reception" || st === "Registered at Reception";
        const canEditOrCancel = st !== "Completed" && st !== "Cancelled";

        let pageHeading = "Visit Details & Front-Desk Actions";
        let sectionTitle = "Manage Visit & Forward to Staff";
        let assignmentContent = "";
        if (appointment.doctorId) {
            const assignedDoctor = data.doctors.find(function (d) { return d.doctorId === appointment.doctorId; }) || null;
            pageHeading = "Visit Details & Assigned Doctor";
            sectionTitle = "Assigned Doctor Details (Assigned by Hospital Staff)";
            assignmentContent =
                '<div class="info-row"><span class="info-label">Doctor Name:</span><span class="info-value">' +
                    escapeHtml(assignedDoctor ? assignedDoctor.fullName : (appointment.doctorName || "-")) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Permanent Doctor ID:</span><span class="info-value">' +
                    escapeHtml(appointment.doctorId) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Department:</span><span class="info-value">' +
                    escapeHtml(assignedDoctor ? assignedDoctor.department : appointment.department) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Qualification:</span><span class="info-value">' +
                    escapeHtml(assignedDoctor && assignedDoctor.qualification ? assignedDoctor.qualification : "-") + '</span></div>' +
                '<div class="info-row"><span class="info-label">Assigned By Staff:</span><span class="info-value">' +
                    escapeHtml(appointment.assignedByStaffId || "Hospital Staff") + "</span></div>" +
                (canEditOrCancel
                    ? '<form action="/api/receptionist/visits/cancel" method="POST" style="margin-top:15px;" data-demo-form="action" data-confirm="Cancel this visit?">' +
                        '<input type="hidden" name="appointment-id" value="' + escapeHtml(appointment.appointmentId) + '">' +
                        '<button type="submit" class="btn btn-secondary">Cancel Visit</button></form>'
                    : "");
        } else if (st === "Cancelled" || st === "Completed") {
            sectionTitle = "Visit Outcome";
            assignmentContent = '<p class="empty-state">This visit is <strong>' + escapeHtml(st) + "</strong> and cannot be forwarded or edited.</p>";
        } else {
            const forwardBlock = canForward
                ? '<form action="/api/receptionist/visits/forward" method="POST" style="margin-bottom:20px;" data-demo-form="action" data-confirm="Forward this visit to Hospital Staff for doctor assignment?">' +
                    '<input type="hidden" name="appointment-id" value="' + escapeHtml(appointment.appointmentId) + '">' +
                    '<button type="submit" class="btn btn-primary" style="width:auto;">Forward to Staff Queue</button></form>'
                : '<p class="demo-notice">Current status: <strong>' + escapeHtml(st) + "</strong>. Doctor selection and assignment are performed by Hospital Staff.</p>";
            const editForm =
                '<h4 style="margin:12px 0;color:#d87093;">Update Permitted Visit Information</h4>' +
                '<form action="/api/receptionist/visits/update" method="POST" style="margin-bottom:16px;">' +
                '<input type="hidden" name="appointment-id" value="' + escapeHtml(appointment.appointmentId) + '">' +
                '<div class="form-row">' +
                '<div class="form-group"><label for="edit-dept">Department</label><select id="edit-dept" name="department" required>' +
                departmentOptionsHtml(data, "Select Department", appointment.department) + "</select></div>" +
                '<div class="form-group"><label for="edit-date">Visit Date</label><input type="date" id="edit-date" name="date" value="' + escapeHtml(appointment.date) + '" required></div>' +
                '<div class="form-group"><label for="edit-time">Preferred Time</label><input type="text" id="edit-time" name="time" value="' + escapeHtml(appointment.time) + '" required></div>' +
                "</div>" +
                '<div class="form-group"><label for="edit-reason">Reason for Visit</label><input type="text" id="edit-reason" name="reason" value="' + escapeHtml(appointment.reason) + '" required></div>' +
                '<button type="submit" class="btn btn-secondary">Save Visit Updates</button></form>' +
                '<form action="/api/receptionist/visits/cancel" method="POST" data-demo-form="action" data-confirm="Are you sure you want to cancel this visit?">' +
                '<input type="hidden" name="appointment-id" value="' + escapeHtml(appointment.appointmentId) + '">' +
                '<button type="submit" class="btn-small-outline">Cancel Visit</button></form>';
            assignmentContent = forwardBlock + editForm;
        }
        return render(res, "receptionist/receptionist-assign.html", {
            pageHeading: pageHeading,
            sectionTitle: sectionTitle,
            visitId: escapeHtml(appointment.visitId || appointment.appointmentId),
            appointmentId: escapeHtml(appointment.appointmentId),
            visitType: escapeHtml(effectiveVisitType(appointment)),
            patientName: escapeHtml(appointment.patientName),
            patientId: escapeHtml(appointment.patientId),
            patientPhone: escapeHtml(patient && patient.phone ? "+91 " + patient.phone : "-"),
            department: escapeHtml(appointment.department),
            date: escapeHtml(dateLabel(appointment.date)),
            time: escapeHtml(appointment.time),
            reason: escapeHtml(appointment.reason),
            status: escapeHtml(st),
            assignmentContent: assignmentContent,
            statusHistoryRows: formatStatusHistoryRows(appointment),
            message: escapeHtml(url.searchParams.get("message") || "")
        });
    }
    if (url.pathname === "/receptionist/receptionist-billing.html") {
        const billIdParam = url.searchParams.get("billId");
        const appointmentIdParam = url.searchParams.get("appointmentId");
        if (billIdParam) {
            const bill = data.payments.find(function (entry) { return entry.billId === billIdParam; });
            if (!bill) return fail(res, "/receptionist/receptionist-dashboard.html", "Bill not found.");
            const detailsRows =
                '<div class="info-row"><span class="info-label">Bill ID:</span><span class="info-value">' + escapeHtml(bill.billId) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Bill Date:</span><span class="info-value">' + escapeHtml(dateLabel(bill.billDate)) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Patient Name:</span><span class="info-value">' + escapeHtml(bill.patientName) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Patient ID:</span><span class="info-value">' + escapeHtml(bill.patientId) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Appointment ID:</span><span class="info-value">' + escapeHtml(bill.appointmentId) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Description:</span><span class="info-value">' + escapeHtml(bill.description) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Amount:</span><span class="info-value">₹' + escapeHtml(bill.amount) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Payment Status:</span><span class="info-value">' + escapeHtml(bill.status) + '</span></div>';
            const billingContent = bill.status === "Pending"
                ? '<form action="/api/receptionist/payments" method="POST">' +
                    '<input type="hidden" name="bill-id" value="' + escapeHtml(bill.billId) + '">' +
                    '<div class="form-group"><label for="payment-method">Payment Method</label>' +
                    '<select id="payment-method" name="payment-method" required>' +
                    '<option value="">Select Payment Method</option>' +
                    paymentMethods.map(function (method) {
                        return '<option value="' + escapeHtml(method) + '">' + escapeHtml(method) + "</option>";
                    }).join("") +
                    '</select></div>' +
                    '<div class="form-group"><label for="amount">Amount Received (₹)</label>' +
                    '<input type="number" id="amount" name="amount" min="1" step="0.01" value="' + escapeHtml(bill.amount) + '" required></div>' +
                    '<button type="submit" class="btn btn-primary">Record Payment</button></form>'
                : '<p class="empty-state">Payment already recorded (Payment ID: ' + escapeHtml(bill.paymentId || "-") +
                    ', Method: ' + escapeHtml(bill.paymentMethod || "-") +
                    ', Date: ' + escapeHtml(dateLabel(bill.paymentDate || "")) + ').</p>';
            return render(res, "receptionist/receptionist-billing.html", {
                pageTitle: "Bill Details & Payment Recording",
                detailsHeading: "Bill Details",
                detailsRows: detailsRows,
                formHeading: bill.status === "Pending" ? "Record Payment" : "Payment Receipt Summary",
                billingContent: billingContent,
                message: escapeHtml(url.searchParams.get("message") || "")
            });
        }
        const appointment = data.appointments.find(function (item) {
            return item.appointmentId === appointmentIdParam;
        });
        if (!appointment) {
            return fail(res, "/receptionist/receptionist-dashboard.html", "Appointment not found.");
        }
        if (appointment.status === "Cancelled") {
            return fail(res, "/receptionist/receptionist-dashboard.html", "Cannot generate a bill for a cancelled appointment.");
        }
        const existingBill = data.payments.find(function (entry) {
            return entry.appointmentId === appointment.appointmentId && entry.status !== "Cancelled";
        });
        if (existingBill && existingBill.billId) {
            return redirect(res, "/receptionist/receptionist-billing.html?billId=" + encodeURIComponent(existingBill.billId));
        }
        if (existingBill) {
            return fail(res, "/receptionist/receptionist-dashboard.html", "A payment record already exists for this appointment.");
        }
        const detailsRows =
            '<div class="info-row"><span class="info-label">Appointment ID:</span><span class="info-value">' + escapeHtml(appointment.appointmentId) + '</span></div>' +
            '<div class="info-row"><span class="info-label">Patient Name:</span><span class="info-value">' + escapeHtml(appointment.patientName) + '</span></div>' +
            '<div class="info-row"><span class="info-label">Patient ID:</span><span class="info-value">' + escapeHtml(appointment.patientId) + '</span></div>' +
            '<div class="info-row"><span class="info-label">Department:</span><span class="info-value">' + escapeHtml(appointment.department) + '</span></div>' +
            '<div class="info-row"><span class="info-label">Appointment Date:</span><span class="info-value">' + escapeHtml(dateLabel(appointment.date)) + '</span></div>' +
            '<div class="info-row"><span class="info-label">Bill Date:</span><span class="info-value">' + escapeHtml(dateLabel(todayLocalIso())) + '</span></div>';
        const billingContent =
            '<form action="/api/receptionist/bills" method="POST">' +
            '<input type="hidden" name="appointment-id" value="' + escapeHtml(appointment.appointmentId) + '">' +
            '<div class="form-group"><label for="description">Service Description</label>' +
            '<input type="text" id="description" name="description" value="Consultation Fee - ' + escapeHtml(appointment.department) + '" required></div>' +
            '<div class="form-group"><label for="amount">Amount (₹)</label>' +
            '<input type="number" id="amount" name="amount" min="1" step="0.01" value="' + escapeHtml(appointment.fee || "500") + '" required></div>' +
            '<button type="submit" class="btn btn-primary">Generate Bill</button></form>';
        return render(res, "receptionist/receptionist-billing.html", {
            pageTitle: "Generate Consultation Bill",
            detailsHeading: "Appointment & Patient Details",
            detailsRows: detailsRows,
            formHeading: "Bill Details",
            billingContent: billingContent,
            message: escapeHtml(url.searchParams.get("message") || "")
        });
    }
    return false;
}
function staffPages(res, url, data, user) {
    if (url.pathname === "/staff/staff-dashboard.html") {
        const list = data.staffDuties.filter(function (duty) {
            return duty.staffId === user.staffId;
        }).sort(function (a, b) {
            return (a.dutyDate || "").localeCompare(b.dutyDate || "");
        });
        const scheduledList = list.filter(function (duty) { return (duty.status || "Scheduled") === "Scheduled"; });
        const activeList = list.filter(function (duty) { return duty.status === "On Duty"; });
        const completedList = list.filter(function (duty) { return duty.status === "Completed"; });
        const currentDuties = scheduledList.concat(activeList);

        const rows = currentDuties.length ? currentDuties.map(function (duty) {
            const status = duty.status || "Scheduled";
            const nextOptions = allowedDutyTransitions[status] || [];
            const updateCell = nextOptions.length
                ? '<form action="/api/staff/duties/status" method="POST" style="display:flex;gap:8px;align-items:center;">' +
                    '<input type="hidden" name="duty-id" value="' + escapeHtml(duty.dutyId) + '">' +
                    '<select name="status" required>' +
                    nextOptions.map(function (option) {
                        return '<option value="' + escapeHtml(option) + '">' + escapeHtml(option) + "</option>";
                    }).join("") +
                    '</select><button type="submit" class="btn btn-small">Update</button></form>'
                : escapeHtml(status);
            const description = duty.description || (duty.department + " Shift Duty");
            const dateAndShift = dateLabel(duty.dutyDate) + " — " + (duty.shift || "");
            return "<tr><td>" + escapeHtml(duty.dutyId) + "</td><td>" + escapeHtml(duty.department) + "</td><td>" +
                escapeHtml(dateAndShift) + "</td><td>" + escapeHtml(description) + "</td><td>" +
                escapeHtml(status) + "</td><td>" + updateCell + "</td></tr>";
        }).join("") : renderEmptyRow("No scheduled or active duties currently assigned.", 6);

        const completedRows = completedList.length ? completedList.slice().reverse().map(function (duty) {
            const description = duty.description || (duty.department + " Shift Duty");
            const dateAndShift = dateLabel(duty.dutyDate) + " — " + (duty.shift || "");
            const updatedLabel = duty.updatedAt ? dateLabel(String(duty.updatedAt).slice(0, 10)) : dateLabel(duty.dutyDate);
            return "<tr><td>" + escapeHtml(duty.dutyId) + "</td><td>" + escapeHtml(duty.department) + "</td><td>" +
                escapeHtml(dateAndShift) + "</td><td>" + escapeHtml(description) + '</td><td class="status-completed">' +
                escapeHtml(duty.status) + "</td><td>" + escapeHtml(updatedLabel) + "</td></tr>";
        }).join("") : renderEmptyRow("No completed duties recorded yet.", 6);

        const allVisits = (data.appointments || []).slice().sort(function (a, b) {
            return String(b.forwardedAt || b.createdAt || "").localeCompare(String(a.forwardedAt || a.createdAt || ""));
        });
        const queueVisits = allVisits.filter(function (v) {
            const st = effectiveVisitStatus(v);
            return st === "Forwarded to Staff" || st === "Processing" || st === "Processed";
        });
        const historyVisits = allVisits.filter(function (v) {
            const st = effectiveVisitStatus(v);
            return st === "Doctor Assigned" || st === "Confirmed" || st === "Completed";
        });
        const newFromReception = allVisits.filter(function (v) { return effectiveVisitStatus(v) === "Forwarded to Staff"; }).length;
        const onlineQueueCount = queueVisits.filter(function (v) { return effectiveVisitType(v) === "Online"; }).length;
        const walkInQueueCount = queueVisits.filter(function (v) { return effectiveVisitType(v) === "Walk-in"; }).length;
        const currentlyProcessingCount = allVisits.filter(function (v) {
            const st = effectiveVisitStatus(v);
            return st === "Processing" || st === "Processed";
        }).length;
        const assignedToDoctorsCount = allVisits.filter(function (v) {
            const st = effectiveVisitStatus(v);
            return Boolean(v.doctorId) && st !== "Completed" && st !== "Cancelled";
        }).length;
        const completedVisitsCount = allVisits.filter(function (v) { return effectiveVisitStatus(v) === "Completed"; }).length;

        const incomingQueueRows = queueVisits.length ? queueVisits.map(function (v) {
            const pat = (data.patients || []).find(function (p) { return p.patientId === v.patientId; });
            const phone = pat && pat.phone ? "+91 " + pat.phone : "-";
            const rec = v.forwardedBy
                ? (data.receptionists || []).find(function (r) { return r.receptionistId === v.forwardedBy; })
                : null;
            const forwardedLabel = v.forwardedBy ? ((rec ? rec.fullName + " " : "") + "(" + v.forwardedBy + ")") : "Reception";
            const idLabel = (v.visitId || v.appointmentId) + (v.visitId && v.visitId !== v.appointmentId ? " / " + v.appointmentId : "");
            return "<tr><td>" + escapeHtml(idLabel) + "</td><td>" + escapeHtml((v.patientName || "-") + " (" + v.patientId + ")") +
                "</td><td>" + escapeHtml(phone) + "</td><td>" + escapeHtml(effectiveVisitType(v)) + "</td><td>" +
                escapeHtml(v.department) + "</td><td>" + escapeHtml(dateLabel(v.date) + " " + (v.time || "")) + "</td><td>" +
                escapeHtml(v.reason) + "</td><td>" + escapeHtml(forwardedLabel) + "</td><td>" +
                escapeHtml(effectiveVisitStatus(v)) + '</td><td><a class="btn btn-small" href="staff-visit-view.html?appointmentId=' +
                encodeURIComponent(v.appointmentId) + '">Process / Assign</a></td></tr>';
        }).join("") : renderEmptyRow("No patients currently waiting in the staff queue.", 10);

        const assignmentHistoryRows = historyVisits.length ? historyVisits.map(function (v) {
            const idLabel = (v.visitId || v.appointmentId) + (v.visitId && v.visitId !== v.appointmentId ? " / " + v.appointmentId : "");
            const docLabel = v.doctorId ? ((v.doctorName || "Doctor") + " (" + v.doctorId + ")") : "-";
            const staffLabel = v.assignedByStaffId || v.processedBy || "-";
            const timeLabel = formatTimestamp(v.assignedAt || v.processedAt || v.updatedAt || v.createdAt);
            return "<tr><td>" + escapeHtml(idLabel) + "</td><td>" + escapeHtml((v.patientName || "-") + " (" + v.patientId + ")") +
                "</td><td>" + escapeHtml(effectiveVisitType(v)) + "</td><td>" + escapeHtml(v.department) + "</td><td>" +
                escapeHtml(docLabel) + "</td><td>" + escapeHtml(staffLabel) + "</td><td>" + escapeHtml(timeLabel) +
                "</td><td>" + escapeHtml(effectiveVisitStatus(v)) + '</td><td><a class="btn btn-small-outline" href="staff-visit-view.html?appointmentId=' +
                encodeURIComponent(v.appointmentId) + '">View Details</a></td></tr>';
        }).join("") : renderEmptyRow("No processed or doctor-assigned visits recorded yet.", 9);

        return render(res, "staff/staff-dashboard.html", {
            staffName: escapeHtml(user.fullName),
            staffId: escapeHtml(user.staffId),
            staffPhone: escapeHtml(user.phone ? "+91 " + user.phone : "-"),
            staffEmail: escapeHtml(user.email || "Not provided"),
            department: escapeHtml(user.department),
            designation: escapeHtml(user.designation || "Hospital Staff"),
            accountStatus: isAccountActive(user) ? "Active" : "Inactive",
            newFromReception: String(newFromReception),
            onlineQueueCount: String(onlineQueueCount),
            walkInQueueCount: String(walkInQueueCount),
            waitingProcessingCount: String(newFromReception),
            currentlyProcessingCount: String(currentlyProcessingCount),
            assignedToDoctorsCount: String(assignedToDoctorsCount),
            completedVisitsCount: String(completedVisitsCount),
            totalDuties: String(list.length),
            scheduledDuties: String(scheduledList.length),
            activeDuties: String(activeList.length),
            completedDuties: String(completedList.length),
            incomingQueueRows: incomingQueueRows,
            assignmentHistoryRows: assignmentHistoryRows,
            dutyRows: rows,
            completedDutyRows: completedRows,
            message: escapeHtml(url.searchParams.get("message") || "")
        });
    }
    if (url.pathname === "/staff/staff-visit-view.html") {
        const visit = (data.appointments || []).find(function (item) {
            return item.appointmentId === url.searchParams.get("appointmentId");
        });
        if (!visit) return fail(res, "/staff/staff-dashboard.html", "Patient visit record not found.");
        const patient = (data.patients || []).find(function (p) { return p.patientId === visit.patientId; });
        const st = effectiveVisitStatus(visit);
        if (st === "Pending Reception" || st === "Registered at Reception") {
            return fail(res, "/staff/staff-dashboard.html", "This visit has not been forwarded by reception yet.");
        }
        const rec = visit.forwardedBy
            ? (data.receptionists || []).find(function (r) { return r.receptionistId === visit.forwardedBy; })
            : null;
        const forwardedByLabel = visit.forwardedBy
            ? ((rec ? rec.fullName + " " : "") + "(" + visit.forwardedBy + ")")
            : "-";
        const bioLabel = patient
            ? (patient.gender || "-") + " / " + (patient.dateOfBirth || "-") + " (" +
                (patient.dateOfBirth ? ageFrom(patient.dateOfBirth) : (patient.age || "-")) + " yrs)"
            : "-";

        let actionHeading = "Visit Processing & Doctor Assignment";
        let actionContent = "";
        if (st === "Cancelled") {
            actionHeading = "Visit Cancelled";
            actionContent = '<p class="empty-state">This visit was cancelled and cannot be processed or assigned to a doctor.</p>';
        } else if (st === "Forwarded to Staff") {
            actionHeading = "Step 1: Begin Patient Processing";
            actionContent =
                '<p class="demo-notice">Review the patient details and department above, then mark this visit as Processing.</p>' +
                '<form action="/api/staff/visits/status" method="POST" data-demo-form="action">' +
                '<input type="hidden" name="appointment-id" value="' + escapeHtml(visit.appointmentId) + '">' +
                '<input type="hidden" name="next-status" value="Processing">' +
                '<button type="submit" class="btn btn-primary" style="width:auto;">Mark as Processing</button></form>';
        } else if (st === "Processing") {
            actionHeading = "Step 2: Complete Initial Processing Checks";
            actionContent =
                '<p class="demo-notice">Once intake verification is complete, mark this visit as Processed to unlock doctor assignment.</p>' +
                '<form action="/api/staff/visits/status" method="POST" data-demo-form="action">' +
                '<input type="hidden" name="appointment-id" value="' + escapeHtml(visit.appointmentId) + '">' +
                '<input type="hidden" name="next-status" value="Processed">' +
                '<button type="submit" class="btn btn-primary" style="width:auto;">Mark as Processed</button></form>';
        } else if (st === "Processed" && !visit.doctorId) {
            actionHeading = "Step 3: Select & Assign Available Doctor (" + escapeHtml(visit.department) + ")";
            const availableDoctors = (data.doctors || []).filter(function (doctor) {
                return isDoctorApproved(doctor) &&
                    isAccountActive(doctor) &&
                    doctor.department === visit.department &&
                    isDoctorAvailable(data, doctor.doctorId, visit.date, visit.time, visit.appointmentId);
            });
            actionContent = availableDoctors.length
                ? '<form action="/api/staff/visits/assign" method="POST" data-demo-form="action" data-confirm="Assign the selected doctor and confirm this visit?">' +
                    '<input type="hidden" name="appointment-id" value="' + escapeHtml(visit.appointmentId) + '">' +
                    '<div class="form-group"><label for="doctor-id">Approved Active Doctors Available in ' + escapeHtml(visit.department) + "</label>" +
                    '<select id="doctor-id" name="doctor-id" required><option value="">Select Doctor</option>' +
                    availableDoctors.map(function (doctor) {
                        return '<option value="' + escapeHtml(doctor.doctorId) + '">' +
                            escapeHtml(doctor.fullName + " (" + doctor.doctorId + " - " + doctor.qualification + ")") + "</option>";
                    }).join("") +
                    '</select></div><button type="submit" class="btn btn-primary" style="width:auto;">Assign Doctor &amp; Confirm Visit</button></form>'
                : '<p class="empty-state">No approved and active doctors in ' + escapeHtml(visit.department) +
                    " are available on " + escapeHtml(dateLabel(visit.date)) + " at " + escapeHtml(visit.time) + ".</p>";
        } else if (visit.doctorId) {
            const assignedDoctor = (data.doctors || []).find(function (d) { return d.doctorId === visit.doctorId; }) || null;
            actionHeading = "Assigned Doctor Details";
            actionContent =
                '<div class="info-row"><span class="info-label">Doctor Name:</span><span class="info-value">' +
                    escapeHtml(assignedDoctor ? assignedDoctor.fullName : (visit.doctorName || "-")) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Permanent Doctor ID:</span><span class="info-value">' +
                    escapeHtml(visit.doctorId) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Department:</span><span class="info-value">' +
                    escapeHtml(assignedDoctor ? assignedDoctor.department : visit.department) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Qualification:</span><span class="info-value">' +
                    escapeHtml(assignedDoctor && assignedDoctor.qualification ? assignedDoctor.qualification : "-") + '</span></div>' +
                '<div class="info-row"><span class="info-label">Assigned By Staff ID:</span><span class="info-value">' +
                    escapeHtml(visit.assignedByStaffId || "-") + '</span></div>' +
                '<div class="info-row"><span class="info-label">Assigned Date &amp; Time:</span><span class="info-value">' +
                    escapeHtml(formatTimestamp(visit.assignedAt)) + "</span></div>";
        } else {
            actionContent = '<p class="empty-state">No further staff actions available for status: ' + escapeHtml(st) + ".</p>";
        }

        return render(res, "staff/staff-visit-view.html", {
            visitId: escapeHtml(visit.visitId || visit.appointmentId),
            appointmentId: escapeHtml(visit.appointmentId),
            visitType: escapeHtml(effectiveVisitType(visit)),
            patientName: escapeHtml(visit.patientName || (patient ? patient.fullName : "-")),
            patientId: escapeHtml(visit.patientId),
            patientPhone: escapeHtml(patient && patient.phone ? "+91 " + patient.phone : "-"),
            patientBio: escapeHtml(bioLabel),
            department: escapeHtml(visit.department),
            date: escapeHtml(dateLabel(visit.date)),
            time: escapeHtml(visit.time),
            reason: escapeHtml(visit.reason),
            forwardedBy: escapeHtml(forwardedByLabel),
            status: escapeHtml(st),
            actionHeading: actionHeading,
            actionContent: actionContent,
            statusHistoryRows: formatStatusHistoryRows(visit),
            message: escapeHtml(url.searchParams.get("message") || "")
        });
    }
    return false;
}
function adminPages(res, url, data, user) {
    if (url.pathname === "/admin/admin-dashboard.html") {
        const activeDoctors = data.doctors.filter(function (d) { return isDoctorApproved(d) && isAccountActive(d); });
        const pendingApts = data.appointments.filter(function (a) { return effectiveVisitStatus(a) === "Pending Reception" || effectiveVisitStatus(a) === "Registered at Reception"; });
        const confirmedApts = data.appointments.filter(function (a) {
            const st = effectiveVisitStatus(a);
            return st === "Confirmed" || st === "Doctor Assigned";
        });
        const completedApts = data.appointments.filter(function (a) { return effectiveVisitStatus(a) === "Completed"; });

        const doctorRows = data.doctors.length ? data.doctors.map(function (doc) {
            const approved = isDoctorApproved(doc);
            const active = isAccountActive(doc);
            const idLabel = doc.doctorId || doc.applicationId || "-";
            const verification = doc.status || (doc.doctorId ? "Approved" : "Pending Verification");
            const accountStatus = doc.status === "Rejected" ? "Rejected" : (active ? "Active" : "Inactive");
            let actions = "";
            if (!approved && verification === "Pending Verification") {
                const appId = doc.applicationId || doc.email;
                actions = '<form action="/api/admin/doctors/approve" method="POST" style="display:inline;">' +
                    '<input type="hidden" name="application-id" value="' + escapeHtml(appId) + '">' +
                    '<button type="submit" class="btn-small">Approve</button></form> ' +
                    '<form action="/api/admin/doctors/reject" method="POST" style="display:inline;">' +
                    '<input type="hidden" name="application-id" value="' + escapeHtml(appId) + '">' +
                    '<button type="submit" class="btn-small-outline">Reject</button></form>';
            } else if (doc.doctorId) {
                const nextActive = active ? "false" : "true";
                const toggleLabel = active ? "Deactivate" : "Activate";
                actions = '<div class="action-group">' +
                    '<a class="btn-small-outline" href="admin-edit.html?type=doctor&id=' + encodeURIComponent(doc.doctorId) + '">Edit</a>' +
                    '<a class="btn-small-outline" href="admin-edit.html?type=doctor-schedule&id=' + encodeURIComponent(doc.doctorId) + '">Schedule</a>' +
                    '<form action="/api/admin/doctors/status" method="POST" style="display:inline;">' +
                    '<input type="hidden" name="doctor-id" value="' + escapeHtml(doc.doctorId) + '">' +
                    '<input type="hidden" name="active" value="' + nextActive + '">' +
                    '<button type="submit" class="btn-small">' + toggleLabel + "</button></form></div>";
            } else {
                actions = "Rejected";
            }
            return "<tr><td>" + escapeHtml(idLabel) + "</td><td>" + escapeHtml(doc.fullName) + "</td><td>" +
                escapeHtml(doc.department) + "</td><td>" + escapeHtml(doc.qualification) + "</td><td>+91 " +
                escapeHtml(doc.phone) + "</td><td>" + escapeHtml(doc.email) + "</td><td>" +
                escapeHtml(verification) + "</td><td>" + escapeHtml(accountStatus) + "</td><td>" + actions + "</td></tr>";
        }).join("") : renderEmptyRow("No doctors found.", 9);

        const receptionistRows = data.receptionists.length ? data.receptionists.map(function (rec) {
            const approved = isReceptionistApproved(rec);
            const active = isAccountActive(rec);
            const idLabel = rec.receptionistId || rec.applicationId || "-";
            const statusText = rec.status === "Rejected"
                ? "Rejected"
                : (!approved ? (rec.status || "Pending Verification") : (active ? "Active" : "Inactive"));
            let actions = "";
            if (!approved && statusText === "Pending Verification") {
                const appId = rec.applicationId || rec.email || rec.phone;
                actions = '<div class="action-group">' +
                    '<a class="btn-small-outline" href="admin-edit.html?type=receptionist-app&id=' + encodeURIComponent(appId) + '">Details</a>' +
                    '<form action="/api/admin/receptionists/approve" method="POST" style="display:inline;">' +
                    '<input type="hidden" name="application-id" value="' + escapeHtml(appId) + '">' +
                    '<button type="submit" class="btn-small">Approve</button></form>' +
                    '<form action="/api/admin/receptionists/reject" method="POST" style="display:inline;">' +
                    '<input type="hidden" name="application-id" value="' + escapeHtml(appId) + '">' +
                    '<button type="submit" class="btn-small-outline">Reject</button></form></div>';
            } else if (rec.receptionistId) {
                const nextActive = active ? "false" : "true";
                const toggleLabel = active ? "Deactivate" : "Activate";
                actions = '<div class="action-group">' +
                    '<a class="btn-small-outline" href="admin-edit.html?type=receptionist&id=' + encodeURIComponent(rec.receptionistId) + '">Edit / Password</a>' +
                    '<form action="/api/admin/receptionists/status" method="POST" style="display:inline;">' +
                    '<input type="hidden" name="receptionist-id" value="' + escapeHtml(rec.receptionistId) + '">' +
                    '<input type="hidden" name="active" value="' + nextActive + '">' +
                    '<button type="submit" class="btn-small">' + toggleLabel + "</button></form></div>";
            } else {
                actions = "Rejected";
            }
            return "<tr><td>" + escapeHtml(idLabel) + "</td><td>" + escapeHtml(rec.fullName) + "</td><td>+91 " +
                escapeHtml(rec.phone || "-") + "</td><td>" + escapeHtml(rec.email || "-") + "</td><td>" +
                escapeHtml(statusText) + "</td><td>" + actions + "</td></tr>";
        }).join("") : renderEmptyRow("No receptionists found.", 6);

        const staffRows = data.staff.length ? data.staff.map(function (st) {
            const approved = isStaffApproved(st);
            const active = isAccountActive(st);
            const idLabel = st.staffId || st.applicationId || "-";
            const designationLabel = st.designation || "Hospital Staff";
            const statusText = st.status === "Rejected"
                ? "Rejected"
                : (!approved ? (st.status || "Pending Verification") : (active ? "Active" : "Inactive"));
            let actions = "";
            if (!approved && statusText === "Pending Verification") {
                const appId = st.applicationId || st.email || st.phone;
                actions = '<div class="action-group">' +
                    '<form action="/api/admin/staff/approve" method="POST" style="display:inline;">' +
                    '<input type="hidden" name="application-id" value="' + escapeHtml(appId) + '">' +
                    '<button type="submit" class="btn-small">Approve</button></form>' +
                    '<form action="/api/admin/staff/reject" method="POST" style="display:inline;">' +
                    '<input type="hidden" name="application-id" value="' + escapeHtml(appId) + '">' +
                    '<button type="submit" class="btn-small-outline">Reject</button></form></div>';
            } else if (st.staffId) {
                const nextActive = active ? "false" : "true";
                const toggleLabel = active ? "Deactivate" : "Activate";
                actions = '<div class="action-group">' +
                    '<a class="btn-small-outline" href="admin-edit.html?type=staff&id=' + encodeURIComponent(st.staffId) + '">Edit / Password</a>' +
                    '<form action="/api/admin/staff/status" method="POST" style="display:inline;">' +
                    '<input type="hidden" name="staff-id" value="' + escapeHtml(st.staffId) + '">' +
                    '<input type="hidden" name="active" value="' + nextActive + '">' +
                    '<button type="submit" class="btn-small">' + toggleLabel + "</button></form></div>";
            } else {
                actions = "Rejected";
            }
            return "<tr><td>" + escapeHtml(idLabel) + "</td><td>" + escapeHtml(st.fullName) + "</td><td>" +
                escapeHtml(st.department) + "</td><td>" + escapeHtml(designationLabel) + "</td><td>+91 " +
                escapeHtml(st.phone || "-") + "</td><td>" + escapeHtml(statusText) + "</td><td>" + actions + "</td></tr>";
        }).join("") : renderEmptyRow("No staff members found.", 7);

        const activeStaffOptions = '<option value="">Select Staff Member</option>' + data.staff.filter(function (st) {
            return isStaffApproved(st) && isAccountActive(st);
        }).map(function (st) {
            return '<option value="' + escapeHtml(st.staffId) + '">' + escapeHtml(st.fullName + " (" + st.staffId + " - " + st.department + ")") + "</option>";
        }).join("");

        const dutyRows = data.staffDuties.length ? data.staffDuties.slice().sort(function (a, b) {
            return (b.dutyDate || "").localeCompare(a.dutyDate || "");
        }).map(function (duty) {
            const st = data.staff.find(function (s) { return s.staffId === duty.staffId; });
            const staffLabel = (st ? st.fullName + " " : "") + "(" + duty.staffId + ")";
            return "<tr><td>" + escapeHtml(duty.dutyId) + "</td><td>" + escapeHtml(staffLabel) + "</td><td>" +
                escapeHtml(duty.department) + "</td><td>" + escapeHtml(dateLabel(duty.dutyDate)) + "</td><td>" +
                escapeHtml(duty.shift) + "</td><td>" + escapeHtml(duty.status || "Scheduled") + "</td></tr>";
        }).join("") : renderEmptyRow("No duties assigned yet.", 6);

        const departmentRows = data.departments.length ? data.departments.map(function (dept) {
            const active = isAccountActive(dept);
            const nextActive = active ? "false" : "true";
            const toggleLabel = active ? "Deactivate" : "Activate";
            const docCount = data.doctors.filter(function (d) { return d.department === dept.name; }).length;
            const aptCount = data.appointments.filter(function (a) { return a.department === dept.name; }).length;
            const actions = '<div class="action-group">' +
                '<a class="btn-small-outline" href="admin-edit.html?type=department&id=' + encodeURIComponent(dept.departmentId) + '">Edit</a>' +
                '<form action="/api/admin/departments/status" method="POST" style="display:inline;">' +
                '<input type="hidden" name="department-id" value="' + escapeHtml(dept.departmentId) + '">' +
                '<input type="hidden" name="active" value="' + nextActive + '">' +
                '<button type="submit" class="btn-small">' + toggleLabel + "</button></form></div>";
            return "<tr><td>" + escapeHtml(dept.departmentId) + "</td><td>" + escapeHtml(dept.name) + "</td><td>" +
                escapeHtml(dept.description || "-") + "</td><td>" + String(docCount) + "</td><td>" + String(aptCount) +
                "</td><td>" + (active ? "Active" : "Inactive") + "</td><td>" + actions + "</td></tr>";
        }).join("") : renderEmptyRow("No departments found.", 7);

        const aptFilter = String(url.searchParams.get("aptStatus") || "All").trim();
        const validFilters = ["All", "Pending Reception", "Registered at Reception", "Forwarded to Staff", "Processing", "Processed", "Confirmed", "Completed", "Cancelled"];
        const normalizedFilter = aptFilter === "Pending" ? "Pending Reception" : aptFilter;
        const activeFilter = validFilters.indexOf(normalizedFilter) >= 0 ? normalizedFilter : "All";
        const appointmentFilterLinks = validFilters.map(function (f) {
            const cls = f === activeFilter ? "filter-link active" : "filter-link";
            return '<a class="' + cls + '" href="admin-dashboard.html?aptStatus=' + encodeURIComponent(f) + '#appointments-section">' + escapeHtml(f) + "</a>";
        }).join("");
        const filteredApts = data.appointments.filter(function (a) {
            if (activeFilter === "All") return true;
            return effectiveVisitStatus(a) === activeFilter;
        }).slice().sort(function (a, b) {
            return (b.createdAt || "").localeCompare(a.createdAt || "");
        });
        const appointmentRows = filteredApts.length ? filteredApts.map(function (apt) {
            const docLabel = apt.doctorId
                ? (apt.doctorName ? apt.doctorName + " (" + apt.doctorId + ")" : apt.doctorId)
                : (apt.doctor || "Not Assigned");
            return "<tr><td>" + escapeHtml(apt.appointmentId) + "</td><td>" +
                escapeHtml((apt.patientName || "-") + " (" + apt.patientId + ")") + "</td><td>" +
                escapeHtml(docLabel) + "</td><td>" + escapeHtml(apt.department) + "</td><td>" +
                escapeHtml(dateLabel(apt.date)) + "</td><td>" + escapeHtml(apt.time) + "</td><td>" +
                escapeHtml(effectiveVisitStatus(apt)) + "</td></tr>";
        }).join("") : renderEmptyRow("No appointments match this filter.", 7);

        return render(res, "admin/admin-dashboard.html", {
            adminName: escapeHtml(user.fullName),
            adminId: escapeHtml(user.adminId),
            totalPatients: String(data.patients.length),
            totalActiveDoctors: String(activeDoctors.length),
            totalReceptionists: String(data.receptionists.filter(isReceptionistApproved).length),
            totalStaff: String(data.staff.filter(isStaffApproved).length),
            totalAppointments: String(data.appointments.length),
            pendingAppointments: String(pendingApts.length),
            confirmedAppointments: String(confirmedApts.length),
            completedAppointments: String(completedApts.length),
            doctorRows: doctorRows,
            receptionistRows: receptionistRows,
            staffRows: staffRows,
            activeStaffOptions: activeStaffOptions,
            dutyRows: dutyRows,
            departmentRows: departmentRows,
            activeDepartmentOptions: departmentOptionsHtml(data, "Select Department"),
            appointmentFilterLinks: appointmentFilterLinks,
            appointmentRows: appointmentRows,
            message: escapeHtml(url.searchParams.get("message") || "")
        });
    }
    if (url.pathname === "/admin/admin-edit.html") {
        const type = String(url.searchParams.get("type") || "").trim();
        const id = String(url.searchParams.get("id") || "").trim();
        const msg = escapeHtml(url.searchParams.get("message") || "");

        if (type === "doctor") {
            const doctor = data.doctors.find(function (d) { return d.doctorId === id; });
            if (!doctor) return fail(res, "/admin/admin-dashboard.html", "Doctor not found.");
            const summaryCard = '<div class="patient-info-card"><h3>Doctor Record</h3>' +
                '<div class="info-row"><span class="info-label">Permanent Doctor ID:</span><span class="info-value">' + escapeHtml(doctor.doctorId) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Account Status:</span><span class="info-value">' + (isAccountActive(doctor) ? "Active" : "Inactive") + '</span></div></div>';
            const editContent = '<form action="/api/admin/doctors/edit" method="POST">' +
                '<input type="hidden" name="doctor-id" value="' + escapeHtml(doctor.doctorId) + '">' +
                '<div class="form-row">' +
                '<div class="form-group"><label for="fullName">Full Name</label><input type="text" id="fullName" name="fullname" value="' + escapeHtml(doctor.fullName) + '" required></div>' +
                '<div class="form-group"><label for="department">Department</label><select id="department" name="department" required>' + departmentOptionsHtml(data, "Select Department", doctor.department) + '</select></div>' +
                '</div><div class="form-row">' +
                '<div class="form-group"><label for="qualification">Qualification</label><input type="text" id="qualification" name="qualification" value="' + escapeHtml(doctor.qualification) + '" required></div>' +
                '<div class="form-group"><label for="phone">Indian Mobile Number</label><div class="phone-input-group"><span class="phone-prefix">+91</span><input type="tel" id="phone" name="phone" value="' + escapeHtml(doctor.phone) + '" pattern="(?:\\+91)?[0-9]{10}" maxlength="13" required></div></div>' +
                '</div><div class="form-group"><label for="email">Email Address</label><input type="email" id="email" name="email" value="' + escapeHtml(doctor.email) + '" required></div>' +
                '<button type="submit" class="btn btn-primary" style="width:auto;">Save Doctor Details</button></form>';
            return render(res, "admin/admin-edit.html", {
                pageTitle: "Edit Doctor Details",
                summaryCard: summaryCard,
                sectionHeading: "Update Doctor Information",
                editContent: editContent,
                message: msg
            });
        }
        if (type === "doctor-schedule") {
            const doctor = data.doctors.find(function (d) { return d.doctorId === id; });
            if (!doctor) return fail(res, "/admin/admin-dashboard.html", "Doctor not found.");
            const schedule = data.appointments.filter(function (a) { return a.doctorId === doctor.doctorId; })
                .sort(function (a, b) { return ((a.date || "") + (a.time || "")).localeCompare((b.date || "") + (b.time || "")); });
            const rows = schedule.length ? schedule.map(function (apt) {
                return "<tr><td>" + escapeHtml(apt.appointmentId) + "</td><td>" + escapeHtml(dateLabel(apt.date)) + "</td><td>" +
                    escapeHtml(apt.time) + "</td><td>" + escapeHtml(apt.patientName + " (" + apt.patientId + ")") + "</td><td>" +
                    escapeHtml(apt.status || "Confirmed") + "</td></tr>";
            }).join("") : renderEmptyRow("No appointments assigned to this doctor.", 5);
            const summaryCard = '<div class="patient-info-card"><h3>Doctor Schedule</h3>' +
                '<div class="info-row"><span class="info-label">Doctor:</span><span class="info-value">' + escapeHtml(doctor.fullName + " (" + doctor.doctorId + ")") + '</span></div>' +
                '<div class="info-row"><span class="info-label">Department:</span><span class="info-value">' + escapeHtml(doctor.department) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Account Status:</span><span class="info-value">' + (isAccountActive(doctor) ? "Active" : "Inactive") + '</span></div></div>';
            const editContent = '<table><thead><tr><th>Appointment ID</th><th>Date</th><th>Time</th><th>Patient</th><th>Status</th></tr></thead><tbody>' + rows + "</tbody></table>";
            return render(res, "admin/admin-edit.html", {
                pageTitle: "Doctor Schedule & Availability",
                summaryCard: summaryCard,
                sectionHeading: "Assigned Appointments",
                editContent: editContent,
                message: msg
            });
        }
        if (type === "receptionist-app") {
            const appRec = data.receptionists.find(function (r) {
                return (r.applicationId && r.applicationId === id) || (r.email && r.email === id) || (r.phone && r.phone === id);
            });
            if (!appRec) return fail(res, "/admin/admin-dashboard.html", "Receptionist application not found.");
            const summaryCard = '<div class="patient-info-card"><h3>Receptionist Application Details</h3>' +
                '<div class="info-row"><span class="info-label">Application ID:</span><span class="info-value">' + escapeHtml(appRec.applicationId || "-") + '</span></div>' +
                '<div class="info-row"><span class="info-label">Applicant Name:</span><span class="info-value">' + escapeHtml(appRec.fullName) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Mobile Number:</span><span class="info-value">+91 ' + escapeHtml(appRec.phone || "-") + '</span></div>' +
                '<div class="info-row"><span class="info-label">Email Address:</span><span class="info-value">' + escapeHtml(appRec.email || "-") + '</span></div>' +
                '<div class="info-row"><span class="info-label">Address:</span><span class="info-value">' + escapeHtml(appRec.address || "-") + '</span></div>' +
                '<div class="info-row"><span class="info-label">Submitted On:</span><span class="info-value">' + escapeHtml(formatTimestamp(appRec.createdAt)) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Application Status:</span><span class="info-value">' + escapeHtml(appRec.status || "Pending Verification") + "</span></div></div>";
            const editContent = !isReceptionistApproved(appRec) && appRec.status !== "Rejected"
                ? '<div class="action-group">' +
                    '<form action="/api/admin/receptionists/approve" method="POST" style="display:inline;">' +
                    '<input type="hidden" name="application-id" value="' + escapeHtml(appRec.applicationId) + '">' +
                    '<button type="submit" class="btn btn-primary" style="width:auto;">Approve &amp; Generate Receptionist ID</button></form>' +
                    '<form action="/api/admin/receptionists/reject" method="POST" style="display:inline;">' +
                    '<input type="hidden" name="application-id" value="' + escapeHtml(appRec.applicationId) + '">' +
                    '<button type="submit" class="btn btn-secondary">Reject Application</button></form></div>'
                : '<p class="empty-state">Application already processed (' + escapeHtml(appRec.status || "Approved") +
                    (appRec.receptionistId ? " - ID: " + escapeHtml(appRec.receptionistId) : "") + ").</p>";
            return render(res, "admin/admin-edit.html", {
                pageTitle: "Review Receptionist Application",
                summaryCard: summaryCard,
                sectionHeading: "Application Decision",
                editContent: editContent,
                message: msg
            });
        }
        if (type === "receptionist") {
            const rec = data.receptionists.find(function (r) { return r.receptionistId === id; });
            if (!rec) return fail(res, "/admin/admin-dashboard.html", "Receptionist not found.");
            const summaryCard = '<div class="patient-info-card"><h3>Receptionist Account</h3>' +
                '<div class="info-row"><span class="info-label">Receptionist ID:</span><span class="info-value">' + escapeHtml(rec.receptionistId) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Email:</span><span class="info-value">' + escapeHtml(rec.email || "-") + '</span></div>' +
                '<div class="info-row"><span class="info-label">Status:</span><span class="info-value">' + (isAccountActive(rec) ? "Active" : "Inactive") + '</span></div></div>';
            const editContent = '<form action="/api/admin/receptionists/edit" method="POST" style="margin-bottom:24px;">' +
                '<input type="hidden" name="receptionist-id" value="' + escapeHtml(rec.receptionistId) + '">' +
                '<div class="form-row">' +
                '<div class="form-group"><label for="rec-name">Full Name</label><input type="text" id="rec-name" name="fullname" value="' + escapeHtml(rec.fullName) + '" required></div>' +
                '<div class="form-group"><label for="rec-phone">Indian Mobile Number</label><div class="phone-input-group"><span class="phone-prefix">+91</span><input type="tel" id="rec-phone" name="phone" value="' + escapeHtml(rec.phone || "") + '" pattern="(?:\\+91)?[0-9]{10}" maxlength="13" required></div></div>' +
                '</div><div class="form-row">' +
                '<div class="form-group"><label for="rec-email">Email Address</label><input type="email" id="rec-email" name="email" value="' + escapeHtml(rec.email || "") + '"></div>' +
                '<div class="form-group"><label for="rec-address">Address</label><input type="text" id="rec-address" name="address" value="' + escapeHtml(rec.address || "") + '"></div>' +
                '</div><button type="submit" class="btn btn-primary" style="width:auto;">Update Receptionist</button></form>' +
                '<h4 style="margin-bottom:10px;color:#d87093;">Reset Password</h4>' +
                '<form action="/api/admin/receptionists/reset-password" method="POST">' +
                '<input type="hidden" name="receptionist-id" value="' + escapeHtml(rec.receptionistId) + '">' +
                '<div class="form-group" style="max-width:360px;"><label for="new-password">New Password (min 8 chars)</label><input type="password" id="new-password" name="new-password" minlength="8" required></div>' +
                '<button type="submit" class="btn btn-secondary">Reset Password</button></form>';
            return render(res, "admin/admin-edit.html", {
                pageTitle: "Manage Receptionist Account",
                summaryCard: summaryCard,
                sectionHeading: "Edit Details & Password",
                editContent: editContent,
                message: msg
            });
        }
        if (type === "staff") {
            const st = data.staff.find(function (s) { return s.staffId === id; });
            if (!st) return fail(res, "/admin/admin-dashboard.html", "Staff member not found.");
            const summaryCard = '<div class="patient-info-card"><h3>Staff Account</h3>' +
                '<div class="info-row"><span class="info-label">Staff ID:</span><span class="info-value">' + escapeHtml(st.staffId) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Status:</span><span class="info-value">' + (isAccountActive(st) ? "Active" : "Inactive") + '</span></div></div>';
            const editContent = '<form action="/api/admin/staff/edit" method="POST" style="margin-bottom:24px;">' +
                '<input type="hidden" name="staff-id" value="' + escapeHtml(st.staffId) + '">' +
                '<div class="form-row">' +
                '<div class="form-group"><label for="st-name">Full Name</label><input type="text" id="st-name" name="fullname" value="' + escapeHtml(st.fullName) + '" required></div>' +
                '<div class="form-group"><label for="st-dept">Department</label><select id="st-dept" name="department" required>' + departmentOptionsHtml(data, "Select Department", st.department) + '</select></div>' +
                '<div class="form-group"><label for="st-phone">Indian Mobile Number</label><div class="phone-input-group"><span class="phone-prefix">+91</span><input type="tel" id="st-phone" name="phone" value="' + escapeHtml(st.phone || "") + '" pattern="(?:\\+91)?[0-9]{10}" maxlength="13" required></div></div>' +
                '</div><button type="submit" class="btn btn-primary" style="width:auto;">Update Staff Member</button></form>' +
                '<h4 style="margin-bottom:10px;color:#d87093;">Reset Password</h4>' +
                '<form action="/api/admin/staff/reset-password" method="POST">' +
                '<input type="hidden" name="staff-id" value="' + escapeHtml(st.staffId) + '">' +
                '<div class="form-group" style="max-width:360px;"><label for="new-password">New Password (min 8 chars)</label><input type="password" id="new-password" name="new-password" minlength="8" required></div>' +
                '<button type="submit" class="btn btn-secondary">Reset Password</button></form>';
            return render(res, "admin/admin-edit.html", {
                pageTitle: "Manage Staff Account",
                summaryCard: summaryCard,
                sectionHeading: "Edit Details & Password",
                editContent: editContent,
                message: msg
            });
        }
        if (type === "department") {
            const dept = data.departments.find(function (d) { return d.departmentId === id; });
            if (!dept) return fail(res, "/admin/admin-dashboard.html", "Department not found.");
            const summaryCard = '<div class="patient-info-card"><h3>Department Record</h3>' +
                '<div class="info-row"><span class="info-label">Department ID:</span><span class="info-value">' + escapeHtml(dept.departmentId) + '</span></div>' +
                '<div class="info-row"><span class="info-label">Status:</span><span class="info-value">' + (isAccountActive(dept) ? "Active" : "Inactive") + '</span></div></div>';
            const editContent = '<form action="/api/admin/departments/edit" method="POST">' +
                '<input type="hidden" name="department-id" value="' + escapeHtml(dept.departmentId) + '">' +
                '<div class="form-group"><label for="dept-name">Department Name</label><input type="text" id="dept-name" name="name" value="' + escapeHtml(dept.name) + '" required></div>' +
                '<div class="form-group"><label for="dept-desc">Description</label><input type="text" id="dept-desc" name="description" value="' + escapeHtml(dept.description || "") + '" required></div>' +
                '<button type="submit" class="btn btn-primary" style="width:auto;">Save Department</button></form>';
            return render(res, "admin/admin-edit.html", {
                pageTitle: "Edit Department",
                summaryCard: summaryCard,
                sectionHeading: "Update Department",
                editContent: editContent,
                message: msg
            });
        }
        return fail(res, "/admin/admin-dashboard.html", "Invalid edit request.");
    }
    if (url.pathname === "/admin/admin-patients.html" || url.pathname === "/admin/admin-patient-details.html") {
        return render(res, url.pathname.slice(1), {});
    }
    return false;
}
function serveStatic(res, pathname, method) {
    let decoded;
    try { decoded = decodeURIComponent(pathname); } catch (error) {
        res.writeHead(400); return res.end("Invalid URL.");
    }
    const blocked = [
        "/server.js",
        "/setup-admin.js",
        "/data.json",
        "/data.json.bak",
        "/package.json",
        "/package-lock.json",
        "/vercel.json",
        "/api/index.js",
        "/.gitignore"
    ];
    if (blocked.indexOf(decoded) >= 0 || decoded.indexOf("/.") >= 0 || decoded.endsWith(".bak")) {
        res.writeHead(404); return res.end("Page not found.");
    }
    const file = path.resolve(root, "." + decoded);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        res.writeHead(404); return res.end("Page not found.");
    }
    const types = {
        ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
        ".js": "text/javascript; charset=utf-8", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
        ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon"
    };
    res.writeHead(200, { "Content-Type": types[path.extname(file).toLowerCase()] || "application/octet-stream" });
    if (method === "HEAD") return res.end();
    fs.createReadStream(file).pipe(res);
}
const handleRequest = async function (req, res) {
    const url = new URL(req.url, "http://localhost");
    try {
        if (req.method === "POST" || (req.method === "PUT" && url.pathname === "/api/admin/patients/update")) {
            const form = await readForm(req);
            const data = readData();
            if (url.pathname === "/api/patients/register") {
                const keys = ["fullname", "dob", "gender", "phone", "email", "address", "password", "confirm-password"];
                if (!required(form, keys)) return fail(res, "/patient/patient-register.html", "Please complete all required fields.");
                if (["Male", "Female", "Other"].indexOf(String(form.gender).trim()) < 0) {
                    return fail(res, "/patient/patient-register.html", "Please select a valid gender.");
                }
                if (!isValidPastOrTodayDate(form.dob)) {
                    return fail(res, "/patient/patient-register.html", "Please enter a valid date of birth that is not in the future.");
                }
                const phone = extractValidIndianMobile(form.phone);
                if (!phone) {
                    return fail(res, "/patient/patient-register.html", "Please enter a valid 10-digit Indian mobile number after +91.");
                }
                const email = normalizeEmail(form.email);
                if (!isValidEmail(email)) {
                    return fail(res, "/patient/patient-register.html", "Please enter a valid email address.");
                }
                if (form.password.length < 8) return fail(res, "/patient/patient-register.html", "Password must be at least 8 characters.");
                if (form.password !== form["confirm-password"]) return fail(res, "/patient/patient-register.html", "Passwords do not match.");
                if (hasDuplicateMobile(data.patients, phone, false)) {
                    return fail(res, "/patient/patient-register.html", "This mobile number is already registered.");
                }
                if (hasDuplicateEmail(data.patients, email, false)) {
                    return fail(res, "/patient/patient-register.html", "This email address is already registered.");
                }
                const patientId = nextHospitalId("SWG-P-", data.patients.map(function (item) { return item.patientId; }));
                data.patients.push({
                    patientId: patientId, fullName: form.fullname.trim(), dateOfBirth: String(form.dob).trim(), gender: String(form.gender).trim(),
                    phone: phone, email: email, address: form.address.trim(),
                    passwordHash: hashPassword(form.password), createdAt: new Date().toISOString()
                });
                saveData(data);
                return redirect(res, "/patient/patient-login.html?registeredId=" + encodeURIComponent(patientId));
            }
            if (url.pathname === "/api/doctors/register") {
                const keys = ["doctor-name", "department", "qualification", "phone", "email", "password", "confirm-password"];
                if (!required(form, keys)) return fail(res, "/doctor/doctor-register.html", "Please complete all required fields.");
                const department = String(form.department).trim();
                if (activeDepartmentNames(data).indexOf(department) < 0) {
                    return fail(res, "/doctor/doctor-register.html", "Please select an active department.");
                }
                const phone = extractValidIndianMobile(form.phone);
                if (!phone) {
                    return fail(res, "/doctor/doctor-register.html", "Please enter a valid 10-digit Indian mobile number after +91.");
                }
                const email = normalizeEmail(form.email);
                if (!isValidEmail(email)) {
                    return fail(res, "/doctor/doctor-register.html", "Please enter a valid email address.");
                }
                if (form.password.length < 8) return fail(res, "/doctor/doctor-register.html", "Password must be at least 8 characters.");
                if (form.password !== form["confirm-password"]) return fail(res, "/doctor/doctor-register.html", "Passwords do not match.");
                if (hasDuplicateMobile(data.doctors, phone, true)) {
                    return fail(res, "/doctor/doctor-register.html", "This mobile number is already registered.");
                }
                if (hasDuplicateEmail(data.doctors, email, true)) {
                    return fail(res, "/doctor/doctor-register.html", "This email address is already registered.");
                }
                data.doctors.push({
                    applicationId: makeId("DOCREQ"),
                    doctorId: null,
                    fullName: form["doctor-name"].trim(),
                    department: department,
                    qualification: form.qualification.trim(),
                    phone: phone,
                    email: email,
                    passwordHash: hashPassword(form.password),
                    status: "Pending Verification",
                    createdAt: new Date().toISOString()
                });
                saveData(data);
                return redirect(res, "/doctor/doctor-login.html?message=" + encodeURIComponent("Application submitted for hospital verification. Your Doctor ID will be assigned upon approval."));
            }
            if (url.pathname === "/api/patients/login") {
                const rawInput = form.phone != null ? form.phone : (form.mobile != null ? form.mobile : form["patient-id"]);
                const validMobile = extractValidIndianMobile(rawInput);
                const password = form.password || "";
                const user = data.patients.find(function (item) {
                    const phoneMatch = Boolean(validMobile && extractValidIndianMobile(item.phone) === validMobile);
                    const legacyIdMatch = item.patientId && !String(item.patientId).startsWith("SWG-P-") &&
                        item.patientId === String(rawInput || "").trim();
                    return (phoneMatch || legacyIdMatch) && passwordMatches(password, item.passwordHash);
                });
                if (!user) {
                    return fail(res, "/patient/patient-login.html", "Mobile number or password is incorrect.");
                }
                if (!isAccountActive(user)) {
                    return fail(res, "/patient/patient-login.html", "Your account is deactivated. Please contact hospital administration.");
                }
                setSession(req, res, "patient", user.patientId);
                return redirect(res, "/patient/patient-details.html");
            }
            if (url.pathname === "/api/doctors/login") {
                const rawInput = form.phone != null ? form.phone : (form.mobile != null ? form.mobile : form["doctor-id"]);
                const validMobile = extractValidIndianMobile(rawInput);
                const password = form.password || "";
                const doctorMatches = data.doctors.filter(function (item) {
                    const phoneMatch = Boolean(validMobile && extractValidIndianMobile(item.phone) === validMobile);
                    const legacyIdMatch = item.doctorId && !String(item.doctorId).startsWith("SWG-D-") &&
                        item.doctorId === String(rawInput || "").trim();
                    return (phoneMatch || legacyIdMatch) && passwordMatches(password, item.passwordHash);
                });
                const user = doctorMatches.find(function (item) {
                    return isDoctorApproved(item) && isAccountActive(item);
                }) || doctorMatches[0] || null;
                if (!user) {
                    return fail(res, "/doctor/doctor-login.html", "Mobile number or password is incorrect.");
                }
                if (user.status === "Rejected") {
                    return fail(res, "/doctor/doctor-login.html", "Your doctor application was not approved.");
                }
                if (!isDoctorApproved(user)) {
                    return fail(res, "/doctor/doctor-login.html", "Your doctor account is pending hospital verification.");
                }
                if (!isAccountActive(user)) {
                    return fail(res, "/doctor/doctor-login.html", "Your account is deactivated. Please contact hospital administration.");
                }
                setSession(req, res, "doctor", user.doctorId);
                return redirect(res, "/doctor/doctor-dashboard.html");
            }
            if (url.pathname === "/api/receptionists/register") {
                if (!required(form, ["fullname", "phone", "email", "address", "password", "confirm-password"])) {
                    return fail(res, "/receptionist/receptionist-register.html", "Please complete all required fields.");
                }
                const phone = extractValidIndianMobile(form.phone);
                if (!phone) {
                    return fail(res, "/receptionist/receptionist-register.html", "Please enter a valid 10-digit Indian mobile number after +91.");
                }
                const email = normalizeEmail(form.email);
                if (!isValidEmail(email)) {
                    return fail(res, "/receptionist/receptionist-register.html", "Please enter a valid email address.");
                }
                if (form.password.length < 8) {
                    return fail(res, "/receptionist/receptionist-register.html", "Password must be at least 8 characters.");
                }
                if (form.password !== form["confirm-password"]) {
                    return fail(res, "/receptionist/receptionist-register.html", "Passwords do not match.");
                }
                if (hasDuplicateMobile(data.receptionists, phone, true)) {
                    return fail(res, "/receptionist/receptionist-register.html", "This mobile number is already registered.");
                }
                if (hasDuplicateEmail(data.receptionists, email, true)) {
                    return fail(res, "/receptionist/receptionist-register.html", "This email address is already registered.");
                }
                data.receptionists.push({
                    applicationId: makeId("RECREQ"),
                    receptionistId: null,
                    fullName: String(form.fullname).trim(),
                    phone: phone,
                    email: email,
                    address: String(form.address).trim(),
                    passwordHash: hashPassword(form.password),
                    status: "Pending Verification",
                    active: false,
                    createdAt: new Date().toISOString()
                });
                saveData(data);
                return redirect(res, "/receptionist/receptionist-login.html?message=" + encodeURIComponent("Receptionist application submitted for administrator approval. Your Receptionist ID will be assigned once approved."));
            }
            if (url.pathname === "/api/receptionists/login") {
                const rawInput = form.phone != null ? form.phone : (form.mobile != null ? form.mobile : form["receptionist-id"]);
                const validMobile = extractValidIndianMobile(rawInput);
                const password = form.password || "";
                const recMatches = data.receptionists.filter(function (item) {
                    const phoneMatch = Boolean(validMobile && extractValidIndianMobile(item.phone) === validMobile);
                    const legacyIdMatch = Boolean(item.receptionistId) && item.receptionistId === String(rawInput || "").trim() &&
                        !String(item.receptionistId).startsWith("SWG-R-");
                    return (phoneMatch || legacyIdMatch) && passwordMatches(password, item.passwordHash);
                });
                const user = recMatches.find(function (item) {
                    return isReceptionistApproved(item) && isAccountActive(item);
                }) || recMatches[0] || null;
                if (!user) {
                    return fail(res, "/receptionist/receptionist-login.html", "Mobile number or password is incorrect.");
                }
                if (user.status === "Rejected") {
                    return fail(res, "/receptionist/receptionist-login.html", "Your receptionist application was not approved.");
                }
                if (!isReceptionistApproved(user)) {
                    return fail(res, "/receptionist/receptionist-login.html", "Your receptionist application is pending administrator approval.");
                }
                if (!isAccountActive(user)) {
                    return fail(res, "/receptionist/receptionist-login.html", "Your account is deactivated. Please contact hospital administration.");
                }
                setSession(req, res, "receptionist", user.receptionistId);
                return redirect(res, "/receptionist/receptionist-dashboard.html");
            }
            if (url.pathname === "/api/receptionist/doctors/approve") {
                const receptionist = currentUser(req, "receptionist", data);
                if (!receptionist) {
                    return redirect(res, "/receptionist/receptionist-login.html?message=" + encodeURIComponent("Please log in first."));
                }
                const appId = String(form["application-id"] || "").trim();
                const doctor = data.doctors.find(function (item) {
                    return (item.applicationId && item.applicationId === appId) || item.email === appId;
                });
                if (!doctor) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Doctor application not found.");
                }
                if (isDoctorApproved(doctor)) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Doctor account is already approved.");
                }
                doctor.doctorId = nextHospitalId("SWG-D-", data.doctors.map(function (item) { return item.doctorId; }));
                doctor.status = "Approved";
                doctor.approvedAt = new Date().toISOString();
                doctor.approvedBy = receptionist.receptionistId;
                saveData(data);
                return redirect(res, "/receptionist/receptionist-dashboard.html?message=" +
                    encodeURIComponent("Doctor verified and approved. Assigned Doctor ID: " + doctor.doctorId));
            }
            if (url.pathname === "/api/receptionist/accounts/create") {
                const receptionist = currentUser(req, "receptionist", data);
                if (!receptionist) {
                    return redirect(res, "/receptionist/receptionist-login.html?message=" + encodeURIComponent("Please log in first."));
                }
                const role = String(form.role || "").trim();
                if (role !== "receptionist" && role !== "staff") {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Please select receptionist or staff role.");
                }
                if (!required(form, ["fullname", "phone", "password"])) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Please complete all account creation fields.");
                }
                const phone = extractValidIndianMobile(form.phone);
                if (!phone) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Please enter a valid 10-digit Indian mobile number after +91.");
                }
                if (form.password.length < 8) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Password must be at least 8 characters.");
                }
                const allReceptionists = data.receptionists;
                const allStaff = data.staff;
                if (role === "receptionist") {
                    if (allReceptionists.some(function (item) { return extractValidIndianMobile(item.phone) === phone; })) {
                        return fail(res, "/receptionist/receptionist-dashboard.html", "A receptionist with this mobile number already exists.");
                    }
                    const newId = nextHospitalId("SWG-R-", allReceptionists.map(function (item) { return item.receptionistId; }));
                    data.receptionists.push({
                        receptionistId: newId,
                        fullName: form.fullname.trim(),
                        phone: phone,
                        passwordHash: hashPassword(form.password),
                        active: true,
                        createdAt: new Date().toISOString(),
                        createdBy: receptionist.receptionistId
                    });
                    saveData(data);
                    return redirect(res, "/receptionist/receptionist-dashboard.html?message=" +
                        encodeURIComponent("Receptionist account created. Assigned ID: " + newId));
                }
                const department = String(form.department || "").trim();
                if (activeDepartmentNames(data).indexOf(department) < 0) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Please select an active department for staff.");
                }
                if (allStaff.some(function (item) { return extractValidIndianMobile(item.phone) === phone; })) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "A staff member with this mobile number already exists.");
                }
                const newStaffId = nextHospitalId("SWG-S-", allStaff.map(function (item) { return item.staffId; }));
                data.staff.push({
                    staffId: newStaffId,
                    fullName: form.fullname.trim(),
                    department: department,
                    phone: phone,
                    passwordHash: hashPassword(form.password),
                    active: true,
                    createdAt: new Date().toISOString(),
                    createdBy: receptionist.receptionistId
                });
                saveData(data);
                return redirect(res, "/receptionist/receptionist-dashboard.html?message=" +
                    encodeURIComponent("Staff account created. Assigned ID: " + newStaffId));
            }
            if (url.pathname === "/api/receptionist/walkin") {
                const receptionist = currentUser(req, "receptionist", data);
                if (!receptionist) {
                    return redirect(res, "/receptionist/receptionist-login.html?message=" + encodeURIComponent("Please log in first."));
                }
                if (!required(form, ["fullname", "phone", "gender", "address", "department", "date", "time", "reason"])) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Please complete all required walk-in patient and visit fields.");
                }
                if (["Male", "Female", "Other"].indexOf(String(form.gender).trim()) < 0) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Please select a valid gender.");
                }
                const phone = extractValidIndianMobile(form.phone);
                if (!phone) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Please enter a valid 10-digit Indian mobile number after +91.");
                }
                const email = normalizeEmail(form.email);
                if (email && !isValidEmail(email)) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Please enter a valid email address or leave email blank.");
                }
                const dobRaw = String(form.dob || "").trim();
                const ageRaw = String(form.age || "").trim();
                if (!dobRaw && !ageRaw) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Please provide either Date of Birth or Age for the walk-in patient.");
                }
                if (dobRaw && !isValidPastOrTodayDate(dobRaw)) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Date of birth must be a valid date not in the future.");
                }
                if (ageRaw && (!/^\d{1,3}$/.test(ageRaw) || Number(ageRaw) > 120)) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Please enter a valid age between 0 and 120.");
                }
                const department = String(form.department).trim();
                if (activeDepartmentNames(data).indexOf(department) < 0) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Please select an active department.");
                }
                const visitDate = String(form.date).trim();
                if (!isValidFutureOrTodayDate(visitDate)) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Visit date must be today or a future date.");
                }

                const requestedPatientId = String(form["existing-patient-id"] || form.patientId || "").trim();
                let patient = requestedPatientId
                    ? (data.patients || []).find(function (p) { return p.patientId === requestedPatientId; }) || null
                    : null;
                if (requestedPatientId && !patient) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Linked patient record was not found.");
                }
                if (!patient) {
                    const phonePatient = (data.patients || []).find(function (p) { return extractValidIndianMobile(p.phone) === phone; }) || null;
                    const emailPatient = email
                        ? (data.patients || []).find(function (p) { return normalizeEmail(p.email) === email; }) || null
                        : null;
                    if (phonePatient && emailPatient && phonePatient.patientId !== emailPatient.patientId) {
                        return fail(res, "/receptionist/receptionist-dashboard.html", "Mobile number and email belong to two different existing patients. Search and select the exact patient first.");
                    }
                    patient = phonePatient || emailPatient;
                }

                let createdNewPatient = false;
                if (!patient) {
                    const newPatientId = nextHospitalId("SWG-P-", (data.patients || []).map(function (p) { return p.patientId; }));
                    patient = {
                        patientId: newPatientId,
                        fullName: String(form.fullname).trim(),
                        dateOfBirth: dobRaw,
                        age: ageRaw || (dobRaw ? ageFrom(dobRaw) : ""),
                        gender: String(form.gender).trim(),
                        phone: phone,
                        email: email,
                        address: String(form.address).trim(),
                        walkInRegistered: true,
                        registeredBy: receptionist.receptionistId,
                        passwordHash: null,
                        active: true,
                        createdAt: new Date().toISOString()
                    };
                    data.patients.push(patient);
                    createdNewPatient = true;
                }

                const nowIso = new Date().toISOString();
                const visit = {
                    visitId: makeId("VST"),
                    appointmentId: makeId("APT"),
                    visitType: "Walk-in",
                    patientId: patient.patientId,
                    patientName: patient.fullName,
                    doctorId: null,
                    doctorName: null,
                    departmentId: departmentIdForName(data, department),
                    department: department,
                    date: visitDate,
                    time: String(form.time).trim(),
                    reason: String(form.reason).trim(),
                    fee: "500",
                    status: "Registered at Reception",
                    registeredBy: receptionist.receptionistId,
                    statusHistory: [{
                        previousStatus: null,
                        newStatus: "Registered at Reception",
                        changedAt: nowIso,
                        role: "receptionist",
                        accountId: receptionist.receptionistId
                    }],
                    createdAt: nowIso
                };
                data.appointments.push(visit);
                saveData(data);
                const msg = (createdNewPatient ? "Walk-in patient registered (" + patient.patientId + ")" : "Walk-in visit linked to existing patient (" + patient.patientId + ")") +
                    ". Visit ID: " + visit.visitId + " / Appointment ID: " + visit.appointmentId;
                return redirect(res, "/receptionist/receptionist-dashboard.html?queue=walkin&message=" + encodeURIComponent(msg) + "#queue-section");
            }
            if (url.pathname === "/api/receptionist/visits/forward") {
                const receptionist = currentUser(req, "receptionist", data);
                if (!receptionist) {
                    return redirect(res, "/receptionist/receptionist-login.html?message=" + encodeURIComponent("Please log in first."));
                }
                const appointmentId = String(form["appointment-id"] || form.appointmentId || "").trim();
                const visit = (data.appointments || []).find(function (item) { return item.appointmentId === appointmentId; });
                if (!visit) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Visit record not found.");
                }
                const st = effectiveVisitStatus(visit);
                if (st === "Cancelled" || st === "Completed") {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Cancelled or completed visits cannot be forwarded.");
                }
                if (st !== "Pending Reception" && st !== "Registered at Reception") {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Only unforwarded reception visits can be forwarded to staff.");
                }
                visit.visitId = visit.visitId || visit.appointmentId;
                visit.visitType = effectiveVisitType(visit);
                visit.forwardedBy = receptionist.receptionistId;
                visit.forwardedAt = new Date().toISOString();
                recordStatusChange(visit, "Forwarded to Staff", "receptionist", receptionist.receptionistId);
                saveData(data);
                return redirect(res, "/receptionist/receptionist-dashboard.html?message=" + encodeURIComponent("Visit " + visit.appointmentId + " forwarded to staff queue."));
            }
            if (url.pathname === "/api/receptionist/visits/update") {
                const receptionist = currentUser(req, "receptionist", data);
                if (!receptionist) {
                    return redirect(res, "/receptionist/receptionist-login.html?message=" + encodeURIComponent("Please log in first."));
                }
                const appointmentId = String(form["appointment-id"] || "").trim();
                const visit = (data.appointments || []).find(function (item) { return item.appointmentId === appointmentId; });
                if (!visit) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Visit record not found.");
                }
                const st = effectiveVisitStatus(visit);
                if (st === "Completed" || st === "Cancelled" || visit.doctorId) {
                    return fail(res, "/receptionist/receptionist-assign.html?appointmentId=" + encodeURIComponent(appointmentId), "Visits already assigned, completed, or cancelled cannot be modified.");
                }
                if (!required(form, ["department", "date", "time", "reason"])) {
                    return redirect(res, "/receptionist/receptionist-assign.html?appointmentId=" + encodeURIComponent(appointmentId) + "&message=" + encodeURIComponent("All visit update fields are required."));
                }
                const department = String(form.department).trim();
                if (activeDepartmentNames(data).indexOf(department) < 0) {
                    return redirect(res, "/receptionist/receptionist-assign.html?appointmentId=" + encodeURIComponent(appointmentId) + "&message=" + encodeURIComponent("Please select an active department."));
                }
                const date = String(form.date).trim();
                if (!isValidFutureOrTodayDate(date)) {
                    return redirect(res, "/receptionist/receptionist-assign.html?appointmentId=" + encodeURIComponent(appointmentId) + "&message=" + encodeURIComponent("Visit date must be today or in the future."));
                }
                visit.department = department;
                visit.departmentId = departmentIdForName(data, department);
                visit.date = date;
                visit.time = String(form.time).trim();
                visit.reason = String(form.reason).trim();
                visit.updatedBy = receptionist.receptionistId;
                visit.updatedAt = new Date().toISOString();
                saveData(data);
                return redirect(res, "/receptionist/receptionist-assign.html?appointmentId=" + encodeURIComponent(appointmentId) + "&message=" + encodeURIComponent("Visit details updated."));
            }
            if (url.pathname === "/api/receptionist/visits/cancel") {
                const receptionist = currentUser(req, "receptionist", data);
                if (!receptionist) {
                    return redirect(res, "/receptionist/receptionist-login.html?message=" + encodeURIComponent("Please log in first."));
                }
                const appointmentId = String(form["appointment-id"] || "").trim();
                const visit = (data.appointments || []).find(function (item) { return item.appointmentId === appointmentId; });
                if (!visit) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Visit record not found.");
                }
                const st = effectiveVisitStatus(visit);
                if (st === "Completed" || st === "Cancelled") {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "This visit is already " + st.toLowerCase() + ".");
                }
                recordStatusChange(visit, "Cancelled", "receptionist", receptionist.receptionistId);
                saveData(data);
                return redirect(res, "/receptionist/receptionist-dashboard.html?message=" + encodeURIComponent("Visit " + visit.appointmentId + " cancelled."));
            }
            if (url.pathname === "/api/receptionist/assign") {
                const receptionist = currentUser(req, "receptionist", data);
                if (!receptionist) {
                    return redirect(res, "/receptionist/receptionist-login.html?message=" + encodeURIComponent("Please log in first."));
                }
                return fail(res, "/receptionist/receptionist-dashboard.html", "Doctor assignment is performed by Hospital Staff after forwarding.");
            }
            if (url.pathname === "/api/receptionist/bills") {
                const receptionist = currentUser(req, "receptionist", data);
                if (!receptionist) {
                    return redirect(res, "/receptionist/receptionist-login.html?message=" + encodeURIComponent("Please log in first."));
                }
                if (!required(form, ["appointment-id", "description", "amount"])) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Appointment ID, description, and amount are required.");
                }
                const appointmentId = String(form["appointment-id"]).trim();
                const appointment = data.appointments.find(function (item) {
                    return item.appointmentId === appointmentId;
                });
                if (!appointment) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Appointment not found.");
                }
                if (appointment.status === "Cancelled") {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Cannot generate a bill for a cancelled appointment.");
                }
                if (data.payments.some(function (entry) { return entry.appointmentId === appointment.appointmentId && entry.status !== "Cancelled"; })) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "A consultation bill already exists for this appointment.");
                }
                const parsedAmount = parsePositiveAmount(form.amount);
                if (parsedAmount === null) {
                    return redirect(res, "/receptionist/receptionist-billing.html?appointmentId=" +
                        encodeURIComponent(appointment.appointmentId) + "&message=" + encodeURIComponent("Please enter a valid positive bill amount."));
                }
                const patient = data.patients.find(function (item) { return item.patientId === appointment.patientId; });
                const normalizedAmount = Number.isInteger(parsedAmount) ? String(parsedAmount) : parsedAmount.toFixed(2);
                const bill = {
                    billId: makeId("BILL"),
                    paymentId: null,
                    appointmentId: appointment.appointmentId,
                    patientId: appointment.patientId,
                    patientName: patient ? patient.fullName : appointment.patientName,
                    description: String(form.description).trim(),
                    amount: normalizedAmount,
                    billDate: todayLocalIso(),
                    paymentMethod: null,
                    paymentDate: null,
                    status: "Pending",
                    createdAt: new Date().toISOString()
                };
                data.payments.push(bill);
                saveData(data);
                return redirect(res, "/receptionist/receptionist-billing.html?billId=" +
                    encodeURIComponent(bill.billId) + "&message=" + encodeURIComponent("Consultation bill generated."));
            }
            if (url.pathname === "/api/receptionist/payments") {
                const receptionist = currentUser(req, "receptionist", data);
                if (!receptionist) {
                    return redirect(res, "/receptionist/receptionist-login.html?message=" + encodeURIComponent("Please log in first."));
                }
                if (!required(form, ["bill-id", "payment-method", "amount"])) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Bill ID, payment method, and amount are required.");
                }
                const billId = String(form["bill-id"]).trim();
                const bill = data.payments.find(function (entry) { return entry.billId === billId; });
                if (!bill) {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Bill not found.");
                }
                if (bill.status === "Paid" || bill.paymentId) {
                    return redirect(res, "/receptionist/receptionist-billing.html?billId=" +
                        encodeURIComponent(bill.billId) + "&message=" + encodeURIComponent("This bill has already been paid."));
                }
                if (bill.status !== "Pending") {
                    return fail(res, "/receptionist/receptionist-dashboard.html", "Only pending bills can be paid.");
                }
                const paymentMethod = String(form["payment-method"]).trim();
                if (paymentMethods.indexOf(paymentMethod) < 0) {
                    return redirect(res, "/receptionist/receptionist-billing.html?billId=" +
                        encodeURIComponent(bill.billId) + "&message=" + encodeURIComponent("Please select Cash, UPI, or Card."));
                }
                const parsedAmount = parsePositiveAmount(form.amount);
                if (parsedAmount === null || Math.abs(parsedAmount - Number(bill.amount)) > 0.001) {
                    return redirect(res, "/receptionist/receptionist-billing.html?billId=" +
                        encodeURIComponent(bill.billId) + "&message=" + encodeURIComponent("Payment amount must match the billed amount."));
                }
                bill.paymentId = makeId("PAY");
                bill.paymentMethod = paymentMethod;
                bill.paymentDate = todayLocalIso();
                bill.status = "Paid";
                bill.paidAt = new Date().toISOString();
                saveData(data);
                return redirect(res, "/receptionist/receptionist-dashboard.html?message=" + encodeURIComponent("Payment recorded and receipt generated."));
            }
            if (url.pathname === "/api/appointments") {
                const patient = currentUser(req, "patient", data);
                if (!patient) return redirect(res, "/patient/patient-login.html?message=" + encodeURIComponent("Please log in before booking."));
                const requestedPatientId = String(form.patientId || form["patient-id"] || "").trim();
                if (requestedPatientId && requestedPatientId !== patient.patientId) {
                    return fail(res, "/patient/appointment.html", "You cannot submit an appointment request for another patient.");
                }
                if (!required(form, ["department", "date", "time", "reason"])) {
                    return fail(res, "/patient/appointment.html", "Please complete all appointment fields.");
                }
                const department = String(form.department).trim();
                if (activeDepartmentNames(data).indexOf(department) < 0) {
                    return fail(res, "/patient/appointment.html", "Please select an active department.");
                }
                const date = String(form.date).trim();
                const dateParts = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split("-").map(Number) : [];
                const parsedDate = dateParts.length === 3 ? new Date(date + "T00:00:00") : null;
                if (!parsedDate || Number.isNaN(parsedDate.getTime()) ||
                    parsedDate.getFullYear() !== dateParts[0] ||
                    parsedDate.getMonth() + 1 !== dateParts[1] ||
                    parsedDate.getDate() !== dateParts[2]) {
                    return fail(res, "/patient/appointment.html", "Please choose a valid appointment date.");
                }
                const now = new Date(), today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
                if (date < today) return fail(res, "/patient/appointment.html", "Choose today or a future date.");
                const nowIso = new Date().toISOString();
                const appointment = {
                    visitId: makeId("VST"),
                    appointmentId: makeId("APT"),
                    visitType: "Online",
                    patientId: patient.patientId,
                    patientName: patient.fullName,
                    doctorId: null,
                    doctorName: null,
                    departmentId: departmentIdForName(data, department),
                    department: department,
                    date: date,
                    time: String(form.time).trim(),
                    reason: String(form.reason).trim(),
                    fee: "500",
                    status: "Pending Reception",
                    statusHistory: [{
                        previousStatus: null,
                        newStatus: "Pending Reception",
                        changedAt: nowIso,
                        role: "patient",
                        accountId: patient.patientId
                    }],
                    createdAt: nowIso
                };
                data.appointments.push(appointment);
                saveData(data);
                return redirect(res, "/patient/appointment-confirmation.html?appointmentId=" + encodeURIComponent(appointment.appointmentId));
            }
            if (url.pathname === "/api/appointments/complete") {
                const doctor = currentUser(req, "doctor", data);
                if (!doctor) {
                    return redirect(res, "/doctor/doctor-login.html?message=" + encodeURIComponent("Please log in first."));
                }
                const appointmentId = String(form["appointment-id"] || form.appointmentId || "").trim();
                if (!appointmentId) {
                    return fail(res, "/doctor/doctor-dashboard.html", "Appointment ID is required.");
                }
                const appointment = data.appointments.find(function (item) {
                    return item.appointmentId === appointmentId;
                });
                if (!appointment) {
                    return fail(res, "/doctor/doctor-dashboard.html", "Appointment not found.");
                }
                const currentStatus = effectiveVisitStatus(appointment);
                if (!appointment.doctorId || currentStatus === "Pending Reception" || currentStatus === "Registered at Reception" ||
                    currentStatus === "Forwarded to Staff" || currentStatus === "Processing" || currentStatus === "Processed") {
                    return fail(res, "/doctor/doctor-dashboard.html", "Unassigned appointments cannot be completed.");
                }
                if (!doctorOwnsAppointment(appointment, doctor)) {
                    return fail(res, "/doctor/doctor-dashboard.html", "You can only update appointments assigned to you.");
                }
                if (currentStatus === "Cancelled") {
                    return fail(res, "/doctor/doctor-dashboard.html", "Cancelled appointments cannot be completed.");
                }
                if (currentStatus === "Completed") {
                    return fail(res, "/doctor/doctor-dashboard.html", "This appointment is already completed.");
                }
                recordStatusChange(appointment, "Completed", "doctor", doctor.doctorId);
                appointment.completedAt = appointment.updatedAt;
                saveData(data);
                return redirect(res, "/doctor/doctor-dashboard.html?message=" + encodeURIComponent("Appointment marked as Completed."));
            }
            if (url.pathname === "/api/prescriptions") {
                const doctor = currentUser(req, "doctor", data);
                if (!doctor) return redirect(res, "/doctor/doctor-login.html?message=" + encodeURIComponent("Please log in first."));
                if (!required(form, ["appointment-id", "diagnosis", "medicines"])) {
                    return fail(res, "/doctor/doctor-patient-view.html?appointmentId=" + encodeURIComponent(form["appointment-id"] || ""), "Please enter diagnosis and medicines.");
                }
                const appointment = data.appointments.find(function (item) {
                    return item.appointmentId === form["appointment-id"] && doctorOwnsAppointment(item, doctor);
                });
                if (!appointment) return redirect(res, "/doctor/doctor-dashboard.html");
                data.prescriptions.push({
                    prescriptionId: makeId("RX"), appointmentId: appointment.appointmentId,
                    patientId: appointment.patientId, doctorId: doctor.doctorId,
                    diagnosis: form.diagnosis.trim(), medicines: form.medicines.trim(),
                    createdAt: new Date().toISOString()
                });
                saveData(data);
                return redirect(res, "/doctor/doctor-dashboard.html?message=" + encodeURIComponent("Prescription saved."));
            }
            if (url.pathname === "/api/staff/register") {
                if (!required(form, ["fullname", "department", "designation", "phone", "email", "password", "confirm-password"])) {
                    return fail(res, "/staff/staff-register.html", "Please complete all required fields.");
                }
                const department = String(form.department).trim();
                if (activeDepartmentNames(data).indexOf(department) < 0) {
                    return fail(res, "/staff/staff-register.html", "Please select an active department.");
                }
                const phone = extractValidIndianMobile(form.phone);
                if (!phone) {
                    return fail(res, "/staff/staff-register.html", "Please enter a valid 10-digit Indian mobile number after +91.");
                }
                const email = normalizeEmail(form.email);
                if (!isValidEmail(email)) {
                    return fail(res, "/staff/staff-register.html", "Please enter a valid email address.");
                }
                if (form.password.length < 8) {
                    return fail(res, "/staff/staff-register.html", "Password must be at least 8 characters.");
                }
                if (form.password !== form["confirm-password"]) {
                    return fail(res, "/staff/staff-register.html", "Passwords do not match.");
                }
                if (hasDuplicateMobile(data.staff, phone, true)) {
                    return fail(res, "/staff/staff-register.html", "This mobile number is already registered.");
                }
                if (hasDuplicateEmail(data.staff, email, true)) {
                    return fail(res, "/staff/staff-register.html", "This email address is already registered.");
                }
                data.staff.push({
                    applicationId: makeId("STFREQ"),
                    staffId: null,
                    fullName: String(form.fullname).trim(),
                    department: department,
                    designation: String(form.designation).trim(),
                    phone: phone,
                    email: email,
                    passwordHash: hashPassword(form.password),
                    status: "Pending Verification",
                    active: false,
                    createdAt: new Date().toISOString()
                });
                saveData(data);
                return redirect(res, "/staff/staff-login.html?message=" + encodeURIComponent("Staff application submitted for administrator approval. Your Staff ID will be assigned once approved."));
            }
            if (url.pathname === "/api/staff/login") {
                const rawInput = form.phone != null ? form.phone : (form.mobile != null ? form.mobile : form["staff-id"]);
                const validMobile = extractValidIndianMobile(rawInput);
                const password = form.password || "";
                const staffMatches = data.staff.filter(function (item) {
                    const phoneMatch = Boolean(validMobile && extractValidIndianMobile(item.phone) === validMobile);
                    const legacyIdMatch = Boolean(item.staffId) && item.staffId === String(rawInput || "").trim() &&
                        !String(item.staffId).startsWith("SWG-S-");
                    return (phoneMatch || legacyIdMatch) && passwordMatches(password, item.passwordHash);
                });
                const user = staffMatches.find(function (item) {
                    return isStaffApproved(item) && isAccountActive(item);
                }) || staffMatches[0] || null;
                if (!user) {
                    return fail(res, "/staff/staff-login.html", "Mobile number or password is incorrect.");
                }
                if (user.status === "Rejected") {
                    return fail(res, "/staff/staff-login.html", "Your staff application was not approved.");
                }
                if (!isStaffApproved(user)) {
                    return fail(res, "/staff/staff-login.html", "Your staff application is pending administrator approval.");
                }
                if (!isAccountActive(user)) {
                    return fail(res, "/staff/staff-login.html", "Your account is deactivated. Please contact hospital administration.");
                }
                setSession(req, res, "staff", user.staffId);
                return redirect(res, "/staff/staff-dashboard.html");
            }
            if (url.pathname === "/api/staff/visits/status") {
                const staff = currentUser(req, "staff", data);
                if (!staff) {
                    return redirect(res, "/staff/staff-login.html?message=" + encodeURIComponent("Please log in first."));
                }
                if (!required(form, ["appointment-id", "next-status"])) {
                    return fail(res, "/staff/staff-dashboard.html", "Visit ID and next status are required.");
                }
                const appointmentId = String(form["appointment-id"]).trim();
                const nextStatus = String(form["next-status"]).trim();
                const visit = (data.appointments || []).find(function (item) { return item.appointmentId === appointmentId; });
                if (!visit) {
                    return fail(res, "/staff/staff-dashboard.html", "Visit record not found.");
                }
                const currentSt = effectiveVisitStatus(visit);
                if (currentSt === "Cancelled" || currentSt === "Completed" || visit.doctorId) {
                    return fail(res, "/staff/staff-visit-view.html?appointmentId=" + encodeURIComponent(appointmentId), "This visit cannot change processing status.");
                }
                const allowedNext = {
                    "Forwarded to Staff": "Processing",
                    "Processing": "Processed"
                };
                if (allowedNext[currentSt] !== nextStatus) {
                    return fail(res, "/staff/staff-visit-view.html?appointmentId=" + encodeURIComponent(appointmentId), "Invalid processing status transition.");
                }
                if (nextStatus === "Processing") {
                    visit.processedBy = staff.staffId;
                    visit.processingStartedAt = new Date().toISOString();
                } else if (nextStatus === "Processed") {
                    visit.processedBy = staff.staffId;
                    visit.processedAt = new Date().toISOString();
                }
                recordStatusChange(visit, nextStatus, "staff", staff.staffId);
                saveData(data);
                return redirect(res, "/staff/staff-visit-view.html?appointmentId=" + encodeURIComponent(appointmentId) + "&message=" + encodeURIComponent("Visit marked as " + nextStatus + "."));
            }
            if (url.pathname === "/api/staff/visits/assign") {
                const staff = currentUser(req, "staff", data);
                if (!staff) {
                    return redirect(res, "/staff/staff-login.html?message=" + encodeURIComponent("Please log in first."));
                }
                if (!required(form, ["appointment-id", "doctor-id"])) {
                    return fail(res, "/staff/staff-dashboard.html", "Visit ID and doctor selection are required.");
                }
                const appointmentId = String(form["appointment-id"]).trim();
                const visit = (data.appointments || []).find(function (item) { return item.appointmentId === appointmentId; });
                if (!visit) {
                    return fail(res, "/staff/staff-dashboard.html", "Visit record not found.");
                }
                const currentSt = effectiveVisitStatus(visit);
                if (currentSt === "Cancelled" || visit.doctorId) {
                    return fail(res, "/staff/staff-visit-view.html?appointmentId=" + encodeURIComponent(appointmentId), "This visit has already been assigned or cancelled.");
                }
                if (currentSt !== "Processed") {
                    return fail(res, "/staff/staff-visit-view.html?appointmentId=" + encodeURIComponent(appointmentId), "Visit must be marked Processed before assigning a doctor.");
                }
                const doctor = (data.doctors || []).find(function (item) {
                    return item.doctorId === String(form["doctor-id"]).trim();
                });
                if (!doctor || !isDoctorApproved(doctor) || !isAccountActive(doctor)) {
                    return fail(res, "/staff/staff-visit-view.html?appointmentId=" + encodeURIComponent(appointmentId), "Selected doctor must be approved and active.");
                }
                if (doctor.department !== visit.department) {
                    return fail(res, "/staff/staff-visit-view.html?appointmentId=" + encodeURIComponent(appointmentId), "Selected doctor does not belong to the requested department.");
                }
                if (!isDoctorAvailable(data, doctor.doctorId, visit.date, visit.time, visit.appointmentId)) {
                    return fail(res, "/staff/staff-visit-view.html?appointmentId=" + encodeURIComponent(appointmentId), "Selected doctor is already booked at this date and time.");
                }
                visit.doctorId = doctor.doctorId;
                visit.doctorName = doctor.fullName;
                visit.assignedByStaffId = staff.staffId;
                visit.assignedAt = new Date().toISOString();
                recordStatusChange(visit, "Doctor Assigned", "staff", staff.staffId);
                recordStatusChange(visit, "Confirmed", "staff", staff.staffId);
                saveData(data);
                return redirect(res, "/staff/staff-dashboard.html?message=" + encodeURIComponent("Doctor " + doctor.fullName + " assigned and visit confirmed."));
            }
            if (url.pathname === "/api/staff/duties/status") {
                const staff = currentUser(req, "staff", data);
                if (!staff) {
                    return redirect(res, "/staff/staff-login.html?message=" + encodeURIComponent("Please log in first."));
                }
                if (!required(form, ["duty-id", "status"])) {
                    return fail(res, "/staff/staff-dashboard.html", "Duty ID and status are required.");
                }
                const dutyId = String(form["duty-id"]).trim();
                const nextStatus = String(form.status).trim();
                const duty = data.staffDuties.find(function (item) { return item.dutyId === dutyId; });
                if (!duty) {
                    return fail(res, "/staff/staff-dashboard.html", "Duty record not found.");
                }
                if (duty.staffId !== staff.staffId) {
                    return fail(res, "/staff/staff-dashboard.html", "You can only update your own duty status.");
                }
                const validNext = allowedDutyTransitions[duty.status || "Scheduled"] || [];
                if (validNext.indexOf(nextStatus) < 0) {
                    return fail(res, "/staff/staff-dashboard.html", "Invalid duty status transition.");
                }
                duty.status = nextStatus;
                duty.updatedAt = new Date().toISOString();
                saveData(data);
                return redirect(res, "/staff/staff-dashboard.html?message=" + encodeURIComponent("Duty status updated to " + nextStatus + "."));
            }
            if (url.pathname === "/api/admin/login") {
                const rawInput = form.phone != null ? form.phone : (form.mobile != null ? form.mobile : form["admin-id"]);
                const validMobile = extractValidIndianMobile(rawInput);
                const password = form.password || "";
                const user = data.admins.find(function (item) {
                    const phoneMatch = Boolean(validMobile && extractValidIndianMobile(item.phone) === validMobile);
                    const idMatch = item.adminId === String(rawInput || "").trim();
                    return (phoneMatch || idMatch) && passwordMatches(password, item.passwordHash);
                });
                if (!user) {
                    return fail(res, "/admin/admin-login.html", "Mobile number, Admin ID, or password is incorrect.");
                }
                if (!isAccountActive(user)) {
                    return fail(res, "/admin/admin-login.html", "This administrator account is deactivated.");
                }
                setSession(req, res, "admin", user.adminId);
                return redirect(res, "/admin/admin-dashboard.html");
            }
            if (url.pathname === "/api/admin/register") {
                res.writeHead(404);
                return res.end("Public administrator registration is disabled.");
            }
            if (url.pathname.indexOf("/api/admin/") === 0) {
                const admin = currentUser(req, "admin", data);
                if (!admin) {
                    if (url.pathname.indexOf("/api/admin/patients") === 0) {
                        return sendJson(res, 401, { error: "Administrator authentication required." });
                    }
                    return redirect(res, "/admin/admin-login.html?message=" + encodeURIComponent("Please log in as administrator first."));
                }
                if (url.pathname === "/api/admin/doctors/approve") {
                    const appId = String(form["application-id"] || "").trim();
                    const doctor = data.doctors.find(function (item) {
                        return (item.applicationId && item.applicationId === appId) || item.email === appId;
                    });
                    if (!doctor) return fail(res, "/admin/admin-dashboard.html", "Doctor application not found.");
                    if (isDoctorApproved(doctor)) return fail(res, "/admin/admin-dashboard.html", "Doctor account is already approved.");
                    doctor.doctorId = nextHospitalId("SWG-D-", data.doctors.map(function (item) { return item.doctorId; }));
                    doctor.status = "Approved";
                    doctor.active = true;
                    doctor.approvedAt = new Date().toISOString();
                    doctor.approvedBy = admin.adminId;
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Doctor approved. Assigned Doctor ID: " + doctor.doctorId));
                }
                if (url.pathname === "/api/admin/doctors/reject") {
                    const appId = String(form["application-id"] || "").trim();
                    const doctor = data.doctors.find(function (item) {
                        return (item.applicationId && item.applicationId === appId) || item.email === appId;
                    });
                    if (!doctor) return fail(res, "/admin/admin-dashboard.html", "Doctor application not found.");
                    if (doctor.doctorId) return fail(res, "/admin/admin-dashboard.html", "Cannot reject an already approved doctor.");
                    doctor.status = "Rejected";
                    doctor.active = false;
                    doctor.rejectedAt = new Date().toISOString();
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Doctor application rejected."));
                }
                if (url.pathname === "/api/admin/doctors/status") {
                    const docId = String(form["doctor-id"] || "").trim();
                    const doctor = data.doctors.find(function (item) { return item.doctorId === docId; });
                    if (!doctor || !isDoctorApproved(doctor)) return fail(res, "/admin/admin-dashboard.html", "Approved doctor not found.");
                    const nextActive = String(form.active) === "true";
                    doctor.active = nextActive;
                    if (!nextActive) clearRoleSessions("doctor", doctor.doctorId);
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Doctor account " + (nextActive ? "activated." : "deactivated.")));
                }
                if (url.pathname === "/api/admin/doctors/edit") {
                    const docId = String(form["doctor-id"] || "").trim();
                    const doctor = data.doctors.find(function (item) { return item.doctorId === docId; });
                    if (!doctor) return fail(res, "/admin/admin-dashboard.html", "Doctor not found.");
                    if (!required(form, ["fullname", "department", "qualification", "phone", "email"])) {
                        return redirect(res, "/admin/admin-edit.html?type=doctor&id=" + encodeURIComponent(docId) + "&message=" + encodeURIComponent("Please complete all doctor fields."));
                    }
                    const department = String(form.department).trim();
                    const validDepts = activeDepartmentNames(data);
                    if (validDepts.indexOf(department) < 0 && doctor.department !== department) {
                        return redirect(res, "/admin/admin-edit.html?type=doctor&id=" + encodeURIComponent(docId) + "&message=" + encodeURIComponent("Please select an active department."));
                    }
                    const phone = extractValidIndianMobile(form.phone);
                    if (!phone) {
                        return redirect(res, "/admin/admin-edit.html?type=doctor&id=" + encodeURIComponent(docId) + "&message=" + encodeURIComponent("Enter a valid 10-digit Indian mobile number."));
                    }
                    const email = String(form.email).trim().toLowerCase();
                    if (!isValidEmail(email)) {
                        return redirect(res, "/admin/admin-edit.html?type=doctor&id=" + encodeURIComponent(docId) + "&message=" + encodeURIComponent("Enter a valid email address."));
                    }
                    if (data.doctors.some(function (item) {
                        return item.doctorId !== docId && (extractValidIndianMobile(item.phone) === phone || String(item.email || "").toLowerCase() === email);
                    })) {
                        return redirect(res, "/admin/admin-edit.html?type=doctor&id=" + encodeURIComponent(docId) + "&message=" + encodeURIComponent("Mobile or email is already used by another doctor."));
                    }
                    doctor.fullName = String(form.fullname).trim();
                    doctor.department = department;
                    doctor.qualification = String(form.qualification).trim();
                    doctor.phone = phone;
                    doctor.email = email;
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Doctor details updated."));
                }
                if (url.pathname === "/api/admin/receptionists/approve") {
                    const appId = String(form["application-id"] || "").trim();
                    const rec = data.receptionists.find(function (item) {
                        return (item.applicationId && item.applicationId === appId) ||
                            (item.email && item.email === appId) ||
                            (item.phone && item.phone === appId);
                    });
                    if (!rec) return fail(res, "/admin/admin-dashboard.html", "Receptionist application not found.");
                    if (isReceptionistApproved(rec)) return fail(res, "/admin/admin-dashboard.html", "Receptionist account is already approved.");
                    if (rec.status === "Rejected") return fail(res, "/admin/admin-dashboard.html", "Rejected receptionist application cannot be approved.");
                    rec.receptionistId = nextHospitalId("SWG-R-", data.receptionists.map(function (item) { return item.receptionistId; }));
                    rec.status = "Approved";
                    rec.active = true;
                    rec.approvedAt = new Date().toISOString();
                    rec.approvedBy = admin.adminId;
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Receptionist approved. Assigned ID: " + rec.receptionistId));
                }
                if (url.pathname === "/api/admin/receptionists/reject") {
                    const appId = String(form["application-id"] || "").trim();
                    const rec = data.receptionists.find(function (item) {
                        return (item.applicationId && item.applicationId === appId) ||
                            (item.email && item.email === appId) ||
                            (item.phone && item.phone === appId);
                    });
                    if (!rec) return fail(res, "/admin/admin-dashboard.html", "Receptionist application not found.");
                    if (rec.receptionistId) return fail(res, "/admin/admin-dashboard.html", "Cannot reject an already approved receptionist account.");
                    rec.status = "Rejected";
                    rec.active = false;
                    rec.rejectedAt = new Date().toISOString();
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Receptionist application rejected."));
                }
                if (url.pathname === "/api/admin/receptionists/create") {
                    if (!required(form, ["fullname", "phone", "password"])) {
                        return fail(res, "/admin/admin-dashboard.html", "Please complete all receptionist fields.");
                    }
                    const phone = extractValidIndianMobile(form.phone);
                    if (!phone) return fail(res, "/admin/admin-dashboard.html", "Enter a valid 10-digit Indian mobile number.");
                    if (form.password.length < 8) return fail(res, "/admin/admin-dashboard.html", "Password must be at least 8 characters.");
                    if (data.receptionists.some(function (item) { return extractValidIndianMobile(item.phone) === phone; })) {
                        return fail(res, "/admin/admin-dashboard.html", "A receptionist with this mobile number already exists.");
                    }
                    const newId = nextHospitalId("SWG-R-", data.receptionists.map(function (item) { return item.receptionistId; }));
                    data.receptionists.push({
                        receptionistId: newId,
                        fullName: String(form.fullname).trim(),
                        phone: phone,
                        passwordHash: hashPassword(form.password),
                        active: true,
                        createdAt: new Date().toISOString(),
                        createdBy: admin.adminId
                    });
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Receptionist created. Assigned ID: " + newId));
                }
                if (url.pathname === "/api/admin/receptionists/edit") {
                    const recId = String(form["receptionist-id"] || "").trim();
                    const rec = data.receptionists.find(function (item) { return item.receptionistId === recId; });
                    if (!rec || !isReceptionistApproved(rec)) return fail(res, "/admin/admin-dashboard.html", "Approved receptionist not found.");
                    if (!required(form, ["fullname", "phone"])) {
                        return redirect(res, "/admin/admin-edit.html?type=receptionist&id=" + encodeURIComponent(recId) + "&message=" + encodeURIComponent("Name and mobile number are required."));
                    }
                    const phone = extractValidIndianMobile(form.phone);
                    if (!phone) {
                        return redirect(res, "/admin/admin-edit.html?type=receptionist&id=" + encodeURIComponent(recId) + "&message=" + encodeURIComponent("Enter a valid 10-digit Indian mobile number."));
                    }
                    const email = normalizeEmail(form.email);
                    if (email && !isValidEmail(email)) {
                        return redirect(res, "/admin/admin-edit.html?type=receptionist&id=" + encodeURIComponent(recId) + "&message=" + encodeURIComponent("Enter a valid email address."));
                    }
                    if (data.receptionists.some(function (item) { return item.receptionistId !== recId && item.status !== "Rejected" && extractValidIndianMobile(item.phone) === phone; })) {
                        return redirect(res, "/admin/admin-edit.html?type=receptionist&id=" + encodeURIComponent(recId) + "&message=" + encodeURIComponent("Mobile number already used by another receptionist."));
                    }
                    if (email && data.receptionists.some(function (item) { return item.receptionistId !== recId && item.status !== "Rejected" && normalizeEmail(item.email) === email; })) {
                        return redirect(res, "/admin/admin-edit.html?type=receptionist&id=" + encodeURIComponent(recId) + "&message=" + encodeURIComponent("Email address already used by another receptionist."));
                    }
                    rec.fullName = String(form.fullname).trim();
                    rec.phone = phone;
                    if (form.email != null) rec.email = email;
                    if (form.address != null) rec.address = String(form.address).trim();
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Receptionist details updated."));
                }
                if (url.pathname === "/api/admin/receptionists/status") {
                    const recId = String(form["receptionist-id"] || "").trim();
                    const rec = data.receptionists.find(function (item) { return item.receptionistId === recId; });
                    if (!rec || !isReceptionistApproved(rec)) return fail(res, "/admin/admin-dashboard.html", "Approved receptionist not found.");
                    const nextActive = String(form.active) === "true";
                    rec.active = nextActive;
                    if (!nextActive) clearRoleSessions("receptionist", rec.receptionistId);
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Receptionist account " + (nextActive ? "activated." : "deactivated.")));
                }
                if (url.pathname === "/api/admin/receptionists/reset-password") {
                    const recId = String(form["receptionist-id"] || "").trim();
                    const rec = data.receptionists.find(function (item) { return item.receptionistId === recId; });
                    if (!rec || !isReceptionistApproved(rec)) return fail(res, "/admin/admin-dashboard.html", "Approved receptionist not found.");
                    const newPwd = String(form["new-password"] || "");
                    if (newPwd.length < 8) {
                        return redirect(res, "/admin/admin-edit.html?type=receptionist&id=" + encodeURIComponent(recId) + "&message=" + encodeURIComponent("Password must be at least 8 characters."));
                    }
                    rec.passwordHash = hashPassword(newPwd);
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Receptionist password reset."));
                }
                if (url.pathname === "/api/admin/staff/approve") {
                    const appId = String(form["application-id"] || "").trim();
                    const staffMember = data.staff.find(function (item) {
                        return (item.applicationId && item.applicationId === appId) ||
                            (item.email && item.email === appId) ||
                            (item.phone && item.phone === appId);
                    });
                    if (!staffMember) return fail(res, "/admin/admin-dashboard.html", "Staff application not found.");
                    if (isStaffApproved(staffMember)) return fail(res, "/admin/admin-dashboard.html", "Staff account is already approved.");
                    if (staffMember.status === "Rejected") return fail(res, "/admin/admin-dashboard.html", "Rejected staff application cannot be approved.");
                    staffMember.staffId = nextHospitalId("SWG-S-", data.staff.map(function (item) { return item.staffId; }));
                    staffMember.status = "Approved";
                    staffMember.active = true;
                    staffMember.approvedAt = new Date().toISOString();
                    staffMember.approvedBy = admin.adminId;
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Staff approved. Assigned Staff ID: " + staffMember.staffId));
                }
                if (url.pathname === "/api/admin/staff/reject") {
                    const appId = String(form["application-id"] || "").trim();
                    const staffMember = data.staff.find(function (item) {
                        return (item.applicationId && item.applicationId === appId) ||
                            (item.email && item.email === appId) ||
                            (item.phone && item.phone === appId);
                    });
                    if (!staffMember) return fail(res, "/admin/admin-dashboard.html", "Staff application not found.");
                    if (staffMember.staffId) return fail(res, "/admin/admin-dashboard.html", "Cannot reject an already approved staff account.");
                    staffMember.status = "Rejected";
                    staffMember.active = false;
                    staffMember.rejectedAt = new Date().toISOString();
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Staff application rejected."));
                }
                if (url.pathname === "/api/admin/staff/create") {
                    if (!required(form, ["fullname", "department", "phone", "password"])) {
                        return fail(res, "/admin/admin-dashboard.html", "Please complete all staff fields.");
                    }
                    const department = String(form.department).trim();
                    if (activeDepartmentNames(data).indexOf(department) < 0) {
                        return fail(res, "/admin/admin-dashboard.html", "Please select an active department.");
                    }
                    const phone = extractValidIndianMobile(form.phone);
                    if (!phone) return fail(res, "/admin/admin-dashboard.html", "Enter a valid 10-digit Indian mobile number.");
                    if (form.password.length < 8) return fail(res, "/admin/admin-dashboard.html", "Password must be at least 8 characters.");
                    if (data.staff.some(function (item) { return extractValidIndianMobile(item.phone) === phone; })) {
                        return fail(res, "/admin/admin-dashboard.html", "A staff member with this mobile number already exists.");
                    }
                    const newId = nextHospitalId("SWG-S-", data.staff.map(function (item) { return item.staffId; }));
                    data.staff.push({
                        staffId: newId,
                        fullName: String(form.fullname).trim(),
                        department: department,
                        phone: phone,
                        passwordHash: hashPassword(form.password),
                        active: true,
                        createdAt: new Date().toISOString(),
                        createdBy: admin.adminId
                    });
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Staff member created. Assigned ID: " + newId));
                }
                if (url.pathname === "/api/admin/staff/edit") {
                    const stId = String(form["staff-id"] || "").trim();
                    const st = data.staff.find(function (item) { return item.staffId === stId; });
                    if (!st || !isStaffApproved(st)) return fail(res, "/admin/admin-dashboard.html", "Approved staff member not found.");
                    if (!required(form, ["fullname", "department", "phone"])) {
                        return redirect(res, "/admin/admin-edit.html?type=staff&id=" + encodeURIComponent(stId) + "&message=" + encodeURIComponent("All staff fields are required."));
                    }
                    const department = String(form.department).trim();
                    if (activeDepartmentNames(data).indexOf(department) < 0 && st.department !== department) {
                        return redirect(res, "/admin/admin-edit.html?type=staff&id=" + encodeURIComponent(stId) + "&message=" + encodeURIComponent("Please select an active department."));
                    }
                    const phone = extractValidIndianMobile(form.phone);
                    if (!phone) {
                        return redirect(res, "/admin/admin-edit.html?type=staff&id=" + encodeURIComponent(stId) + "&message=" + encodeURIComponent("Enter a valid 10-digit Indian mobile number."));
                    }
                    if (data.staff.some(function (item) { return item.staffId !== stId && extractValidIndianMobile(item.phone) === phone; })) {
                        return redirect(res, "/admin/admin-edit.html?type=staff&id=" + encodeURIComponent(stId) + "&message=" + encodeURIComponent("Mobile number already used by another staff member."));
                    }
                    st.fullName = String(form.fullname).trim();
                    st.department = department;
                    st.phone = phone;
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Staff details updated."));
                }
                if (url.pathname === "/api/admin/staff/status") {
                    const stId = String(form["staff-id"] || "").trim();
                    const st = data.staff.find(function (item) { return item.staffId === stId; });
                    if (!st || !isStaffApproved(st)) return fail(res, "/admin/admin-dashboard.html", "Approved staff member not found.");
                    const nextActive = String(form.active) === "true";
                    st.active = nextActive;
                    if (!nextActive) clearRoleSessions("staff", st.staffId);
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Staff account " + (nextActive ? "activated." : "deactivated.")));
                }
                if (url.pathname === "/api/admin/staff/reset-password") {
                    const stId = String(form["staff-id"] || "").trim();
                    const st = data.staff.find(function (item) { return item.staffId === stId; });
                    if (!st || !isStaffApproved(st)) return fail(res, "/admin/admin-dashboard.html", "Approved staff member not found.");
                    const newPwd = String(form["new-password"] || "");
                    if (newPwd.length < 8) {
                        return redirect(res, "/admin/admin-edit.html?type=staff&id=" + encodeURIComponent(stId) + "&message=" + encodeURIComponent("Password must be at least 8 characters."));
                    }
                    st.passwordHash = hashPassword(newPwd);
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Staff password reset."));
                }
                if (url.pathname === "/api/admin/duties/create") {
                    if (!required(form, ["staff-id", "department", "duty-date", "shift"])) {
                        return fail(res, "/admin/admin-dashboard.html", "All duty fields are required.");
                    }
                    const staffId = String(form["staff-id"]).trim();
                    const staffMember = data.staff.find(function (item) { return item.staffId === staffId && isAccountActive(item); });
                    if (!staffMember) return fail(res, "/admin/admin-dashboard.html", "Active staff member not found.");
                    const department = String(form.department).trim();
                    if (activeDepartmentNames(data).indexOf(department) < 0) {
                        return fail(res, "/admin/admin-dashboard.html", "Please select an active department for duty.");
                    }
                    const dutyDate = String(form["duty-date"]).trim();
                    if (!/^\d{4}-\d{2}-\d{2}$/.test(dutyDate)) {
                        return fail(res, "/admin/admin-dashboard.html", "Invalid duty date.");
                    }
                    const shift = String(form.shift).trim();
                    if (allowedDutyShifts.indexOf(shift) < 0) {
                        return fail(res, "/admin/admin-dashboard.html", "Please select a valid shift.");
                    }
                    const dutyId = nextHospitalId("DUTY-", data.staffDuties.map(function (d) { return d.dutyId; }));
                    data.staffDuties.push({
                        dutyId: dutyId,
                        staffId: staffMember.staffId,
                        department: department,
                        dutyDate: dutyDate,
                        shift: shift,
                        status: "Scheduled",
                        assignedBy: admin.adminId,
                        createdAt: new Date().toISOString()
                    });
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Duty assigned: " + dutyId));
                }
                if (url.pathname === "/api/admin/departments/create") {
                    if (!required(form, ["name", "description"])) {
                        return fail(res, "/admin/admin-dashboard.html", "Department name and description are required.");
                    }
                    const name = String(form.name).trim();
                    if (data.departments.some(function (d) { return d.name.toLowerCase() === name.toLowerCase(); })) {
                        return fail(res, "/admin/admin-dashboard.html", "A department with that name already exists.");
                    }
                    const deptId = nextHospitalId("DEPT-", data.departments.map(function (d) { return d.departmentId; }));
                    data.departments.push({
                        departmentId: deptId,
                        name: name,
                        description: String(form.description).trim(),
                        active: true,
                        createdAt: new Date().toISOString()
                    });
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Department added: " + name));
                }
                if (url.pathname === "/api/admin/departments/edit") {
                    const deptId = String(form["department-id"] || "").trim();
                    const dept = data.departments.find(function (d) { return d.departmentId === deptId; });
                    if (!dept) return fail(res, "/admin/admin-dashboard.html", "Department not found.");
                    if (!required(form, ["name", "description"])) {
                        return redirect(res, "/admin/admin-edit.html?type=department&id=" + encodeURIComponent(deptId) + "&message=" + encodeURIComponent("Name and description are required."));
                    }
                    const newName = String(form.name).trim();
                    if (data.departments.some(function (d) { return d.departmentId !== deptId && d.name.toLowerCase() === newName.toLowerCase(); })) {
                        return redirect(res, "/admin/admin-edit.html?type=department&id=" + encodeURIComponent(deptId) + "&message=" + encodeURIComponent("Another department already uses that name."));
                    }
                    const oldName = dept.name;
                    dept.name = newName;
                    dept.description = String(form.description).trim();
                    if (oldName !== newName) {
                        data.doctors.forEach(function (item) { if (item.department === oldName) item.department = newName; });
                        data.appointments.forEach(function (item) { if (item.department === oldName) item.department = newName; });
                        data.staff.forEach(function (item) { if (item.department === oldName) item.department = newName; });
                        data.staffDuties.forEach(function (item) { if (item.department === oldName) item.department = newName; });
                    }
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Department updated."));
                }
                if (url.pathname === "/api/admin/departments/status") {
                    const deptId = String(form["department-id"] || "").trim();
                    const dept = data.departments.find(function (d) { return d.departmentId === deptId; });
                    if (!dept) return fail(res, "/admin/admin-dashboard.html", "Department not found.");
                    const nextActive = String(form.active) === "true";
                    dept.active = nextActive;
                    saveData(data);
                    return redirect(res, "/admin/admin-dashboard.html?message=" + encodeURIComponent("Department " + (nextActive ? "activated." : "deactivated.")));
                }
                if (url.pathname === "/api/admin/patients/update") {
                    const patientId = String(form.patientId || form["patient-id"] || "").trim();
                    if (!patientId) return sendJson(res, 400, { error: "Patient ID is required." });
                    const patient = data.patients.find(function (item) { return item.patientId === patientId; });
                    if (!patient) return sendJson(res, 404, { error: "Patient record not found." });

                    const fullName = String(form.fullName != null ? form.fullName : (form.fullname || "")).trim();
                    const dateOfBirth = String(form.dateOfBirth != null ? form.dateOfBirth : (form.dob || "")).trim();
                    const gender = String(form.gender || "").trim();
                    const rawPhone = String(form.phone || "").trim();
                    const email = String(form.email || "").trim();
                    const address = String(form.address || "").trim();

                    if (!fullName || !dateOfBirth || !gender || !rawPhone || !email || !address) {
                        return sendJson(res, 400, { error: "All patient profile fields are required." });
                    }
                    if (["Male", "Female", "Other"].indexOf(gender) < 0) {
                        return sendJson(res, 400, { error: "Please select a valid gender (Male, Female, or Other)." });
                    }
                    if (!isValidPastOrTodayDate(dateOfBirth)) {
                        return sendJson(res, 400, { error: "Date of birth must be a valid date not in the future." });
                    }
                    const mobile = extractValidIndianMobile(rawPhone);
                    if (!mobile) {
                        return sendJson(res, 400, { error: "Please enter a valid 10-digit Indian mobile number." });
                    }
                    if (!isValidEmail(email)) {
                        return sendJson(res, 400, { error: "Please enter a valid email address." });
                    }

                    const duplicatePhone = data.patients.some(function (item) {
                        if (item.patientId === patient.patientId) return false;
                        const itemMobile = extractValidIndianMobile(item.phone);
                        return itemMobile ? itemMobile === mobile : String(item.phone || "").trim() === mobile;
                    });
                    if (duplicatePhone) {
                        return sendJson(res, 409, { error: "Another patient account is already registered with this mobile number." });
                    }

                    const duplicateEmail = data.patients.some(function (item) {
                        return item.patientId !== patient.patientId &&
                            String(item.email || "").trim().toLowerCase() === email.toLowerCase();
                    });
                    if (duplicateEmail) {
                        return sendJson(res, 409, { error: "Another patient account is already registered with this email address." });
                    }

                    patient.fullName = fullName;
                    patient.dateOfBirth = dateOfBirth;
                    patient.gender = gender;
                    patient.phone = mobile;
                    patient.email = email;
                    patient.address = address;
                    patient.updatedAt = new Date().toISOString();
                    saveData(data);
                    return sendJson(res, 200, {
                        message: "Patient details updated successfully.",
                        patient: sanitizePatient(patient)
                    });
                }
                if (url.pathname === "/api/admin/patients/status") {
                    const patientId = String(form.patientId || form["patient-id"] || "").trim();
                    if (!patientId) return sendJson(res, 400, { error: "Patient ID is required." });
                    const patient = data.patients.find(function (item) { return item.patientId === patientId; });
                    if (!patient) return sendJson(res, 404, { error: "Patient record not found." });

                    let nextActive;
                    if (typeof form.active === "boolean") {
                        nextActive = form.active;
                    } else if (String(form.active).trim() === "true") {
                        nextActive = true;
                    } else if (String(form.active).trim() === "false") {
                        nextActive = false;
                    } else {
                        return sendJson(res, 400, { error: "Active status must be true or false." });
                    }

                    patient.active = nextActive;
                    patient.status = nextActive ? "Active" : "Inactive";
                    patient.updatedAt = new Date().toISOString();
                    if (!nextActive) clearRoleSessions("patient", patient.patientId);
                    saveData(data);
                    return sendJson(res, 200, {
                        message: nextActive ? "Patient account activated successfully." : "Patient account deactivated successfully.",
                        patient: sanitizePatient(patient)
                    });
                }
                res.writeHead(404); return res.end("Admin action not found.");
            }
            res.writeHead(404); return res.end("Form route not found.");
        }
        if (req.method !== "GET" && req.method !== "HEAD") {
            res.writeHead(405); return res.end("Method not allowed.");
        }
        if (url.pathname === "/" || url.pathname === "" || url.pathname === "/home" || url.pathname === "/home/") return redirect(res, "/home/index.html");
        if (url.pathname === "/api/patients/logout" || url.pathname === "/api/doctors/logout" || url.pathname === "/api/receptionists/logout" || url.pathname === "/api/staff/logout" || url.pathname === "/api/admin/logout") {
            const role = url.pathname.indexOf("patients") >= 0
                ? "patient"
                : (url.pathname.indexOf("doctors") >= 0
                    ? "doctor"
                    : (url.pathname.indexOf("receptionists") >= 0
                        ? "receptionist"
                        : (url.pathname.indexOf("staff") >= 0 ? "staff" : "admin")));
            const secure = isHttpsRequest(req) ? "; Secure" : "";
            res.setHeader("Set-Cookie", "hospital_" + role + "=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0" + secure);
            return redirect(res, role === "patient"
                ? "/patient/patient-login.html"
                : (role === "doctor"
                    ? "/doctor/doctor-login.html"
                    : (role === "receptionist"
                        ? "/receptionist/receptionist-login.html"
                        : (role === "staff" ? "/staff/staff-login.html" : "/admin/admin-login.html"))));
        }
        const data = readData();
        if (url.pathname.indexOf("/api/admin/patients") === 0) {
            const admin = currentUser(req, "admin", data);
            if (!admin) return sendJson(res, 401, { error: "Administrator authentication required." });

            if (url.pathname === "/api/admin/patients") {
                const search = String(url.searchParams.get("search") || "").trim().toLowerCase();
                const searchDigits = search.replace(/^\+91/, "").replace(/\s+/g, "");
                const statusFilter = String(url.searchParams.get("status") || "all").trim().toLowerCase();

                const list = (data.patients || []).filter(function (patient) {
                    const active = isAccountActive(patient);
                    if (statusFilter === "active" && !active) return false;
                    if (statusFilter === "inactive" && active) return false;
                    if (!search) return true;
                    const nameMatch = String(patient.fullName || "").toLowerCase().indexOf(search) >= 0;
                    const idMatch = String(patient.patientId || "").toLowerCase().indexOf(search) >= 0;
                    const phoneLower = String(patient.phone || "").toLowerCase();
                    const phoneMatch = phoneLower.indexOf(search) >= 0 ||
                        (Boolean(searchDigits) && phoneLower.indexOf(searchDigits) >= 0);
                    return nameMatch || idMatch || phoneMatch;
                }).slice().sort(function (a, b) {
                    return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
                }).map(sanitizePatient);

                return sendJson(res, 200, { patients: list });
            }

            const patientId = String(url.searchParams.get("patientId") || "").trim();
            if (!patientId) return sendJson(res, 400, { error: "Patient ID is required." });
            const patient = (data.patients || []).find(function (item) { return item.patientId === patientId; });
            if (!patient) return sendJson(res, 404, { error: "Patient record not found." });

            if (url.pathname === "/api/admin/patients/detail") {
                return sendJson(res, 200, { patient: sanitizePatient(patient) });
            }

            if (url.pathname === "/api/admin/patients/appointments") {
                const statusQuery = String(url.searchParams.get("status") || "All").trim();
                const list = (data.appointments || []).filter(function (apt) {
                    if (apt.patientId !== patient.patientId) return false;
                    if (statusQuery && statusQuery.toLowerCase() !== "all") {
                        return String(apt.status || "Pending").toLowerCase() === statusQuery.toLowerCase();
                    }
                    return true;
                }).map(function (apt) {
                    const doc = apt.doctorId
                        ? (data.doctors || []).find(function (d) { return d.doctorId === apt.doctorId; })
                        : null;
                    return {
                        appointmentId: apt.appointmentId || "",
                        patientId: apt.patientId || "",
                        department: apt.department || "",
                        doctorId: apt.doctorId || null,
                        doctorName: apt.doctorName || (doc ? doc.fullName : ""),
                        doctor: apt.doctor || "",
                        date: apt.date || "",
                        time: apt.time || "",
                        reason: apt.reason || "",
                        status: apt.status || "Pending",
                        createdAt: apt.createdAt || ""
                    };
                }).sort(function (a, b) {
                    return String((b.date || "") + " " + (b.time || "")).localeCompare(String((a.date || "") + " " + (a.time || "")));
                });
                return sendJson(res, 200, { patientId: patient.patientId, appointments: list });
            }

            if (url.pathname === "/api/admin/patients/prescriptions") {
                const list = (data.prescriptions || []).filter(function (rx) {
                    return rx.patientId === patient.patientId;
                }).map(function (rx) {
                    const doc = rx.doctorId
                        ? (data.doctors || []).find(function (d) { return d.doctorId === rx.doctorId; })
                        : null;
                    return {
                        prescriptionId: rx.prescriptionId || "",
                        patientId: rx.patientId || "",
                        appointmentId: rx.appointmentId || "",
                        doctorId: rx.doctorId || "",
                        doctorName: rx.doctorName || (doc ? doc.fullName : ""),
                        diagnosis: rx.diagnosis || "",
                        medicines: rx.medicines || "",
                        notes: rx.notes || "",
                        createdAt: rx.createdAt || ""
                    };
                }).sort(function (a, b) {
                    return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
                });
                return sendJson(res, 200, { patientId: patient.patientId, prescriptions: list });
            }

            if (url.pathname === "/api/admin/patients/payments") {
                const list = (data.payments || []).filter(function (pay) {
                    return pay.patientId === patient.patientId;
                }).map(function (pay) {
                    return {
                        billId: pay.billId || "",
                        paymentId: pay.paymentId || "",
                        patientId: pay.patientId || "",
                        appointmentId: pay.appointmentId || "",
                        description: pay.description || "",
                        amount: pay.amount || "0",
                        paymentMethod: pay.paymentMethod || "",
                        status: pay.status || "",
                        billDate: pay.billDate || "",
                        paymentDate: pay.paymentDate || "",
                        createdAt: pay.createdAt || ""
                    };
                }).sort(function (a, b) {
                    return String(b.paymentDate || b.billDate || b.createdAt || "").localeCompare(
                        String(a.paymentDate || a.billDate || a.createdAt || "")
                    );
                });
                return sendJson(res, 200, { patientId: patient.patientId, payments: list });
            }

            return sendJson(res, 404, { error: "Patient management endpoint not found." });
        }
        if (url.pathname === "/patient/patient-register.html") {
            return render(res, "patient/patient-register.html", {
                message: escapeHtml(url.searchParams.get("message") || ""),
                maxDate: todayLocalIso()
            });
        }
        if (url.pathname === "/patient/patient-login.html") {
            const regId = String(url.searchParams.get("registeredId") || "").trim();
            const registeredPatient = regId
                ? data.patients.find(function (item) { return item.patientId === regId; })
                : null;
            const registrationPopup = registeredPatient
                ? '<div class="id-popup-overlay" id="registration-popup" role="dialog" aria-modal="true">' +
                    '<div class="id-popup-card">' +
                    '<h3>Registration Successful</h3>' +
                    '<p>Your permanent Swarg Hospital Patient ID has been generated:</p>' +
                    '<div class="generated-id-badge">' + escapeHtml(registeredPatient.patientId) + '</div>' +
                    '<p>Please save this Patient ID for all future hospital visits, appointments, and medical records. You can now log in using your registered +91 mobile number and password.</p>' +
                    '<button type="button" class="btn btn-primary" onclick="document.getElementById(\'registration-popup\').style.display=\'none\'">Proceed to Login</button>' +
                    '</div></div>'
                : "";
            return render(res, "patient/patient-login.html", {
                message: escapeHtml(url.searchParams.get("message") || ""),
                registrationPopup: registrationPopup
            });
        }
        if (url.pathname === "/doctor/doctor-register.html") {
            return render(res, "doctor/doctor-register.html", {
                message: escapeHtml(url.searchParams.get("message") || ""),
                departmentOptions: departmentOptionsHtml(data, "Select Department")
            });
        }
        if (url.pathname === "/staff/staff-register.html") {
            return render(res, "staff/staff-register.html", {
                message: escapeHtml(url.searchParams.get("message") || ""),
                departmentOptions: departmentOptionsHtml(data, "Select Department")
            });
        }
        if (url.pathname === "/receptionist/receptionist-register.html") {
            return render(res, "receptionist/receptionist-register.html", {
                message: escapeHtml(url.searchParams.get("message") || "")
            });
        }
        if (url.pathname === "/doctor/doctor-login.html" || url.pathname === "/receptionist/receptionist-login.html" ||
            url.pathname === "/staff/staff-login.html" || url.pathname === "/admin/admin-login.html") {
            return render(res, url.pathname.slice(1), { message: escapeHtml(url.searchParams.get("message") || "") });
        }
        const patientPaths = ["/patient/patient-details.html", "/patient/appointment.html", "/patient/appointment-confirmation.html",
            "/patient/patient-appointments.html", "/patient/patient-prescriptions.html", "/patient/patient-payment.html",
            "/patient/patient-payments-history.html", "/patient/payment-confirmation.html"];
        const doctorPaths = ["/doctor/doctor-dashboard.html", "/doctor/doctor-patient-view.html"];
        const receptionistPaths = ["/receptionist/receptionist-dashboard.html", "/receptionist/receptionist-assign.html", "/receptionist/receptionist-billing.html"];
        const staffPaths = ["/staff/staff-dashboard.html", "/staff/staff-visit-view.html"];
        const adminPaths = [
            "/admin/admin-dashboard.html",
            "/admin/admin-edit.html",
            "/admin/admin-patients.html",
            "/admin/admin-patient-details.html"
        ];
        if (patientPaths.indexOf(url.pathname) >= 0) {
            const patient = currentUser(req, "patient", data);
            if (!patient) return redirect(res, "/patient/patient-login.html?message=" + encodeURIComponent("Please log in to view your account."));
            return patientPages(res, url, data, patient);
        }
        if (doctorPaths.indexOf(url.pathname) >= 0) {
            const doctor = currentUser(req, "doctor", data);
            if (!doctor) return redirect(res, "/doctor/doctor-login.html?message=" + encodeURIComponent("Please log in to view your account."));
            return doctorPages(res, url, data, doctor);
        }
        if (receptionistPaths.indexOf(url.pathname) >= 0) {
            const receptionist = currentUser(req, "receptionist", data);
            if (!receptionist) return redirect(res, "/receptionist/receptionist-login.html?message=" + encodeURIComponent("Please log in to view your account."));
            return receptionistPages(res, url, data, receptionist);
        }
        if (staffPaths.indexOf(url.pathname) >= 0) {
            const staff = currentUser(req, "staff", data);
            if (!staff) return redirect(res, "/staff/staff-login.html?message=" + encodeURIComponent("Please log in to view your account."));
            return staffPages(res, url, data, staff);
        }
        if (adminPaths.indexOf(url.pathname) >= 0) {
            const admin = currentUser(req, "admin", data);
            if (!admin) return redirect(res, "/admin/admin-login.html?message=" + encodeURIComponent("Please log in as administrator to view this page."));
            return adminPages(res, url, data, admin);
        }
        return serveStatic(res, url.pathname, req.method);
    } catch (error) {
        const statusCode = error && error.statusCode ? error.statusCode : 500;
        if (statusCode >= 500) console.error(error);
        if (url.pathname.indexOf("/api/admin/patients") === 0) {
            return sendJson(res, statusCode, { error: error.message || "The server could not process this request." });
        }
        res.writeHead(statusCode, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("The server could not process this request.");
    }
};
const server = http.createServer(handleRequest);
if (require.main === module) {
    const port = Number(process.env.PORT) || 3000;
    server.listen(port, function () {
        console.log("Swarg Hospital is running at http://localhost:" + port);
    });
}
module.exports = handleRequest;
module.exports.server = server;
