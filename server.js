const http = require('http');
const fs = require('fs');
const path = require('path');

// Carrega variáveis do arquivo .env sem dependências externas.
const arquivoEnv = path.join(__dirname, '.env');
if (fs.existsSync(arquivoEnv)) {
    for (const linha of fs.readFileSync(arquivoEnv, 'utf8').split(/\r?\n/)) {
        const correspondencia = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(linha);
        if (correspondencia && !Object.hasOwn(process.env, correspondencia[1])) {
            process.env[correspondencia[1]] = correspondencia[2].replace(/^(['"])(.*)\1$/, '$2');
        }
    }
}

const {
    executarQueryNeon,
    obterUltimoErro,
    atualizarCategoria,
    excluirCategoriaBanco,
    categoriaExiste,
    listarProdutos,
    cadastrarProduto,
    atualizarProduto,
    excluirProdutoBanco
} = require('./scriptdb');

const PORTA = Number(process.env.PORT) || 3001;
const arquivos = {
    '/': ['index.html', 'text/html; charset=utf-8'],
    '/index.html': ['index.html', 'text/html; charset=utf-8'],
    '/produtos.html': ['produtos.html', 'text/html; charset=utf-8'],
    '/produtos': ['produtos.html', 'text/html; charset=utf-8'],
    '/categorias': ['index.html', 'text/html; charset=utf-8'],
    '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
    '/style.css': ['style.css', 'text/css; charset=utf-8']
};

function json(res, status, dados) {
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify(dados));
}

async function lerCorpo(req) {
    let corpo = '';
    for await (const parte of req) {
        corpo += parte;
        if (corpo.length > 1_000_000) {
            const erro = new Error('Corpo da requisição muito grande.');
            erro.status = 413;
            throw erro;
        }
    }
    try {
        return JSON.parse(corpo || '{}');
    } catch {
        const erro = new Error('O conteúdo enviado não é um JSON válido.');
        erro.status = 400;
        throw erro;
    }
}

function validarProduto(corpo) {
    const nome = String(corpo.nome ?? '').trim();
    const descricao = String(corpo.descricao ?? '').trim();
    const preco = Number(corpo.preco);
    const id_categoria = Number(corpo.id_categoria);
    const validade = corpo.validade ? String(corpo.validade) : null;

    if (corpo.id_categoria === '' || corpo.id_categoria === null || corpo.id_categoria === undefined ||
        !Number.isSafeInteger(id_categoria) || id_categoria <= 0) {
        return { erro: 'Selecione a categoria do produto.' };
    }
    if (!nome) return { erro: 'Informe o nome do produto.' };
    if (nome.length > 100) return { erro: 'O nome deve ter no máximo 100 caracteres.' };
    if (!descricao) return { erro: 'Informe a descrição do produto.' };
    if (corpo.preco === '' || corpo.preco === null || corpo.preco === undefined || !Number.isFinite(preco) || preco < 0) {
        return { erro: 'Informe um preço válido (zero ou maior).' };
    }
    if (validade && !/^\d{4}-\d{2}-\d{2}$/.test(validade)) {
        return { erro: 'Informe uma data de validade válida.' };
    }
    return { produto: { id_categoria, nome, descricao, preco, validade } };
}

const servidor = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    // Aceita barra final (ex.: /api/produtos/) e ignora o favicon.
    if (url.pathname.length > 1 && url.pathname.endsWith('/')) url.pathname = url.pathname.replace(/\/+$/, '');
    if (url.pathname === '/favicon.ico') { res.writeHead(204); return res.end(); }
    const rotaCategoria = /^\/api\/categorias\/(\d+)$/.exec(url.pathname);
    const rotaProduto = /^\/api\/produtos\/(\d+)$/.exec(url.pathname);

    try {
        // Diagnóstico: abra /api/saude para ver se o banco está configurado e respondendo.
        if (url.pathname === '/api/saude' && req.method === 'GET') {
            const configurada = Boolean(process.env.DATABASE_URL);
            const teste = configurada ? await executarQueryNeon('SELECT 1 AS ok') : null;
            return json(res, teste ? 200 : 500, { database_url_definida: configurada, banco_respondeu: teste !== null, motivo: teste ? null : (obterUltimoErro() || 'Variável DATABASE_URL não definida no servidor.') });
        }

        // Categorias
        if (url.pathname === '/api/categorias' && req.method === 'GET') {
            const linhas = await executarQueryNeon('SELECT * FROM categoria ORDER BY id_categoria');
            return linhas === null ? json(res, 500, { erro: `Falha ao consultar categorias. Motivo: ${obterUltimoErro()}` }) : json(res, 200, linhas);
        }
        if (url.pathname === '/api/categorias' && req.method === 'POST') {
            const corpo = await lerCorpo(req);
            const descricao = String(corpo.descricao ?? '').trim();
            if (!descricao) return json(res, 400, { erro: 'Informe o nome da categoria.' });
            const linhas = await executarQueryNeon('INSERT INTO categoria (descricao) VALUES ($1) RETURNING *', [descricao]);
            return linhas === null ? json(res, 500, { erro: 'Falha ao cadastrar categoria.' }) : json(res, 201, linhas[0]);
        }
        if (rotaCategoria && req.method === 'PUT') {
            const corpo = await lerCorpo(req);
            const descricao = String(corpo.descricao ?? '').trim();
            if (!descricao) return json(res, 400, { erro: 'Informe o nome da categoria.' });
            const linhas = await atualizarCategoria(Number(rotaCategoria[1]), descricao);
            if (linhas === null) return json(res, 500, { erro: 'Falha ao atualizar categoria.' });
            return linhas.length ? json(res, 200, linhas[0]) : json(res, 404, { erro: 'Categoria não encontrada.' });
        }
        if (rotaCategoria && req.method === 'DELETE') {
            const resultado = await excluirCategoriaBanco(Number(rotaCategoria[1]));
            if (resultado.erro) return json(res, 409, { erro: resultado.erro });
            return resultado.excluido ? json(res, 200, { mensagem: 'Categoria excluída.' }) : json(res, 404, { erro: 'Categoria não encontrada.' });
        }

        // Produtos
        if (url.pathname === '/api/produtos' && req.method === 'GET') {
            const linhas = await listarProdutos();
            return linhas === null ? json(res, 500, { erro: `Falha ao consultar produtos. Motivo: ${obterUltimoErro()}` }) : json(res, 200, linhas);
        }
        if (url.pathname === '/api/produtos' && req.method === 'POST') {
            const corpo = await lerCorpo(req);
            const validacao = validarProduto(corpo);
            if (validacao.erro) return json(res, 400, { erro: validacao.erro });
            const existe = await categoriaExiste(validacao.produto.id_categoria);
            if (existe === null) return json(res, 500, { erro: 'Não foi possível verificar a categoria.' });
            if (!existe.length) return json(res, 400, { erro: 'A categoria selecionada não existe.' });
            const linhas = await cadastrarProduto(validacao.produto);
            return linhas === null ? json(res, 500, { erro: 'Não foi possível cadastrar o produto. Verifique o banco e o arquivo .env.' }) : json(res, 201, linhas[0]);
        }
        if (rotaProduto && req.method === 'PUT') {
            const corpo = await lerCorpo(req);
            const validacao = validarProduto(corpo);
            if (validacao.erro) return json(res, 400, { erro: validacao.erro });
            const existe = await categoriaExiste(validacao.produto.id_categoria);
            if (existe === null) return json(res, 500, { erro: 'Não foi possível verificar a categoria.' });
            if (!existe.length) return json(res, 400, { erro: 'A categoria selecionada não existe.' });
            const linhas = await atualizarProduto(Number(rotaProduto[1]), validacao.produto);
            if (linhas === null) return json(res, 500, { erro: 'Falha ao atualizar produto.' });
            return linhas.length ? json(res, 200, linhas[0]) : json(res, 404, { erro: 'Produto não encontrado.' });
        }
        if (rotaProduto && req.method === 'DELETE') {
            const resultado = await excluirProdutoBanco(Number(rotaProduto[1]));
            if (resultado.erro) return json(res, resultado.conflito ? 409 : 500, { erro: resultado.erro });
            return resultado.excluido ? json(res, 200, { mensagem: 'Produto excluído.' }) : json(res, 404, { erro: 'Produto não encontrado.' });
        }

        // Arquivos do site
        if (req.method === 'GET' && Object.hasOwn(arquivos, url.pathname)) {
            const [nomeArquivo, tipo] = arquivos[url.pathname];
            const conteudo = await fs.promises.readFile(path.join(__dirname, nomeArquivo));
            res.writeHead(200, { 'Content-Type': tipo, 'Cache-Control': 'no-cache' });
            return res.end(conteudo);
        }

        return json(res, 404, { erro: 'Rota não encontrada.', caminho: url.pathname, metodo: req.method });
    } catch (erro) {
        console.error('Erro na requisição:', erro);
        if (!res.headersSent) return json(res, erro.status || 500, { erro: erro.status ? erro.message : 'Erro interno no servidor.' });
    }
});

// Local: node server.js  |  Vercel: exporta o handler (a Vercel não usa listen).
if (require.main === module) {
    servidor.listen(PORTA, () => console.log(`Loja do Zé rodando em http://localhost:${PORTA}`));
}
module.exports = (req, res) => servidor.emit('request', req, res);
