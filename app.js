function mostrarMensagem(elemento, texto, erro = false) {
    elemento.textContent = texto;
    elemento.classList.toggle('erro', erro);
}

function itemVazio(texto) {
    const item = document.createElement('li');
    item.className = 'vazio';
    item.textContent = texto;
    return item;
}

function botaoAcao(texto, classe, aoClicar) {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = `pequeno ${classe}`.trim();
    botao.textContent = texto;
    botao.addEventListener('click', aoClicar);
    return botao;
}

// Linha de lista padrão (igual nas duas páginas): título, detalhe e botões Editar/Excluir.
function criarItem(titulo, detalhe, botoes) {
    const item = document.createElement('li');
    const texto = document.createElement('span');
    const forte = document.createElement('strong');
    forte.textContent = titulo;
    texto.append(forte);
    if (detalhe) {
        const pequeno = document.createElement('small');
        texto.append(document.createElement('br'), pequeno);
        pequeno.textContent = detalhe;
    }
    const acoes = document.createElement('div');
    acoes.className = 'acoes-registro';
    acoes.append(...botoes);
    item.append(texto, acoes);
    return item;
}

// CATEGORIAS: executa somente na página que contém o formulário de categorias.
const listaCategorias = document.getElementById('lista-categorias');
if (listaCategorias) {
    const formulario = document.getElementById('form-categoria');
    const campoDescricao = document.getElementById('descricao');
    const mensagem = document.getElementById('mensagem');
    const categoriaId = document.getElementById('categoria-id');
    const titulo = document.getElementById('titulo-categoria');
    const botaoSalvar = document.getElementById('btn-categoria');
    const botaoCancelar = document.getElementById('btn-cancelar-categoria');

    async function carregarCategorias() {
        listaCategorias.replaceChildren(itemVazio('Carregando...'));
        try {
            const resposta = await fetch('/api/categorias');
            const dados = await resposta.json();
            if (!resposta.ok) throw new Error(dados.erro || 'Falha ao carregar categorias.');
            listaCategorias.replaceChildren();
            dados.forEach(categoria => {
                const editar = botaoAcao('Editar', 'secundario', () => {
                    categoriaId.value = categoria.id_categoria;
                    campoDescricao.value = categoria.descricao;
                    titulo.textContent = `Editar categoria #${categoria.id_categoria}`;
                    botaoSalvar.textContent = 'Salvar';
                    botaoCancelar.hidden = false;
                    campoDescricao.focus();
                });
                const excluir = botaoAcao('Excluir', 'perigo', async () => {
                    if (!confirm(`Excluir a categoria "${categoria.descricao}"?`)) return;
                    try {
                        const r = await fetch(`/api/categorias/${categoria.id_categoria}`, { method: 'DELETE' });
                        const d = await r.json();
                        if (!r.ok) throw new Error(d.erro || 'Falha ao excluir categoria.');
                        mostrarMensagem(mensagem, 'Categoria excluída.');
                        await carregarCategorias();
                    } catch (e) { mostrarMensagem(mensagem, e.message, true); }
                });
                listaCategorias.appendChild(
                    criarItem(categoria.descricao, `ID: ${categoria.id_categoria}`, [editar, excluir])
                );
            });
            if (!dados.length) listaCategorias.appendChild(itemVazio('Nenhuma categoria cadastrada.'));
        } catch (erro) {
            listaCategorias.replaceChildren(itemVazio(`Erro: ${erro.message}`));
        }
    }

    function cancelarEdicao() {
        formulario.reset();
        categoriaId.value = '';
        titulo.textContent = 'Nova categoria';
        botaoSalvar.textContent = 'Cadastrar';
        botaoCancelar.hidden = true;
    }

    botaoCancelar.addEventListener('click', cancelarEdicao);
    formulario.addEventListener('submit', async evento => {
        evento.preventDefault();
        const id = categoriaId.value;
        try {
            const resposta = await fetch(id ? `/api/categorias/${id}` : '/api/categorias', {
                method: id ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ descricao: campoDescricao.value.trim() })
            });
            const dados = await resposta.json();
            if (!resposta.ok) throw new Error(dados.erro || 'Falha ao salvar categoria.');
            cancelarEdicao();
            mostrarMensagem(mensagem, id ? 'Categoria atualizada.' : 'Categoria cadastrada.');
            await carregarCategorias();
        } catch (erro) { mostrarMensagem(mensagem, erro.message, true); }
    });

    carregarCategorias();
}

