// AI provider settings, read from uploads/.env (loaded in server.js before this file is used).
//
//   AI_PROVIDER       gemini | anthropic            (default: gemini)
//   GEMINI_API_KEY    key from Google AI Studio     GEMINI_MODEL     (default: gemini-2.5-flash)
//   ANTHROPIC_API_KEY key from the Anthropic console ANTHROPIC_MODEL  (default: claude-haiku-5-5)
//   AI_MAX_TOKENS     max length of a reply         (default: 800)
//
// Values are read when needed (not at require time), so the order of imports never matters.

const PROVIDERS = {
    gemini: {
        keyName: "GEMINI_API_KEY",
        modelName: "GEMINI_MODEL",
        defaultModel: "gemini-2.5-flash",
        pkg: "@google/genai",
    },
    anthropic: {
        keyName: "ANTHROPIC_API_KEY",
        modelName: "ANTHROPIC_MODEL",
        defaultModel: "claude-haiku-5-5",
        pkg: "@anthropic-ai/sdk",
    },
};

const configError = (message) => {
    const e = new Error(message);
    e.code = "AI_NOT_CONFIGURED";
    return e;
};

const getAiConfig = () => {
    const provider = (process.env.AI_PROVIDER || "gemini").trim().toLowerCase();
    const p = PROVIDERS[provider];
    if (!p) {
        throw configError(`Unknown AI_PROVIDER "${provider}" (use gemini or anthropic)`);
    }
    return {
        provider,
        apiKey: (process.env[p.keyName] || "").trim(),
        keyName: p.keyName,
        model: (process.env[p.modelName] || "").trim() || p.defaultModel,
        pkg: p.pkg,
        maxOutputTokens: Number(process.env.AI_MAX_TOKENS) || 800,
    };
};

const clients = {};

// the ready-to-use SDK client for the chosen provider (created once)
const getClient = () => {
    const cfg = getAiConfig();
    if (!cfg.apiKey) throw configError(`${cfg.keyName} is not set in uploads/.env`);

    if (!clients[cfg.provider]) {
        let sdk;
        try {
            sdk = require(cfg.pkg);
        } catch {
            throw configError(`Package ${cfg.pkg} is not installed. Run: npm i ${cfg.pkg}`);
        }
        if (cfg.provider === "gemini") {
            clients.gemini = new sdk.GoogleGenAI({ apiKey: cfg.apiKey });
        } else {
            const Anthropic = sdk.default || sdk;
            clients.anthropic = new Anthropic({ apiKey: cfg.apiKey });
        }
    }
    return clients[cfg.provider];
};

// safe summary for the startup log (never prints the key)
const status = () => {
    try {
        const cfg = getAiConfig();
        let sdkInstalled = true;
        try {
            require.resolve(cfg.pkg);
        } catch {
            sdkInstalled = false;
        }
        return { provider: cfg.provider, model: cfg.model, keySet: Boolean(cfg.apiKey), sdkInstalled };
    } catch (e) {
        return { error: e.message };
    }
};

module.exports = { getAiConfig, getClient, status };
