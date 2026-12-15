
module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "GEMINI_API_KEY fehlt in Vercel."
      });
    }

    const messages = req.body?.messages;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Keine Nachrichten erhalten."
      });
    }

    const systemMessages = messages
      .filter(m => m.role === "system")
      .map(m => m.content)
      .join("\n");

    const contents = messages
      .filter(m =>
        ["user", "assistant", "model"].includes(m.role)
      )
      .map(m => ({
        role: m.role === "assistant" ? "model" : m.role,
        parts: [{
          text: String(m.content || "")
        }]
      }))
      .filter(m => m.parts[0].text.trim());

    if (contents.length === 0) {
      return res.status(400).json({
        error: "Keine gültige Nachricht."
      });
    }

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          ...(systemMessages && {
            systemInstruction: {
              parts: [{ text: systemMessages }]
            }
          }),
          contents,
          generationConfig: {
            maxOutputTokens: 2048
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini API error:", data);
      return res.status(502).json({
        error: data.error?.message || "Gemini API Fehler"
      });
    }

    const answer =
      data.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("");

    if (!answer) {
      return res.status(502).json({
        error: "Gemini hat keine Textantwort geliefert."
      });
    }

    return res.status(200).json({ answer });

  } catch (error) {
    console.error("XINC API error:", error);

    return res.status(500).json({
      error: error.message || "Interner Serverfehler"
    });
  }
};
