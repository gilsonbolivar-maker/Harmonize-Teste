// Versão do app: aparece no canto inferior direito de todas as telas.
// Suba o número a cada entrega, para saber qual versão o celular está mostrando.
export const VERSAO = '2.1.2';

export const CORES = {
  creme: '#F5EFE6',
  areia: '#E8D8C3',
  terracota: '#C1663F',
  argila: '#A0522D',
  caramelo: '#C68E4E',
  oliva: '#6B7B4B',
  musgo: '#4A5D3A',
  cafe: '#5C4033',
};


// Mesmos dados públicos do ClinicaMarcacao (config.js).
// A chave é publicável: quem protege os dados são as regras de acesso do banco.
export const CLINICA = {
  nome: 'Jimena Andrade',
  subtitulo: 'Harmonização Orofacial',
  registro: '',
  whatsapp: '77998000177',
  endereco: 'Avenida Santana, 328',
  cidade: 'Caetité — BA',
  instagram: 'jimennandrade',
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL || 'https://meprwchojnjtoottbqry.supabase.co',
  supabaseChave: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_04yVgvpeZRCqHk7XimGl5A_hLnmoWxs',
  abre: '08:00',
  fecha: '18:00',
  intervaloMin: 30,
  diasAtendimento: [1, 2, 3, 4, 5, 6] as number[],
  fuso: '-03:00',
};

export const CONFIGURACAO = {
  nome: CLINICA.nome, endereco: CLINICA.endereco, cidade: CLINICA.cidade,
  whatsapp: CLINICA.whatsapp, instagram: CLINICA.instagram, registro: CLINICA.registro,
  abre: CLINICA.abre, fecha: CLINICA.fecha, intervaloMin: CLINICA.intervaloMin,
  diasAtendimento: CLINICA.diasAtendimento,
  confirmacao: 'Olá, {nome}! Aqui é da clínica Dra. {clinica}. Confirmando seu horário de {procedimento} no dia {data} ({dia}) às {hora}, na {endereco}. Pode confirmar respondendo SIM? 😊',
  lembrete: 'Olá, {nome}! Aqui é da clínica Dra. {clinica}. Podemos agendar seu horário de retorno?',
};

export const STATUS = { marcado: 'Marcado', confirmado: 'Confirmado', atendido: 'Realizado', faltou: 'Faltou', cancelado: 'Cancelado' };
