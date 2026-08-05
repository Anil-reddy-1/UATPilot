/**
 * Gemini AI Service
 * Converts BRD/AC text into business-readable UAT checklists
 * 
 * High hallucination-risk module - uses defensive prompt design and validation
 */

const { GoogleGenerativeAI } = require('@google/generative-ai');
const Joi = require('joi');
const config = require('../config/env');
const logger = require('../utils/logger');

/**
 * EXACT prompt template as specified in Prompt 9
 * DO NOT paraphrase or modify this instruction
 */
const SYSTEM_INSTRUCTION = `You are converting a technical Business Requirement Document / Acceptance Criteria into a checklist for NON-technical business users to manually verify. Rules: (1) Each checklist item must be a single, concrete, yes/no-verifiable action a business user can perform without technical knowledge. (2) Do not include implementation details, code, or technical jargon. (3) Each item must include a \`source_reference\` field: a short quote or clause identifier from the original text that this item is derived from — if you cannot point to a specific source clause, do not invent the item. (4) Return ONLY valid JSON matching this schema, no markdown fences, no preamble: { "items": [ { "description": string, "source_reference": string } ] }`;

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
      })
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
    throw new Error('GEMINI_API_KEY not configured in environment variables');
  }

  genAI = new GoogleGenerativeAI(config.gemini.apiKey);
  model = genAI.getGenerativeModel({
    model: config.gemini.model,
  });

  logger.info('Gemini AI initialized', { model: config.gemini.model });
}

/**
 * Strip markdown code fences from response
 * Gemini sometimes returns ```json ... ``` despite instructions
 */
function stripCodeFences(text) {
  // Remove ```json ... ``` or ``` ... ```
  const stripped = text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/, '')
    .replace(/\s*```$/, '')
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
      const errorDetails = error.details.map((d) => d.message).join('; ');
      return {
        valid: false,
        error: `Schema validation failed: ${errorDetails}`,
      };
    }

    // Additional validation: ensure no item is missing source_reference
    const invalidItems = value.items.filter(
      (item) => !item.source_reference || item.source_reference.trim().length === 0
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
    throw new Error('BRD text is empty or missing');
  }

  // Initialize Gemini if not already done
  if (!model) {
    initializeGemini();
  }

  const startTime = Date.now();

  try {
    // First attempt: Send BRD text with system instruction
    logger.info('Gemini: Generating checklist (attempt 1/2)');

    const prompt = `${SYSTEM_INSTRUCTION}\n\nBRD/Acceptance Criteria:\n\n${brdText}`;
    
    const result = await model.generateContent(prompt);
    const response = result.response;
    const responseText = response.text();

    logger.debug('Gemini: Response received', {
      length: responseText.length,
      preview: responseText.substring(0, 200),
    });

    // Parse and validate response
    const validation = parseAndValidate(responseText);

    if (validation.valid) {
      const duration = Date.now() - startTime;
      logger.info('Gemini: Checklist generated successfully', {
        itemCount: validation.data.items.length,
        duration,
      });
      return validation.data;
    }

    // First attempt failed - retry with explicit correction
    logger.warn('Gemini: First attempt returned invalid JSON', {
      error: validation.error,
    });

    logger.info('Gemini: Retrying with correction prompt (attempt 2/2)');

    const retryPrompt = `Your last response was not valid JSON. ${validation.error}. Please return ONLY the JSON object matching this exact schema, with no markdown fences, no preamble, no explanation: { "items": [ { "description": string, "source_reference": string } ] }`;

    const retryResult = await model.generateContent(retryPrompt);
    const retryResponse = retryResult.response;
    const retryText = retryResponse.text();

    logger.debug('Gemini: Retry response received', {
      length: retryText.length,
      preview: retryText.substring(0, 200),
    });

    // Parse and validate retry response
    const retryValidation = parseAndValidate(retryText);

    if (retryValidation.valid) {
      const duration = Date.now() - startTime;
      logger.info('Gemini: Checklist generated successfully on retry', {
        itemCount: retryValidation.data.items.length,
        duration,
      });
      return retryValidation.data;
    }

    // Both attempts failed
    logger.error('Gemini: Both attempts failed to produce valid JSON', {
      firstError: validation.error,
      retryError: retryValidation.error,
      duration: Date.now() - startTime,
    });

    throw new Error(
      `Gemini failed to generate valid checklist after 2 attempts. Last error: ${retryValidation.error}`
    );
  } catch (error) {
    const duration = Date.now() - startTime;
    logger.error('Gemini: Generation failed', {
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

module.exports = {
  generateChecklist,
  getModelName,
  initializeGemini,
};
