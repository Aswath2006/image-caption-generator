export default async function handler(req, res) {
  // Only allow POST requests
  if (req.method !== 'POST') {
    return res.status(405).json({ error: { message: 'Method Not Allowed. Use POST.' } });
  }

  const { image, tone } = req.body;

  if (!image || !image.base64 || !image.type) {
    return res.status(400).json({ error: { message: 'Invalid request: image object with base64 and type is required.' } });
  }

  // Use Gemini API Key from env, body, or authorization header
  const geminiApiKey = process.env.GEMINI_API_KEY || req.body?.token || req.headers?.authorization?.replace('Bearer ', '') || '';

  // Build the tone-specific prompt
  const toneGuide = {
    descriptive:    "factual, clear, and precise — describe what is literally visible",
    poetic:         "lyrical, evocative, and metaphorical — paint with words",
    social:         "catchy, fun, emoji-friendly, and great for Instagram, TikTok or Twitter",
    professional:   "formal, polished, and suitable for business, portfolio or editorial use",
    storytelling:   "narrative style — as if opening an immersive short story or scene",
    minimal:        "ultra-concise, 5–10 words max per caption, sharp and impactful",
  };

  const prompt = `You are an expert AI image caption generator. Analyze the uploaded image carefully and generate exactly 5 diverse, high-quality captions.

Tone style: ${toneGuide[tone || 'descriptive']}

Also extract:
- Scene description (concise description of the environment)
- Mood/emotion (e.g., serene, energetic, nostalgic, mysterious, cozy)
- 3–6 key visible objects or subjects

Respond ONLY with valid JSON matching this exact structure (do not wrap in markdown or backticks):
{
  "captions": [
    "Caption one here",
    "Caption two here",
    "Caption three here",
    "Caption four here",
    "Caption five here"
  ],
  "scene": "scene description",
  "mood": "mood description",
  "objects": ["object1", "object2", "object3"]
}`;

  try {
    const models = ["gemini-1.5-flash", "gemini-2.0-flash", "gemini-flash-latest"];
    let lastError = null;
    let result = null;

    for (const model of models) {
      try {
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiApiKey}`;

        const response = await fetch(geminiUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  {
                    inline_data: {
                      mime_type: image.type,
                      data: image.base64
                    }
                  }
                ]
              }
            ],
            generationConfig: {
              response_mime_type: "application/json"
            }
          })
        });

        if (!response.ok) {
          const err = await response.json().catch(() => ({}));
          const msg = err?.error?.message || `Gemini API (${model}) responded with status ${response.status}`;
          lastError = new Error(msg);
          // If high demand or overloaded, try next model
          continue;
        }

        const data = await response.json();
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';

        if (!rawText) {
          throw new Error(`No caption generated from Gemini (${model}).`);
        }

        const clean = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
        result = JSON.parse(clean);
        break;
      } catch (e) {
        lastError = e;
      }
    }

    if (!result) {
      throw lastError || new Error("Failed to generate captions. Please check your API key or try again.");
    }

    return res.status(200).json(result);
  } catch (err) {
    console.error('Caption generation error:', err);
    return res.status(500).json({
      error: { message: err.message || 'An unexpected error occurred during caption generation.' }
    });
  }
}
