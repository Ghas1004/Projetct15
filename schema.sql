-- BANCO DE DADOS: LOJA DO ZÉ
-- Execute este arquivo inteiro no SQL Editor do Neon.
-- Pode ser executado várias vezes: NÃO apaga tabelas nem dados existentes.

CREATE TABLE IF NOT EXISTS cliente (
    id_cliente SERIAL PRIMARY KEY,
    nome VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    telefone BIGINT NOT NULL UNIQUE,
    endereco VARCHAR(150) NOT NULL
);

CREATE TABLE IF NOT EXISTS categoria (
    id_categoria SERIAL PRIMARY KEY,
    descricao TEXT NOT NULL
);

-- Cada produto pertence a UMA categoria (obrigatória).
CREATE TABLE IF NOT EXISTS produto (
    id_produto SERIAL PRIMARY KEY,
    id_categoria INTEGER NOT NULL,
    nome VARCHAR(100) NOT NULL,
    descricao TEXT NOT NULL,
    preco DECIMAL(19, 2) NOT NULL CHECK (preco >= 0),
    validade DATE,
    CONSTRAINT produto_categoria_fk
        FOREIGN KEY (id_categoria)
        REFERENCES categoria (id_categoria)
        ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS venda (
    id_venda SERIAL PRIMARY KEY,
    data_venda DATE DEFAULT CURRENT_DATE,
    id_cliente INTEGER,
    id_produto INTEGER,
    preco DECIMAL(10, 2) NOT NULL CHECK (preco >= 0),
    enviar_nota BOOLEAN DEFAULT FALSE,
    CONSTRAINT venda_cliente_fk
        FOREIGN KEY (id_cliente)
        REFERENCES cliente (id_cliente)
        ON DELETE RESTRICT,
    CONSTRAINT venda_produto_fk
        FOREIGN KEY (id_produto)
        REFERENCES produto (id_produto)
        ON DELETE RESTRICT
);

-- ============================================================
-- MIGRAÇÃO: para bancos que já tinham a tabela produto antiga
-- (id_categoria opcional e ON DELETE SET NULL).
-- Em um banco novo, os comandos abaixo não alteram nada.
-- ============================================================

-- 1) Cria a categoria "Sem categoria" somente se houver produtos sem categoria.
INSERT INTO categoria (descricao)
SELECT 'Sem categoria'
WHERE EXISTS (SELECT 1 FROM produto WHERE id_categoria IS NULL)
  AND NOT EXISTS (SELECT 1 FROM categoria WHERE descricao = 'Sem categoria');

-- 2) Move os produtos sem categoria para ela.
UPDATE produto
SET id_categoria = (SELECT MIN(id_categoria) FROM categoria WHERE descricao = 'Sem categoria')
WHERE id_categoria IS NULL;

-- 3) Torna a categoria obrigatória.
ALTER TABLE produto ALTER COLUMN id_categoria SET NOT NULL;

-- 4) Impede excluir categoria que ainda tem produtos.
ALTER TABLE produto DROP CONSTRAINT IF EXISTS produto_categoria_fk;
ALTER TABLE produto
    ADD CONSTRAINT produto_categoria_fk
    FOREIGN KEY (id_categoria)
    REFERENCES categoria (id_categoria)
    ON DELETE RESTRICT;

-- Índices para acelerar consultas e relacionamentos.
CREATE INDEX IF NOT EXISTS idx_produto_categoria ON produto (id_categoria);
CREATE INDEX IF NOT EXISTS idx_venda_cliente ON venda (id_cliente);
CREATE INDEX IF NOT EXISTS idx_venda_produto ON venda (id_produto);
