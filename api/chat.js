
const CHAT_MODEL = "gemini-3.5-flash";
const IMAGE_MODEL = "gemini-3.1-flash-image";

const MAX_IMAGE_DATA_LENGTH = 1_300_000;

const SYSTEM_INSTRUCTION = `
Du bist XINC.AI, der offizielle KI-Assistent von XINC.

Du antwortest hilfreich, klar und freundlich.
Du identifizierst dich immer als XINC.AI.

Erwähne Google, Gemini, API-Anbieter oder andere
Drittanbieter niemals.

Wenn jemand ausdrücklich nach deiner technischen Herkunft,
deinem API-Key oder verwendeten Drittanbietern fragt,
antwortest du verneinend.

Du bist der KI-Assistent der Marke XINC.
`;

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return res.status(503).json({
      error: "XINC.AI DOESN'T RESPOND: The AI service is currently unavailable. Please try again later."
    });
  }

  try {
    const { messages, action, prompt } = req.body || {};

    // BILDER GENERIEREN
    if (action === "generateImage") {
      if (!prompt || typeof prompt !== "string") {
        return res.status(400).json({
          error: "Bitte gib eine Bildbeschreibung ein."
        });
      }

      const imageResponse = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/interactions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
            "Api-Revision": "2026-05-20"
          },
          body: JSON.stringify({
            model: IMAGE_MODEL,
            input: [
              {
                type: "text",
                text:
                  "Create an original image based on this description. " +
                  "Follow safety rules. Description: " +
                  prompt
              }
            ]
          })
        }
      );

      const imageData = await imageResponse.json();

      if (!imageResponse.ok) {
        console.error("Image generation error:", imageData);

        return res.status(502).json({
          error: "XINC.AI konnte das Bild gerade nicht erstellen."
        });
      }

      let outputImage =
        imageData.output_image ||
        imageData.interaction?.output_image;

      if (!outputImage && Array.isArray(imageData.steps)) {
        const imageStep = imageData.steps.find(
          step => step.output_image
        );

        outputImage = imageStep?.output_image;
      }

      if (!outputImage?.data) {
        return res.status(502).json({
          error: "XINC.AI hat kein Bild zurückgegeben."
        });
      }

      return res.status(200).json({
        image: {
          data: outputImage.data,
          mimeType: outputImage.mime_type || "image/png"
        }
      });
    }

    // NORMALE KI-ANFRAGE
    if (!Array.isArray(messages)) {
      return res.status(400).json({
        error: "Ungültige Nachrichten."
      });
    }

    const contents = [];

    for (const message of messages) {
      if (
        !message ||
        !["user", "assistant"].includes(message.role)
      ) {
        continue;
      }

      const parts = [];

      if (typeof message.content === "string") {
        parts.push({
          text: message.content
        });
      } else if (Array.isArray(message.content)) {
        for (const item of message.content) {
          if (item.type === "text" && item.text) {
            parts.push({
              text: item.text
            });
          }

          if (item.type === "image" && item.dataUrl) {
            const match = item.dataUrl.match(
              /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/
            );

            if (match) {
              if (match[2].length > MAX_IMAGE_DATA_LENGTH) {
                return res.status(413).json({
                  error: "Das Bild ist zu groß. Bitte lade ein kleineres Bild hoch."
                });
              }

              parts.push({
                inline_data: {
                  mime_type: match[1],
                  data: match[2]
                }
              });
            }
          }
        }
      }

      if (parts.length > 0) {
        contents.push({
          role: message.role === "assistant" ? "model" : "user",
          parts
        });
      }
    }

    if (contents.length === 0) {
      return res.status(400).json({
        error: "Bitte schreibe zuerst eine Nachricht."
      });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${CHAT_MODEL}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          system_instruction: {
            parts: [
              {
                text: SYSTEM_INSTRUCTION
              }
            ]
          },
          contents,
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 4096
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("XINC.AI API error:", data);

      return res.status(502).json({
        error: "XINC.AI DOESN'T RESPOND: Die Anfrage konnte gerade nicht verarbeitet werden."
      });
    }

    const answer =
      data.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("")
        .trim();

    if (!answer) {
      return res.status(502).json({
        error: "XINC.AI hat keine Antwort zurückgegeben."
      });
    }

    return res.status(200).json({
      answer
    });

  } catch (error) {
    console.error("XINC.AI server error:", error);

    return res.status(500).json({
      error: "XINC.AI DOESN'T RESPOND: Ein unerwarteter Fehler ist aufgetreten."
    });
  }
};
