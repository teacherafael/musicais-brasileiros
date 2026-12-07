// Ingresso: desenho de ingresso usado em "Suas sessões" (página do musical)
// e na aba "Ingressos" do perfil. Um componente só para os dois lugares.
//
// Fontes: título na mesma fonte dos títulos do site (var(--fonte-titulo)),
// dados em Courier Prime (carregada no index.html), como se fossem impressos.

const PAPEL = "#FFFDF7"
const BORDA = "#CFC3A6"
const AZUL = "#0a2c59"
const FONTE_CARTAZ = "var(--fonte-titulo)"
const FONTE_MAQUINA = "'Courier Prime', 'Courier New', monospace"

// Data de hoje no fuso de São Paulo, no mesmo formato gravado nas sessões (AAAA-MM-DD).
export function hojeSP() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date())
}

// "2026-03-14" -> "14/03/26"
export function formatarDataIngresso(dataStr) {
  if (!dataStr) return ""
  const [ano, mes, dia] = dataStr.split("-")
  return `${dia}/${mes}/${(ano || "").slice(2)}`
}

// "21:00" -> "21h00"
export function formatarHoraIngresso(horario) {
  if (!horario) return ""
  return horario.replace(":", "h")
}

// Lista sem repetição de todos os teatros do musical (aceita o formato novo e o antigo).
export function teatrosDoMusical(musical) {
  if (!musical) return []
  const lista = []
  if (Array.isArray(musical.teatros) && musical.teatros.length > 0) {
    musical.teatros.forEach(item => (item.teatros || []).forEach(t => lista.push(t)))
  } else if (musical.teatro) {
    lista.push(musical.teatro)
    ;(musical.teatrosAdicionais || []).forEach(item => (item.teatros || []).forEach(t => lista.push(t)))
  }
  return [...new Set(lista.map(t => (t || "").trim()).filter(Boolean))]
}

// Numera as sessões que já aconteceram, em ordem cronológica: { idDaSessao: 1, ... }.
// Sessões com data futura ficam de fora (aparecem como "Em breve").
export function numerarSessoes(sessoes, hoje = hojeSP()) {
  const passadas = sessoes
    .filter(s => s.data && s.data <= hoje)
    .sort((a, b) => ((a.data + (a.horario || "")) > (b.data + (b.horario || "")) ? 1 : -1))
  const mapa = {}
  passadas.forEach((s, i) => { mapa[s.id] = i + 1 })
  return mapa
}

function Campo({ rotulo, valor, vazio, larguraTotal }) {
  return (
    <div style={{ gridColumn: larguraTotal ? "1 / -1" : "auto", minWidth: 0 }}>
      <div style={{ fontSize: "14px" }}>{rotulo}</div>
      {vazio ? (
        <div style={{ borderBottom: `1.5px solid ${AZUL}`, height: "22px" }} />
      ) : (
        <div style={{ fontSize: "18px", fontWeight: 700, lineHeight: 1.25, minHeight: "22px", overflowWrap: "anywhere" }}>{valor}</div>
      )}
    </div>
  )
}

