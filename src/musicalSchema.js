// ============================================================================
// musicalSchema.js
// Fonte única da verdade para a estrutura de dados de um musical.
// Importado tanto pelo formulário público (Sugestao.jsx) quanto pelo painel
// admin (Admin.jsx), para que os dois NUNCA voltem a divergir de formato.
//
// Este arquivo é "puro": não importa Firebase nem React. Só define a lista de
// cargos e as funções que leem/montam os dados. Por isso pode ser importado de
// qualquer lugar sem efeitos colaterais.
// ============================================================================

// ── Cargos essenciais ────────────────────────────────────────────────────────
// Gravam em campos planos no topo do documento (a busca, a Home e a página
// Pessoa dependem desses campos existirem soltos).
export const ESSENCIAIS = ["Direção", "Direção Musical", "Versionista", "Texto Original", "Música Original", "Produtora"]

// ── Tipo de obra ─────────────────────────────────────────────────────────────
// "Musical": as canções fazem parte da narrativa.
// "Peça Musicada": peça de teatro com música incorporada, sem estrutura de musical.
// Documentos antigos não têm este campo — a leitura sempre usa `|| "Musical"`.
export const TIPOS_OBRA = ["Musical", "Peça Musicada"]

// Rótulo do campo musicaOriginal: "Canções" quando as músicas já existiam
// antes do musical (jukebox); senão, "Música original".
export function rotuloMusica(m) {
  return m?.cancoesExistentes === true ? "Canções" : "Música original"
}

export const ESSENCIAL_CAMPO = {
  "Direção": "direcao",
  "Direção Musical": "direcaoMusical",
  "Versionista": "versionista",
  "Texto Original": "textoOriginal",
  "Música Original": "musicaOriginal",
  "Produtora": "producao",
}

