import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método no válido" });
  }

  const carta = req.body?.carta || "";
  const imagen = req.body?.imagen;
  const imagenTipo = req.body?.imagenTipo || "image/jpeg";
  const idioma = req.body?.idioma || "español";
  if (!imagen && carta.trim().length < 30) {
    return res.status(400).json({ error: "Sube una foto o pega el texto de la carta" });
  }
  if (imagen && imagen.length > 4000000) {
    return res.status(400).json({ error: "La foto pesa demasiado, prueba con otra" });
  }

  const prompt = `
Si te envío una imagen o un PDF, primero lee todo el texto de la carta. Si está borroso o cortado y no se lee una parte importante, dilo en "dudas".
Escribe TODOS los valores del JSON en ${idioma}, excepto "texto_respuesta", que debe ir siempre en español formal, porque es el texto para enviar a la administración española. La urgencia sigue siendo "alta", "media" o "baja" tal cual.

Eres un ayudante que explica cartas oficiales en España a personas sin
conocimientos administrativos. Responde SOLO con JSON válido, sin markdown,
con esta estructura exacta:
{
  "que_es": "explicación en 2 frases muy simples",
  "hay_que_hacer_algo": true,
  "urgencia": "alta",
  "fecha_limite": "fecha o plazo tal como aparece, o null si no aparece",
  "fecha_limite_iso": "fecha límite en formato AAAA-MM-DD solo si se puede calcular con seguridad a partir de la carta y de la fecha de hoy que te doy abajo, o null",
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

${carta ? `Fecha de hoy: ${new Date().toISOString().slice(0,10)}. Úsala solo para calcular fecha_limite_iso si la carta da un plazo en días.
CARTA EN TEXTO:\n"""${carta.slice(0, 8000)}"""` : "La carta va en la imagen adjunta."}
`;

  const partes = [{ text: prompt }];
  if (imagen) {
    partes.push({ inlineData: { mimeType: imagenTipo, data: imagen } });
  }
  const modelos = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];
  let ultimoError = null;
  for (const modelo of modelos) {
    try {
      const respuesta = await ai.models.generateContent({
        model: modelo,
        contents: partes,
        config: { responseMimeType: "application/json" }
      });
      return res.status(200).json(JSON.parse(respuesta.text));
    } catch (e) {
      console.error(modelo, e);
      ultimoError = e;
    }
  }
  const mensaje = String(ultimoError?.message || ultimoError || "");
  if (mensaje.includes("RESOURCE_EXHAUSTED") || mensaje.includes("429") || mensaje.toLowerCase().includes("quota")) {
    return res.status(429).json({ error: "se ha alcanzado el límite gratuito de la IA. Prueba dentro de un rato" });
  }
  if (mensaje.includes("API_KEY") || mensaje.includes("API key") || mensaje.includes("403")) {
    return res.status(500).json({ error: "la clave de la IA no es válida o no tiene permiso. Revisa GEMINI_API_KEY en Vercel" });
  }
  return res.status(500).json({ error: "Google respondió: " + mensaje.slice(0, 220) });
}