// Props:
//  titulo, teatro, data (AAAA-MM-DD), horario (HH:MM), assento
//  vez: número da sessão ("Sua 3ª vez")
//  emBreve: sessão com data futura
//  vazio: ingresso em branco (vira botão "Registrar sessão")
//  privado: mostra "Só você vê"
//  onClick: deixa o ingresso inteiro clicável
export default function Ingresso({ titulo, teatro, data, horario, assento, vez, emBreve, vazio, privado, onClick, preencher }) {
  const clicavel = typeof onClick === "function"

  let canhoto
  if (vazio) {
    canhoto = (
      <>
        <span style={{ fontSize: "30px", lineHeight: 1, fontWeight: 700 }}>+</span>
        <span style={{ fontSize: "14px", lineHeight: 1.2, marginTop: "4px" }}>Registrar sessão</span>
      </>
    )
  } else if (emBreve) {
    canhoto = <span style={{ fontFamily: FONTE_CARTAZ, fontWeight: 600, fontSize: "20px", lineHeight: 1.1, textTransform: "uppercase" }}>Em breve</span>
  } else if (vez) {
    canhoto = (
      <>
        <span style={{ fontSize: "14px" }}>Sua</span>
        <span style={{ fontFamily: FONTE_CARTAZ, fontWeight: 600, fontSize: "34px", lineHeight: 1.1 }}>{vez}ª</span>
        <span style={{ fontSize: "14px" }}>vez</span>
      </>
    )
  } else {
    canhoto = <span style={{ fontFamily: FONTE_CARTAZ, fontWeight: 600, fontSize: "18px" }}>MCDb</span>
  }

  return (
    <div
      onClick={clicavel ? onClick : undefined}
      onKeyDown={clicavel ? (e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick() } }) : undefined}
      role={clicavel ? "button" : undefined}
      tabIndex={clicavel ? 0 : undefined}
      style={{
        display: "flex", background: PAPEL, border: `1.5px solid ${BORDA}`, borderRadius: "10px",
        overflow: "hidden", color: AZUL, fontFamily: FONTE_MAQUINA, cursor: clicavel ? "pointer" : "default",
        textAlign: "left", width: "100%", maxWidth: "560px", boxSizing: "border-box", height: preencher ? "100%" : "auto",
      }}
    >
      <div style={{ flex: 1, minWidth: 0, padding: "14px 14px 16px 16px" }}>
        <div style={{ fontSize: "15px", minHeight: "19px" }}>{teatro || ""}</div>
        <div style={{ fontFamily: FONTE_CARTAZ, fontWeight: 600, fontSize: "24px", lineHeight: 1.15, letterSpacing: "0.01em", margin: "4px 0 12px", textTransform: "uppercase", overflowWrap: "anywhere" }}>
          {titulo}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px 14px", borderTop: `1px dashed ${BORDA}`, paddingTop: "10px" }}>
          <Campo rotulo="Data" valor={formatarDataIngresso(data)} vazio={vazio} />
          <Campo rotulo="Hora" valor={formatarHoraIngresso(horario)} vazio={vazio} />
          <Campo rotulo="Assento" valor={assento} vazio={vazio} larguraTotal />
        </div>
        {privado && !vazio && (
          <div style={{ fontSize: "13px", color: "#7a6a45", marginTop: "10px" }}>Só você vê</div>
        )}
      </div>
      <div style={{
        width: "80px", flexShrink: 0, borderLeft: `2px dashed ${BORDA}`, background: AZUL, color: PAPEL,
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        textAlign: "center", padding: "8px 4px", boxSizing: "border-box",
      }}>
        {canhoto}
      </div>
    </div>
  )
}

// Botão recolhido de "Suas sessões" na página do musical.
// Tem cara de ingresso, mas não mostra nenhum ingresso: os ingressos só aparecem ao clicar.
export function BotaoIngressos({ total, resumo, aberto, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={aberto}
      style={{
        display: "flex", width: "100%", maxWidth: "560px", padding: 0, margin: 0,
        background: PAPEL, border: `1.5px solid ${BORDA}`, borderRadius: "10px", overflow: "hidden",
        color: AZUL, cursor: "pointer", textAlign: "left", boxSizing: "border-box",
      }}
    >
      <span style={{ flex: 1, minWidth: 0, padding: "14px 16px", display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <span style={{ fontFamily: FONTE_CARTAZ, fontWeight: 600, fontSize: "28px", lineHeight: 1.1 }}>Suas sessões</span>
        <span style={{ fontFamily: FONTE_MAQUINA, fontSize: "15px", marginTop: "6px", lineHeight: 1.3 }}>{resumo}</span>
      </span>
      <span style={{
        width: "104px", flexShrink: 0, borderLeft: `2px dashed ${BORDA}`, background: AZUL, color: PAPEL,
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        textAlign: "center", padding: "10px 6px", boxSizing: "border-box", fontFamily: FONTE_MAQUINA, fontSize: "14px", lineHeight: 1.2,
      }}>
        {total === 0 ? (
          <>
            <span style={{ fontSize: "30px", fontWeight: 700, lineHeight: 1 }}>+</span>
            <span style={{ marginTop: "4px" }}>Registrar sessão</span>
          </>
        ) : (
          <>
            <span style={{ fontFamily: FONTE_CARTAZ, fontWeight: 600, fontSize: "34px", lineHeight: 1.1 }}>{total}</span>
            <span style={{ marginTop: "2px" }}>{aberto ? "Esconder" : (total === 1 ? "Ver ingresso" : "Ver ingressos")}</span>
          </>
        )}
      </span>
    </button>
  )
}
