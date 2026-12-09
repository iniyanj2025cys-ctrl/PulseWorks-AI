// The only file that calls the AI provider. Settings and clients come from config/aiConfig.js.
//
// generate({ system, messages })   messages = [{ role: "user" | "assistant", content: "..." }]
// returns the reply text.

const { getAiConfig, getClient } = require("../config/aiConfig");

const withGemini = async ({ system, messages, attachment }, cfg) => {
    const lastUserIndex = messages.map((message) => message.role).lastIndexOf("user");
    const response = await getClient().models.generateContent({
        model: cfg.model,
        contents: messages.map((m, index) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [
                { text: m.content },
                ...(attachment && index === lastUserIndex ? [{ inlineData: { mimeType: attachment.mimeType, data: attachment.data.toString("base64") } }] : []),
            ],
        })),
        config: { systemInstruction: system, maxOutputTokens: cfg.maxOutputTokens },
    });
    return response.text;
};

const withAnthropic = async ({ system, messages, attachment }, cfg) => {
    const lastUserIndex = messages.map((message) => message.role).lastIndexOf("user");
    const response = await getClient().messages.create({
        model: cfg.model,
        max_tokens: cfg.maxOutputTokens,
        system,
        messages: messages.map((message, index) => ({
            ...message,
            content: [
                { type: "text", text: message.content },
                ...(attachment && index === lastUserIndex ? [
                    attachment.mimeType === "application/pdf"
                        ? { type: "document", source: { type: "base64", media_type: attachment.mimeType, data: attachment.data.toString("base64") } }
                        : { type: "image", source: { type: "base64", media_type: attachment.mimeType, data: attachment.data.toString("base64") } },
                ] : []),
            ],
        })),
    });
    return response.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("\n");
};

const generate = async (args) => {
    const cfg = getAiConfig(); // throws AI_NOT_CONFIGURED for a bad provider
    return cfg.provider === "anthropic" ? withAnthropic(args, cfg) : withGemini(args, cfg);
};

module.exports = { generate };
