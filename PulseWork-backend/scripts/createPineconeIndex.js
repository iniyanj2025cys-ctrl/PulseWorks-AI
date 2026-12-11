const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", "uploads", ".env") });

const { Pinecone } = require("@pinecone-database/pinecone");

const INDEX_NAME = (process.env.PINECONE_INDEX || "pulsework-report-rag").trim();
const CLOUD = (process.env.PINECONE_CLOUD || "aws").trim();
const REGION = (process.env.PINECONE_REGION || "us-east-1").trim();

const main = async () => {
    const apiKey = (process.env.PINECONE_API_KEY || "").trim();
    if (!apiKey) throw new Error("Set PINECONE_API_KEY in backend/uploads/.env before creating the index.");

    const pinecone = new Pinecone({ apiKey });
    const listed = await pinecone.indexes.list();
    const alreadyExists = listed.indexes?.some((index) => index.name === INDEX_NAME);

    if (alreadyExists) {
        const existing = await pinecone.indexes.describe(INDEX_NAME);
        const textField = existing.schema?.fields?.text;
        if (textField?.type !== "string" || !textField.embed) {
            throw new Error(`Index "${INDEX_NAME}" exists but does not have the required integrated embedding field named "text". Create a new index or fix its schema.`);
        }
        console.log(`Pinecone index "${INDEX_NAME}" is already ready for report RAG.`);
        return;
    }

    const created = await pinecone.indexes.create({
        name: INDEX_NAME,
        schema: {
            fields: {
                text: {
                    type: "string",
                    embed: { model: "llama-text-embed-v2", dimension: 1024 },
                },
            },
        },
        deployment: { deploymentType: "managed", cloud: CLOUD, region: REGION },
        waitUntilReady: true,
        timeout: 180000,
    });

    console.log(`Created Pinecone index "${created.name}" in ${CLOUD}/${REGION}.`);
    console.log("Add these variables to the backend environment (Render):");
    console.log(`PINECONE_INDEX=${INDEX_NAME}`);
    console.log(`PINECONE_CLOUD=${CLOUD}`);
    console.log(`PINECONE_REGION=${REGION}`);
};

main().catch((error) => {
    console.error("Could not create Pinecone index:", error.message);
    process.exitCode = 1;
});