// PRODUTOS: executa somente na página produtos.html.
const listaProdutos = document.getElementById('lista-produtos');
if (listaProdutos) {
    const formulario = document.getElementById('form-produto');
    const idEdicao = document.getElementById('produto-id');
    const campoCategoria = document.getElementById('categoria');
    const campoNome = document.getElementById('nome');
    const campoDescricao = document.getElementById('descricao');
    const campoPreco = document.getElementById('preco');
    const campoValidade = document.getElementById('validade');
    const mensagem = document.getElementById('mensagem-produto');
    const titulo = document.getElementById('titulo-produto');
    const botaoSalvar = document.getElementById('btn-produto');
    const botaoCancelar = document.getElementById('btn-cancelar-produto');

    async function carregarSelectCategorias() {
        try {
            const resposta = await fetch('/api/categorias');
            const categorias = await resposta.json();
            if (!resposta.ok) throw new Error(categorias.erro || 'Falha ao carregar categorias.');
            campoCategoria.replaceChildren();
            if (!categorias.length) {
                campoCategoria.add(new Option('Nenhuma categoria cadastrada', ''));
                botaoSalvar.disabled = true;
                mostrarMensagem(mensagem, 'Cadastre uma categoria antes de cadastrar produtos.', true);
                return;
            }
            campoCategoria.add(new Option('Selecione uma categoria', ''));
            categorias.forEach(c => campoCategoria.add(new Option(c.descricao, c.id_categoria)));
            botaoSalvar.disabled = false;
        } catch (erro) {
            campoCategoria.replaceChildren(new Option('Erro ao carregar categorias', ''));
            mostrarMensagem(mensagem, erro.message, true);
        }
    }

    async function carregarProdutos() {
        listaProdutos.replaceChildren(itemVazio('Carregando produtos...'));
        try {
            const resposta = await fetch('/api/produtos');
            const produtos = await resposta.json();
            if (!resposta.ok) throw new Error(produtos.erro || 'Falha ao carregar produtos.');
            listaProdutos.replaceChildren();
            produtos.forEach(produto => {
                const validade = produto.validade ? String(produto.validade).slice(0, 10) : 'Não informada';
                const detalhe = `ID: ${produto.id_produto} | Categoria: ${produto.categoria ?? 'Sem categoria'} | ` +
                    `Preço: R$ ${Number(produto.preco).toFixed(2)} | Validade: ${validade} | ${produto.descricao}`;

                const editar = botaoAcao('Editar', 'secundario', () => {
                    idEdicao.value = produto.id_produto;
                    campoCategoria.value = produto.id_categoria ?? '';
                    campoNome.value = produto.nome;
                    campoDescricao.value = produto.descricao;
                    campoPreco.value = produto.preco;
                    campoValidade.value = produto.validade ? String(produto.validade).slice(0, 10) : '';
                    titulo.textContent = `Editar produto #${produto.id_produto}`;
                    botaoSalvar.textContent = 'Salvar alterações';
                    botaoCancelar.hidden = false;
                    campoNome.focus();
                });
                const excluir = botaoAcao('Excluir', 'perigo', async () => {
                    if (!confirm(`Excluir o produto "${produto.nome}"?`)) return;
                    try {
                        const r = await fetch(`/api/produtos/${produto.id_produto}`, { method: 'DELETE' });
                        const d = await r.json();
                        if (!r.ok) throw new Error(d.erro || 'Falha ao excluir produto.');
                        mostrarMensagem(mensagem, 'Produto excluído.');
                        if (idEdicao.value === String(produto.id_produto)) cancelarEdicaoProduto();
                        await carregarProdutos();
                    } catch (e) { mostrarMensagem(mensagem, e.message, true); }
                });
                listaProdutos.appendChild(criarItem(produto.nome, detalhe, [editar, excluir]));
            });
            if (!produtos.length) listaProdutos.appendChild(itemVazio('Nenhum produto cadastrado.'));
        } catch (erro) {
            listaProdutos.replaceChildren(itemVazio(`Erro: ${erro.message}`));
        }
    }

    function cancelarEdicaoProduto() {
        formulario.reset();
        idEdicao.value = '';
        titulo.textContent = 'Novo produto';
        botaoSalvar.textContent = 'Cadastrar produto';
        botaoCancelar.hidden = true;
    }

    botaoCancelar.addEventListener('click', cancelarEdicaoProduto);
    formulario.addEventListener('submit', async evento => {
        evento.preventDefault();
        const editando = Boolean(idEdicao.value);
        const produto = {
            id_categoria: campoCategoria.value,
            nome: campoNome.value.trim(),
            descricao: campoDescricao.value.trim(),
            preco: campoPreco.value,
            validade: campoValidade.value || null
        };
        try {
            const resposta = await fetch(editando ? `/api/produtos/${idEdicao.value}` : '/api/produtos', {
                method: editando ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(produto)
            });
            const dados = await resposta.json();
            if (!resposta.ok) throw new Error(dados.erro || 'Falha ao salvar produto.');
            cancelarEdicaoProduto();
            mostrarMensagem(mensagem, editando ? 'Produto atualizado.' : `Produto cadastrado. ID: ${dados.id_produto}`);
            await carregarProdutos();
        } catch (erro) { mostrarMensagem(mensagem, erro.message, true); }
    });

    carregarSelectCategorias();
    carregarProdutos();
}
