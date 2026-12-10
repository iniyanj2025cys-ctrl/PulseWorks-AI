const { getAiConfig } = require("../aiConfig")

describe("AI provider configuration", () => {
    const original = {
        AI_PROVIDER: process.env.AI_PROVIDER,
        GEMINI_API_KEY: process.env.GEMINI_API_KEY,
        GEMINI_MODEL: process.env.GEMINI_MODEL,
        ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
        ANTHROPIC_MODEL: process.env.ANTHROPIC_MODEL,
    }

    afterEach(() => {
        for (const [key, value] of Object.entries(original)) {
            if (value === undefined) delete process.env[key]
            else process.env[key] = value
        }
    })

    test("defaults to Gemini with its default model", () => {
        delete process.env.AI_PROVIDER
        delete process.env.GEMINI_MODEL
        const config = getAiConfig()

        expect(config.provider).toBe("gemini")
        expect(config.model).toBe("gemini-2.5-flash")
        expect(config.keyName).toBe("GEMINI_API_KEY")
    })

    test("reads Anthropic provider settings from the environment", () => {
        process.env.AI_PROVIDER = "anthropic"
        process.env.ANTHROPIC_API_KEY = "test-key"
        process.env.ANTHROPIC_MODEL = "test-model"
        const config = getAiConfig()

        expect(config.provider).toBe("anthropic")
        expect(config.apiKey).toBe("test-key")
        expect(config.model).toBe("test-model")
    })

    test("rejects an unsupported provider", () => {
        process.env.AI_PROVIDER = "unsupported"

        expect(() => getAiConfig()).toThrow(/use gemini or anthropic/i)
    })
})
