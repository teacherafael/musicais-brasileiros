import { Link } from "react-router-dom"

// Campo `personagens` do musical: texto com uma pessoa por linha, no formato
// "Artista: Personagem". Os campos elenco e elencoAdicional continuam só com nomes.

// Compara nomes sem diferenciar maiúsculas, acentos e espaços repetidos
function chave(nome) {
  return (nome || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

function listaDeNomes(texto) {
  return (texto || "").split(",").map(n => n.trim()).filter(Boolean)
}

function lerPersonagens(texto) {
  const mapa = new Map()
  const nomes = []
  const incompletas = []
  ;(texto || "").split("\n").forEach(linha => {
    const l = linha.trim()
    if (!l) return
    const corte = l.indexOf(":")
    const nome = corte > 0 ? l.slice(0, corte).trim() : ""
    const papel = corte > 0 ? l.slice(corte + 1).trim() : ""
    if (!nome || !papel) { incompletas.push(l); return }
    const k = chave(nome)
    nomes.push(nome)
    mapa.set(k, mapa.has(k) ? `${mapa.get(k)}/${papel}` : papel)
  })
  return { mapa, nomes, incompletas }
}

// Separa os nomes em: papéis (lista), sem personagem e ensemble (texto corrido)
function separarElenco(texto, mapa) {
  const grupos = { papeis: [], semPersonagem: [], ensemble: [] }
  listaDeNomes(texto).forEach(nome => {
    const papel = mapa.get(chave(nome))
    if (!papel) grupos.semPersonagem.push({ nome, papel: "" })
    else if (/^ensemble\b/i.test(papel)) grupos.ensemble.push({ nome, papel: papel.replace(/^ensemble[\s,;/-]*/i, "") })
    else if (/^swing\b/i.test(papel)) grupos.ensemble.push({ nome, papel: papel.replace(/^swing/i, "swing") })
    else grupos.papeis.push({ nome, papel })
  })
  return grupos
}

// Só usa a exibição nova quando algum personagem bate com alguém do elenco
export function temPersonagens(musical) {
  const { mapa } = lerPersonagens(musical?.personagens)
  if (mapa.size === 0) return false
  return [...listaDeNomes(musical.elenco), ...listaDeNomes(musical.elencoAdicional)].some(n => mapa.has(chave(n)))
}

function NomeLink({ nome }) {
  return (
    <Link to={"/pessoa/" + encodeURIComponent(nome)} style={{ color: "#1a1a1a", fontWeight: "500", textDecoration: "none" }}>
      {nome}
    </Link>
  )
}

function NomesCorridos({ itens, rotulo }) {
  return (
    <p style={{ fontSize: "16px", color: "#666", lineHeight: 1.75, margin: "12px 0 0" }}>
      {rotulo && <strong style={{ color: "var(--cor-titulo)", fontWeight: "600" }}>{rotulo}: </strong>}
      {itens.map((item, i) => (
        <span key={i}>
          <NomeLink nome={item.nome} />
          {item.papel && ` (${item.papel})`}
          {i < itens.length - 1 && ", "}
        </span>
      ))}
    </p>
  )
}

function Secao({ titulo, texto, mapa }) {
  const { papeis, semPersonagem, ensemble } = separarElenco(texto, mapa)
  if (papeis.length + semPersonagem.length + ensemble.length === 0) return null
  return (
    <div style={{ marginBottom: "24px" }}>
      <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "21px", fontWeight: "500", color: "var(--cor-titulo)", lineHeight: 1.3, marginBottom: "8px" }}>{titulo}</p>
      {papeis.length > 0 && (
        <div style={{ columns: "2 320px", columnGap: "40px" }}>
          {papeis.map((item, i) => (
            <div key={i} style={{ breakInside: "avoid", padding: "8px 0", borderBottom: "1px solid #e8e8e4", fontSize: "16px", lineHeight: 1.45 }}>
              <NomeLink nome={item.nome} />
              <div style={{ color: "#666", fontSize: "15px" }}>{item.papel}</div>
            </div>
          ))}
        </div>
      )}
      {semPersonagem.length > 0 && <NomesCorridos itens={semPersonagem} />}
      {ensemble.length > 0 && (
        <>
          <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "21px", fontWeight: "500", color: "var(--cor-titulo)", lineHeight: 1.3, margin: "22px 0 0" }}>Ensemble</p>
          <div style={{ marginTop: "-6px" }}><NomesCorridos itens={ensemble} /></div>
        </>
      )}
    </div>
  )
}

