import { lerDuracao } from "../musicalSchema"

// Campo "Duração" do admin (Adicionar musical, edição de sugestão e edição na página do musical).
// Guarda no form o total em minutos (`duracao`) e se há intervalo (`duracaoIntervalo`).
// Quem só tiver o total em minutos pode digitar, por exemplo, 150 em "min": vira 2h30.
export default function CampoDuracao({ form, setForm }) {
  const total = lerDuracao(form.duracao)
  const horas = Math.floor(total / 60)
  const minutos = total % 60

  const numero = (texto) => Number(texto.replace(/\D/g, "").slice(0, 3)) || 0
  const mudar = (h, m) => setForm(prev => ({ ...prev, duracao: h * 60 + m }))

  const estiloInput = { width: "70px", padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", outline: "none" }
  const estiloTexto = { fontSize: "15px", color: "#444" }

  return (
    <div style={{ marginBottom: "16px" }}>
      <label style={{ display: "block", fontSize: "13px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px" }}>
        Duração
      </label>
      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
        <input type="text" inputMode="numeric" aria-label="Horas" value={horas || ""}
          onChange={e => mudar(numero(e.target.value), minutos)} style={estiloInput} />
        <span style={estiloTexto}>h</span>
        <input type="text" inputMode="numeric" aria-label="Minutos" value={minutos || ""}
          onChange={e => mudar(horas, numero(e.target.value))} style={estiloInput} />
        <span style={estiloTexto}>min</span>
        <label style={{ ...estiloTexto, display: "inline-flex", alignItems: "center", gap: "8px", marginLeft: "12px", cursor: "pointer" }}>
          <input type="checkbox" checked={form.duracaoIntervalo === true}
            onChange={e => setForm(prev => ({ ...prev, duracaoIntervalo: e.target.checked }))} />
          Com intervalo
        </label>
      </div>
      <p style={{ fontSize: "13px", color: "#888", margin: "6px 0 0", lineHeight: 1.5 }}>
        Tempo total da montagem brasileira, já contando o intervalo. Vazio, não aparece na página.
      </p>
    </div>
  )
}
