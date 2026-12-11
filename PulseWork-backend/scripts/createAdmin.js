// Create or check the admin account.
//
//   node scripts/createAdmin.js           -> create the admin if missing; if it exists, CHECK that
//                                            the password in uploads/.env really logs in
//   node scripts/createAdmin.js --reset   -> force the admin's password/role/name to match uploads/.env
//
// Needs ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD in uploads/.env
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", "uploads", ".env") });

const mongoose = require("mongoose");
const mongoDB = require("../config/dbConfig");
const User = require("../model/user");

const reset = process.argv.includes("--reset");

(async () => {
    const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
    if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
        console.error("Set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD in uploads/.env first");
        process.exit(1);
    }

    const email = ADMIN_EMAIL.trim().toLowerCase();
    console.log("Admin email read from .env :", email);

    await mongoDB();
    console.log("Database                   :", mongoose.connection.name);

    let user = await User.findOne({ email }).select("+password");

    if (!user) {
        user = new User({ name: ADMIN_NAME, email, password: ADMIN_PASSWORD, role: "admin" });
        // Keep the general user-schema password policy for app registrations, but let
        // the operator choose the admin password stored in this deployment's env.
        // The pre-save hook still hashes the password when validation is bypassed here.
        await user.save({ validateBeforeSave: false });
        console.log("\n✔ Admin created:", email);
    } else if (reset) {
        user.name = ADMIN_NAME;
        user.role = "admin";
        user.password = ADMIN_PASSWORD; // hashed automatically on save
        await user.save({ validateBeforeSave: false });
        console.log("\n✔ Admin updated (password, role and name reset from .env):", email);
    } else {
        console.log("\nAn account with this email already exists (role:", user.role + ")");
    }

    // final check: fetch fresh from the database and test the .env password against the stored hash
    const check = await User.findOne({ email }).select("+password");
    const passwordOk = await check.comparePassword(ADMIN_PASSWORD);
    console.log("Stored role                :", check.role);
    console.log("Stored hash looks valid    :", /^\$2[aby]\$/.test(check.password));
    console.log("Password from .env matches :", passwordOk);

    if (check.role !== "admin" || !passwordOk) {
        console.log("\n→ Run   node scripts/createAdmin.js --reset   to fix this account.");
    } else {
        console.log("\n✔ You can log in with this email and password (choose 'Admin' on the login page).");
    }

    await mongoose.disconnect();
    process.exit(0);
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
