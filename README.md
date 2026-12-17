# Gestão Patrimonial — Departamento de Suprimentos

MVP inicial em React + Vite + Supabase. O projeto separa o controle patrimonial do ALMOB. Não implementa estoque, retirada ou devolução operacional.

## O que já existe nesta versão
- Interface web responsiva com dashboard, lista de equipamentos, localização, fila de manutenção, relatórios-resumo e perfis.
- Cadastro individual de bens com plaqueta, categoria, setor, centro de custo, responsável, localização e conservação.
- Histórico de transferências, empréstimos, devoluções, manutenções e baixas, persistido no navegador em modo demonstração ou no Supabase.
- Conexão opcional com Supabase via `.env`.
- Estrutura SQL inicial com equipamentos, obras, movimentações, solicitações, registros de manutenção, perfis e auditoria.
- Regra de segurança no banco: somente `admin` ou `suprimentos` pode aprovar/reprovar solicitações.
- Modelo de perfis: `admin`, `suprimentos`, `obra`, `consulta`.

## Executar localmente
1. Instale Node.js 20 ou superior.
2. Na pasta do projeto, execute `npm install`.
3. Copie `.env.example` para `.env` e preencha as credenciais do Supabase (opcional para ver o protótipo).
4. Execute `npm run dev` e abra o endereço indicado pelo Vite.

Sem `.env`, o sistema abre em modo demonstração com dados fictícios. Esses dados não são persistidos.

## Publicar no GitHub Pages
O workflow `.github/workflows/deploy.yml` compila e publica o aplicativo automaticamente a cada atualização na branch `main`. Nas configurações de Pages do repositório, selecione **GitHub Actions** como fonte de publicação.

## Configurar Supabase
1. Crie um projeto Supabase.
2. No SQL Editor, execute `supabase/schema.sql`.
3. Para um banco criado anteriormente, execute também `supabase/migrations/20261217_equipment_registration_and_movements.sql`.
4. Em Authentication, habilite e cadastre os usuários.
5. Insira um registro em `profiles` para cada usuário, com o mesmo UUID do Auth e o perfil apropriado.
6. Configure `.env` com a URL e a chave `anon` pública do projeto.
7. Reinicie o Vite.

**Não coloque a chave `service_role` no navegador.** Ela é secreta.

## Importação da planilha
A planilha enviada deve ser tratada como fonte de migração, mas precisa de saneamento antes da carga:
- `Cadastro`: número de patrimônio não é necessariamente único; preservar cada linha como ativo distinto usando o UUID interno.
- `Manutenção`: existem linhas repetidas de patrimônio e datas de manutenção vazias; reconciliar manualmente antes de relacionar registros.
- `Análise`: recalcular idade e depreciação usando datas atuais, após validar a regra financeira com Suprimentos.
- Não importar valores fictícios ou completar dados ausentes por suposição.

## Limitações desta entrega
Esta é uma primeira base técnica/MVP, não uma implantação pronta para produção. Ainda faltam:
- Fluxos completos de criação e atualização de solicitações pela equipe da obra.
- Gestão de usuários e convites pela interface.
- CRUD completo de obras e movimentações.
- Upload de fotos/documentos e QR Code.
- Cálculo de score/depreciação validado com as regras oficiais da empresa.
- Importador XLSX com pré-visualização, detecção de duplicidades e reconciliação.
- Testes de segurança, backup, monitoramento e publicação em domínio.
- Integração ALMOB: depende de API/exportação autorizada e documentação do fornecedor.

Antes de usar dados reais, revisar permissões/RLS e testar com usuários de cada perfil.


## Atualização: planilha Praça e Marista
Foi incorporada a planilha `Patrimonio Praça e Marista.xlsx` à base demonstrativa:
- 108 registros: 76 da origem PRAÇA e 32 da origem MARISTA.
- 3 registros sem valor na coluna Serial; 11 sem Marca.
- 8 valores de Serial aparecem repetidos (17 linhas envolvidas). Os registros foram preservados individualmente; não foram mesclados.
- A coluna `Serial` foi mapeada para `serial_number`; a coluna `Observação` foi preservada em `notes`; `Origem` foi associada às localizações PRAÇA e MARISTA.
- O status operacional não foi inferido a partir das observações. O script SQL usa `disponivel` como valor técnico inicial e mantém a observação original em `notes`; validar isso antes de produção.
- O script `supabase/import_praca_marista.sql` é uma importação inicial e não deve ser executado duas vezes, pois criará registros duplicados. Faça backup e revise antes de executar.
