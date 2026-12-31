// src/jogo/imagemCorrente.js
// Desenha a imagem do resultado da Corrente dos Musicais no formato de Stories (1080 x 1920).
// Tudo que importa fica entre 220 e 1600 px de altura: acima e abaixo disso o
// Instagram cobre a imagem com o nome da conta e a barra de resposta.

const LARGURA = 1080, ALTURA = 1920, MEIO = LARGURA / 2
const LUZ = "#ffcb3d", PLACA = "#fff6e6", TINTA = "#23090e"
const CARTAZ_L = 210, CARTAZ_A = 280, ESPACO = 46

function carregarImagem(src) {
  return new Promise((ok, falhou) => {
    const img = new Image()
    img.onload = () => ok(img)
    img.onerror = falhou
    img.src = src
  })
}

// O "?story" evita reaproveitar do cache uma copia sem permissao de CORS
async function carregarCartaz(url) {
  if (!url) return null
  try {
    const resp = await fetch(`${url}${url.includes("?") ? "&" : "?"}story`, { mode: "cors" })
    if (!resp.ok) return null
    const endereco = URL.createObjectURL(await resp.blob())
    try { return await carregarImagem(endereco) } finally { URL.revokeObjectURL(endereco) }
  } catch { return null }
}

// Ate 4 cartazes: o primeiro, o ultimo e os do meio espalhados pela corrente
function escolherCartazes(musicais) {
  if (musicais.length <= 4) return musicais
  return [0, 1, 2, 3].map((i) => musicais[Math.round((i * (musicais.length - 1)) / 3)])
}

function quebrar(c, texto, largura) {
  const linhas = [""]
  texto.split(" ").forEach((p) => {
    const tentativa = linhas.at(-1) ? `${linhas.at(-1)} ${p}` : p
    if (c.measureText(tentativa).width <= largura || !linhas.at(-1)) linhas[linhas.length - 1] = tentativa
    else linhas.push(p)
  })
  return linhas
}

function escrever(c, texto, y, fonte, cor, largura = 940) {
  c.font = fonte; c.fillStyle = cor
  c.fillText(texto, MEIO, y, largura)
}

const nomeCurto = (titulo) => titulo.split(/ [-–] |: /)[0]

// musicais: os da corrente, na ordem, com { titulo, capa }
export async function criarImagemDaCorrente({ acertos, musicais, logo }) {
  await Promise.all([
    document.fonts.load("400 100px Anton"),
    document.fonts.load('600 40px "Source Sans 3"'),
  ]).catch(() => {})

  const escolhidos = escolherCartazes(musicais)
  const [imgLogo, ...cartazes] = await Promise.all([
    carregarImagem(logo).catch(() => null),
    ...escolhidos.map((m) => carregarCartaz(m.capa)),
  ])

  const tela = document.createElement("canvas")
  tela.width = LARGURA; tela.height = ALTURA
  const c = tela.getContext("2d")
  c.textAlign = "center"

  // Fundo: o mesmo vermelho iluminado do jogo
  c.save()
  c.translate(MEIO, 720); c.scale(0.82, 1)
  const luz = c.createRadialGradient(0, 0, 0, 0, 0, 1280)
  luz.addColorStop(0, "#dc2440"); luz.addColorStop(0.42, "#b9182f"); luz.addColorStop(0.74, "#8a0f22"); luz.addColorStop(1, "#640818")
  c.fillStyle = luz
  c.fillRect(-1400, -1000, 2800, 2600)
  c.restore()

  if (imgLogo) {
    const a = 96, l = (imgLogo.naturalWidth / imgLogo.naturalHeight) * a
    c.drawImage(imgLogo, MEIO - l / 2, 220, l, a)
  }
  escrever(c, "Corrente dos Musicais", 432, "400 92px Anton, Impact, sans-serif", "#fff")
  escrever(c, String(acertos), 830, "400 390px Anton, Impact, sans-serif", LUZ)
  escrever(c, acertos === 1 ? "acerto" : "acertos seguidos", 922, "400 70px Anton, Impact, sans-serif", "#fff")

  // Cartazes ligados pela linha dourada
  const total = escolhidos.length * CARTAZ_L + (escolhidos.length - 1) * ESPACO
  const topo = 976
  let x = MEIO - total / 2
  if (escolhidos.length > 1) {
    c.fillStyle = LUZ
    c.fillRect(x + 20, topo + CARTAZ_A / 2 - 4, total - 40, 8)
  }
  escolhidos.forEach((m, i) => {
    c.save()
    c.shadowColor = "rgba(58,2,12,.6)"; c.shadowBlur = 30; c.shadowOffsetY = 12
    c.fillStyle = PLACA
    c.beginPath(); c.roundRect ? c.roundRect(x, topo, CARTAZ_L, CARTAZ_A, 12) : c.rect(x, topo, CARTAZ_L, CARTAZ_A); c.fill()
    c.shadowColor = "transparent"
    c.clip()
    const img = cartazes[i]
    if (img) {
      const k = Math.max(CARTAZ_L / img.naturalWidth, CARTAZ_A / img.naturalHeight)
      const l = img.naturalWidth * k, a = img.naturalHeight * k
      c.drawImage(img, x + (CARTAZ_L - l) / 2, topo + (CARTAZ_A - a) / 2, l, a)
    } else {
      c.font = '700 32px "Source Sans 3", sans-serif'; c.fillStyle = TINTA
      const linhas = quebrar(c, nomeCurto(m.titulo), CARTAZ_L - 30)
      linhas.forEach((t, n) => c.fillText(t, x + CARTAZ_L / 2, topo + CARTAZ_A / 2 + 10 + (n - (linhas.length - 1) / 2) * 38, CARTAZ_L - 24))
    }
    c.restore()
    x += CARTAZ_L + ESPACO
  })

  c.font = '600 44px "Source Sans 3", sans-serif'
  const primeiro = nomeCurto(musicais[0].titulo), ultimo = nomeCurto(musicais.at(-1).titulo)
  const frase = quebrar(c, musicais.length > 1 ? `De ${primeiro} até ${ultimo}` : `Comecei em ${primeiro}`, 920).slice(0, 2)
  frase.forEach((t, n) => escrever(c, t, 1326 + n * 54, '600 44px "Source Sans 3", sans-serif', "#fff"))

  const base = 1326 + (frase.length - 1) * 54
  escrever(c, "Consegue ir mais longe?", base + 112, "400 76px Anton, Impact, sans-serif", LUZ)
  // Fica onde a pessoa pode cobrir com o adesivo de link do Instagram
  escrever(c, "mcdb.musicalcast.com.br/corrente", base + 184, '600 42px "Source Sans 3", sans-serif', "#fff")

  const blob = await new Promise((ok) => tela.toBlob(ok, "image/jpeg", 0.92))
  if (!blob) throw new Error("não foi possível gerar a imagem")
  return { arquivo: new File([blob], "corrente-dos-musicais.jpg", { type: "image/jpeg" }), previa: tela.toDataURL("image/jpeg", 0.92) }
}
