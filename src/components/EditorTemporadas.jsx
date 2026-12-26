import { encontrarTeatroPorNome, teatros as TEATROS_CADASTRADOS } from "../data/teatros"

// Editor do Em cartaz (temporadas com datas, horários e ingressos), usado na
// aba "Adicionar musical" do Admin. Grava os mesmos campos do editor da
// página do musical (Musical.jsx).
export default function EditorTemporadas({ temporadas, setTemporadas }) {
  const estiloCampo = { width: "100%", minWidth: 0, maxWidth: "100%", display: "block", boxSizing: "border-box", padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", background: "#fff" }
  const rotulo = { display: "block", fontSize: "13px", color: "#666", marginBottom: "4px" }
  const aviso = { fontSize: "13px", color: "#cc7a00", margin: "8px 0 0" }

  return (
    <div style={{ marginBottom: "20px", background: "#fafaf7", border: "1px solid #e8e8e4", borderRadius: "10px", padding: "16px" }}>
      <label style={{ display: "block", fontSize: "13px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px" }}>
        Em cartaz (temporadas)
      </label>
      <p style={{ fontSize: "13px", color: "#888", marginTop: 0, marginBottom: "12px", lineHeight: 1.5 }}>
        O musical entra no carrossel EM CARTAZ 30 dias antes do início (com "Estreia") e sai sozinho depois do fim. Sem início, conta como já estreado. Sem fim, fica até você preencher. Deixe sem temporada se o musical não estiver em cartaz.
      </p>
      <datalist id="teatros-cadastrados-novo">
        {TEATROS_CADASTRADOS.map(t => <option key={t.id} value={t.nomeOficial} />)}
      </datalist>
      {temporadas.map((item, i) => {
        const mudar = (chave, valor) => {
          const novo = [...temporadas]
          novo[i] = { ...novo[i], [chave]: valor }
          setTemporadas(novo)
        }
        const temTeatro = !!item.teatro.trim()
        const temOutroDado = !!(item.inicio || item.fim || item.horarios.trim() || item.linkIngressos.trim())
        const teatroAchado = temTeatro ? encontrarTeatroPorNome(item.teatro) : null
        return (
          <div key={i} style={{ background: "#fff", border: "1px solid #e8e8e4", borderRadius: "8px", padding: "12px", marginBottom: "10px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: "10px" }}>
              <div style={{ gridColumn: "1 / -1" }}>
                <label style={rotulo}>Teatro</label>
                <input type="text" list="teatros-cadastrados-novo" value={item.teatro} onChange={e => mudar("teatro", e.target.value)} placeholder="ex: Teatro Santander" style={estiloCampo} />
                {temTeatro && (
                  teatroAchado
                    ? <p style={{ fontSize: "13px", color: "#888", margin: "4px 0 0" }}>{teatroAchado.cidade}</p>
                    : <p style={{ fontSize: "13px", color: "#cc7a00", margin: "4px 0 0" }}>Este teatro não está no teatros.js: a cidade e o endereço não vão aparecer.</p>
                )}
              </div>
              <div style={{ minWidth: 0 }}>
                <label style={rotulo}>Início (opcional)</label>
                <input type="date" value={item.inicio} onChange={e => mudar("inicio", e.target.value)} style={estiloCampo} />
              </div>
              <div style={{ minWidth: 0 }}>
                <label style={rotulo}>Fim (opcional)</label>
                <input type="date" value={item.fim} onChange={e => mudar("fim", e.target.value)} style={estiloCampo} />
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <label style={rotulo}>Horários</label>
                <input type="text" value={item.horarios} onChange={e => mudar("horarios", e.target.value)} placeholder="ex: Qui e sex 20h · Sáb 16h e 20h · Dom 15h e 19h" style={estiloCampo} />
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <label style={rotulo}>Link de ingressos</label>
                <input type="text" value={item.linkIngressos} onChange={e => mudar("linkIngressos", e.target.value)} placeholder="https://..." style={estiloCampo} />
              </div>
            </div>
            {!temTeatro && temOutroDado && (
              <p style={aviso}>Preencha o teatro: sem ele, esta temporada não é salva.</p>
            )}
            {temTeatro && !item.inicio && !item.fim && (
              <p style={aviso}>Sem início e sem fim, o musical fica no carrossel até você preencher o fim ou remover a temporada.</p>
            )}
            {item.inicio && item.fim && item.fim < item.inicio && (
              <p style={{ fontSize: "13px", color: "#cc0000", margin: "8px 0 0" }}>O fim está antes do início.</p>
            )}
            <button type="button" onClick={() => setTemporadas(temporadas.filter((_, idx) => idx !== i))}
              style={{ background: "none", border: "none", padding: "8px 0 0", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#cc0000", cursor: "pointer" }}>
              Remover temporada
            </button>
          </div>
        )
      })}
      <button type="button" onClick={() => setTemporadas([...temporadas, { teatro: "", inicio: "", fim: "", horarios: "", linkIngressos: "" }])}
        style={{ background: "none", border: "1px dashed #ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#888", cursor: "pointer" }}>
        + Adicionar temporada
      </button>
    </div>
  )
}
