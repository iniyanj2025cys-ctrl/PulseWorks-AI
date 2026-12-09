const multer = require("multer");
const path = require("path");

const ALLOWED = [
    ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
    ".txt", ".csv", ".png", ".jpg", ".jpeg", ".zip",
];

const reportUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        if (!ALLOWED.includes(ext)) {
            return cb(new Error(`File type ${ext || "(none)"} is not allowed`));
        }
        cb(null, true);
    },
});

// Wrapper so upload errors come back as clean JSON instead of an HTML error page
const handleReportUpload = (req, res, next) => {
    reportUpload.single("report")(req, res, (err) => {
        if (err) {
            const message =
                err.code === "LIMIT_FILE_SIZE" ? "File is too large (max 10 MB)" : err.message;
            return res.status(400).json({ error: message });
        }
        next();
    });
};

module.exports = handleReportUpload;
