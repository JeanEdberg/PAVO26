// 7POLLITOS - PAVO · Lectura de hojas de pesaje con un modelo de visión.
// Recibe { imagen: "data:image/...;base64,..." } y devuelve
// { filas: [{ peso, cantidad }], total_peso_kg, total_aves }.
//
// Publicar:  supabase functions deploy leer-pesos
// Gemini:    supabase secrets set GEMINI_API_KEY=AIza...
//            (opcional) supabase secrets set GEMINI_MODELO=gemini-2.5-flash
// OpenAI:    supabase secrets set OPENAI_API_KEY=sk-...   (alternativa, si no hay Gemini)

const PROMPT = `Eres un asistente experto en digitalización de hojas de pesaje manuscritas del sector avícola (pavos).
Analiza la imagen y extrae ÚNICAMENTE las filas válidas con peso y cantidad.
Devuelve exclusivamente un objeto JSON con esta forma exacta:
{"filas":[{"peso":14.7,"cantidad":2}],"total_peso_kg":14.7,"total_aves":2}

Reglas:
1. Cada fila manuscrita tiene el formato "[PESO] x [CANTIDAD]", por ejemplo "14.7 x 2".
   - El número a la izquierda de la "x" es el peso total del grupo en kilogramos (decimal con punto).
   - El número a la derecha es la cantidad de aves de ese grupo (entero, normalmente 1 o 2).
   - No multipliques el peso por la cantidad: el peso de la izquierda ya es el total del grupo.
2. Ignora las filas tachadas, con garabatos o anuladas, las marcas de verificación, las líneas
   divisorias y cualquier texto o logo que no sea de la hoja.
3. Si un peso de tres dígitos no tiene el punto visible (por ejemplo "147"), interprétalo como 14.7.
4. No inventes filas ni redondees números: copia lo que se ve.
5. Si no hay filas válidas devuelve {"filas":[],"total_peso_kg":0,"total_aves":0}.`;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

function json(cuerpo: unknown, status = 200) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' }
  });
}

function partirImagen(imagen: string) {
  const partes = /^data:([^;]+);base64,(.+)$/s.exec(imagen);
  if (!partes) return null;
  return { mime: partes[1], base64: partes[2] };
}

function limpiarJson(texto: string) {
  return texto.replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '').trim();
}

// Gemini (Google AI Studio). La clave viaja en la cabecera, no en la URL.
async function leerConGemini(imagen: { mime: string; base64: string }, apiKey: string) {
  const modelo = Deno.env.get('GEMINI_MODELO') || 'gemini-2.5-flash';
  const respuesta = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: PROMPT }] },
        contents: [{
          role: 'user',
          parts: [
            { text: 'Extrae las filas de peso de esta hoja de faenado.' },
            { inline_data: { mime_type: imagen.mime, data: imagen.base64 } }
          ]
        }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json' }
      })
    }
  );

  if (!respuesta.ok) {
    const detalle = await respuesta.text();
    const rechazo = respuesta.status === 400 || respuesta.status === 401 || respuesta.status === 403;
    return {
      error: `${rechazo ? 'clave GEMINI_API_KEY rechazada' : 'modelo'} ${respuesta.status}: ${detalle.slice(0, 300)}`,
      status: 502
    };
  }

  const datos = await respuesta.json();
  const bloqueo = datos?.promptFeedback?.blockReason;
  if (bloqueo) return { error: `la imagen fue bloqueada (${bloqueo})`, status: 502 };

  const partes = datos?.candidates?.[0]?.content?.parts || [];
  const texto = partes.map((p: { text?: string }) => p?.text || '').join('');
  if (!texto.trim()) return { error: 'el modelo no devolvió texto', status: 502 };
  return { texto };
}

// OpenAI (alternativa): se usa solo si no hay GEMINI_API_KEY.
async function leerConOpenAI(imagen: string, apiKey: string) {
  const modelo = Deno.env.get('OPENAI_MODELO') || 'gpt-4o-mini';
  const respuesta = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: modelo,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: PROMPT },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Extrae las filas de peso de esta hoja de faenado.' },
            { type: 'image_url', image_url: { url: imagen } }
          ]
        }
      ]
    })
  });

  if (!respuesta.ok) {
    const detalle = await respuesta.text();
    return { error: `modelo ${respuesta.status}: ${detalle.slice(0, 300)}`, status: 502 };
  }

  const datos = await respuesta.json();
  const texto = datos?.choices?.[0]?.message?.content || '';
  if (!texto.trim()) return { error: 'el modelo no devolvió texto', status: 502 };
  return { texto };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'método no permitido' }, 405);

  try {
    const { imagen } = await req.json();
    if (!imagen || !String(imagen).startsWith('data:image/')) {
      return json({ error: 'falta la imagen' }, 400);
    }

    const geminiKey = Deno.env.get('GEMINI_API_KEY');
    const openaiKey = Deno.env.get('OPENAI_API_KEY');
    if (!geminiKey && !openaiKey) {
      return json({ error: 'falta el secreto GEMINI_API_KEY (o OPENAI_API_KEY)' }, 500);
    }

    let lectura: { texto?: string; error?: string; status?: number };
    if (geminiKey) {
      const partes = partirImagen(String(imagen));
      if (!partes) return json({ error: 'la imagen no es un dataURL válido' }, 400);
      lectura = await leerConGemini(partes, geminiKey);
    } else {
      lectura = await leerConOpenAI(String(imagen), openaiKey as string);
    }
    if (lectura.error) return json({ error: lectura.error }, lectura.status || 502);

    let resultado: { filas?: unknown[] } | unknown[] = {};
    try {
      resultado = JSON.parse(limpiarJson(lectura.texto || '{}'));
    } catch {
      return json({ error: 'el modelo no devolvió JSON válido' }, 502);
    }

    const lista = Array.isArray(resultado) ? resultado : (Array.isArray(resultado.filas) ? resultado.filas : []);
    const filas = lista
      .map((fila) => {
        const f = fila as { peso?: unknown; cantidad?: unknown };
        return {
          peso: Number(String(f.peso ?? '').replace(',', '.')),
          cantidad: Number(f.cantidad ?? 2)
        };
      })
      .filter((f) => Number.isFinite(f.peso) && f.peso >= 1 && f.peso <= 32 && f.cantidad >= 1);

    const totalPeso = +filas.reduce((suma, f) => suma + f.peso, 0).toFixed(2);
    const totalAves = filas.reduce((suma, f) => suma + f.cantidad, 0);

    return json({ filas, total_peso_kg: totalPeso, total_aves: totalAves });
  } catch (error) {
    return json({ error: String(error) }, 500);
  }
});
