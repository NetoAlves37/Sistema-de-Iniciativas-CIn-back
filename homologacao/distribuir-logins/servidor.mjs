// Distribui logins de aluno da HOMOLOGAÇÃO por QR Code, para testes com várias pessoas.
//
//   cd homologacao/distribuir-logins && npm install && npm start
//
// O computador mostra um QR Code (http://<ip-da-rede>:8090). Cada celular que o lê toca em
// "Quero meu login" e recebe um aluno aleatório (aluno01..aluno70) que ninguém recebeu ainda,
// com a senha. O mesmo celular recebe sempre o mesmo login (cookie). Quem já recebeu o quê fica
// em `entregues.json`, então reiniciar o programa não repete ninguém. Para começar do zero:
// `npm start -- --zerar` (o arquivo antigo vira `entregues.anterior.json`).
//
// Variáveis opcionais: PORTA (8090), ENDERECO (IP que vai no QR, se o detectado estiver errado),
// TOTAL (70), FRONT_URL (endereço da aplicação de homologação), URL_PUBLICA (endereço público que
// vai no QR no lugar do IP local, por exemplo o de um túnel).
// Sem URL_PUBLICA, os celulares precisam estar na mesma rede do computador. Se a rede isola os
// aparelhos (comum em Wi-Fi de universidade), use um túnel:
//   npx cloudflared tunnel --url http://localhost:8090
// e rode com URL_PUBLICA=https://<endereço que ele mostrar>. Só dados fictícios de homologação.
import { randomBytes, randomInt } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import QRCode from 'qrcode';

const PORTA = Number(process.env.PORTA ?? 8090);
const TOTAL = Number(process.env.TOTAL ?? 70);
const FRONT_URL = process.env.FRONT_URL ?? 'https://sistema-de-iniciativas-cin-hml.vercel.app';
const ARQUIVO = new URL('./entregues.json', import.meta.url);
const ANTERIOR = new URL('./entregues.anterior.json', import.meta.url);

const LOGINS = Array.from({ length: TOTAL }, (_, i) => `aluno${String(i + 1).padStart(2, '0')}`);

// --- estado persistido ----------------------------------------------------------------------
if (process.argv.includes('--zerar') && existsSync(ARQUIVO)) {
  renameSync(ARQUIVO, ANTERIOR);
  console.log('Lista zerada (a anterior foi para entregues.anterior.json).');
}
/** @type {{ porDispositivo: Record<string, string>, entregas: { login: string, em: string }[] }} */
const estado = existsSync(ARQUIVO)
  ? JSON.parse(readFileSync(ARQUIVO, 'utf8'))
  : { porDispositivo: {}, entregas: [] };

function salvar() {
  const temporario = new URL('./entregues.json.tmp', import.meta.url);
  writeFileSync(temporario, JSON.stringify(estado, null, 2));
  renameSync(temporario, ARQUIVO);
}

const entregues = () => new Set(Object.values(estado.porDispositivo));
const restantes = () => LOGINS.filter((login) => !entregues().has(login));

// Sem `await` entre escolher e salvar: o Node atende uma requisição por vez neste trecho, então
// dois celulares ao mesmo tempo nunca recebem o mesmo login.
function entregar(dispositivo) {
  const ja = estado.porDispositivo[dispositivo];
  if (ja) return ja;
  const livres = restantes();
  if (livres.length === 0) return null;
  const login = livres[randomInt(livres.length)];
  estado.porDispositivo[dispositivo] = login;
  estado.entregas.push({ login, em: new Date().toISOString() });
  salvar();
  console.log(
    `${new Date().toLocaleTimeString('pt-BR')}  entregue ${login}  (${entregues().size}/${TOTAL})`,
  );
  return login;
}

// --- endereço que vai no QR -------------------------------------------------------------------
function enderecosDaRede() {
  const virtuais =
    /vEthernet|VirtualBox|VMware|WSL|Docker|Hyper-V|Loopback|Bluetooth|Tailscale|ZeroTier/i;
  const lista = [];
  for (const [nome, itens] of Object.entries(networkInterfaces())) {
    for (const item of itens ?? []) {
      // 169.254.x.x é endereço automático de adaptador sem rede: nenhum celular chega nele.
      if (item.family !== 'IPv4' || item.internal || item.address.startsWith('169.254.')) continue;
      const nota =
        (virtuais.test(nome) ? 0 : 10) +
        (item.address.startsWith('192.168.') ? 3 : item.address.startsWith('10.') ? 2 : 1);
      lista.push({ nome, endereco: item.address, nota });
    }
  }
  return lista.sort((a, b) => b.nota - a.nota);
}

const candidatos = enderecosDaRede();
const ENDERECO = process.env.ENDERECO ?? candidatos[0]?.endereco ?? 'localhost';
const URL_ALUNO = process.env.URL_PUBLICA
  ? `${process.env.URL_PUBLICA.trim().replace(/\/$/, '')}/aluno`
  : `http://${ENDERECO}:${PORTA}/aluno`;
const QR_SVG = await QRCode.toString(URL_ALUNO, {
  type: 'svg',
  margin: 1,
  errorCorrectionLevel: 'M',
});

