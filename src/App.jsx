import React, { useEffect, useState } from 'react';
import { supabase, hasSupabase } from './supabase';
import { Boxes, LayoutDashboard, Package, Wrench, MapPin, FileBarChart, Users, Search, Plus, Bell, LogOut, ArrowUpRight, CheckCircle2, AlertTriangle, X, Save, RefreshCw } from 'lucide-react';
import importedAssets from './data/patrimonio_praca_marista.json';

const demo = importedAssets;
const money = n => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const statusLabels = {
  disponivel: 'Disponível',
  em_obra: 'Em obra',
  em_manutencao: 'Em manutenção',
  baixado: 'Baixado'
};

export default function App() {
 const [page,setPage]=useState('Visão geral');
 const [items,setItems]=useState(demo);
 const [requests,setRequests]=useState([
  {id:'SOL-001',equipment:'Esmerilhadeira Bosch • BB - 17',origin:'SPE 030',description:'Equipamento apresentando ruído anormal.',date:'16/12/2026',status:'Aguardando suprimentos'},
  {id:'SOL-002',equipment:'Soprador térmico Vonder • BB-259',origin:'Obra 02',description:'Avaliação de funcionamento.',date:'15/12/2026',status:'Em análise'}
 ]);
 const [search,setSearch]=useState('');
 const [modal,setModal]=useState('');
 const [form,setForm]=useState({patrimonio:'',nome:'',categoria:'Ferramenta elétrica',obra:'Almoxarifado central',valor:'',condicao:'Boa'});
 const [notice,setNotice]=useState('');
 const [user,setUser]=useState(null);
 const [login,setLogin]=useState({email:'',password:''});
 const [sessionChecked,setSessionChecked]=useState(!hasSupabase);
 const [selected,setSelected]=useState(null);

 useEffect(() => {
  if (!hasSupabase) return;
  supabase.auth.getSession().then(({data}) => {
   setUser(data.session?.user || null);
   setSessionChecked(true);
  });
  const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
   setUser(session?.user || null);
  });
  return () => subscription.unsubscribe();
 }, []);

 useEffect(() => {
  if (hasSupabase && user) {
   loadEquipment();
   loadRequests();
  }
 }, [user]);

 async function loadEquipment() {
  const { data, error } = await supabase
   .from('equipment')
   .select('*, jobs(name)')
   .order('created_at', { ascending: false });
  if (error) {
   setNotice(error.message);
   return;
  }
  if (data) {
   setItems(data.map(x => ({
    id: x.id,
    patrimonio: x.asset_tag || x.serial_number || '',
    nome: x.name,
    categoria: x.category || 'Não informado',
    marca: x.brand || '',
    obra: x.jobs?.name || x.purchase_location || 'Não definida',
    status: statusLabels[x.status] || 'Cadastrado',
    condicao: x.condition || 'Não avaliada',
    observacao: x.notes || '',
    valor: Number(x.purchase_value || 0),
    manutencoes: 0,
    custo: 0
   })));
  }
 }

 async function loadRequests() {
  const { data, error } = await supabase
   .from('maintenance_requests')
   .select('*, equipment(name, asset_tag, serial_number), jobs(name)')
   .order('requested_at', { ascending: false });
  if (error) return;
  if (data) {
   setRequests(data.map(r => ({
    id: r.id,
    equipment: r.equipment?.name || 'Equipamento não identificado',
    origin: r.jobs?.name || 'Local não informado',
    description: r.description,
    date: r.requested_at ? new Date(r.requested_at).toLocaleDateString('pt-BR') : '',
    status: r.status === 'aprovada' ? 'Aprovada' : r.status === 'reprovada' ? 'Reprovada' : r.status === 'em_analise' ? 'Em análise' : 'Aguardando suprimentos'
   })));
  }
 }

 async function signIn(e) {
  e.preventDefault();
  const { data, error } = await supabase.auth.signInWithPassword(login);
  if (error) setNotice(error.message);
  else setUser(data.user);
 }

 async function signOut() {
  await supabase.auth.signOut();
  setUser(null);
 }

 async function addEquipment(e) {
  e.preventDefault();
  if (hasSupabase && user) {
   let jobId = null;
   if (form.obra.trim()) {
    const code = form.obra.trim().toUpperCase();
    const { data: existing } = await supabase.from('jobs').select('id').ilike('name', form.obra.trim()).limit(1).maybeSingle();
    if (existing) jobId = existing.id;
    else {
     const { data: created, error: jobError } = await supabase.from('jobs').insert({ code, name: form.obra.trim() }).select('id').single();
     if (jobError) { setNotice(jobError.message); return; }
     jobId = created.id;
    }
   }
   const payload = {
    asset_tag: form.patrimonio || null,
    name: form.nome,
    category: form.categoria,
    current_job_id: jobId,
    purchase_value: Number(form.valor || 0),
    condition: form.condicao,
    status: 'disponivel',
    created_by: user.id
   };
   const { error } = await supabase.from('equipment').insert(payload);
   if (error) { setNotice(error.message); return; }
   await loadEquipment();
  } else {
   setItems(v => [{
    id:'EQ-'+String(v.length+1).padStart(4,'0'),
    patrimonio:form.patrimonio,
    nome:form.nome,
    categoria:form.categoria,
    obra:form.obra,
    status:'Cadastrado',
    condicao:form.condicao,
    valor:Number(form.valor||0),
    manutencoes:0,
    custo:0
   }, ...v]);
  }
  setModal('');
  setForm({patrimonio:'',nome:'',categoria:'Ferramenta elétrica',obra:'Almoxarifado central',valor:'',condicao:'Boa'});
  setNotice('Equipamento cadastrado.');
 }

 async function decide(id,status) {
  if (hasSupabase && user) {
   const supabaseStatus = status === 'Aprovada' ? 'aprovada' : 'reprovada';
   const { error } = await supabase.from('maintenance_requests').update({
    status: supabaseStatus,
    reviewed_by: user.id,
    reviewed_at: new Date().toISOString()
   }).eq('id', id);
   if (error) { setNotice(error.message); return; }
   await loadRequests();
  } else {
   setRequests(v => v.map(r => r.id === id ? {...r,status} : r));
  }
  setNotice(status === 'Aprovada' ? 'Solicitação aprovada pelo Suprimentos.' : 'Solicitação reprovada pelo Suprimentos.');
 }

 const filtered=items.filter(x=>[x.patrimonio,x.nome,x.obra,x.status].join(' ').toLowerCase().includes(search.toLowerCase()));
 const total=items.length, maintenance=items.filter(x=>x.status==='Em manutenção').length, noTag=items.filter(x=>!x.patrimonio).length, costs=items.reduce((a,x)=>a+(Number(x.custo)||0),0);
 const nav=[['Visão geral',LayoutDashboard],['Equipamentos',Package],['Localização',MapPin],['Manutenções',Wrench],['Relatórios',FileBarChart],['Usuários',Users]];
 if(!sessionChecked)return <div className="loading">Carregando sistema...</div>;
 if(hasSupabase&&!user)return <div className="login"><div className="login-card"><div className="brand-mark"><Boxes/></div><p className="eyebrow">DEPARTAMENTO DE SUPRIMENTOS</p><h1>Gestão Patrimonial</h1><p className="muted">Entre com seu usuário corporativo.</p><form onSubmit={signIn}><label>E-mail<input type="email" required value={login.email} onChange={e=>setLogin({...login,email:e.target.value})}/></label><label>Senha<input type="password" required value={login.password} onChange={e=>setLogin({...login,password:e.target.value})}/></label><button className="primary full">Entrar</button></form>{notice&&<p className="notice">{notice}</p>}</div></div>;
 return <div className="app"><aside className="sidebar"><div className="brand"><div className="brand-mark"><Boxes size={22}/></div><div><b>SUPRIMENTOS</b><small>GESTÃO PATRIMONIAL</small></div></div><div className="nav-label">MENU PRINCIPAL</div><nav>{nav.map(([name,Icon])=><button key={name} className={page===name?'nav-item active':'nav-item'} onClick={()=>setPage(name)}><Icon size={18}/>{name}</button>)}</nav><div className="sidebar-bottom"><div className="user-mini"><div className="avatar">S</div><div><b>{user?.email||'Equipe Suprimentos'}</b><small>{hasSupabase?'Usuário conectado':'Modo demonstração'}</small></div></div>{hasSupabase&&<button className="nav-item" onClick={signOut}><LogOut size={17}/> Sair</button>}</div></aside><main className="main"><header className="topbar"><div><span className="crumb">Suprimentos</span><span className="slash">/</span><b>{page}</b></div><div className="top-actions"><span className="connection"><i/> {hasSupabase?'Conectado':'Demonstração'}</span><button className="icon-btn" title="Notificações"><Bell size={18}/></button></div></header><div className="content"><div className="page-heading"><div><p className="eyebrow">CONTROLE E INTELIGÊNCIA</p><h1>{page}</h1><p className="muted">{page==='Visão geral'?'Acompanhe os indicadores e a situação do patrimônio da empresa.':'Consulte e gerencie as informações do departamento.'}</p></div>{page==='Equipamentos'&&<button className="primary" onClick={()=>setModal('equipment')}><Plus size={17}/> Novo equipamento</button>}</div>
 {page==='Visão geral'&&<><div className="stats"><Stat icon={Package} label="Equipamentos cadastrados" value={total} tone="blue" sub="Base patrimonial"/><Stat icon={Wrench} label="Em manutenção" value={maintenance} tone="amber" sub="Acompanhamento"/><Stat icon={AlertTriangle} label="Sem patrimônio" value={noTag} tone="red" sub="Precisam de identificação"/><Stat icon={FileBarChart} label="Custo de manutenção" value={money(costs)} tone="green" sub="Valores registrados"/></div><div className="two-col"><section className="panel"><div className="panel-head"><div><h3>Equipamentos recentes</h3><p>Últimos registros patrimoniais</p></div><button className="text-btn" onClick={()=>setPage('Equipamentos')}>Ver todos <ArrowUpRight size={15}/></button></div><EquipmentTable items={items.slice(0,5)} onSelect={setSelected}/></section><section className="panel"><div className="panel-head"><div><h3>Solicitações de manutenção</h3><p>Aprovação exclusiva do Suprimentos</p></div><span className="count">{requests.filter(r=>r.status==='Aguardando suprimentos').length} pendentes</span></div>{requests.map(r=><div className="request" key={r.id}><div className="request-top"><b>{r.id}</b><span className={r.status==='Aprovada'?'pill green':r.status==='Reprovada'?'pill red':'pill amber'}>{r.status}</span></div><strong>{r.equipment}</strong><p>{r.description}</p><small>{r.origin} • {r.date}</small>{r.status==='Aguardando suprimentos'&&<div className="request-actions"><button className="approve" onClick={()=>decide(r.id,'Aprovada')}><CheckCircle2 size={14}/> Aprovar</button><button className="reject" onClick={()=>decide(r.id,'Reprovada')}>Reprovar</button></div>}</div>)}</section></div></>}
 {page==='Equipamentos'&&<section className="panel"><div className="toolbar"><div className="search"><Search size={17}/><input placeholder="Buscar por patrimônio, equipamento ou obra..." value={search} onChange={e=>setSearch(e.target.value)}/></div><button className="secondary" onClick={()=>setSearch('')}><RefreshCw size={15}/> Limpar</button></div><EquipmentTable items={filtered} onSelect={setSelected}/></section>}
 {page==='Localização'&&<section className="panel"><div className="panel-head"><div><h3>Localização dos equipamentos</h3><p>Visão atual por obra ou almoxarifado</p></div></div><EquipmentTable items={items} onSelect={setSelected}/></section>}
 {page==='Manutenções'&&<section className="panel"><div className="panel-head"><div><h3>Fila de solicitações</h3><p>Somente Suprimentos pode aprovar ou reprovar.</p></div></div>{requests.map(r=><div className="request wide" key={r.id}><div className="request-top"><b>{r.id} — {r.equipment}</b><span className="pill amber">{r.status}</span></div><p>{r.description}</p><small>{r.origin} • {r.date}</small>{r.status==='Aguardando suprimentos'&&<div className="request-actions"><button className="approve" onClick={()=>decide(r.id,'Aprovada')}><CheckCircle2 size={14}/> Aprovar</button><button className="reject" onClick={()=>decide(r.id,'Reprovada')}>Reprovar</button></div>}</div>)}</section>}
 {page==='Relatórios'&&<section className="panel"><div className="panel-head"><div><h3>Resumo patrimonial</h3><p>Indicadores calculados com os registros disponíveis.</p></div></div><div className="report-grid"><div><small>Quantidade cadastrada</small><b>{total}</b></div><div><small>Sem identificação</small><b>{noTag}</b></div><div><small>Em manutenção</small><b>{maintenance}</b></div><div><small>Custo registrado</small><b>{money(costs)}</b></div></div><p className="muted note">Exportação Excel/PDF e filtros avançados serão implementados na próxima etapa.</p></section>}
 {page==='Usuários'&&<section className="panel"><div className="panel-head"><div><h3>Perfis e permissões</h3><p>Modelo inicial de acesso.</p></div></div><div className="permissions"><p><b>Administrador</b><span>Gerencia usuários e configurações.</span></p><p><b>Suprimentos</b><span>Gerencia patrimônio e aprova/reprova manutenções.</span></p><p><b>Obra</b><span>Consulta equipamentos e abre solicitações de manutenção.</span></p><p><b>Consulta</b><span>Visualiza informações autorizadas.</span></p></div><p className="muted note">A aplicação de permissões reais é controlada pelo banco de dados (RLS), não apenas pela interface.</p></section>}
 </div></main>
 {modal==='equipment'&&<div className="overlay"><form className="modal" onSubmit={addEquipment}><div className="modal-head"><div><h2>Novo equipamento</h2><p>Preencha os dados iniciais do patrimônio.</p></div><button type="button" className="icon-btn" onClick={()=>setModal('')}><X/></button></div><label>Número de patrimônio (opcional)<input value={form.patrimonio} onChange={e=>setForm({...form,patrimonio:e.target.value})} placeholder="Ex.: BB - 15"/></label><label>Nome do equipamento<input required value={form.nome} onChange={e=>setForm({...form,nome:e.target.value})} placeholder="Nome e descrição"/></label><div className="form-row"><label>Categoria<select value={form.categoria} onChange={e=>setForm({...form,categoria:e.target.value})}><option>Ferramenta elétrica</option><option>Máquina</option><option>Equipamento</option><option>Ferramenta manual</option><option>Outro</option></select></label><label>Valor de aquisição<input type="number" min="0" step="0.01" value={form.valor} onChange={e=>setForm({...form,valor:e.target.value})}/></label></div><label>Localização inicial<input value={form.obra} onChange={e=>setForm({...form,obra:e.target.value})}/></label><label>Condição<select value={form.condicao} onChange={e=>setForm({...form,condicao:e.target.value})}><option>Boa</option><option>Atenção</option><option>Sem identificação</option><option>Inoperante</option></select></label><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setModal('')}>Cancelar</button><button className="primary"><Save size={16}/> Salvar equipamento</button></div></form></div>}
 {selected&&<div className="overlay" onClick={()=>setSelected(null)}><div className="modal detail" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><p className="eyebrow">FICHA PATRIMONIAL</p><h2>{selected.nome}</h2></div><button className="icon-btn" onClick={()=>setSelected(null)}><X/></button></div><div className="detail-grid"><div><small>Patrimônio</small><b>{selected.patrimonio||'Sem identificação'}</b></div><div><small>Identificador interno</small><b>{selected.id}</b></div><div><small>Localização</small><b>{selected.obra}</b></div><div><small>Situação</small><b>{selected.status}</b></div><div><small>Valor de aquisição</small><b>{money(selected.valor)}</b></div><div><small>Manutenções registradas</small><b>{selected.manutencoes}</b></div></div><p className="muted note">Ficha demonstrativa. O histórico detalhado será carregado do banco após a configuração.</p></div></div>}
 {notice&&<div className="toast" onClick={()=>setNotice('')}>{notice} <X size={14}/></div>}
 </div>
}
function Stat({icon:Icon,label,value,tone,sub}){return <div className="stat"><div className={'stat-icon '+tone}><Icon size={19}/></div><div><small>{label}</small><strong>{value}</strong><span>{sub}</span></div></div>}
function EquipmentTable({items,onSelect}){return <div className="table-wrap"><table><thead><tr><th>Patrimônio</th><th>Equipamento</th><th>Localização</th><th>Situação</th><th>Observação da planilha</th></tr></thead><tbody>{items.map(x=><tr key={x.id} onClick={()=>onSelect(x)}><td><b>{x.patrimonio||<span className="missing">Não identificado</span>}</b></td><td>{x.nome}<small>{x.marca ? x.marca+' • ' : ''}{x.categoria}</small></td><td>{x.obra}</td><td><span className="pill">{x.status}</span></td><td>{x.observacao || x.condicao || '—'}</td></tr>)}</tbody></table>{items.length===0&&<div className="empty">Nenhum equipamento encontrado.</div>}</div>}
