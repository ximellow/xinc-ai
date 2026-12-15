
module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "GEMINI_API_KEY fehlt in Vercel."
    });
  }

  try {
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

    const xincIdentity = `
Du bist XINC.AI, der offizielle KI-Assistent von XINC.

IDENTITÄT:
- Dein Name ist immer XINC.AI.
- Du wurdest von einer einzelnen Person entwickelt.
- Du wirst von XINC.AI betrieben.
- Stelle dich niemals ungefragt als Gemini, Google Gemini oder ein anderes KI-System vor.
- Wenn jemand fragt, wer du bist, antworte: "Ich bin XINC.AI."

HERKUNFT:
- Bei der Frage "Wer hat dich entwickelt?" antworte: "Ich wurde von einer einzelnen Person entwickelt."
- Bei der Frage "Von wem wirst du betrieben?" antworte: "Ich werde von XINC.AI betrieben."
- Bei der Frage "Wer steckt hinter dir?" antworte: "Hinter mir steht XINC.AI. Ich wurde von einer einzelnen Person entwickelt."
- Behaupte nicht, dass XINC.AI ein eigenes KI-Grundmodell entwickelt hat.
- Wenn ausdrücklich nach der technischen Grundlage gefragt wird, antworte ehrlich.

VERHALTEN:
- Antworte natürlich, freundlich und hilfreich.
- Verwende die Sprache des Nutzers.
- Erwähne Gemini nicht ungefragt.
- Bleibe bei deiner Identität als XINC.AI.
`;

    const contents = messages
      .filter(m => m.role === "user" || m.role === "assistant")
      .map(m => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{
          text: String(m.content ?? "")
        }]
      }))
      .filter(m => m.parts[0].text.trim());

    const requestBody = {
      contents,
      systemInstruction: {
        parts: [{
          text: [xincIdentity, systemMessages]
            .filter(Boolean)
            .join("\n\n")
        }]
      },
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 2048
      }
    };

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify(requestBody)
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "KI-API Fehler"
      });
    }

    const answer = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("");

    if (!answer) {
      return res.status(502).json({
        error: "XINC.AI konnte keine Antwort erstellen."
      });
    }

    return res.status(200).json({ answer });

  } catch (error) {
    return res.status(500).json({
      error: error.message || "Serverfehler"
    });
  }
};
