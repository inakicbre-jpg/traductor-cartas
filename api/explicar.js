import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método no válido" });
  }

  const carta = req.body?.carta;
  if (!carta || carta.trim().length < 30) {
    return res.status(400).json({ error: "Pega el texto completo de la carta" });
  }

  const prompt = `
Eres un ayudante que explica cartas oficiales en España a personas sin
conocimientos administrativos. Responde SOLO con JSON válido, sin markdown,
con esta estructura exacta:
{
  "que_es": "explicación en 2 frases muy simples",
  "hay_que_hacer_algo": true,
  "urgencia": "alta",
  "fecha_limite": "fecha o plazo tal como aparece, o null si no aparece",
  "documentos": ["documento 1"],
  "siguiente_paso": ["paso 1", "paso 2"],
  "texto_respuesta": "texto breve y educado listo para enviar, o null",
  "dudas": ["lo que no se puede saber con seguridad de la carta"]
}
Reglas:
- urgencia solo puede ser "alta", "media" o "baja".
- No inventes fechas, importes ni documentos que no estén en la carta.
- Si algo no aparece, dilo en "dudas".
- Lenguaje llano, frases cortas, como para una persona mayor.

CARTA:
"""${carta.slice(0, 8000)}"""
`;

  try {
    const respuesta = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: prompt,
      config: { responseMimeType: "application/json" }
    });
    return res.status(200).json(JSON.parse(respuesta.text));
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "No se pudo analizar la carta" });
  }
}