// --- páginas ----------------------------------------------------------------------------------
const ESTILO = `
  *{box-sizing:border-box} body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  color:#1d1d1f;background:#f4f4f4;min-height:100vh;display:flex;align-items:center;justify-content:center}
  main{background:#fff;padding:32px 28px;border-radius:16px;box-shadow:0 4px 24px #0001;width:min(92vw,560px);text-align:center}
  .marca{color:#d5001c;letter-spacing:.12em;font-size:13px;font-weight:600;text-transform:uppercase}
  h1{font-weight:400;font-size:28px;margin:12px 0 20px} .dado{background:#f4f4f4;border-radius:10px;padding:14px;margin:10px 0}
  .rotulo{font-size:13px;color:#666;text-transform:uppercase;letter-spacing:.08em}
  .valor{font-size:34px;font-weight:600;font-family:ui-monospace,Consolas,monospace;user-select:all;margin-top:4px}
  .botao{display:inline-block;background:#d5001c;color:#fff;border:0;border-radius:999px;padding:16px 28px;
  font-size:17px;font-weight:600;text-decoration:none;cursor:pointer;margin-top:16px;width:100%}
  p{line-height:1.5;color:#444} main.telao{width:min(96vw,900px)} .qr svg{display:block;margin:0 auto;width:min(68vh,100%);height:auto} .pequeno{font-size:14px;color:#666}`;

const pagina = (
  titulo,
  corpo,
  classe = '',
) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title>
<style>${ESTILO}</style></head><body><main class="${classe}">${corpo}</main></body></html>`;

const paginaTelao = () =>
  pagina(
    'Logins de teste',
    `<div class="marca">Sistema de Iniciativas CIn · homologação</div>
     <h1>Aponte a câmera para pegar seu login</h1>
     <div class="qr">${QR_SVG}</div>
     <p class="pequeno">${URL_ALUNO}</p>
     <p><strong id="contador">${entregues().size} de ${TOTAL}</strong> logins entregues</p>
     <script>setInterval(async()=>{try{const s=await (await fetch('/status')).json();
     document.getElementById('contador').textContent=s.entregues+' de '+s.total}catch{}},3000)</script>`,
    'telao',
  );

const paginaPedir = () =>
  pagina(
    'Pegar login',
    `<div class="marca">Sistema de Iniciativas CIn · homologação</div>
     <h1>Seu login de teste</h1>
     <p>Você vai receber um login de <strong>aluno</strong> só seu, para usar durante o teste.</p>
     <form method="post" action="/aluno"><button class="botao">Quero meu login</button></form>`,
  );

const paginaLogin = (login) =>
  pagina(
    'Seu login',
    `<div class="marca">Sistema de Iniciativas CIn · homologação</div>
     <h1>Este é o seu login</h1>
     <div class="dado"><div class="rotulo">Usuário</div><div class="valor">${login}</div></div>
     <div class="dado"><div class="rotulo">Senha</div><div class="valor">${login}</div></div>
     <a class="botao" href="${FRONT_URL}" target="_blank" rel="noopener">Abrir o sistema</a>
     <p class="pequeno">Ele é só seu durante o teste. Se abrir esta página de novo neste celular,
     ele aparece outra vez. Se o login demorar, espere: o servidor gratuito leva até 2 minutos
     para acordar.</p>`,
  );

const paginaAcabou = () =>
  pagina(
    'Acabaram os logins',
    `<div class="marca">Sistema de Iniciativas CIn · homologação</div>
     <h1>Acabaram os logins</h1><p>Os ${TOTAL} logins de aluno já foram entregues. Fale com quem está
     organizando o teste.</p>`,
  );

// --- servidor ---------------------------------------------------------------------------------
function lerCookie(req, nome) {
  const par = (req.headers.cookie ?? '').split(';').map((c) => c.trim().split('='));
  return par.find(([k]) => k === nome)?.[1];
}

function responder(res, status, html, extra = {}) {
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    ...extra,
  });
  res.end(html);
}

const servidor = createServer((req, res) => {
  const caminho = new URL(req.url, 'http://x').pathname;
  let dispositivo = lerCookie(req, 'dispositivo');
  const cookie = {};
  if (!dispositivo || !/^[a-f0-9]{32}$/.test(dispositivo)) {
    dispositivo = randomBytes(16).toString('hex');
    cookie['set-cookie'] =
      `dispositivo=${dispositivo}; Max-Age=31536000; Path=/; HttpOnly; SameSite=Lax`;
  }

  if (req.method === 'GET' && caminho === '/') return responder(res, 200, paginaTelao(), cookie);
  if (req.method === 'GET' && caminho === '/status') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify({ entregues: entregues().size, total: TOTAL }));
  }
  if (caminho === '/aluno' && req.method === 'GET') {
    const ja = estado.porDispositivo[dispositivo];
    const html = ja ? paginaLogin(ja) : restantes().length === 0 ? paginaAcabou() : paginaPedir();
    return responder(res, 200, html, cookie);
  }
  if (caminho === '/aluno' && req.method === 'POST') {
    req.resume();
    const login = entregar(dispositivo);
    if (!login) return responder(res, 200, paginaAcabou(), cookie);
    // Redireciona para o GET: recarregar a página não pede outro login.
    res.writeHead(303, { location: '/aluno', ...cookie });
    return res.end();
  }
  responder(res, 404, pagina('Não encontrado', '<h1>Página não encontrada</h1>'));
});

servidor.listen(PORTA, '0.0.0.0', () => {
  console.log(`\nTelão (abra no computador e projete): http://localhost:${PORTA}`);
  console.log(`Endereço no QR Code: ${URL_ALUNO}`);
  console.log(`Logins entregues até agora: ${entregues().size} de ${TOTAL}`);
  if (candidatos.length > 1) {
    console.log(
      '\nOutros endereços desta máquina (se o do QR não abrir no celular, rode com ENDERECO=<ip>):',
    );
    for (const c of candidatos.slice(1)) console.log(`  ${c.endereco}  (${c.nome})`);
  }
  console.log('\nCtrl+C para parar. A lista de entregues fica salva em entregues.json.\n');
});
