export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Nur POST-Anfragen erlaubt."
    });
  }

  const apiKey =
    process.env.OPENAI_API_KEY ||
    process.env.OPENAI_API_KEYY;

  if (!apiKey) {
    return res.status(500).json({
      error: "OPENAI_API_KEY fehlt in Vercel."
    });
  }

  try {
    const messages = req.body?.messages;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Keine Nachrichten erhalten."
      });
    }

    const input = messages
      .filter(m =>
        ["user", "assistant"].includes(m.role) &&
        typeof m.content === "string"
      )
      .slice(-20)
      .map(m => ({
        role: m.role,
        content: m.content
      }));

    const response = await fetch(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: "gpt-4.1-mini",
          instructions: "Du bist XINC.AI, ein hilfreicher KI-Assistent. Antworte auf Deutsch, wenn der Nutzer Deutsch schreibt.",
          input
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("OpenAI API Error:", data);
      return res.status(response.status).json({
        error: data.error?.message || "OpenAI-Anfrage fehlgeschlagen."
      });
    }

    const reply = (data.output || [])
      .flatMap(item => item.content || [])
      .filter(item => item.type === "output_text")
      .map(item => item.text)
      .join("\n");

    return res.status(200).json({
      reply: reply || "Ich konnte leider keine Antwort erstellen."
    });

  } catch (error) {
    console.error("XINC Error:", error);

    return res.status(500).json({
      error: "Interner XINC-Serverfehler."
    });
  }
}
