const SUPABASE_URL = 'https://hjybkyzinvohzixtahrb.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhqeWJreXppbnZvaHppeHRhaHJiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk1NTU0ODgsImV4cCI6MjA4NTEzMTQ4OH0.MI00frBoJwXw8QlXkDIc2Gf5a618IM9t3fziesRuFhg'; 
const _supabase = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: window.sessionStorage, // Isso faz o login expirar ao fechar a aba
    autoRefreshToken: true,
    persistSession: true
  }
});

let poemaAtualId = null;
let todosOsPoemas = []; 
let contadorNotificacoes = 0;
let visualizandoArquivados = false; // Controle de estado para o filtro

// --- 1. AUTENTICAÇÃO E INTERFACE ---
async function gerenciarInterface() {
    const { data: { user } } = await _supabase.auth.getUser();
    const hash = window.location.hash;
    const isRecovery = hash && (hash.includes("type=recovery") || hash.includes("access_token="));
    
    if (user && !isRecovery) {
        const authSection = document.getElementById('auth-section');
        if (authSection) authSection.style.display = 'none';
        
        const loggedSection = document.getElementById('user-logged-section');
        if (loggedSection) {
            loggedSection.style.display = 'flex';
            const display = document.getElementById('user-email-display');
            if (display) {
                // Lógica de apelido para a admin
                const nomeExibicao = user.email === 'beatrizevangelista934@gmail.com' ? 'Bibia' : user.email.split('@')[0];
                display.innerText = nomeExibicao;
            }
        }

        if (user.email === 'beatrizevangelista934@gmail.com') {
            const areaPub = document.getElementById('area-publicacao');
            if (areaPub) {
                areaPub.style.display = 'block';
                if (!document.getElementById('btn-toggle-arquivo')) {
                    adicionarBotaoFiltroArquivo();
                }
            }
            const navNotif = document.querySelector('.notificacao-wrapper');
            if (navNotif) navNotif.style.display = 'flex';
            configurarRealtime();
        }
    }
}

function adicionarBotaoFiltroArquivo() {
    const area = document.getElementById('area-publicacao');
    if (!area) return;
    const btn = document.createElement('button');
    btn.id = "btn-toggle-arquivo";
    btn.innerText = "Ver Arquivados";
    btn.className = "btn-secundario";
    btn.style.marginTop = "10px";
    btn.onclick = () => {
        visualizandoArquivados = !visualizandoArquivados;
        btn.innerText = visualizandoArquivados ? "Ver Ativos" : "Ver Arquivados";
        carregarFeed();
    };
    area.appendChild(btn);
}

async function fazerLogin() {
    const email = document.getElementById('login-email').value;
    const senha = document.getElementById('login-senha').value;
    const captchaToken = document.querySelector('[name=h-captcha-response]').value;

    if (!captchaToken) {
        alert("Por favor, resolva o desafio de segurança (Captcha).");
        return;
    }

    const { error } = await _supabase.auth.signInWithPassword({ 
        email, 
        password: senha,
        options: { captchaToken }
    });

    if (error) alert("Dados incorretos ou erro: " + error.message);
    else window.location.reload(); 
}

async function fazerCadastro() {
    const email = document.getElementById('login-email').value;
    const senha = document.getElementById('login-senha').value;
    const captchaToken = document.querySelector('[name=h-captcha-response]').value;

    if (!email || !senha) return alert("Preencha todos os campos!");
    if (!captchaToken) return alert("Por favor, resolva o desafio de segurança.");

    const { error } = await _supabase.auth.signUp({ 
        email, 
        password: senha,
        options: { captchaToken }
    });

    if (error) alert("Erro: " + error.message);
    else alert("Cadastro realizado! Verifique o seu e-mail para confirmar a conta.");
}

// Funções de Recuperação de Senha
async function solicitarResetSenha() {
    const email = document.getElementById('login-email').value;
    if (!email) return alert("Insira o seu e-mail no campo acima primeiro!");

    const { error } = await _supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + '/index.html',
    });

    if (error) alert(error.message);
    else alert("E-mail de recuperação enviado! Verifique a sua caixa de entrada.");
}

_supabase.auth.onAuthStateChange(async (event, session) => {
    if (event === 'PASSWORD_RECOVERY') {
        // Mostra o modal de nova senha (deve existir no seu HTML)
        const modalReset = document.getElementById('modal-reset-senha');
        if (modalReset) {
            modalReset.style.display = 'flex';
        }

        const btnSalvar = document.getElementById('btn-salvar-senha');
        btnSalvar.onclick = async () => {
            const novaSenha = document.getElementById('nova-senha-input').value;
            if (novaSenha.length < 6) {
                alert("A senha deve ter no mínimo 6 caracteres.");
                return;
            }
            const { error } = await _supabase.auth.updateUser({ password: novaSenha });
            if (error) alert("Erro ao atualizar: " + error.message);
            else {
                alert("Senha alterada com sucesso!");
                window.location.hash = ""; // Limpa a URL
                window.location.reload();
            }
        };
    }
});

