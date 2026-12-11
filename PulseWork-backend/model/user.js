const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true, minlength: 2 },
        email: { type: String, required: true, unique: true, trim: true, lowercase: true },
        password: { type: String, required: true, minlength: 12, maxlength: 64, select: false }, // checked BEFORE hashing; never returned by default
        role: { type: String, enum: ["admin", "employee"], default: "employee" },
        failedLoginAttempts: { type: Number, default: 0, min: 0, select: false },
        lockUntil: { type: Date, default: null, select: false },
    },
    { timestamps: true }
);

// hash the password whenever it is set or changed
userSchema.pre("save", async function () {
    if (!this.isModified("password")) return;
    this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.comparePassword = function (plain) {
    return bcrypt.compare(plain, this.password);
};

module.exports = mongoose.model("User", userSchema);