// Elenco adicional: tudo em texto corrido. O ensemble entra como "Ensemble:" no começo
// do parágrafo, sem título próprio, para não parecer uma seção separada.
function SecaoCorrida({ titulo, texto, mapa }) {
  const { papeis, semPersonagem, ensemble } = separarElenco(texto, mapa)
  const principais = [...papeis, ...semPersonagem]
  if (principais.length + ensemble.length === 0) return null
  return (
    <div style={{ marginBottom: "24px" }}>
      <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "21px", fontWeight: "500", color: "var(--cor-titulo)", lineHeight: 1.3, marginBottom: 0 }}>{titulo}</p>
      <div style={{ marginTop: "-6px" }}>
        {principais.length > 0 && <NomesCorridos itens={principais} />}
        {ensemble.length > 0 && <NomesCorridos itens={ensemble} rotulo="Ensemble" />}
      </div>
    </div>
  )
}

// Página do musical: elenco de estreia e elenco adicional com personagens
export function ElencoComPersonagens({ musical }) {
  const { mapa } = lerPersonagens(musical.personagens)
  return (
    <>
      <Secao titulo="Elenco de estreia" texto={musical.elenco} mapa={mapa} />
      <SecaoCorrida titulo="Elenco adicional" texto={musical.elencoAdicional} mapa={mapa} />
    </>
  )
}

// Formulários: caixa de texto com conferência dos nomes. O aviso não impede de salvar.
export function CampoPersonagens({ form, setForm }) {
  const { nomes, incompletas } = lerPersonagens(form.personagens)
  const noElenco = new Set([...listaDeNomes(form.elenco), ...listaDeNomes(form.elencoAdicional)].map(chave))
  const fora = nomes.filter(n => !noElenco.has(chave(n)))
  const temAviso = fora.length > 0 || incompletas.length > 0
  return (
    <div style={{ marginBottom: "16px" }}>
      <label style={{ display: "block", fontSize: "13px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px" }}>
        Personagens
      </label>
      <p style={{ fontSize: "14px", color: "#888", marginTop: 0, marginBottom: "8px", lineHeight: 1.5 }}>
        Uma pessoa por linha, no formato Artista: Personagem. Quem começa com Ensemble ou Swing vai para o texto do ensemble.
      </p>
      <textarea value={form.personagens || ""} onChange={e => { const valor = e.target.value; setForm(prev => ({ ...prev, personagens: valor })) }} rows={8}
        placeholder={"Myra Ruiz: Elphaba\nBel Barros: Ensemble, cover de Glinda"}
        style={{ width: "100%", boxSizing: "border-box", padding: "10px 14px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", outline: "none", resize: "vertical", lineHeight: 1.5 }} />
      {temAviso ? (
        <div style={{ background: "#fff3e0", color: "#8a5a00", borderRadius: "8px", padding: "10px 14px", marginTop: "6px", fontSize: "15px", lineHeight: 1.5 }}>
          {fora.length > 0 && <div>Não está no elenco: {fora.join(", ")}</div>}
          {incompletas.length > 0 && <div>Linha incompleta: {incompletas.join(" | ")}</div>}
        </div>
      ) : nomes.length > 0 && (
        <p style={{ fontSize: "15px", color: "#3b6d11", margin: "6px 0 0" }}>Todos os nomes batem com o elenco.</p>
      )}
    </div>
  )
}
