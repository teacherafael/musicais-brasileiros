import { useNavigate } from "react-router-dom"

function Privacidade() {
  const navigate = useNavigate()

  return (
    <main>
      <button className="voltar" onClick={() => navigate("/")}>← Voltar</button>
      <p className="section-label">MCDb — Musical Cast Database</p>
      <h1 className="page-title">Política de Privacidade</h1>
      <p style={{ fontSize: "13px", color: "#888", marginBottom: "32px" }}>Última atualização: 31 de dezembro de 2026</p>

      <p style={{ fontSize: "15px", color: "#444", lineHeight: "1.75", marginBottom: "24px" }}>
        Esta Política de Privacidade descreve como o MCDb (Musical Cast Database), disponível em mcdb.musicalcast.com.br, coleta, utiliza, armazena e protege os dados pessoais de seus usuários, em conformidade com a Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018 — LGPD). Ao utilizar a plataforma, você declara estar ciente das práticas aqui descritas.
      </p>

      {[
        {
          titulo: "1. Quem é o controlador dos dados",
          texto: "O MCDb é uma iniciativa ligada ao podcast Musical Cast e é operado de forma independente. Para qualquer assunto relacionado a dados pessoais — dúvidas, solicitações ou exercício de direitos — o contato é o e-mail musicalcastbr@gmail.com."
        },
        {
          titulo: "2. Quais dados coletamos",
          texto: "O acesso à plataforma é feito exclusivamente por conta Google. Ao entrar, recebemos do Google o seu nome de exibição, endereço de e-mail, foto de perfil e o identificador único da conta. Não temos acesso à sua senha do Google nem a qualquer outro dado da sua conta. Além disso, armazenamos o que você registra na plataforma: notas atribuídas a musicais, reações de recomendação, listas pessoais (\"Já vi\", \"Quero ver\", Top 5 favoritos e listas personalizadas), suas impressões escritas sobre os musicais, registros de sessões assistidas, fotos e comentários sobre a visão da plateia nos teatros, sua melhor marca no ranking do jogo Corrente dos Musicais (se você escolher participar), mensagens diretas, relações de seguir e ser seguido, informações opcionais de perfil (nome de exibição personalizado, foto personalizada, mini-bio e links para redes sociais) e as sugestões de musicais, os relatos de erro, as denúncias e as mensagens de contato enviados pelos formulários da plataforma."
        },
        {
          titulo: "3. Dados de navegação",
          texto: "Utilizamos o Cloudflare Web Analytics para entender o uso geral da plataforma. Essa ferramenta não utiliza cookies e não constrói perfis individuais de navegação: os dados são agregados e anônimos, como número de visitas e páginas mais acessadas. Também mantemos um contador próprio com o total de visitas à página de cada musical, que não registra quem visitou."
        },
        {
          titulo: "4. Para que usamos os dados",
          texto: "Utilizamos seus dados para permitir o acesso à sua conta e identificá-lo na plataforma, exibir suas listas e informações de perfil, calcular as médias e o ranking dos musicais catalogados, viabilizar as funcionalidades sociais (seguir, mensagens e notificações), enviar um e-mail de boas-vindas no primeiro cadastro, enviar comunicados eventuais sobre a plataforma, moderar conteúdos públicos e analisar denúncias, e entender de forma agregada como a plataforma é utilizada. Não vendemos, alugamos nem cedemos seus dados pessoais a terceiros para fins comerciais ou publicitários. A plataforma não exibe anúncios."
        },
        {
          titulo: "5. O que é público e o que é privado",
          texto: "Notas em estrelas: são privadas. Na plataforma, nenhum outro usuário vê a nota que você deu a um musical, com uma única exceção: quando você escolhe publicar suas impressões sobre ele. As notas também são usadas de forma agregada, para compor a média e o ranking.\n\nSuas impressões: você pode escrever o que achou de um musical e escolher quem pode ler. Elas começam privadas, visíveis na plataforma só para você. Se você decidir publicar, o texto e a sua nota para aquele musical ficam visíveis para qualquer pessoa que visitar o seu perfil, mesmo sem login. Eles não aparecem na página do musical. Você pode editar, tornar privadas ou apagar suas impressões quando quiser. Impressões públicas podem ser denunciadas por outros usuários e ocultadas pela administração. A denúncia guarda uma cópia do texto para análise.\n\nListas personalizadas e sessões assistidas: você define, em cada uma, se ela é pública ou privada. As privadas só aparecem para você.\n\nVisão da plateia: as fotos e os comentários que você envia passam por aprovação. Se aprovados, ficam públicos na página do teatro, junto com o seu nome.\n\nJogo Corrente dos Musicais: você pode jogar sem conta, e o seu recorde fica guardado só no seu aparelho. A participação no ranking é opcional. Se você entrar, seu nome, sua foto de perfil, sua melhor marca do mês e seu recorde ficam visíveis para qualquer pessoa. Você pode sair do ranking quando quiser, na própria página do jogo.\n\nReações de recomendação: podem ser públicas ou privadas, conforme a configuração escolhida por você no seu perfil.\n\nSempre públicos: suas informações de perfil, as listas \"Já vi\" e \"Quero ver\", o Top 5, quem você segue e quem segue você.\n\nMensagens diretas: são privadas entre os participantes da conversa.\n\nA administração do MCDb tem acesso técnico ao banco de dados, necessário para manter a plataforma, fazer cópias de segurança e atender a solicitações dos usuários."
        },
        {
          titulo: "6. Com quem os dados são compartilhados",
          texto: "Utilizamos serviços de terceiros para operar a plataforma, e cada um trata apenas os dados necessários à sua função: Google (Firebase Authentication) para autenticação de contas; Google (Cloud Firestore) para armazenamento do banco de dados; Vercel para hospedagem da aplicação; Cloudflare para armazenamento de imagens, DNS e analytics; e EmailJS para o envio do e-mail de boas-vindas. Esses serviços podem armazenar dados em servidores localizados fora do Brasil. Ao utilizar a plataforma, você está ciente dessa transferência internacional, realizada com base na execução do serviço solicitado. Além disso, podemos compartilhar dados quando houver obrigação legal, ordem judicial ou requisição de autoridade competente."
        },
        {
          titulo: "7. Por quanto tempo guardamos seus dados",
          texto: "Seus dados permanecem armazenados enquanto sua conta estiver ativa. Quando uma funcionalidade da plataforma é descontinuada, os dados pessoais associados a ela são eliminados, já que a finalidade que justificava sua coleta se encerrou. Fazemos cópias de segurança periódicas do banco de dados, que são substituídas por cópias mais novas. Por isso, dados apagados da plataforma ainda podem permanecer nessas cópias por cerca de dois meses."
        },
        {
          titulo: "8. Exclusão da conta",
          texto: "Você pode excluir sua conta a qualquer momento, sem precisar solicitar nada a ninguém: na sua página de perfil, clique em \"Editar perfil\" e depois em \"Deletar minha conta\". Por segurança, a plataforma pedirá que você confirme sua identidade fazendo login novamente antes de concluir a operação.\n\nSão apagados o seu cadastro (nome, e-mail e foto de perfil), mini-bio, links de redes sociais, notas, impressões, fotos e comentários da visão da plateia, participação no ranking do jogo Corrente dos Musicais, listas \"Já vi\", \"Quero ver\", Top 5 e listas personalizadas, registros de sessões assistidas, reações, mensagens diretas, notificações, relações de seguir e seguidores, e o próprio acesso à plataforma. Suas notas também saem do cálculo da média de cada musical. Se o seu perfil aparecia na página Comunidade, ele deixa de ser exibido na atualização seguinte dessa página.\n\nAlguns conteúdos não são apagados automaticamente: o arquivo da foto de perfil personalizada (que deixa de aparecer no site), sugestões, relatos de erro, denúncias e mensagens de contato. Para removê-los, escreva para musicalcastbr@gmail.com, de preferência antes de excluir a conta, para que possamos localizá-los.\n\nA exclusão não pode ser desfeita. Caso prefira, ou caso encontre qualquer dificuldade, você também pode solicitar a exclusão completa pelo mesmo e-mail, e o pedido será atendido em até 15 dias."
        },
        {
          titulo: "9. Seus direitos",
          texto: "A LGPD garante a você, a qualquer momento, o direito de confirmar se tratamos dados seus e acessá-los; corrigir dados incompletos, inexatos ou desatualizados; solicitar a anonimização, o bloqueio ou a eliminação de dados desnecessários ou tratados em desconformidade com a lei; solicitar a portabilidade dos seus dados; obter informação sobre com quem compartilhamos seus dados; revogar seu consentimento e solicitar a eliminação da conta; e ser informado sobre a possibilidade de não fornecer consentimento e sobre as consequências disso. Boa parte desses direitos pode ser exercida diretamente na plataforma: você edita suas informações de perfil, ajusta a privacidade das suas impressões, listas, sessões e reações e exclui sua conta sem intermediários. Para os demais casos, escreva para musicalcastbr@gmail.com. Responderemos em até 15 dias."
        },
        {
          titulo: "10. Segurança",
          texto: "Adotamos medidas técnicas para proteger seus dados, incluindo conexão criptografada (HTTPS) em toda a plataforma, autenticação delegada ao Google — de modo que não armazenamos senhas — e regras de acesso ao banco de dados que controlam o que cada usuário pode ver e alterar. Nenhum sistema é totalmente imune a incidentes. Caso ocorra algum incidente de segurança relevante que possa acarretar risco ou dano a você, comunicaremos os usuários afetados e a Autoridade Nacional de Proteção de Dados (ANPD), conforme exige a lei."
        },
        {
          titulo: "11. Menores de idade",
          texto: "A plataforma não é direcionada a menores de 13 anos. Caso identifiquemos um cadastro nessa faixa etária, a conta será excluída. Se você é responsável por um menor e acredita que ele forneceu dados à plataforma, entre em contato pelo e-mail indicado."
        },
        {
          titulo: "12. Dados de profissionais catalogados",
          texto: "O MCDb cataloga informações profissionais sobre artistas, equipes criativas, produtoras e demais profissionais do teatro musical brasileiro. Essas informações são obtidas de fontes públicas — sites oficiais, materiais de divulgação, publicações jornalísticas e assessorias de imprensa — e se limitam à atuação profissional dessas pessoas em produções teatrais, com finalidade documental e de interesse histórico e cultural. Profissionais que desejem solicitar correção ou revisão de informações a seu respeito podem escrever para musicalcastbr@gmail.com."
        },
        {
          titulo: "13. Alterações nesta Política",
          texto: "Esta Política pode ser atualizada a qualquer momento. A data da última atualização consta no topo desta página. Alterações relevantes serão comunicadas aos usuários pelos canais da plataforma."
        },
        {
          titulo: "14. Contato",
          texto: "Para qualquer dúvida, solicitação ou reclamação relacionada a dados pessoais, escreva para musicalcastbr@gmail.com."
        }
      ].map((item, i) => (
        <div key={i} style={{ marginBottom: "28px" }}>
          <h2 style={{ fontFamily: "var(--fonte-titulo)", fontSize: "18px", fontWeight: "700", marginBottom: "10px" }}>{item.titulo}</h2>
          {item.texto.split("\n\n").map((paragrafo, j) => (
            <p key={j} style={{ fontSize: "15px", color: "#444", lineHeight: "1.75", marginTop: j > 0 ? "12px" : undefined }}>{paragrafo}</p>
          ))}
        </div>
      ))}
    </main>
  )
}

export default Privacidade
