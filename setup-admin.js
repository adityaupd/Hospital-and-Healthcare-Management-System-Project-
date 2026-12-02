const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const dataFile = path.join(__dirname, "data.json");
const phone = process.env.ADMIN_PHONE || process.argv[2] || "9800000001";
const password = process.env.ADMIN_PASSWORD || process.argv[3] || "";
const fullName = process.env.ADMIN_NAME || process.argv[4] || "Hospital Administrator";

if (!/^\d{10}$/.test(phone)) {
    console.error("Usage: node setup-admin.js <10-digit-mobile> <password-min-8-chars> [full-name]");
    process.exit(1);
}
if (!password || password.length < 8) {
    console.error("Password must be at least 8 characters.");
    process.exit(1);
}

const data = fs.existsSync(dataFile)
    ? JSON.parse(fs.readFileSync(dataFile, "utf8").replace(/^\uFEFF/, ""))
    : {};
if (!Array.isArray(data.admins)) data.admins = [];

const salt = crypto.randomBytes(16).toString("hex");
const passwordHash = salt + ":" + crypto.scryptSync(password, salt, 64).toString("hex");

const existing = data.admins.find(function (a) { return a.phone === phone || a.adminId === "SWG-A-1001"; });
if (existing) {
    existing.fullName = fullName;
    existing.phone = phone;
    existing.passwordHash = passwordHash;
    existing.active = true;
    existing.updatedAt = new Date().toISOString();
    console.log("Updated administrator account:", existing.adminId);
} else {
    const adminId = "SWG-A-" + (1001 + data.admins.length);
    data.admins.push({
        adminId: adminId,
        fullName: fullName,
        phone: phone,
        passwordHash: passwordHash,
        active: true,
        createdAt: new Date().toISOString()
    });
    console.log("Created administrator account:", adminId);
}

const temp = dataFile + ".tmp";
fs.writeFileSync(temp, JSON.stringify(data, null, 2));
fs.renameSync(temp, dataFile);
