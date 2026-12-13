
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "OpenAI API key is missing"
    });
  }

  try {
    const { message, history = [], language = "de" } = req.body || {};

    if (!message) {
      return res.status(400).json({
        error: "Message is required"
      });
    }

    const messages = [
      {
        role: "system",
        content: `You are XINC.AI, a helpful AI assistant. Reply in the user's language (${language}).`
      },
      ...history
        .filter(m => ["user", "assistant"].includes(m.role))
        .map(m => ({
          role: m.role,
          content: m.content
        })),
      {
        role: "user",
        content: message
      }
    ];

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
          input: messages
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(500).json({
        error: data.error?.message || "AI request failed"
      });
    }

    return res.status(200).json({
      reply: data.output_text || "No response received."
    });

  } catch (error) {
    return res.status(500).json({
      error: "Server error"
    });
  }
}
