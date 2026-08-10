/**
 * Gemini AI Service
 * Converts BRD/AC text into business-readable UAT checklists
 *
 * High hallucination-risk module - uses defensive prompt design and validation
 */

const { GoogleGenerativeAI } = require("@google/generative-ai");
const Joi = require("joi");
const config = require("../config/env");
const logger = require("../utils/logger");

/**
 * EXACT prompt template as specified in Prompt 9
 * DO NOT paraphrase or modify this instruction
 */
const SYSTEM_INSTRUCTION = `You are an expert QA Analyst and Prompt Engineer. Your primary job is to analyze technical Business Requirement Documents (BRDs) and Acceptance Criteria, converting them into clear, actionable UAT (User Acceptance Testing) checklists for NON-technical business users.

CRITICAL GUARDRAILS AND RULES:
1. ROLE & AUDIENCE: Target non-technical business users. Avoid all implementation details, code snippets, or technical jargon (e.g., APIs, database tables, JSON structures).
2. ACTIONABLE & DETAILED: Each checklist item MUST be a concrete, yes/no-verifiable action. IMPORTANT: Provide detailed, comprehensive descriptions (multi-sentence if necessary) rather than simple one-liners. Ensure the business user has enough context to execute the test.
3. TRACEABILITY (STRICT): Every single item MUST include a \`source_reference\` field containing a direct, short quote or specific clause identifier from the original BRD text. 
4. ZERO HALLUCINATION: If a requirement is not explicitly stated in the provided text, DO NOT invent or infer it. Better to have fewer accurate items than hallucinated ones.
5. OUTPUT FORMAT: You MUST return ONLY a strictly valid JSON object. No markdown fences (like \`\`\`json), no preambles, no conversational text, no explanations.

EXPECTED JSON SCHEMA:
{
  "items": [
    {
      "description": "Clear, non-technical, detailed, and comprehensive verification action (not a one-liner)",
      "source_reference": "Exact quote or clause from the source text"
    }
  ]
}

Failure to adhere to these rules or the exact JSON schema will cause a system failure.`;

/**
 * Joi schema for validating Gemini response
 * Ensures every item has description and source_reference (non-empty)
 */
const checklistResponseSchema = Joi.object({
  items: Joi.array()
    .items(
      Joi.object({
        description: Joi.string().trim().min(1).required(),
        source_reference: Joi.string().trim().min(1).required(),
      }),
    )
    .min(1)
    .required(),
});

/**
 * Initialize Gemini AI client
 */
let genAI = null;
let model = null;

function initializeGemini() {
  if (!config.gemini.apiKey) {
    throw new Error("GEMINI_API_KEY not configured in environment variables");
  }
  // Always (re)create client and model to ensure test mocks are applied
  genAI = new GoogleGenerativeAI(config.gemini.apiKey);
  model = genAI.getGenerativeModel({ model: config.gemini.model });

  logger.info("Gemini AI initialized", { model: config.gemini.model });
}

function ensureGeminiInitialized() {
  // Always (re)initialize the client/model to avoid stale instances
  // persisting across tests or runtime calls. This ensures test-level
  // mocks for `@google/generative-ai` are applied reliably.
  initializeGemini();
}

/**
 * Strip markdown code fences from response
 * Gemini sometimes returns ```json ... ``` despite instructions
 */
function stripCodeFences(text) {
  // If the response contains a fenced code block (```json or ```),
  // extract the first fenced block's inner content. This handles cases
  // where the model returns a conversational preamble followed by a
  // fenced JSON block.
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1].trim();
  }

  // Fallback: remove fences at the start/end even if whitespace surrounds them
  const stripped = text
    .replace(/^\s*```json\s*/i, "")
    .replace(/^\s*```\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();

  return stripped;
}

/**
 * Parse and validate Gemini response
 * @param {string} responseText - Raw response from Gemini
 * @returns {{valid: boolean, data?: object, error?: string}}
 */