function fecharModalReset() {
    const modal = document.getElementById('modal-reset-senha');
    if (modal) modal.style.display = 'none';
    document.body.style.overflow = 'auto';
    // Remove qualquer resquício de hash da URL
    window.history.replaceState(null, null, window.location.pathname);
}

async function fazerLogout() { 
    await _supabase.auth.signOut(); 
    window.sessionStorage.clear(); // Limpa cache local
    window.location.href = 'index.html'; 
}

// --- 2. GESTÃO DE POEMAS ---
async function carregarFeed() {
    const { data: poemas } = await _supabase
        .from('Poemas')
        .select('*')
        .eq('arquivado', visualizandoArquivados)
        .order('criado_at', { ascending: false });
        
    todosOsPoemas = poemas || [];
    renderizarPoemas(todosOsPoemas);
}

async function renderizarPoemas(lista) {
    const feed = document.getElementById('feed-poemas');
    if (!feed) return;
    feed.innerHTML = "";
    
    const { data: { user } } = await _supabase.auth.getUser();
    const isAdmin = user && user.email === 'beatrizevangelista934@gmail.com';

    lista.forEach((poema, index) => {
        const dataObj = new Date(poema.criado_at);
        const dia = dataObj.getDate().toString().padStart(2, '0');
        const mesAno = dataObj.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).toUpperCase();
        const numero = (lista.length - index).toString().padStart(2, '0');

        // Criando elemento para evitar problemas com aspas no conteúdo
        const entry = document.createElement('div');
        entry.className = 'poema-entry';
        entry.onclick = () => abrirPoema(poema.id);
        
        entry.innerHTML = `
            <div class="poema-meta">
                <span class="poema-number">${numero}</span>
                <div class="poema-date-box"><span class="p-dia">${dia}</span><span class="p-mes">${mesAno}</span></div>
            </div>
            <div class="poema-body">
                <div class="poema-header-row"><h2 class="poema-title-v4">${poema.titulo}</h2><span class="poema-tag">${poema.categoria || 'Versos'}</span></div>
                <div class="poema-excerpt"><p>${poema.conteudo.substring(0, 120)}...</p></div>
            </div>
            ${isAdmin ? `<div class="admin-actions-v4" onclick="event.stopPropagation()">
                <button onclick="editarPoema(${poema.id})" class="btn-edit" title="Editar">✎</button>
                <button onclick="alternarArquivo(${poema.id}, ${poema.arquivado})" class="btn-archive">
                    ${poema.arquivado ? '📤' : '📥'}
                </button>
                <button onclick="apagarPoema(${poema.id})" class="btn-delete" title="Excluir">✕</button>
            </div>` : ''}`;
        
        feed.appendChild(entry);
    });
}

async function publicarPoema() {
    const titulo = document.getElementById('titulo-input').value;
    const conteudo = document.getElementById('conteudo-input').value;
    const btn = document.querySelector('.botao-publicar');

    if (!titulo || !conteudo) return alert("Preencha o título e o conteúdo!");

    btn.innerText = "A PROCESSAR...";
    btn.disabled = true;

    let erro;
    const dados = { titulo, categoria: document.getElementById('categoria-input').value, conteudo };

    if (poemaAtualId) {
        const { error } = await _supabase.from('Poemas').update(dados).eq('id', poemaAtualId);
        erro = error;
    } else {
        const { error } = await _supabase.from('Poemas').insert([{ ...dados, arquivado: false }]);
        erro = error;
    }

    if (erro) {
        alert("Erro: " + erro.message);
        btn.innerText = "Publicar poema";
        btn.disabled = false;
    } else {
        location.reload();
    }
}

async function apagarPoema(id) {
    if (confirm("Deseja apagar este verso?")) {
        await _supabase.from('Poemas').delete().eq('id', id);
        carregarFeed();
    }
}

async function alternarArquivo(id, estadoAtual) {
    if (confirm(`Deseja ${estadoAtual ? "desarquivar" : "arquivar"} este poema?`)) {
        await _supabase.from('Poemas').update({ arquivado: !estadoAtual }).eq('id', id);
        carregarFeed();
    }
}

