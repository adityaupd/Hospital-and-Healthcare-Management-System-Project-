# Swarg Hospital Management System

This project uses HTML5, CSS3, browser JavaScript, and a Node.js backend (`server.js`) with JSON data storage (`data.json`). It uses only built-in Node.js modules; no external npm packages are required.

## How to Run the Application

1. Install Node.js (v18+ recommended).
2. Open the project folder (`hospital_mini`) in VS Code or a terminal.
3. Start the Node.js application server from the project root:
   ```bash
   node server.js
   ```
4. Open your browser to:
   - Homepage: `http://localhost:3000` (redirects to `http://localhost:3000/home/index.html`)
   - Patient Login: `http://localhost:3000/patient/patient-login.html`
   - Doctor Login: `http://localhost:3000/doctor/doctor-login.html`
   - Receptionist Login: `http://localhost:3000/receptionist/receptionist-login.html`
   - Staff Login: `http://localhost:3000/staff/staff-login.html`
   - Administrator Login: `http://localhost:3000/admin/admin-login.html`

> **Important:** Do **not** open HTML pages directly via VS Code Live Server (`127.0.0.1:5500` or `5501`). Login, registration, forms, dashboards, APIs, and server-side template placeholders (`{{message}}`, `{{registrationPopup}}`, `{{departmentOptions}}`, etc.) are rendered and processed dynamically by `server.js` on `http://localhost:3000`.

## Project Folder Structure

- `home/` — Public hospital homepage HTML, CSS, and images
- `patient/` — Patient portal pages and styles
- `doctor/` — Doctor portal pages and styles
- `receptionist/` — Receptionist portal pages and styles
- `staff/` — Hospital staff application, login, duty dashboard, and styles
- `admin/` — Administrator portal (overview, staff/doctor approval, patient management) and styles
- `shared/` — Shared client-side validation JS (`shared/js/`), shared CSS (`shared/css/`), and shared image assets (`shared/images/`)
- `server.js` — HTTP server, session auth, server-side template rendering, and JSON APIs
- `data.json` / `data.json.bak` — JSON data store and backup
- `setup-admin.js` — Script for creating or inspecting the initial administrator record

## Working Features

- Role-based authentication and sessions for Patients, Doctors, Receptionists, Staff, and Administrators (`scrypt` salted password hashes in `data.json`, never exposed to clients).
- Hospital-generated permanent IDs (`SWG-P-...`, `SWG-D-...`, `SWG-R-...`, `SWG-S-...`, `SWG-A-...`) and Indian `+91` mobile number login (with legacy ID compatibility).
- Pending verification and administrator approval workflows for Doctor and Staff applications.
- Appointment request submission, receptionist doctor assignment, doctor consultation completion, prescriptions, billing & payment recording, staff duty scheduling, and administrator patient management.

This is a college prototype / demonstration system; use fictional test records only.