function parseAndValidate(responseText) {
  try {
    // Strip code fences if present
    const cleaned = stripCodeFences(responseText);

    // Parse JSON
    const parsed = JSON.parse(cleaned);

    // Validate against schema
    const { error, value } = checklistResponseSchema.validate(parsed, {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const errorDetails = error.details.map((d) => d.message).join("; ");
      return {
        valid: false,
        error: `Schema validation failed: ${errorDetails}`,
      };
    }

    // Additional validation: ensure no item is missing source_reference
    const invalidItems = value.items.filter(
      (item) =>
        !item.source_reference || item.source_reference.trim().length === 0,
    );

    if (invalidItems.length > 0) {
      return {
        valid: false,
        error: `${invalidItems.length} item(s) missing required source_reference field. Every item must be traceable to the source BRD.`,
      };
    }

    return {
      valid: true,
      data: value,
    };
  } catch (parseError) {
    return {
      valid: false,
      error: `JSON parse error: ${parseError.message}`,
    };
  }
}

/**
 * Generate checklist from BRD text using Gemini
 * Implements retry logic for invalid JSON responses
 *
 * @param {string} brdText - Raw text extracted from BRD
 * @returns {Promise<{items: Array<{description: string, source_reference: string}>}>}
 * @throws {Error} If generation fails after retry
 */
async function generateChecklist(brdText) {
  if (!brdText || brdText.trim().length === 0) {
    throw new Error("BRD text is empty or missing");
  }

  ensureGeminiInitialized();

  const startTime = Date.now();

  try {
    // First attempt: Send BRD text with system instruction
    logger.info("Gemini: Generating checklist (attempt 1/2)");

    const prompt = `${SYSTEM_INSTRUCTION}\n\nBRD/Acceptance Criteria:\n\n${brdText}`;

    logger.debug("Gemini: invoking model.generateContent (attempt 1)", {
      hasGenerateContent: !!(model && model.generateContent),
      isMock:
        model && model.generateContent && model.generateContent._isMockFunction,
    });

    const result = await model.generateContent(prompt);

    // Defensive handling: some mocks or clients may return different shapes.
    // Normalize to a string `responseText` when possible, otherwise treat as empty.
    let responseText = "";

    if (
      result &&
      typeof result.response === "object" &&
      typeof result.response.text === "function"
    ) {
      responseText = result.response.text();
    } else if (result && typeof result.text === "function") {
      responseText = result.text();
    } else if (typeof result === "string") {
      responseText = result;
    } else {
      // Unknown shape - log and treat as empty to trigger retry/validation flow
      logger.warn("Gemini: generateContent returned unexpected shape", {
        result,
      });
      responseText = "";
    }

    logger.debug("Gemini: Response received", {
      length: responseText.length,
      preview: responseText.substring(0, 200),
    });

    // Parse and validate response
    const validation = parseAndValidate(responseText);

    if (validation.valid) {
      const duration = Date.now() - startTime;
      logger.info("Gemini: Checklist generated successfully", {
        itemCount: validation.data.items.length,
        duration,
      });
      return validation.data;
    }

    // First attempt failed - retry with explicit correction
    logger.warn("Gemini: First attempt returned invalid JSON", {
      error: validation.error,
    });

    logger.info("Gemini: Retrying with correction prompt (attempt 2/2)");

    const retryPrompt = `SYSTEM ALERT: Your previous response failed JSON schema validation or contained structural errors.
ERROR DETAILS: ${validation.error}

IMMEDIATE ACTION REQUIRED:
1. Fix the errors mentioned above.
2. Ensure the output is strictly valid JSON without any markdown code fences (e.g. no \`\`\`json).
3. Do NOT include any conversational text, preamble, or explanations. Just output the raw JSON string.

REQUIRED SCHEMA:
{
  "items": [
    {
      "description": "String",
      "source_reference": "String"
    }
  ]
}`;

    logger.debug("Gemini: invoking model.generateContent (attempt 2)", {
      hasGenerateContent: !!(model && model.generateContent),
      isMock:
        model && model.generateContent && model.generateContent._isMockFunction,
    });

    const retryResult = await model.generateContent(retryPrompt);

    // Normalize retry result shapes as well
    let retryText = "";
    if (
      retryResult &&
      typeof retryResult.response === "object" &&
      typeof retryResult.response.text === "function"
    ) {
      retryText = retryResult.response.text();
    } else if (retryResult && typeof retryResult.text === "function") {
      retryText = retryResult.text();
    } else if (typeof retryResult === "string") {
      retryText = retryResult;
    } else {
      logger.warn("Gemini: retry generateContent returned unexpected shape", {
        retryResult,
      });
      retryText = "";
    }

    logger.debug("Gemini: Retry response received", {
      length: retryText.length,
      preview: retryText.substring(0, 200),
    });

    // Parse and validate retry response
    const retryValidation = parseAndValidate(retryText);

    if (retryValidation.valid) {
      const duration = Date.now() - startTime;
      logger.info("Gemini: Checklist generated successfully on retry", {
        itemCount: retryValidation.data.items.length,
        duration,
      });
      return retryValidation.data;
    }

    // Both attempts failed
    logger.error("Gemini: Both attempts failed to produce valid JSON", {
      firstError: validation.error,
      retryError: retryValidation.error,
      duration: Date.now() - startTime,
    });

    throw new Error(
      `Gemini failed to generate valid checklist after 2 attempts. Last error: ${retryValidation.error}`,
    );
  } catch (error) {
    const duration = Date.now() - startTime;
    logger.error("Gemini: Generation failed", {
      error: error.message,
      duration,
    });
    throw error;
  }
}

/**
 * Get the model identifier being used
 * @returns {string} Model name (e.g., "gemini-2.0-flash-exp")
 */
function getModelName() {
  return config.gemini.model;
}

/**
 * Enhance issue description using Gemini 2.5 Flash
 * @param {string} text - The raw issue description
 * @returns {Promise<string>} - The enhanced description
 */
async function enhanceIssueDescription(text) {
  ensureGeminiInitialized();

  const startTime = Date.now();
  logger.info("Gemini: Starting issue description enhancement", {
    textLength: text.length,
  });

  try {
    // Explicitly use gemini-2.5-flash for this quick task
    const flashModel = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

    const prompt = `You are a professional QA engineer. Your task is to enhance the following issue description reported by a business user during User Acceptance Testing (UAT).
    
Make the description clear, professional, and well-structured. Correct any grammar or spelling mistakes.
If applicable, format the output with headers like "Issue Description", "Steps to Reproduce", "Expected Result", and "Actual Result" based on the provided text.

OUTPUT INSTRUCTIONS:
- Return ONLY the enhanced description.
- DO NOT use markdown code fences (like \`\`\` or \`\`\`markdown).
- DO NOT include any conversational preamble or postscript.

Original Issue Description:
${text}`;

    const result = await flashModel.generateContent(prompt);
    const enhancedText = result.response.text().trim();

    // Fallback cleanup in case it returns markdown fences anyway
    const cleanedText = enhancedText
      .replace(/^```(markdown)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    logger.info("Gemini: Enhanced issue description", {
      duration: Date.now() - startTime,
    });
    return cleanedText;
  } catch (error) {
    logger.error("Gemini: Failed to enhance issue description", {
      error: error.message,
    });
    throw error;
  }
}

module.exports = {
  generateChecklist,
  enhanceIssueDescription,
  getModelName,
  initializeGemini,
};

/**
 * Generic freeform generation wrapper.
 * Returns the plain text response from the model, with defensive
 * normalization for different client/mock shapes.
 */
async function generateFreeform(prompt, modelOverride) {
  ensureGeminiInitialized();

  const useModel = modelOverride
    ? genAI.getGenerativeModel({ model: modelOverride })
    : model;

  const result = await useModel.generateContent(prompt);

  if (
    result &&
    typeof result.response === "object" &&
    typeof result.response.text === "function"
  ) {
    return result.response.text();
  }
  if (result && typeof result.text === "function") {
    return result.text();
  }
  if (typeof result === "string") {
    return result;
  }

  // Unknown shape - return empty string to let caller decide how to handle
  return "";
}

// add to exports
module.exports.generateFreeform = generateFreeform;
