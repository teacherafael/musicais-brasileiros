// src/jogo/motorCorrente.js
// Regras do jogo Corrente dos Musicais. Nao le o banco e nao desenha nada:
// recebe os itens do indice da Home e devolve as perguntas.

const QUANTOS = 166      // quantos musicais entram, dos mais vistos para os menos vistos

// O id e o fim do endereco da pagina: mcdb.musicalcast.com.br/musical/ID
// Nunca entram, mesmo entre os mais vistos:
const FORA_DO_JOGO = [
  "hadassa---o-musical",
  "chato",             // Chatô e os Diários Associados
  "o-filho-prodigo",
  "80-a-decada-do-vale-tudo--docmusical",
  "mundareu-de-mim",
  "disney-princesa-o-espetaculo",
  "alem-do-ar",
  "flashdance",
  "o-adoravel-trapalhao",
  "rodger--hammersteins-cinderella",
  "domingo-no-parque---o-musical",
  "grease-2022",
]
// Sempre entram, mesmo fora dos mais vistos (ocupam vagas dentro dos QUANTOS):
const SEMPRE_NO_JOGO = [
  "vinganca---o-musical",
  "rent-1999",
  "les-miserables",    // montagem de 2001
  "quase-normal",
  "a-igreja-do-diabo",
  "ou-tudo-ou-nada",
  "hadestown",
  "o-diabo-veste-prada---um-novo-musical",
  "evita-2011",
  "nas-alturas",
  "a-madrinha-embriagada",
  "cats",
  "on-your-feet---a-historia-de-emilio--gloria-estefan",
  "forever-young",
  "miss-saigon",
  "os-produtores-2018",
  "godspell-2016",
  "nautopia",
  "meu-amigo-charlie-brown-2010",
  "a-era-do-rock",
  "aZya5bmxpwie7FmtNhxM", // Rocky Horror Show (2016)
  "into-the-woods---caminhos-da-floresta",
  "epifania---uma-fabula-moderna",
  "territorio-do-amor",
  "chicago-2004",
  "my-fair-lady-2016",
  "jesus-cristo-superstar-2014",
  "UkSu6LEhISkzknlQtwNS", // Gypsy (2010)
  "grease-2003",
]
// Montagens da mesma obra com titulos diferentes: uma nunca e opcao errada da outra
const MESMA_OBRA = { "evita open air": "evita" }
// Grafias que parecem ser da mesma pessoa e que a comparacao automatica nao pega.
// Uma nunca e opcao errada da outra. So minusculas, sem acento.
const MESMA_PESSOA = [["baccic", "cleto bacic"], ["paty athayde", "patricia athayde"]]

// Rodizio dos artistas. FREIO: 0 desliga; quanto maior, menos aparecem os que fizeram muitos musicais.
// DESCANSO: chance de quem apareceu nas ultimas partidas (1 = normal, 0.1 = bem menor).
const FREIO = 1
const DESCANSO = 0.15
// ENSEMBLE: chance de quem nunca esta entre os primeiros do elenco (1 = igual a um protagonista, 0.1 = bem menor).
const ENSEMBLE = 0.1
const PRIMEIROS = 8       // quantos nomes do alto do elenco contam como papel de destaque