function editarPoema(id) {
    const poema = todosOsPoemas.find(p => p.id === id);
    if (poema) {
        poemaAtualId = id;
        document.getElementById('titulo-input').value = poema.titulo;
        document.getElementById('categoria-input').value = poema.categoria;
        document.getElementById('conteudo-input').value = poema.conteudo;
        document.querySelector('.botao-publicar').innerText = "Salvar Alterações";
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
}

// --- 3. PESQUISA E FILTROS ---
function configurarFiltros() {
    const busca = document.getElementById('pesquisa-input');
    const filtro = document.getElementById('filtro-categoria');
    if (busca) busca.addEventListener('input', filtrar);
    if (filtro) filtro.addEventListener('change', filtrar);
}

function filtrar() {
    const termo = document.getElementById('pesquisa-input').value.toLowerCase();
    const cat = document.getElementById('filtro-categoria').value;
    const filtrados = todosOsPoemas.filter(p => (cat === "Todos" || p.categoria === cat) && p.titulo.toLowerCase().includes(termo));
    renderizarPoemas(filtrados);
}

// --- 4. MODAL E INTERAÇÕES ---
async function abrirPoema(id) {
    poemaAtualId = id;
    // Otimização: busca no array local em vez de chamar o banco de novo
    const poema = todosOsPoemas.find(p => p.id === id);
    if (!poema) return;

    const { data: { user } } = await _supabase.auth.getUser();
    const dataObj = new Date(poema.criado_at);
    const dia = dataObj.getDate().toString().padStart(2, '0');
    const mes = dataObj.toLocaleDateString('pt-BR', { month: 'long' }).toUpperCase();

    const modal = document.getElementById('modal-poema');
    modal.innerHTML = `
        <div class="modal-reader-container">
            <header class="reader-header"><button class="close-reader" onclick="fecharModal()">✕ Fechar</button></header>
            <article class="poema-completo">
                <div class="poema-intro-box">
                    <div class="data-artistica"><span class="d-dia">${dia}</span><span class="d-resto">${mes} / ${dataObj.getFullYear()}</span></div>
                    <h1 class="titulo-poema-v3">${poema.titulo}</h1>
                </div>
                <div class="corpo-poema-v3" style="white-space: pre-wrap;">${poema.conteudo}</div>
                <div class="interacoes-v3">
                    <button class="btn-acao" onclick="alternarLike(${id})"><span id="like-icon">♡</span> <span id="like-count-label">...</span></button>
                    <button class="btn-acao" onclick="compartilharPoema()">➦ Compartilhar</button>
                </div>
            </article>
            <section class="secao-reflexoes">
                <h3>Reflexões</h3>
                <div id="lista-comentarios"></div>
                ${user ? `
                <textarea id="comentario-input" class="input-poesia" placeholder="Deixe sua marca..."></textarea>
                <button onclick="enviarComentario()" class="botao-publicar">Enviar</button>` 
                : '<p>Inicie sessão para comentar.</p>'}
            </section>
        </div>`;

    modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    carregarComentarios(id);
    atualizarContagemLikes(id);
}

function fecharModal() {
    document.getElementById('modal-poema').style.display = 'none';
    document.body.style.overflow = 'auto';
    poemaAtualId = null;
}

async function alternarLike(id) {
    const { data: { user } } = await _supabase.auth.getUser();
    if (!user) return alert("Inicie sessão para curtir!");

    const { data: jaCurtiu } = await _supabase
        .from('Likes')
        .select('id')
        .eq('poema_id', id)
        .eq('user_id', user.id)
        .maybeSingle(); // Resolve o erro 406 na verificação individual

    if (jaCurtiu) {
        await _supabase.from('Likes').delete().eq('id', jaCurtiu.id);
    } else {
        // O user_id DEVE ser enviado para satisfazer o RLS
        await _supabase.from('Likes').insert([{ 
            poema_id: id, 
            user_id: user.id 
        }]);
    }
    atualizarContagemLikes(id);
}

async function atualizarContagemLikes(id) {
    const { count, error } = await _supabase
        .from('Likes')
        .select('id', { count: 'exact', head: true }) // 'id' é mais leve que '*'
        .eq('poema_id', id);

    if (!error) {
        const label = document.getElementById('like-count-label');
        if (label) label.innerText = `${count || 0} Curtidas`;
    }
}

async function compartilharPoema() {
    const poema = todosOsPoemas.find(p => p.id === poemaAtualId);
    const shareData = {
        title: `Poema: ${poema.titulo}`,
        text: `Confira este verso de Bibia: "${poema.titulo}"`,
        url: window.location.href,
    };

    try {
        if (navigator.share) {
            await navigator.share(shareData);
        } else {
            await navigator.clipboard.writeText(window.location.href);
            alert("Link copiado para a área de transferência!");
        }
    } catch (err) {
        console.error("Erro ao compartilhar", err);
    }
}

async function carregarComentarios(id) {
    const { data } = await _supabase.from('Comentarios').select('*').eq('poema_id', id).order('criado_at', { ascending: true });
    const { data: { user } } = await _supabase.auth.getUser();
    const lista = document.getElementById('lista-comentarios');
    if (!lista) return;
    
    lista.innerHTML = data?.length ? '' : '<p class="sem-notif">Sem reflexões ainda.</p>';
    
    data?.forEach(c => {
        const item = document.createElement('div');
        item.className = 'comentario-item';
        
        // Verifica se é a Bibia ou o autor do comentário
        const isOwner = user && (user.id === c.user_id || user.email === 'beatrizevangelista934@gmail.com');

        item.innerHTML = `
            <div class="comentario-header">
                <strong>@${c.usuario_nome}</strong>
                ${isOwner ? `<button onclick="apagarComentario(${c.id})" class="btn-delete-comentario">✕</button>` : ''}
            </div>
            <p>${c.texto}</p>
        `;
        lista.appendChild(item);
    });
}

async function apagarComentario(id) {
    if (confirm("Deseja remover esta reflexão?")) {
        const { error } = await _supabase.from('Comentarios').delete().eq('id', id);
        if (!error) carregarComentarios(poemaAtualId);
    }
}

async function enviarComentario() {
    const texto = document.getElementById('comentario-input').value;
    const { data: { user } } = await _supabase.auth.getUser();
    
    if (!texto || !user) return alert("Escreva algo ou faça login!");

    const { error } = await _supabase.from('Comentarios').insert([{ 
        poema_id: poemaAtualId, 
        user_id: user.id, // Garante que o ID do utilizador é enviado
        usuario_nome: user.email.split('@')[0], 
        texto: texto 
    }]);

    if (error) {
        console.error("Erro ao comentar:", error.message);
        alert("Não foi possível enviar o comentário.");
    } else {
        document.getElementById('comentario-input').value = '';
        carregarComentarios(poemaAtualId);
    }
}

// --- 6. REALTIME E NOTIFICAÇÕES ---
function configurarRealtime() {
    console.log("A ligar ao canal de notificações...");
    _supabase.removeAllChannels();
    
    _supabase.channel('feedback-realtime')
        .on('postgres_changes', { 
            event: 'INSERT', 
            schema: 'public', 
            table: 'Notificacoes' 
        }, payload => {
            registrarNotificacao(payload.new.mensagem);
        })
        .subscribe();
}

function registrarNotificacao(msg) {
    const lista = document.getElementById('lista-notificacoes-area');
    const badge = document.getElementById('notificacao-badge');
    if (lista) {
        if (lista.querySelector('.sem-notif')) lista.innerHTML = '';
        const item = document.createElement('div');
        item.className = 'item-notif';
        item.innerHTML = `<strong>${new Date().toLocaleTimeString()}</strong>: ${msg}`;
        lista.prepend(item);
        contadorNotificacoes++;
        if (badge) { badge.innerText = contadorNotificacoes; badge.style.display = 'block'; }
    }
}

function toggleNotificacoes() {
    const painel = document.getElementById('painel-notificacoes');
    if (painel) {
        painel.classList.toggle('ativo');
        if (painel.classList.contains('ativo')) {
            // Limpa o contador visual quando o admin abre o painel
            contadorNotificacoes = 0;
            const badge = document.getElementById('notificacao-badge');
            if (badge) {
                badge.innerText = "0";
                badge.style.display = 'none';
            }
        }
    }
}

async function carregarNotificacoesDoBanco() {
    const { data: notificacoes } = await _supabase
        .from('Notificacoes')
        .select('*')
        .eq('lida', false)
        .order('criado_at', { ascending: false });

    if (notificacoes && notificacoes.length > 0) {
        notificacoes.forEach(n => registrarNotificacao(n.mensagem));
    }
}

// --- 7. INICIALIZAÇÃO ---
document.addEventListener('DOMContentLoaded', async () => {
    await gerenciarInterface();
    await carregarFeed();
    configurarFiltros();

    // Adiciona isto para a Bibia carregar as notificações guardadas
    const { data: { user } } = await _supabase.auth.getUser();
    if (user && user.email === 'beatrizevangelista934@gmail.com') {
        await carregarNotificacoesDoBanco();
    }
});