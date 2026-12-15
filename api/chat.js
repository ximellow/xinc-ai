
export default async function handler(req, res) {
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

    if (!Array.isArray(messages)) {
      return res.status(400).json({
        error: "Messages müssen angegeben werden."
      });
    }

    // Nachrichten für Gemini vorbereiten
    const contents = messages
      .filter(m =>
        ["user", "assistant"].includes(m.role) &&
        typeof m.content === "string" &&
        m.content.trim()
      )
      .slice(-20)
      .map(m => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content.slice(0, 4000) }]
      }));

    // Gemini darf nicht mit einer Model-Nachricht starten
    while (contents.length && contents[0].role === "model") {
      contents.shift();
    }

    // Auf eine User-Nachricht am Ende achten
    while (contents.length && contents[contents.length - 1].role === "model") {
      contents.pop();
    }

    if (!contents.length) {
      return res.status(400).json({
        error: "Keine gültige Nachricht vorhanden."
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
          systemInstruction: {
            parts: [{
              text: "Du bist XINC.AI, der KI-Assistent von XINC. Antworte hilfreich, klar und freundlich. Antworte auf Deutsch, wenn der Nutzer Deutsch spricht."
            }]
          },
          contents,
          generationConfig: {
            maxOutputTokens: 500
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "Gemini API Fehler."
      });
    }

    const answer = (data.candidates?.[0]?.content?.parts || [])
      .map(part => part.text || "")
      .join("");

    if (!answer) {
      return res.status(502).json({
        error: "Gemini hat keine Antwort zurückgegeben."
      });
    }

    return res.status(200).json({ answer });

  } catch (error) {
    return res.status(500).json({
      error: "Interner XINC.AI Fehler."
    });
  }
}
