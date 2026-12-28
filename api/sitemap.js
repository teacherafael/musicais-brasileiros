// api/sitemap.js — MCDb
// Gera o sitemap.xml a partir do indice da Home, que pode estar dividido em
// partes: indices/home, indices/home-2 etc. (1 leitura por parte).
// Roteado pelo vercel.json: /sitemap.xml -> /api/sitemap
//
// Nota: <changefreq> e <priority> foram removidos porque o Google os
// ignora. A unica tag que ele usa de fato e <lastmod>.

const BASE = "https://mcdb.musicalcast.com.br"

const INDICES =
  "https://firestore.googleapis.com/v1/projects/musicais-br-database/" +
  "databases/(default)/documents/indices/"

// Le uma parte do indice. Se falhar, da erro: melhor o Google tentar de novo
// depois do que receber (e a Vercel guardar por 24h) um sitemap incompleto.
async function lerParte(nome) {
  const response = await fetch(INDICES + nome)
  if (!response.ok) throw new Error(`indices/${nome} respondeu ${response.status}`)
  const campos = (await response.json()).fields || {}
  const itens = campos.itens && campos.itens.arrayValue && campos.itens.arrayValue.values
  if (!itens || itens.length === 0) throw new Error(`indices/${nome} veio sem itens`)
  return { campos, itens }
}

function escXml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
}

// dataCriacao pode vir como timestampValue ou como mapa { seconds }
function dataDe(campos) {
  const dc = campos && campos.dataCriacao
  if (!dc) return ""

  if (dc.timestampValue) {
    return String(dc.timestampValue).slice(0, 10)
  }

  const fields = dc.mapValue && dc.mapValue.fields
  const secs = fields && fields.seconds
  const n = secs && (secs.integerValue || secs.doubleValue)
  if (n) {
    const d = new Date(Number(n) * 1000)
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10)
  }

  return ""
}

function url(loc, lastmod) {
  return `
  <url>
    <loc>${escXml(loc)}</loc>${lastmod ? `
    <lastmod>${lastmod}</lastmod>` : ""}
  </url>`
}

module.exports = async function handler(req, res) {
  try {
    const primeira = await lerParte("home")
    const partes = Number(primeira.campos.partes && primeira.campos.partes.integerValue) || 1
    const extras = await Promise.all(
      Array.from({ length: partes - 1 }, (_, i) => lerParte(`home-${i + 2}`))
    )
    const itens = [primeira, ...extras].flatMap((p) => p.itens)

    // Data em que o indice foi atualizado — serve de lastmod das
    // paginas agregadas (home, ranking).
    const atualizadoEm =
      (primeira.campos.atualizadoEm &&
        String(primeira.campos.atualizadoEm.timestampValue || "").slice(0, 10)) ||
      new Date().toISOString().slice(0, 10)

    const musicais = itens
      .map((item) => {
        const campos = (item.mapValue && item.mapValue.fields) || {}
        const id = campos.id && campos.id.stringValue
        if (!id) return ""
        return url(`${BASE}/musical/${encodeURIComponent(id)}`, dataDe(campos))
      })
      .filter(Boolean)
      .join("")

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${url(`${BASE}/`, atualizadoEm)}${url(`${BASE}/ranking`, atualizadoEm)}${musicais}
</urlset>`

    res.setHeader("Content-Type", "application/xml; charset=utf-8")
    res.setHeader("Cache-Control", "public, s-maxage=86400")
    res.send(xml)
  } catch (e) {
    console.error("Erro ao gerar sitemap:", e)
    res.status(500).send("Erro ao gerar sitemap")
  }
}
