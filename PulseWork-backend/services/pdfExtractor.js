const path = require("path");
const { PDFParse } = require("pdf-parse");

const MAX_PDF_BYTES = 10 * 1024 * 1024;
const MAX_PDF_PAGES = 250;
const CHUNK_SIZE = 1100;
const CHUNK_OVERLAP = 160;

const fail = (status, message) => Object.assign(new Error(message), { status });

const downloadPdf = async (url) => {
    let parsed;
    try { parsed = new URL(url); } catch { throw fail(422, "The report file URL is invalid."); }
    if (parsed.protocol !== "https:" || parsed.hostname !== "res.cloudinary.com" || parsed.username || parsed.password) {
        throw fail(422, "The report is not stored at the expected secure file host.");
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
        const response = await fetch(parsed.toString(), { signal: controller.signal, redirect: "error" });
        if (!response.ok) throw fail(502, "Could not download the report PDF.");
        const declaredSize = Number(response.headers.get("content-length") || 0);
        if (declaredSize > MAX_PDF_BYTES) throw fail(413, "The PDF is too large to search (10 MB maximum).");
        const data = Buffer.from(await response.arrayBuffer());
        if (!data.length) throw fail(422, "The report PDF is empty.");
        if (data.length > MAX_PDF_BYTES) throw fail(413, "The PDF is too large to search (10 MB maximum).");
        return data;
    } catch (error) {
        if (error.status) throw error;
        if (error.name === "AbortError") throw fail(504, "Downloading the report PDF timed out. Please try again.");
        throw fail(502, "Could not download the report PDF.");
    } finally {
        clearTimeout(timeout);
    }
};

const chunkPage = (page) => {
    const text = String(page.text || "").replace(/\s+/g, " ").trim();
    const chunks = [];
    for (let start = 0; start < text.length; start += CHUNK_SIZE - CHUNK_OVERLAP) {
        const content = text.slice(start, start + CHUNK_SIZE).trim();
        if (content) chunks.push({ page: page.num, text: content });
    }
    return chunks;
};

const extractPdfChunks = async (report) => {
    if (path.extname(report.originalName || "").toLowerCase() !== ".pdf") {
        throw fail(415, "Questions are currently supported for PDF final reports.");
    }
    const data = await downloadPdf(report.url);
    const parser = new PDFParse({ data: new Uint8Array(data) });
    try {
        const parsed = await parser.getText({ first: MAX_PDF_PAGES });
        if (parsed.total > MAX_PDF_PAGES) {
            throw fail(413, `This PDF has ${parsed.total} pages. Search supports up to ${MAX_PDF_PAGES} pages per report.`);
        }
        const chunks = parsed.pages.flatMap(chunkPage);
        if (!chunks.length) throw fail(422, "No searchable text was found in this PDF. It may be a scanned image PDF.");
        return chunks;
    } catch (error) {
        if (error.status) throw error;
        throw fail(422, "Could not extract searchable text from this PDF. Check that it opens correctly and is not password protected.");
    } finally {
        await parser.destroy();
    }
};

module.exports = { extractPdfChunks };