const normalizar = (texto) =>
  String(texto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[´`’‘]/g, "'").replace(/\s+/g, " ").trim()

// Mais solta que a normalizar(): so para comparar nomes parecidos
const soLetras = (texto) => normalizar(texto).replace(/[.-]/g, " ").replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim()

function separarNomes(campo) {
  return String(campo || "").replace(/\([^)]*\)/g, "").split(/[,\n]/)
    .map((n) => n.trim().replace(/\.$/, "")).filter((n) => n.length > 2)
}

// "Rei Leão, O (2023)" vira "O Rei Leão". O ano e mostrado a parte.
function tituloLimpo(titulo) {
  const t = String(titulo || "").replace(/\s*\((19|20)\d\d\)/, "").trim()
  const m = t.match(/^(.*), (A|O|As|Os)$/)
  return m ? `${m[2]} ${m[1]}` : t
}

// Mesma chave para montagens diferentes da mesma obra
const chaveObra = (titulo) => {
  const chave = soLetras(tituloLimpo(titulo).split(/ [-–] |: /)[0]).replace(/^(a|o|as|os) /, "")
  return MESMA_OBRA[chave] || chave
}

function distancia(a, b) {
  let linha = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const nova = [i]
    for (let j = 1; j <= b.length; j++) {
      nova.push(Math.min(linha[j] + 1, nova[j - 1] + 1, linha[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)))
    }
    linha = nova
  }
  return linha[b.length]
}

// Pares de nomes que podem ser a mesma pessoa com duas grafias
function paresParecidos(nomes) {
  const n = nomes.map(soLetras)
  const partes = n.map((x) => (x ? x.split(" ") : []))
  const pares = []
  for (let i = 0; i < n.length; i++) {
    for (let j = i + 1; j < n.length; j++) {
      if (n[i][0] !== n[j][0] && !partes[i].some((p) => partes[j].includes(p)) && !MESMA_PESSOA.some((p) => p.includes(n[i]) && p.includes(n[j]))) continue
      const a = partes[i], b = partes[j]
      if (!a.length || !b.length) continue
      const contido = a.every((p) => b.includes(p)) || b.every((p) => a.includes(p))
      const apelido = a.length > 1 && b.length > 1 && a.at(-1) === b.at(-1) && (a[0].startsWith(b[0]) || b[0].startsWith(a[0]))
      const letras = () => Math.min(n[i].length, n[j].length) >= 8 && Math.abs(n[i].length - n[j].length) <= 3 && n[i][0] === n[j][0] && distancia(n[i], n[j]) <= 3
      const avisado = MESMA_PESSOA.some((p) => p.includes(n[i]) && p.includes(n[j]))
      if (avisado || contido || apelido || letras()) pares.push([i, j])
    }
  }
  return pares
}

// Escolhe os musicais do jogo e organiza os elencos
export function prepararDados(itens, aliases = {}) {
  const oficial = new Map(Object.entries(aliases).map(([antigo, atual]) => [normalizar(antigo), atual]))
  const grafia = new Map()
  const todos = [...itens]
    .filter((m) => m.id && m.titulo && !FORA_DO_JOGO.includes(m.id))
    .sort((a, b) => (Number(b.popularidade) || 0) - (Number(a.popularidade) || 0))
    .map((m) => {
      const chaves = [...separarNomes(m.elenco), ...separarNomes(m.elencoAdicional)].map((nome) => {
        const atual = oficial.get(normalizar(nome)) || nome
        const chave = normalizar(atual)
        if (!grafia.has(chave)) grafia.set(chave, atual)
        return chave
      })
      return { id: m.id, titulo: tituloLimpo(m.titulo), ano: Number(m.ano) || 0, obra: chaveObra(m.titulo), capa: m.capa || "", chaves: [...new Set(chaves)] }
    })

  // Entra quem tem 2 ou mais artistas que tambem fizeram outro musical do jogo:
  // um para a corrente chegar, outro para sair.
  const fora = new Set()
  let grupo, total
  for (;;) {
    const podem = todos.filter((m) => !fora.has(m))
    const fixo = (m) => SEMPRE_NO_JOGO.includes(m.id)
    let vagas = QUANTOS - podem.filter(fixo).length
    grupo = podem.filter((m) => fixo(m) || vagas-- > 0) // continua dos mais vistos para os menos vistos
    total = new Map()
    grupo.forEach((m) => m.chaves.forEach((c) => total.set(c, (total.get(c) || 0) + 1)))
    const ruins = grupo.filter((m) => m.chaves.filter((c) => total.get(c) >= 2).length < 2)
    if (!ruins.length) break
    ruins.forEach((m) => fora.add(m))
  }

  const posicao = new Map([...total.keys()].map((c, i) => [c, i]))
  const artistas = [...total.keys()].map((c) => grafia.get(c))
  return {
    artistas,
    pares: paresParecidos(artistas),
    musicais: grupo.map(({ chaves, ...m }) => ({ ...m, elenco: chaves.map((c) => posicao.get(c)) })),
  }
}

export function criarMotor({ artistas, musicais, pares }, sorte = Math.random) {
  const fez = artistas.map(() => [])
  // Destaque: quem abre a lista do elenco costuma ter papel principal
  const destaque = artistas.map(() => 0)
  const noAlto = artistas.map(() => 0), contados = artistas.map(() => 0)
  musicais.forEach((m, i) => {
    // Elenco em ordem alfabetica nao diz quem e protagonista: fica fora da conta
    const nomes = m.elenco.map((a) => normalizar(artistas[a]))
    const emOrdem = nomes.filter((nome, p) => p && nome >= nomes[p - 1]).length
    const alfabetico = nomes.length >= 8 && emOrdem / (nomes.length - 1) >= 0.85
    m.elenco.forEach((a, pos) => {
      fez[a].push(i)
      destaque[a] += alfabetico ? 0.3 : Math.max(0, 1 - pos / 12)
      if (alfabetico) return
      contados[a]++
      if (pos < PRIMEIROS) noAlto[a]++
    })
  })
  // 1 para quem esta no alto em metade ou mais dos elencos; cai ate ENSEMBLE para quem nunca esta
  const papel = artistas.map((_, a) => {
    const parte = contados[a] ? Math.min(1, (2 * noAlto[a]) / contados[a]) : 0.5
    return ENSEMBLE + (1 - ENSEMBLE) * parte
  })
  // Nomes parecidos podem ser a mesma pessoa: nunca entram como resposta errada
  const parecidos = artistas.map((_, i) => [i])
  pares.forEach(([a, b]) => { parecidos[a].push(b); parecidos[b].push(a) })
  const obrasDe = artistas.map((_, a) => new Set(parecidos[a].flatMap((p) => fez[p].map((m) => musicais[m].obra))))

  // Rodizio: quem fez muitos musicais do jogo, ou apareceu nas ultimas partidas, tem menos chance.
  // Quem so faz ensemble tambem (papel).
  let vistosA = new Set(), vistosM = new Set()
  const pesoA = (a) => papel[a] * (vistosA.has(a) ? DESCANSO : 1) / fez[a].length ** FREIO
  const pesoM = (m) => (vistosM.has(m) ? DESCANSO : 1)
  // recentes = ids de musicais e nomes de artistas das ultimas partidas
  function lembrar(recentes) {
    const r = new Set(recentes)
    vistosA = new Set(artistas.flatMap((nome, a) => (r.has(nome) ? [a] : [])))
    vistosM = new Set(musicais.flatMap((m, i) => (r.has(m.id) ? [i] : [])))
  }

  // Ordem sorteada em que o peso maior tende a vir antes
  const embaralharPor = (lista, peso) =>
    lista.map((x) => [x, -Math.log(1 - sorte()) / peso(x)]).sort((x, y) => x[1] - y[1]).map(([x]) => x)
  const sortear = (lista, peso) => embaralharPor(lista, peso)[0]
  const misturar = (lista) => {
    const l = [...lista]
    for (let i = l.length - 1; i > 0; i--) {
      const j = Math.floor(sorte() * (i + 1));
      [l[i], l[j]] = [l[j], l[i]]
    }
    return l
  }

  // Artistas do musical m que ainda levam a outro musical
  const saidas = (m, usadosM, usadosA) => musicais[m].elenco.filter((a) =>
    !usadosA.has(a) && fez[a].some((x) => x !== m && !usadosM.has(x)))

  function duasErradas(grupos, peso, conflita) {
    const r = []
    for (const g of grupos) for (const x of embaralharPor(g, peso)) {
      if (r.length === 2) return r
      if (!r.includes(x) && !r.some((y) => conflita(x, y))) r.push(x)
    }
    return r
  }

  // corrente = [{ t: "m" | "a", i }], sempre comecando por um musical.
  // Devolve { t, certa, opcoes } ou null, quando nao ha mais para onde ir.
  function pergunta(corrente) {
    const n = corrente.length - 1, atual = corrente[n]
    const usadosM = new Set(corrente.filter((e) => e.t === "m").map((e) => e.i))
    const usadosA = new Set(corrente.filter((e) => e.t === "a").map((e) => e.i))

    if (atual.t === "m") {
      const m = musicais[atual.i]
      const cand = saidas(atual.i, usadosM, usadosA).sort((a, b) => destaque[b] - destaque[a])
      if (!cand.length) return null
      const certa = sortear(cand.slice(0, n < 6 ? 6 : n < 14 ? 12 : cand.length), pesoA)
      const d = destaque[certa]
      const ok = artistas.map((_, a) => a).filter((a) =>
        fez[a].length > 1 && !usadosA.has(a) && !obrasDe[a].has(m.obra) && !parecidos[certa].includes(a))
      const nivel = (a) => Math.abs(destaque[a] - d) <= Math.max(0.3, d * 0.35)
      const epoca = (a) => fez[a].some((x) => Math.abs(musicais[x].ano - m.ano) <= 2)
      const erradas = duasErradas([ok.filter((a) => nivel(a) && (n < 6 || epoca(a))), ok.filter(nivel), ok], pesoA, (x, y) => parecidos[x].includes(y))
      return { t: "a", certa, opcoes: misturar([certa, ...erradas]) }
    }

    const a = atual.i
    const novos = fez[a].filter((x) => !usadosM.has(x))
    if (!novos.length) return null
    const seguem = novos.filter((x) => saidas(x, new Set([...usadosM, x]), usadosA).length)
    const cand = (seguem.length ? seguem : novos).sort((x, y) => x - y)
    const certa = sortear(cand.slice(0, n < 6 ? 5 : n < 14 ? 8 : cand.length), pesoM)
    const ok = musicais.map((_, x) => x).filter((x) =>
      !usadosM.has(x) && !obrasDe[a].has(musicais[x].obra) && musicais[x].obra !== musicais[certa].obra)
    const perto = (x) => Math.abs(musicais[x].ano - musicais[certa].ano) <= 3
    const erradas = duasErradas([ok.filter((x) => (n < 6 ? x < 60 : perto(x))), ok], pesoM, (x, y) => musicais[x].obra === musicais[y].obra)
    return { t: "m", certa, opcoes: misturar([certa, ...erradas]) }
  }

  const inicio = () => ({ t: "m", i: sortear(musicais.slice(0, 50).map((_, i) => i), pesoM) })
  return { artistas, musicais, parecidos, pergunta, inicio, lembrar }
}

// Usada pelo servidor (api/corrente.js) antes de gravar no ranking.
// elos = [id do musical, nome do artista, id do musical, ...]
// Devolve o total de acertos, ou null se a corrente nao existir de verdade.
export function conferirCorrente(elos, itens, aliases = {}) {
  if (!Array.isArray(elos) || elos.length < 2 || elos.length > 400) return null
  if (elos.some((e) => typeof e !== "string" || !e || e.length > 200)) return null
  const oficial = new Map(Object.entries(aliases).map(([antigo, atual]) => [normalizar(antigo), normalizar(atual)]))
  const chave = (nome) => oficial.get(normalizar(nome)) || normalizar(nome)
  const chaves = elos.map((e, i) => (i % 2 ? chave(e) : e))
  const musicais = chaves.filter((_, i) => i % 2 === 0), artistas = chaves.filter((_, i) => i % 2 === 1)
  if (new Set(musicais).size !== musicais.length || new Set(artistas).size !== artistas.length) return null
  const usados = new Set(musicais), elencos = new Map()
  itens.forEach((m) => {
    if (usados.has(m.id)) elencos.set(m.id, new Set([...separarNomes(m.elenco), ...separarNomes(m.elencoAdicional)].map(chave)))
  })
  // Cada artista precisa estar no elenco do musical de antes e no do musical de depois
  for (let i = 1; i < chaves.length; i++) {
    const [musical, artista] = i % 2 ? [chaves[i - 1], chaves[i]] : [chaves[i], chaves[i - 1]]
    if (!elencos.get(musical)?.has(artista)) return null
  }
  return chaves.length - 1
}
