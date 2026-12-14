
export default async function handler(req, res) {
  // Nur POST-Anfragen erlauben
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  // API-Key aus Vercel laden
  const key = process.env.OPENAI_API_KEYY;

  if (!key) {
    return res.status(500).json({
      error: "OPENAI_API_KEYY fehlt in Vercel."
    });
  }

  try {
    // Nachrichten überprüfen
    const messages = Array.isArray(req.body?.messages)
      ? req.body.messages
          .filter(message =>
            ["user", "assistant"].includes(message.role) &&
            typeof message.content === "string"
          )
          .slice(-20)
      : [];

    if (messages.length === 0) {
      return res.status(400).json({
        error: "Keine Nachrichten erhalten."
      });
    }

    // OpenAI API aufrufen
    const response = await fetch(
      "https://api.openai.com/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${key}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [
            {
              role: "system",
              content:
                "Du bist XINC.AI, der KI-Assistent von XINC. Antworte hilfreich, intelligent, freundlich und verständlich. Verwende Deutsch, wenn der Nutzer Deutsch schreibt."
            },
            ...messages
          ],
          max_tokens: 1000
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(502).json({
        error: data.error?.message || "OpenAI API Fehler"
      });
    }

    // Antwort an XINC zurückgeben
    return res.status(200).json({
      reply: data.choices?.[0]?.message?.content || ""
    });

  } catch (error) {
    console.error("XINC AI Error:", error);

    return res.status(500).json({
      error: "Interner XINC.AI Fehler."
    });
  }
}
