const { Pinecone } = require("@pinecone-database/pinecone");

const UPSERT_BATCH_SIZE = 96;
const SEARCH_RETRIES = 4;
let client;
let clientKey;

const configError = (message) => Object.assign(new Error(message), { code: "PINECONE_NOT_CONFIGURED" });

const getClient = () => {
    const apiKey = (process.env.PINECONE_API_KEY || "").trim();
    if (!apiKey) throw configError("PINECONE_API_KEY is not set.");
    if (!process.env.PINECONE_INDEX?.trim()) throw configError("PINECONE_INDEX is not set.");
    if (!client || clientKey !== apiKey) {
        client = new Pinecone({ apiKey });
        clientKey = apiKey;
    }
    return client;
};

const getIndex = (namespace) => getClient().index({
    name: process.env.PINECONE_INDEX.trim(),
    namespace,
});

const upsertReportChunks = async (namespace, version, chunks) => {
    const index = getIndex(namespace);
    for (let offset = 0; offset < chunks.length; offset += UPSERT_BATCH_SIZE) {
        const batch = chunks.slice(offset, offset + UPSERT_BATCH_SIZE);
        await index.documents.upsert({
            documents: batch.map((chunk, batchIndex) => ({
                _id: `report-${version.slice(0, 16)}-${offset + batchIndex}`,
                text: chunk.text,
                page: chunk.page,
                reportVersion: version,
            })),
        });
    }
};

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

const searchReportChunks = async (namespace, version, query) => {
    const index = getIndex(namespace);
    for (let attempt = 0; attempt < SEARCH_RETRIES; attempt += 1) {
        const result = await index.documents.search({
            scoreBy: [{ type: "embed", field: "text", query }],
            topK: 5,
            filter: { reportVersion: { $eq: version } },
            includeFields: ["text", "page", "reportVersion"],
        });
        if (result.matches?.length) {
            return result.matches.map((match) => ({
                text: String(match.text || ""),
                page: Number(match.page) || 1,
                score: Number(match._score) || 0,
            })).filter((match) => match.text);
        }
        if (attempt + 1 < SEARCH_RETRIES) await delay(400 * (attempt + 1));
    }
    return [];
};

const deleteReportNamespace = async (namespace) => {
    if (!namespace || !process.env.PINECONE_API_KEY || !process.env.PINECONE_INDEX) return;
    await getClient().index({ name: process.env.PINECONE_INDEX.trim() }).deleteNamespace(namespace);
};

module.exports = { upsertReportChunks, searchReportChunks, deleteReportNamespace };
