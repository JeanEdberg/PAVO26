// 7POLLITOS - PAVO · Lectura de hojas de pesaje con un modelo de visión.
// Recibe { imagen: "data:image/...;base64,..." } y devuelve
// { filas: [{ peso, cantidad }], total_peso_kg, total_aves }.
//
// Publicar:   supabase functions deploy leer-pesos
// Secreto:    supabase secrets set OPENAI_API_KEY=sk-...
// Opcional:   supabase secrets set OPENAI_MODELO=gpt-4o-mini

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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'método no permitido' }, 405);

  try {
    const { imagen } = await req.json();
    if (!imagen || !String(imagen).startsWith('data:image/')) {
      return json({ error: 'falta la imagen' }, 400);
    }

    const apiKey = Deno.env.get('OPENAI_API_KEY');
    if (!apiKey) return json({ error: 'falta el secreto OPENAI_API_KEY' }, 500);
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
      return json({ error: `modelo ${respuesta.status}: ${detalle.slice(0, 300)}` }, 502);
    }

    const datos = await respuesta.json();
    const texto = datos?.choices?.[0]?.message?.content || '{}';
    let resultado: { filas?: unknown[] } = {};
    try {
      resultado = JSON.parse(texto);
    } catch {
      return json({ error: 'el modelo no devolvió JSON válido' }, 502);
    }

    const filas = (Array.isArray(resultado.filas) ? resultado.filas : [])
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
