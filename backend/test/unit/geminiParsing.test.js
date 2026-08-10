/**
 * Unit Tests for Gemini Response Parsing and Validation (Prompt 9)
 * Tests parsing of valid JSON, malformed JSON, JSON wrapped in markdown fences,
 * and JSON missing required fields
 *
 * CRITICAL: Gemini is high hallucination-risk - defensive parsing is essential
 */

// Mock Google Generative AI and logger before requiring modules
jest.mock("@google/generative-ai", () => ({
  GoogleGenerativeAI: jest.fn(),
}));
jest.mock("../../src/utils/logger", () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
}));

const geminiService = require("../../src/services/geminiService");
const { GoogleGenerativeAI } = require("@google/generative-ai");

describe("Gemini Response Parsing (Prompt 9)", () => {
  let mockGenerateContent;

  beforeEach(() => {
    jest.clearAllMocks();

    // Setup mock for GoogleGenerativeAI
    mockGenerateContent = jest.fn();
    GoogleGenerativeAI.mockImplementation(() => ({
      getGenerativeModel: jest.fn().mockReturnValue({
        generateContent: mockGenerateContent,
      }),
    }));
  });

  describe("Issue description enhancement", () => {
    test("should initialize Gemini before enhancing an issue description", async () => {
      const enhancedText = "Enhanced issue description";
      const mockGenerateContent = jest.fn().mockResolvedValue({
        response: {
          text: () => enhancedText,
        },
      });

      GoogleGenerativeAI.mockImplementation(() => ({
        getGenerativeModel: jest.fn().mockReturnValue({
          generateContent: mockGenerateContent,
        }),
      }));

      const result = await geminiService.enhanceIssueDescription(
        "Original issue description",
      );

      expect(result).toBe(enhancedText);
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    });
  });

  describe("Valid JSON Responses", () => {
    test("should parse clean, valid JSON response", async () => {
      const validResponse = {
        items: [
          {
            description: "Verify user can log in with valid credentials",
            source_reference: "AC-001: User Authentication",
          },
          {
            description: "Verify password reset email is sent",
            source_reference: "AC-002: Password Recovery",
          },
        ],
      };

      mockGenerateContent.mockResolvedValue({
        response: {
          text: () => JSON.stringify(validResponse),
        },
      });

      const result = await geminiService.generateChecklist("Test BRD text");

      expect(result).toEqual(validResponse);
      expect(result.items).toHaveLength(2);
      expect(result.items[0]).toHaveProperty("description");
      expect(result.items[0]).toHaveProperty("source_reference");
    });

    test("should parse response with multiple items", async () => {
      const validResponse = {
        items: Array.from({ length: 10 }, (_, i) => ({
          description: `Test action ${i + 1}`,
          source_reference: `Section ${i + 1}`,
        })),
      };

      mockGenerateContent.mockResolvedValue({
        response: {
          text: () => JSON.stringify(validResponse),
        },
      });

      const result = await geminiService.generateChecklist("Detailed BRD");

      expect(result.items).toHaveLength(10);
      result.items.forEach((item, i) => {
        expect(item.description).toBe(`Test action ${i + 1}`);
        expect(item.source_reference).toBe(`Section ${i + 1}`);
      });
    });

    test("should handle response with whitespace in field values", async () => {
      const validResponse = {
        items: [
          {
            description: "  Verify user can log in  ",
            source_reference: "  AC-001  ",
          },
        ],
      };

      mockGenerateContent.mockResolvedValue({
        response: {
          text: () => JSON.stringify(validResponse),
        },
      });

      const result = await geminiService.generateChecklist("Test BRD");

      // Joi validation should trim whitespace
      expect(result.items[0].description.trim()).toBeTruthy();
      expect(result.items[0].source_reference.trim()).toBeTruthy();
    });
  });

  describe("JSON Wrapped in Markdown Fences", () => {
    test("should strip ```json fences and parse", async () => {
      const validJson = {
        items: [
          {
            description: "Test login functionality",
            source_reference: "Requirement 3.1",
          },
        ],
      };

      const wrappedResponse = `\`\`\`json
${JSON.stringify(validJson, null, 2)}
\`\`\``;

      mockGenerateContent.mockResolvedValue({
        response: {
          text: () => wrappedResponse,
        },
      });

      const result = await geminiService.generateChecklist("Test BRD");

      expect(result).toEqual(validJson);
      expect(result.items[0].description).toBe("Test login functionality");
    });

    test("should strip plain ``` fences (without json tag)", async () => {
      const validJson = {
        items: [
          {
            description: "Test feature",
            source_reference: "Section 2",
          },
        ],
      };

      const wrappedResponse = `\`\`\`
${JSON.stringify(validJson)}
\`\`\``;

      mockGenerateContent.mockResolvedValue({
        response: {
          text: () => wrappedResponse,
        },
      });

      const result = await geminiService.generateChecklist("Test BRD");

      expect(result).toEqual(validJson);
    });

    test("should handle fences with extra whitespace", async () => {
      const validJson = {
        items: [
          {
            description: "Test action",
            source_reference: "Ref 1",
          },
        ],
      };

      const wrappedResponse = `   \`\`\`json   
${JSON.stringify(validJson)}
   \`\`\`   `;

      mockGenerateContent.mockResolvedValue({
        response: {
          text: () => wrappedResponse,
        },
      });

      const result = await geminiService.generateChecklist("Test BRD");

      expect(result).toEqual(validJson);
    });
  });

  describe("Malformed JSON Responses", () => {
    test("should retry and succeed on second attempt after malformed first response", async () => {
      const validJson = {
        items: [
          {
            description: "Valid test",
            source_reference: "Valid ref",
          },
        ],
      };

      // First call returns invalid JSON, second call returns valid
      mockGenerateContent
        .mockResolvedValueOnce({
          response: {
            text: () =>
              '{ "items": [ { "description": "Missing closing brace" }',
          },
        })
        .mockResolvedValueOnce({
          response: {
            text: () => JSON.stringify(validJson),
          },
        });

      const result = await geminiService.generateChecklist("Test BRD");

      expect(result).toEqual(validJson);
      expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    });

    test("should throw error if both attempts return malformed JSON", async () => {
      mockGenerateContent
        .mockResolvedValueOnce({
          response: {
            text: () => "{ invalid json",
          },
        })
        .mockResolvedValueOnce({
          response: {
            text: () => "{ still invalid",
          },
        });

      await expect(geminiService.generateChecklist("Test BRD")).rejects.toThrow(
        /failed to generate valid checklist after 2 attempts/,
      );

      expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    });

    test("should handle JSON with trailing commas", async () => {
      // This is technically invalid JSON but common error
      const malformedJson = `{
        "items": [
          {
            "description": "Test",
            "source_reference": "Ref",
          }
        ]
      }`;

      const validJson = {
        items: [
          {
            description: "Fixed test",
            source_reference: "Fixed ref",
          },
        ],
      };

      mockGenerateContent
        .mockResolvedValueOnce({
          response: {
            text: () => malformedJson,
          },
        })
        .mockResolvedValueOnce({
          response: {
            text: () => JSON.stringify(validJson),
          },
        });

      const result = await geminiService.generateChecklist("Test BRD");

      expect(result).toEqual(validJson);
      expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    });
  });

  describe("JSON Missing Required Fields", () => {
    test("should reject JSON missing items array", async () => {
      const invalidJson = {
        checklist: [], // Wrong field name
      };

      const validJson = {
        items: [
          {
            description: "Corrected item",
            source_reference: "Corrected ref",
          },
        ],
      };

      mockGenerateContent
        .mockResolvedValueOnce({
          response: {
            text: () => JSON.stringify(invalidJson),
          },
        })
        .mockResolvedValueOnce({
          response: {
            text: () => JSON.stringify(validJson),
          },
        });

      const result = await geminiService.generateChecklist("Test BRD");

      expect(result).toEqual(validJson);
      expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    });

    test("should reject item missing description field", async () => {
      const invalidJson = {
        items: [
          {
            source_reference: "Ref only",
            // description missing
          },
        ],
      };

      const validJson = {
        items: [
          {
            description: "Added description",
            source_reference: "Ref with description",
          },
        ],
      };

      mockGenerateContent
        .mockResolvedValueOnce({
          response: {
            text: () => JSON.stringify(invalidJson),
          },
        })
        .mockResolvedValueOnce({
          response: {
            text: () => JSON.stringify(validJson),
          },
        });

      const result = await geminiService.generateChecklist("Test BRD");

      expect(result).toEqual(validJson);
      expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    });

    test("should reject item missing source_reference field (CRITICAL for traceability)", async () => {
      const invalidJson = {
        items: [
          {
            description: "Test without source",
            // source_reference missing - CRITICAL violation
          },
        ],
      };

      const validJson = {
        items: [
          {
            description: "Test with source",
            source_reference: "Added source reference",
          },
        ],
      };

      mockGenerateContent
        .mockResolvedValueOnce({
          response: {
            text: () => JSON.stringify(invalidJson),
          },
        })
        .mockResolvedValueOnce({
          response: {
            text: () => JSON.stringify(validJson),
          },
        });

      const result = await geminiService.generateChecklist("Test BRD");

      expect(result).toEqual(validJson);
      expect(result.items[0].source_reference).toBeTruthy();
      expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    });

    test("should reject item with empty description", async () => {
      const invalidJson = {
        items: [
          {
            description: "",
            source_reference: "Valid ref",
          },
        ],
      };

      const validJson = {
        items: [
          {
            description: "Non-empty description",
            source_reference: "Valid ref",
          },
        ],
      };

      mockGenerateContent
        .mockResolvedValueOnce({
          response: {
            text: () => JSON.stringify(invalidJson),
          },
        })
        .mockResolvedValueOnce({
          response: {
            text: () => JSON.stringify(validJson),
          },
        });

      const result = await geminiService.generateChecklist("Test BRD");

      expect(result.items[0].description.length).toBeGreaterThan(0);
      expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    });

    test("should reject item with empty source_reference", async () => {
      const invalidJson = {
        items: [
          {
            description: "Valid description",
            source_reference: "   ", // Whitespace only
          },
        ],
      };

      const validJson = {
        items: [
          {
            description: "Valid description",
            source_reference: "Non-empty reference",
          },
        ],
      };

      mockGenerateContent
        .mockResolvedValueOnce({
          response: {
            text: () => JSON.stringify(invalidJson),
          },
        })
        .mockResolvedValueOnce({
          response: {
            text: () => JSON.stringify(validJson),
          },
        });

      const result = await geminiService.generateChecklist("Test BRD");

      expect(result.items[0].source_reference.trim().length).toBeGreaterThan(0);
      expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    });

    test("should reject empty items array", async () => {
      const invalidJson = {
        items: [], // No items generated
      };

      const validJson = {
        items: [
          {
            description: "At least one item",
            source_reference: "At least one ref",
          },
        ],
      };

      mockGenerateContent
        .mockResolvedValueOnce({
          response: {
            text: () => JSON.stringify(invalidJson),
          },
        })
        .mockResolvedValueOnce({
          response: {
            text: () => JSON.stringify(validJson),
          },
        });

      const result = await geminiService.generateChecklist("Test BRD");

      expect(result.items.length).toBeGreaterThan(0);
      expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    });

    test("should reject mixed valid/invalid items in array", async () => {
      const invalidJson = {
        items: [
          {
            description: "Valid item",
            source_reference: "Valid ref",
          },
          {
            description: "Invalid item",
            // source_reference missing
          },
        ],
      };

      const validJson = {
        items: [
          {
            description: "Valid item 1",
            source_reference: "Valid ref 1",
          },
          {
            description: "Valid item 2",
            source_reference: "Valid ref 2",
          },
        ],
      };

      mockGenerateContent
        .mockResolvedValueOnce({
          response: {
            text: () => JSON.stringify(invalidJson),
          },
        })
        .mockResolvedValueOnce({
          response: {
            text: () => JSON.stringify(validJson),
          },
        });

      const result = await geminiService.generateChecklist("Test BRD");

      // All items should be valid
      result.items.forEach((item) => {
        expect(item.description).toBeTruthy();
        expect(item.source_reference).toBeTruthy();
      });
      expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    });
  });

  describe("Edge Cases and Error Handling", () => {
    test("should throw error if BRD text is empty", async () => {
      await expect(geminiService.generateChecklist("")).rejects.toThrow(
        /BRD text is empty or missing/,
      );

      expect(mockGenerateContent).not.toHaveBeenCalled();
    });

    test("should throw error if BRD text is null", async () => {
      await expect(geminiService.generateChecklist(null)).rejects.toThrow(
        /BRD text is empty or missing/,
      );

      expect(mockGenerateContent).not.toHaveBeenCalled();
    });

    test("should throw error if BRD text is only whitespace", async () => {
      await expect(
        geminiService.generateChecklist("   \n  \t  "),
      ).rejects.toThrow(/BRD text is empty or missing/);

      expect(mockGenerateContent).not.toHaveBeenCalled();
    });

    test("should handle Gemini API errors", async () => {
      mockGenerateContent.mockRejectedValue(
        new Error("Gemini API rate limit exceeded"),
      );

      await expect(geminiService.generateChecklist("Test BRD")).rejects.toThrow(
        /Gemini API rate limit exceeded/,
      );

      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    });

    test("should handle response with extra unknown fields (should be stripped)", async () => {
      const responseWithExtraFields = {
        items: [
          {
            description: "Valid description",
            source_reference: "Valid ref",
            extra_field: "Should be stripped",
            another_extra: 123,
          },
        ],
        metadata: "Should be stripped",
      };

      mockGenerateContent.mockResolvedValue({
        response: {
          text: () => JSON.stringify(responseWithExtraFields),
        },
      });

      const result = await geminiService.generateChecklist("Test BRD");

      // Joi stripUnknown should remove extra fields
      expect(result.items[0]).toHaveProperty("description");
      expect(result.items[0]).toHaveProperty("source_reference");
      expect(result.items[0]).not.toHaveProperty("extra_field");
      expect(result).not.toHaveProperty("metadata");
    });

    test("should handle conversational preamble before JSON", async () => {
      const validJson = {
        items: [
          {
            description: "Test item",
            source_reference: "Test ref",
          },
        ],
      };

      const responseWithPreamble = `Here's the checklist you requested:

\`\`\`json
${JSON.stringify(validJson)}
\`\`\`

Let me know if you need any changes!`;

      mockGenerateContent.mockResolvedValue({
        response: {
          text: () => responseWithPreamble,
        },
      });

      const result = await geminiService.generateChecklist("Test BRD");

      expect(result).toEqual(validJson);
    });
  });

  describe("Retry Logic", () => {
    test("should include error details in retry prompt", async () => {
      const invalidJson = {
        items: [{ description: "Missing source_reference" }],
      };

      const validJson = {
        items: [
          {
            description: "Fixed item",
            source_reference: "Added ref",
          },
        ],
      };

      mockGenerateContent
        .mockResolvedValueOnce({
          response: {
            text: () => JSON.stringify(invalidJson),
          },
        })
        .mockResolvedValueOnce({
          response: {
            text: () => JSON.stringify(validJson),
          },
        });

      await geminiService.generateChecklist("Test BRD");

      // Second call should include error correction prompt
      expect(mockGenerateContent).toHaveBeenCalledTimes(2);
      const retryPrompt = mockGenerateContent.mock.calls[1][0];
      expect(retryPrompt).toMatch(/ERROR DETAILS/);
      expect(retryPrompt).toMatch(/source_reference/);
    });
  });
});
