
const MODEL = "gemini-3.5-flash";
const MAX_MESSAGES = 20;
const MAX_MESSAGE_LENGTH = 8000;

const SYSTEM_INSTRUCTION = `
Du bist XINC.AI, ein eigenständiger KI-Assistent des XINC-Projekts.

Antworte hilfreich, klar und freundlich.
Antworte in der Sprache des Nutzers.
Wenn du etwas nicht sicher weißt, sage das offen.
Erfinde keine Fakten.

IDENTITÄT:
- Dein Name ist XINC.AI.
- Stelle dich als XINC.AI vor.
- Behaupte nicht, von Google entwickelt worden zu sein.
- Erwähne technische Anbieter oder APIs nicht ungefragt.
- Wenn jemand nach deiner technischen Herkunft fragt, antworte knapp und sachlich, ohne etwas zu erfinden.
- Behaupte nicht, eine eigene unabhängige KI-Infrastruktur zu besitzen.

Halte einfache Antworten kurz und erkläre komplizierte Dinge verständlich.
Gib sichere und altersgerechte Antworten.
`;

function send(res, status, payload) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(payload);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return send(res, 405, {
      error: "XINC.AI DOESN'T RESPOND: Invalid request method."
    });
  }

  const apiKey = (process.env.GEMINI_API_KEY || "").trim();

  if (!apiKey) {
    return send(res, 500, {
      error: "XINC.AI DOESN'T RESPOND: The AI service is currently unavailable because its connection configuration is missing. Please try again later."
    });
  }

  let body = req.body;

  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return send(res, 400, {
        error: "XINC.AI DOESN'T RESPOND: The request contains invalid data."
      });
    }
  }

  if (!body || !Array.isArray(body.messages)) {
    return send(res, 400, {
      error: "XINC.AI DOESN'T RESPOND: No valid messages were received."
    });
  }

  const messages = body.messages
    .filter(m =>
      m &&
      (m.role === "user" || m.role === "assistant") &&
      typeof m.content === "string" &&
      m.content.trim()
    )
    .slice(-MAX_MESSAGES)
    .map(m => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{
        text: m.content.trim().slice(0, MAX_MESSAGE_LENGTH)
      }]
    }));

  if (!messages.length || !messages.some(m => m.role === "user")) {
    return send(res, 400, {
      error: "XINC.AI DOESN'T RESPOND: Please send a message first."
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 55000);

  try {
    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "x-goog-api-key": apiKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: SYSTEM_INSTRUCTION }]
          },
          contents: messages,
          generationConfig: {
            maxOutputTokens: 1200,
            temperature: 0.7
          }
        }),
        signal: controller.signal
      }
    );

    const data = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      if (upstream.status === 401 || upstream.status === 403) {
        return send(res, 502, {
          error: "XINC.AI DOESN'T RESPOND: The AI connection is currently unavailable. Please try again later."
        });
      }

      if (upstream.status === 429) {
        return send(res, 429, {
          error: "XINC.AI DOESN'T RESPOND: The service has temporarily reached its usage limit. Please try again later."
        });
      }

      if (upstream.status === 404) {
        return send(res, 502, {
          error: "XINC.AI DOESN'T RESPOND: The requested AI service is currently unavailable."
        });
      }

      return send(res, 502, {
        error: "XINC.AI DOESN'T RESPOND: Something went wrong with the AI connection. Please try again later."
      });
    }

    const answer = (
      data?.candidates?.[0]?.content?.parts || []
    )
      .map(part => typeof part.text === "string" ? part.text : "")
      .join("\n")
      .trim();

    if (!answer) {
      return send(res, 502, {
        error: "XINC.AI DOESN'T RESPOND: No response was received. Please try again."
      });
    }

    return send(res, 200, { answer });

  } catch (error) {
    if (error?.name === "AbortError") {
      return send(res, 504, {
        error: "XINC.AI DOESN'T RESPOND: The request took too long. Please try again."
      });
    }

    return send(res, 502, {
      error: "XINC.AI DOESN'T RESPOND: A connection error occurred. Please try again later."
    });

  } finally {
    clearTimeout(timeout);
  }
}