// ── YouTube ──────────────────────────────────────────────────────────────────
// Extrai o ID de um link do YouTube (youtube.com/watch?v=, youtu.be/, /embed/, /shorts/, /live/).
// Se já for um ID puro (11 caracteres), devolve como está. Caso não reconheça, devolve "".
export function extrairIdYoutube(entrada) {
  const texto = (entrada || "").trim()
  if (!texto) return ""
  if (/^[a-zA-Z0-9_-]{11}$/.test(texto)) return texto
  const padroes = [
    /[?&]v=([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /\/embed\/([a-zA-Z0-9_-]{11})/,
    /\/shorts\/([a-zA-Z0-9_-]{11})/,
    /\/live\/([a-zA-Z0-9_-]{11})/,
  ]
  for (const p of padroes) {
    const m = texto.match(p)
    if (m) return m[1]
  }
  return ""
}

// ── Álbum gravado ────────────────────────────────────────────────────────────
// Detecta a plataforma pelo domínio da URL só para escolher o rótulo do botão.
// O estilo do botão na página do musical é sempre o mesmo.
export function rotuloAlbum(url) {
  const u = (url || "").toLowerCase()
  if (!u) return ""
  if (u.includes("spotify.com") || u.includes("spotify.link")) return "Ouvir no Spotify"
  if (u.includes("music.apple.com") || u.includes("itunes.apple.com")) return "Ouvir no Apple Music"
  if (u.includes("music.youtube.com")) return "Ouvir no YouTube Music"
  if (u.includes("deezer.com") || u.includes("dzr.page.link")) return "Ouvir no Deezer"
  if (u.includes("music.amazon")) return "Ouvir no Amazon Music"
  if (u.includes("tidal.com")) return "Ouvir no TIDAL"
  return "Ouvir o álbum"
}

// ── Músicas ──────────────────────────────────────────────────────────────────
// O campo `musicas` é uma string multilinha: uma música por linha, e uma linha
// só com "---" separando os atos. Sem "---", é tudo um ato só.
// Devolve um array de atos, cada um sendo um array de títulos. Atos vazios
// (ex: "---" digitado duas vezes seguidas) são descartados.
export const NOMES_ATOS = ["Primeiro ato", "Segundo ato", "Terceiro ato", "Quarto ato"]

export function lerMusicas(texto) {
  const atos = [[]]
  ;(texto || "").split("\n").forEach(linha => {
    const l = linha.trim()
    if (!l) return
    if (/^-{3,}$/.test(l)) { atos.push([]); return }
    atos[atos.length - 1].push(l)
  })
  return atos.filter(ato => ato.length > 0)
}

// ── Duração ──────────────────────────────────────────────────────────────────
// `duracao` é o total em minutos (número), já contando o intervalo.
// `duracaoIntervalo` diz se a montagem tem intervalo. 0 ou ausente = não informada.
export function lerDuracao(valor) {
  const n = Math.round(Number(valor))
  return Number.isFinite(n) && n > 0 ? n : 0
}

// Texto da página do musical: "2h10, com intervalo", "2h", "50 min". Vazio se não informada.
export function formatarDuracao(m) {
  const total = lerDuracao(m?.duracao)
  if (total === 0) return ""
  const horas = Math.floor(total / 60)
  const minutos = total % 60
  const tempo = horas === 0
    ? `${minutos} min`
    : `${horas}h${minutos > 0 ? String(minutos).padStart(2, "0") : ""}`
  return m.duracaoIntervalo === true ? `${tempo}, com intervalo` : tempo
}

// ── Cargos complementares ────────────────────────────────────────────────────
// Gravam dentro do array `equipeCriativa`. Esta é a lista que aparece tanto no
// admin quanto (a partir de agora) no formulário público de sugestão.
export const COMPLEMENTARES = [
  "Direção Residente", "Direção Artística", "Direção Associada", "Assistência de Direção", "Coordenação Artística",
  "Supervisão Musical", "Assistência de Direção Musical", "Regência", "Preparação Vocal", "Arranjos/Orquestração",
  "Coreografia", "Assistência de Coreografia", "Direção de Movimento", "Coreografia Associada",
  "Cenografia", "Assistente de Cenografia", "Cenotécnica", "Figurino", "Assistente de Figurino", "Design de Luz", "Design de Som", "Visagismo", "Perucaria",
  "Direção de Produção", "Coordenação de Produção", "Produção Geral", "Produção Executiva", "Assistente de Produção", "Produtor Associado",
]

// ── Tradutor de campos antigos ───────────────────────────────────────────────
// O formulário de sugestão ANTIGO gravava alguns cargos como campos planos
// soltos (ex: `figurino`, `coreografia`). Este mapa converte esses campos
// antigos para os nomes de cargo do formato novo, para que sugestões já
// paradas na fila não percam esses dados quando forem lidas/aprovadas.
const CAMPOS_ANTIGOS_EQUIPE = {
  coreografia: "Coreografia",
  cenografia: "Cenografia",
  designDeLuz: "Design de Luz",
  designDeSom: "Design de Som",
  visagismo: "Visagismo",
  perucaria: "Perucaria",
  figurino: "Figurino",
  regencia: "Regência",
}

// ── Estado inicial do editor de equipe ───────────────────────────────────────
export function equipeInicial() {
  return [
    ...ESSENCIAIS.map(funcao => ({ funcao, nomesTexto: "", essencial: true })),
    ...COMPLEMENTARES.map(funcao => ({ funcao, nomesTexto: "", essencial: false })),
  ]
}

// ── Leitura: documento → estado do editor de equipe ──────────────────────────
// Lê tanto o formato NOVO (array `equipeCriativa`) quanto o formato ANTIGO
// (campos planos como `figurino`). O formato novo tem prioridade: um campo
// antigo só preenche uma linha se ela ainda estiver vazia.
export function equipeDeDocumento(doc) {
  const base = equipeInicial()

  // Essenciais (campos planos — iguais nos dois formatos)
  if (doc.direcao) base.find(r => r.funcao === "Direção").nomesTexto = doc.direcao
  if (doc.direcaoMusical) base.find(r => r.funcao === "Direção Musical").nomesTexto = doc.direcaoMusical
  if (doc.versionista) base.find(r => r.funcao === "Versionista").nomesTexto = doc.versionista
  if (doc.textoOriginal) base.find(r => r.funcao === "Texto Original").nomesTexto = doc.textoOriginal
  if (doc.musicaOriginal) base.find(r => r.funcao === "Música Original").nomesTexto = doc.musicaOriginal
  if (doc.cancoesExistentes === true) base.find(r => r.funcao === "Música Original").cancoes = true
  if (doc.producao) base.find(r => r.funcao === "Produtora").nomesTexto = doc.producao

  // Complementares — formato NOVO (array estruturado)
  if (Array.isArray(doc.equipeCriativa)) {
    doc.equipeCriativa.forEach(item => {
      const row = base.find(r => !r.essencial && !r.livre && r.funcao === item.funcao)
      if (row) {
        row.nomesTexto = Array.isArray(item.nomes) ? item.nomes.join(", ") : (item.nomes || "")
      } else if (item.funcao) {
        // cargo livre não listado nos COMPLEMENTARES
        base.push({ funcao: item.funcao, nomesTexto: Array.isArray(item.nomes) ? item.nomes.join(", ") : (item.nomes || ""), livre: true, cargoTexto: item.funcao })
      }
    })
  }

  // Complementares — formato ANTIGO (campos planos). Só preenche se a linha
  // correspondente ainda estiver vazia (o formato novo tem prioridade).
  Object.entries(CAMPOS_ANTIGOS_EQUIPE).forEach(([campoAntigo, nomeCargo]) => {
    const valor = doc[campoAntigo]
    if (!valor || typeof valor !== "string") return
    const row = base.find(r => !r.livre && r.funcao === nomeCargo)
    if (row && !row.nomesTexto.trim()) {
      row.nomesTexto = valor
    }
  })

  return base
}

// ── Leitura: documento → estado do editor de músicos ─────────────────────────
export function musicosDeDocumento(doc) {
  // Formato NOVO: array de { local, nomes }
  if (Array.isArray(doc.musicos)) {
    return doc.musicos.map(m => ({
      local: m.local || "",
      nomesTexto: Array.isArray(m.nomes) ? m.nomes.join(", ") : (m.nomes || "")
    }))
  }
  // Formato ANTIGO: string única (sem local)
  if (typeof doc.musicos === "string" && doc.musicos.trim()) {
    return [{ local: "", nomesTexto: doc.musicos.trim() }]
  }
  return []
}

// ── Leitura: documento → estado do editor de fontes ──────────────────────────
export function fontesDeDocumento(doc) {
  if (!Array.isArray(doc.fontes)) return []
  return doc.fontes.map(f => ({ descricao: f.descricao || "", link: f.link || "" }))
}

// ── Leitura: documento → estado do editor de prêmios ─────────────────────────
export function premiosDeDocumento(doc) {
  if (!Array.isArray(doc.premios)) return []
  return doc.premios.map(p => ({ nome: p.nome || "", ano: p.ano || "", categoria: p.categoria || "" }))
}

// ── Leitura: documento → estado do editor de teatros ─────────────────────────
export function teatrosDeDocumento(doc) {
  // Formato NOVO: array de { ano, teatros }
  if (Array.isArray(doc.teatros)) {
    return doc.teatros.map(t => ({
      ano: t.ano || "",
      teatrosTexto: Array.isArray(t.teatros) ? t.teatros.join(", ") : (t.teatros || "")
    }))
  }
  // Formato ANTIGO: `teatro` string única, combinada com o `ano` do musical
  if (typeof doc.teatro === "string" && doc.teatro.trim()) {
    return [{ ano: doc.ano || "", teatrosTexto: doc.teatro.trim() }]
  }
  return []
}

// ── Fallback: reconstrói equipe a partir das strings de direção ──────────────
export function montarEquipeDeStrings(direcao, direcaoMusical) {
  const equipe = []
  const d = (direcao || "").split(",").map(n => n.trim()).filter(Boolean)
  const dm = (direcaoMusical || "").split(",").map(n => n.trim()).filter(Boolean)
  if (d.length > 0) equipe.push({ funcao: "Direção", nomes: d })
  if (dm.length > 0) equipe.push({ funcao: "Direção Musical", nomes: dm })
  return equipe
}

// ── Escrita: estado do editor → documento final ──────────────────────────────
// Constrói o objeto que vai para o Firestore. Usado pelo formulário público
// (Sugestao.jsx) e pelo admin (Adicionar / Editar). Como os dois usam ESTA
// função, o formato de saída é garantidamente idêntico.
export function montarPayload(form, equipe, musicos, teatros, capa, fontes, premios = []) {
  const teatrosLimpos = teatros
    .map(item => ({
      ano: (item.ano || "").trim(),
      teatros: (item.teatrosTexto || "").split(",").map(t => t.trim()).filter(Boolean)
    }))
    .filter(item => item.teatros.length > 0)

  const planos = {}
  ESSENCIAIS.forEach(funcao => {
    const row = equipe.find(r => r.essencial && r.funcao === funcao)
    const nomes = row ? row.nomesTexto.split(",").map(n => n.trim()).filter(Boolean) : []
    planos[ESSENCIAL_CAMPO[funcao]] = nomes.join(", ")
  })

  const equipeCriativa = equipe
    .filter(r => !r.essencial)
    .map(r => ({
      funcao: r.livre ? (r.cargoTexto || "").trim() : r.funcao,
      nomes: r.nomesTexto.split(",").map(n => n.trim()).filter(Boolean)
    }))
    .filter(e => e.funcao && e.nomes.length > 0)

  const musicosLimpos = musicos
    .map(item => ({ local: (item.local || "").trim(), nomes: (item.nomesTexto || "").split(",").map(n => n.trim()).filter(Boolean) }))
    .filter(item => item.nomes.length > 0)

  const fontesLimpas = (fontes || [])
    .map(item => ({ descricao: (item.descricao || "").trim(), link: (item.link || "").trim() }))
    .filter(item => item.descricao)

  const premiosLimpos = (premios || [])
    .map(item => ({ nome: (item.nome || "").trim(), ano: (item.ano || "").trim(), categoria: (item.categoria || "").trim() }))
    .filter(item => item.nome)

  return {
    titulo: form.titulo || "",
    tituloOriginal: form.tituloOriginal || "",
    tipoObra: form.tipoObra || "Musical",
    sinopse: form.sinopse || "",
    direcao: planos.direcao,
    direcaoMusical: planos.direcaoMusical,
    versionista: planos.versionista,
    textoOriginal: planos.textoOriginal,
    musicaOriginal: planos.musicaOriginal,
    cancoesExistentes: equipe.some(r => r.essencial && r.funcao === "Música Original" && r.cancoes === true),
    producao: planos.producao,
    equipeCriativa,
    elenco: form.elenco || "",
    elencoAdicional: form.elencoAdicional || "",
    ano: form.ano || "",
    // Só entra quando o formulário tem o campo (admin). A sugestão pública não envia duração.
    ...(form.duracao !== undefined ? {
      duracao: lerDuracao(form.duracao),
      duracaoIntervalo: lerDuracao(form.duracao) > 0 && form.duracaoIntervalo === true,
    } : {}),
    teatro: teatrosLimpos[0]?.teatros[0] || "",
    teatros: teatrosLimpos,
    musicos: musicosLimpos,
    capa: capa || "",
    programaDigital: form.programaDigital || "",
    linkAlbum: form.linkAlbum || "",
    musicas: (form.musicas || "").trim(),
    fontes: fontesLimpas,
    premios: premiosLimpos,
  }
}
