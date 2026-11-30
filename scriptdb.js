function obterDatabaseUrl() {
    return process.env.DATABASE_URL;
}

// Guarda o motivo da última falha para facilitar o diagnóstico (nunca inclui a senha).
let ultimoErro = null;
function obterUltimoErro() {
    return ultimoErro;
}

async function executarQueryNeon(querySQL, parametros = []) {
    ultimoErro = null;
    const databaseUrl = (obterDatabaseUrl() || '').trim();
    if (!databaseUrl) {
        ultimoErro = 'Variável DATABASE_URL não definida no servidor.';
        console.error(ultimoErro);
        return null;
    }

    let endpoint;
    try {
        const host = new URL(databaseUrl).host;
        endpoint = `https://${host}/sql`;
    } catch (erro) {
        ultimoErro = 'DATABASE_URL inválida (confira se é só a URL postgresql://..., sem aspas nem "DATABASE_URL=").';
        console.error(ultimoErro, erro.message);
        return null;
    }

    try {
        const resposta = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Neon-Connection-String': databaseUrl,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ query: querySQL, params: parametros })
        });

        if (!resposta.ok) {
            const detalhe = await resposta.text();
            ultimoErro = `Neon HTTP ${resposta.status}: ${detalhe}`.slice(0, 300).replaceAll(databaseUrl, '[URL]');
            console.error(ultimoErro);
            return null;
        }

        const dados = await resposta.json();
        return dados.rows ?? [];
    } catch (erro) {
        ultimoErro = `Erro de conexão com o Neon: ${erro.cause?.message || erro.message}`;
        console.error(ultimoErro);
        return null;
    }
}

// CATEGORIAS
async function atualizarCategoria(id, descricao) {
    return executarQueryNeon(
        'UPDATE categoria SET descricao = $1 WHERE id_categoria = $2 RETURNING *',
        [descricao, id]
    );
}

async function excluirCategoriaBanco(id) {
    const produtos = await executarQueryNeon(
        'SELECT 1 FROM produto WHERE id_categoria = $1 LIMIT 1', [id]
    );
    if (produtos === null) return { erro: 'Não foi possível verificar os produtos vinculados.' };
    if (produtos.length) return { erro: 'Esta categoria possui produtos vinculados. Altere ou remova esses vínculos primeiro.' };

    const linhas = await executarQueryNeon(
        'DELETE FROM categoria WHERE id_categoria = $1 RETURNING id_categoria', [id]
    );
    if (linhas === null) return { erro: 'Não foi possível excluir a categoria no banco de dados.' };
    return { excluido: linhas.length > 0 };
}

// PRODUTOS
async function categoriaExiste(id) {
    return executarQueryNeon('SELECT 1 FROM categoria WHERE id_categoria = $1', [id]);
}

async function listarProdutos() {
    return executarQueryNeon(
        `SELECT p.id_produto, p.id_categoria, c.descricao AS categoria,
                p.nome, p.descricao, p.preco, p.validade
         FROM produto p
         LEFT JOIN categoria c ON c.id_categoria = p.id_categoria
         ORDER BY p.id_produto`
    );
}

async function cadastrarProduto(produto) {
    // O ID (id_produto) é gerado automaticamente pelo banco (SERIAL).
    return executarQueryNeon(
        `INSERT INTO produto (id_categoria, nome, descricao, preco, validade)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [produto.id_categoria, produto.nome, produto.descricao, produto.preco, produto.validade]
    );
}

async function atualizarProduto(id, produto) {
    return executarQueryNeon(
        `UPDATE produto
         SET id_categoria = $1, nome = $2, descricao = $3, preco = $4, validade = $5
         WHERE id_produto = $6 RETURNING *`,
        [produto.id_categoria, produto.nome, produto.descricao, produto.preco, produto.validade, id]
    );
}

async function excluirProdutoBanco(id) {
    const vendas = await executarQueryNeon(
        'SELECT 1 FROM venda WHERE id_produto = $1 LIMIT 1', [id]
    );
    if (vendas === null) return { erro: 'Não foi possível verificar se o produto possui vendas.' };
    if (vendas.length) {
        return { conflito: true, erro: 'Este produto está vinculado a uma venda e não pode ser excluído.' };
    }

    const linhas = await executarQueryNeon(
        'DELETE FROM produto WHERE id_produto = $1 RETURNING id_produto', [id]
    );
    if (linhas === null) return { erro: 'Não foi possível excluir o produto no banco de dados.' };
    return { excluido: linhas.length > 0 };
}

module.exports = {
    executarQueryNeon,
    obterUltimoErro,
    atualizarCategoria,
    excluirCategoriaBanco,
    categoriaExiste,
    listarProdutos,
    cadastrarProduto,
    atualizarProduto,
    excluirProdutoBanco
};
