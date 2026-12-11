const { createHash } = require("crypto");
const { extractPdfChunks } = require("./pdfExtractor");
const { upsertReportChunks, searchReportChunks, deleteReportNamespace } = require("./pineconeService");

const getReportVersion = (report) => createHash("sha256")
    .update(`${report.publicId || report.url}:${new Date(report.submittedAt || 0).toISOString()}`)
    .digest("hex");

const ensureReportIndexed = async (task) => {
    const report = task.report;
    if (!report?.url) throw Object.assign(new Error("This task has no submitted report."), { status: 404 });
    const version = getReportVersion(report);
    if (report.ragVersion === version && report.ragNamespace) {
        return { version, namespace: report.ragNamespace };
    }

    const namespace = `task-${task._id}-${version.slice(0, 12)}`;
    const oldNamespace = report.ragNamespace;
    const chunks = await extractPdfChunks(report);
    await upsertReportChunks(namespace, version, chunks);

    report.ragVersion = version;
    report.ragNamespace = namespace;
    report.ragIndexedAt = new Date();
    task.markModified("report");
    await task.save();

    if (oldNamespace && oldNamespace !== namespace) {
        deleteReportNamespace(oldNamespace).catch((error) => console.error("Could not remove previous report vectors:", error.message));
    }
    return { version, namespace };
};

const searchTaskReport = async (task, query) => {
    const { version, namespace } = await ensureReportIndexed(task);
    return searchReportChunks(namespace, version, query);
};

const removeReportVectors = async (report) => {
    if (report?.ragNamespace) await deleteReportNamespace(report.ragNamespace);
};

module.exports = { searchTaskReport, removeReportVectors };
